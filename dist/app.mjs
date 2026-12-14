import {demo,ingest} from './engine.mjs'
import {analyze} from './workflow.mjs'
import {excel} from './vendor/bridge.mjs'
const $=id=>document.getElementById(id), set=(id,s)=>$(id).textContent=s
const esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const fmt=n=>n.toLocaleString('en-IN',{maximumFractionDigits:3})
const SQL=await initSqlJs()
let data,result,history=[],sample,worker,running=false
function buttons(id,queries){
 $(id).replaceChildren(...queries.map(q=>{
 const b=document.createElement('button'); b.textContent=b.title=q
 b.onclick=()=>{if(running)return;$('question').value=q;run(q,id==='history'&&$('ai').checked)};return b
 }))
}
function load(rows,name,isSample){
 const next=ingest(SQL,rows)
 data?.db.close();data=next;sample=isSample;history=[];result=null
 $('result').hidden=true;$('report').disabled=true;$('reset').hidden=sample;set('error','')
 set('source',name);set('meta',fmt(data.size)+' rows · '+data.fields.length+' columns'+(sample?' · Sample':''))
 $('fields').innerHTML=data.fields.map(f=>'<div><i>'+({number:'#',text:'Aa',date:'◷'}[f.type])+'</i>'+esc(f.name)+'</div>').join('')
 const dim=data.fields.find(f=>f.type==='text'),num=data.fields.find(f=>f.type==='number')
 let qs=sample?['Monthly revenue','Top 3 products by revenue','Profit by region','Average revenue for South']:['Count rows',...(num?['Total '+num.name,'Average '+num.name]:[]),...(dim?[(num?num.name:'Count rows')+' by '+dim.name]:[])]
 buttons('chips',qs);buttons('history',[]);$('question').value=qs[0];run(qs[0])
}
async function run(q,ai=false){
 if(running)return
 running=true
 set('error','');$('result').hidden=true;$('busy').hidden=false
 const lock=[...document.querySelectorAll('#ask input,#ask button,#upload,#reset,#report,#chips button,#history button')]
 lock.forEach(b=>b.disabled=true)
 const notify=s=>set('busy',s)
 notify('Reading your data…')
 try{
 result=await analyze(data,q,{dual:$('dual').checked,model:ai?infer:null,notify})
 set('verified',(result.dual?'✓ PostgreSQL and SQLite agree':'SQLite only · verification off')+(ai?' · Local AI interpreted “'+result.interpreted+'”':''))
 history=[q,...history.filter(x=>x!==q)].slice(0,6);buttons('history',history)
 $('result').hidden=false;$('report').disabled=false
 const {values:v,label,group:g,plan:p}=result
 set('title',label+(p.group?' by '+g.toLowerCase():'')+(p.filters.length?' · '+p.filters.map(x=>x[1]).join(', '):''))
 let peak=v.reduce((a,b)=>a[1]>=b[1]?a:b),last=v.at(-1)
 let insight=p.group?'Highest displayed value: '+peak[0]+' ('+fmt(peak[1])+').':'Based on '+fmt(data.size)+' source rows before filtering.'
 if(p.time&&v.length>1&&v[0][1]>0){
 const change=100*(last[1]/v[0][1]-1)
 insight=fmt(last[1])+' in '+last[0]+', '+Math.abs(change).toFixed(1)+'% '+(change>=0?'above':'below')+' '+v[0][0]+'. '+insight
 }
 if(v.length===p.limit&&p.group)insight+=' Showing up to '+p.limit+' groups.'
 set('insight',insight+' '+result.comment);tab('chart')
 }catch(e){set('error',e.message);$('result').hidden=true;$('report').disabled=true;result=null}
 finally{running=false;lock.forEach(b=>b.disabled=false);$('report').disabled=!result;$('busy').hidden=true;status()}
}
function graph(){
 const v=result.values
 if(v.length===1)return '<div class="big">'+fmt(v[0][1])+'</div>'+esc(v[0][0])
 const nums=v.map(x=>x[1]),min=Math.min(0,...nums),max=Math.max(0,...nums),span=max-min||1
 const y=n=>240-200*(n-min)/span,step=710/v.length,x=i=>86+step*(i+.5)
 let svg='<svg viewBox="0 0 810 285" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="'+esc(result.label)+'" font-family="Segoe UI, sans-serif" font-size="13" fill="#4c6376">'
 for(let i=0;i<=4;i++){
 const n=min+span*i/4
 svg+='<path d="M86 '+y(n)+'h710" stroke="#dce6ea" stroke-dasharray="4 4"/><text x="75" y="'+(y(n)+4)+'" text-anchor="end">'+n.toLocaleString('en-US',{notation:'compact',maximumFractionDigits:2})+'</text>'
 }
 if(result.plan.time){
 const line=v.map((r,i)=>x(i)+','+y(r[1])).join(' ')
 svg+='<defs><linearGradient id="fade" x2="0" y2="1"><stop stop-color="#1fb79b" stop-opacity=".23"/><stop offset="1" stop-color="#1fb79b" stop-opacity=".01"/></linearGradient></defs><polygon points="'+x(0)+',240 '+line+' '+x(v.length-1)+',240" fill="url(#fade)"/><polyline points="'+line+'" stroke="#098974" stroke-width="3" fill="none"/>'
 }
 v.forEach(([k,n],i)=>{
 const caption=result.group==='month'&&v[0][0].slice(0,4)===v.at(-1)[0].slice(0,4)&&/^\d{4}-\d\d$/.test(k)?new Date(k+'-01T12:00').toLocaleString('en',{month:'short'}):k
 const w=Math.min(85,step*.67)
 svg+='<g><title>'+esc(k)+' · '+fmt(n)+'</title>'+(result.plan.time?'<circle cx="'+x(i)+'" cy="'+y(n)+'" r="4.8" stroke="white" stroke-width="2" fill="#088771"/>':'<rect x="'+(x(i)-w/2)+'" y="'+Math.min(y(0),y(n))+'" width="'+w+'" height="'+Math.abs(y(0)-y(n))+'" rx="4" fill="#098974"/>')+'</g>'
 if(i%Math.ceil(v.length/(caption.length>6?6:12))===0)svg+='<text x="'+x(i)+'" y="266" text-anchor="middle">'+esc(caption.length>12?caption.slice(0,10)+'…':caption)+'</text>'
 })
 return svg+'</svg>'
}
function table(){
 return '<table><thead><tr><th>'+esc(result.group)+'</th><th>'+esc(result.label)+'</th></tr></thead><tbody>'+result.values.map(([k,v])=>'<tr><td>'+esc(k)+'</td><td>'+fmt(v)+'</td></tr>').join('')+'</tbody></table>'
}
const sql=()=>'<pre>'+esc(result.sql+'\n\nParameters: '+JSON.stringify(result.params))+'</pre>'
function tab(t){
 document.querySelectorAll('[data-tab]').forEach(b=>b.classList.toggle('active',b.dataset.tab===t))
 $('view').innerHTML=t==='chart'?graph():t==='table'?table():t==='sql'?sql():'<ol>'+result.trace.map(t=>'<li><strong>'+esc(t.agent)+'</strong> · '+esc(t.text)+'</li>').join('')+'</ol>'
}
document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>tab(b.dataset.tab))
function download(file,content,type){
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([content],{type}));a.download=file;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)
}
$('csv').onclick=()=>download('analysis.csv',Papa.unparse([[result.group,result.label],...result.values],{escapeFormulae:true}),'text/csv')
$('report').onclick=()=>download('DataPilot-report.html','<!doctype html><meta charset="utf-8"><title>DataPilot report</title><style>body{font:16px/1.6 system-ui;max-width:900px;margin:5% auto;color:#133247}table{width:100%}td,th{text-align:left;border-bottom:1px solid #ddd}pre{white-space:pre-wrap}</style><b>DataPilot AI · '+esc($('source').textContent)+(sample?' · Synthetic sample':'')+'</b><h1>'+esc($('title').textContent)+'</h1><p>'+esc(history[0])+'</p><p>'+esc($('insight').textContent)+'</p>'+graph()+table()+'<h2>Verification</h2>'+esc($('verified').textContent)+'<p>'+esc(result.interpreted)+'</p>'+sql(),'text/html')
$('upload').onclick=()=>$('file').click()
$('file').onchange=async e=>{
 const f=e.target.files[0];if(!f)return;e.target.value=''
 try{if(f.size>5000000)throw Error('Maximum file size is 5 MB.')
 if(/\.xlsx$/i.test(f.name)){
 const sheet=await excel(f)
 const rows=sheet.map(r=>r.map(v=>v instanceof Date?v.toISOString().slice(0,10):v??''))
 load(rows,f.name,false);return
 }
 const parsed=Papa.parse(await f.text(),{skipEmptyLines:'greedy',delimitersToGuess:[',',';','\t']})
 const err=parsed.errors.find(x=>x.code!=='UndetectableDelimiter')
 if(err)throw Error(err.message)
 load(parsed.data,f.name,false)
 }catch(e){set('error',e.message)}
}
$('reset').onclick=()=>load(demo(),'Retail sales',true)
function status(){set('status',$('ai').checked?'Qwen · first use downloads ~800 MB':'Direct query mode')}
$('ai').onchange=status
function infer(role,q,fields){
 return new Promise((resolve,reject)=>{
 worker ||= new Worker('model.mjs',{type:'module'})
 const fail=()=>{clearTimeout(timer);worker.terminate();worker=null;$('ai').checked=false;reject(Error('Local model unavailable. Run again in direct mode.'))}
 const timer=setTimeout(fail,300000)
 worker.onerror=fail
 worker.onmessage=({data:msg})=>{
 if(msg.error)return fail()
 if(msg.progress!=null)return set('busy',msg.progress===100?'Starting Qwen on this device…':'Downloading Qwen · '+msg.progress+'%')
 clearTimeout(timer);resolve(msg.query.trim())
 }
 worker.postMessage({role,q,fields})
 })
}
$('ask').onsubmit=e=>{e.preventDefault();run($('question').value.trim(),$('ai').checked)}
load(demo(),'Retail sales',true)
