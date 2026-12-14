export const clean=s=>String(s).toLowerCase().replace(/[^a-z0-9\u0080-\uffff]+/g,' ').trim()
const quote=s=>'"'+s.replaceAll('"','""')+'"'
export function demo(){
 let rows=[],seed=187,rand=()=> (seed=seed*16807%2147483647)/2147483647
 for(let i=0;i<2400;i++){
 const m=i%12, r=Math.floor(rand()*4),p=Math.floor(rand()*5), units=1+Math.floor(rand()*6)
 const price=[4400,1650,2900,5900,1200][p]
 const revenue=Math.round(price*units*(.74+rand()*.28)*(1+m*.035)*[1,.9,1.14,.81][r])
 rows.push(['2025-'+String(m+1).padStart(2,'0')+'-'+String(1+Math.floor(rand()*28)).padStart(2,'0'),['North','East','South','West'][r],['Headphones','Keyboard','Webcam','Monitor','Mouse'][p],rand()>.45?'Online':'Retail',units,revenue,Math.round(revenue*(rand()*.27+.06))])
 }
 return [['Date','Region','Product','Channel','Units','Revenue','Profit'],...rows]
}
export function ingest(SQL,rows){
 const [header,...body]=rows
 if(!body.length||body.length>50000||!header.length||header.length>60||body.length*header.length>600000)throw Error('Use 1–50,000 rows, up to 60 columns and 600,000 cells.')
 const names=header.map(s=>String(s).trim())
 if(names.some(n=>!clean(n)||new TextEncoder().encode(n).length>63||n.includes('\0'))||new Set(names.map(clean)).size!==names.length)throw Error('Give each column a unique, nonempty name up to 63 UTF-8 bytes.')
 if(body.some(r=>r.length!==names.length))throw Error('Each row must have the same number of fields as the header.')
 const fields=names.map((name,i)=>{
 let vals=body.map(r=>String(r[i]??'').trim()).filter(Boolean)
 let type=vals.length&&vals.every(v=>/^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(v)&&Math.abs(+v)<1e15)?'number':vals.length&&vals.every(v=>/^\d{4}-\d\d-\d\d$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v)?'date':'text'
 let list=[...new Set(vals)]
 return {name,type,values:type==='text'&&list.length<=100?list:[]}
 })
 const db=new SQL.Database()
 db.run('CREATE TABLE records ('+fields.map(f=>quote(f.name)+(f.type==='number'?' REAL':' TEXT')).join(', ')+')')
 db.run('BEGIN')
 const stmt=db.prepare('INSERT INTO records VALUES ('+fields.map(()=>'?').join(',')+')')
 for(let r of body)stmt.run(r.map((v,i)=>String(v??'').trim()===''?null:fields[i].type==='number'?Number(v):String(v).trim()))
 stmt.free();db.run('COMMIT');db.run('PRAGMA query_only = ON')
 return {db,fields,size:body.length}
}
export function plan(question,fields){
 const q=' '+clean(question)+' ',has=v=>!!clean(v)&&q.includes(' '+clean(v)+' ')
 const named=fields.filter(f=>has(f.name)||has(f.name+'s')||has(f.name.replace(/s$/i,''))).sort((a,b)=>b.name.length-a.name.length)
 const date=fields.find(f=>f.type==='date')
 const time=has('monthly')||has('month')||has('trend')?'month':has('year')||has('yearly')?'year':has('daily')||has('day')?'day':null
 const op=/\b(average|avg|mean)\b/.test(q)?'avg':/\b(min|minimum)\b/.test(q)?'min':/\b(max|maximum)\b/.test(q)?'max':/\b(count|how many|number of)\b/.test(q)?'count':'sum'
 let nums=named.filter(f=>f.type==='number')
 if(nums.length>1||/\b(median|versus|compare to|growth|percent|forecast|quarter|exclude|except|greater than|less than|above|below|last week|last month|last year|between|distinct)\b/.test(q)||/[<>]/.test(question))throw Error('Try one metric at a time. Use sum, average, minimum, maximum or row count, with one group and optional category or year filters.')
 const metric=op==='count'?null:nums[0]?.name
 const filters=[]
 for(let f of fields){
 let matches=f.values.filter(v=>has(v)&&clean(v)!==clean(f.name))
 if(matches.length>1)throw Error('Use only one filter value per column.')
 if(matches.length)filters.push([f.name,matches[0]])
 }
 let year=q.match(/\b(?:19|20)\d\d\b/)?.[0]
 if(year&&date)filters.push([date.name,year])
 const dims=named.filter(f=>f.type!=='number'&&!filters.some(a=>a[0]===f.name))
 if(dims.length>1||time&&dims.some(f=>f!==date))throw Error('Choose one grouping column or one time period.')
 const group=time?date?.name:dims[0]?.name
 if(time&&!date)throw Error('A time trend needs a date column in YYYY-MM-DD format.')
 const top=q.match(/\b(top|bottom|first) (\d+)\b/)
 if(time&&top)throw Error('Use a time trend or a ranked category, one at a time.')
 if(/\b(january|february|march|april|may|june|july|august|september|october|november|december)\b/.test(q)&&!filters.some(([,v])=>has(v)&&!/^\d{4}$/.test(v)))throw Error('Use a monthly trend or a full year filter.')
 if(!metric&&op!=='count'||(/\b(by|per|each|top|bottom)\b/.test(q)&&!group))throw Error('Name a numeric column and optionally a group, or ask for a row count.')
 if(/\b(for|where|in|from)\b/.test(q)&&!filters.length)throw Error('No matching filter. Use an exact category value or a year.')
 return {op,metric,group:group||null,time,filters,limit:top?Number(top[2]):100,ascending:has('bottom')||has('lowest')}
}
export function execute(data,p){
 const lookup=n=>data.fields.find(f=>f.name===n)
 if(!['avg','min','max','count','sum'].includes(p.op)||p.op!=='count'&&lookup(p.metric)?.type!=='number'||p.group&&!lookup(p.group)||p.time&&(!['month','year','day'].includes(p.time)||lookup(p.group)?.type!=='date')||!Number.isInteger(p.limit)||p.limit<1||p.limit>100||!Array.isArray(p.filters)||p.filters.length>60)throw Error('Invalid plan. Select existing columns and a limit of 1–100.')
 const params=[],where=p.filters.map(([name,v])=>{
 const f=lookup(name)
 if(f?.type==='date'&&/^\d{4}$/.test(v)){params.push(String(v));return 'substr('+quote(name)+',1,4) = ?'}
 if(!f?.values.includes(v))throw Error('Unknown filter value.')
 params.push(v);return quote(name)+' = ?'
 })
 const agg=p.op.toUpperCase()+'('+(p.op==='count'?'*':quote(p.metric))+')'
 const key=p.time?'substr('+quote(p.group)+',1,'+({month:7,year:4,day:10}[p.time])+')':p.group?quote(p.group):null
 const sql='SELECT '+(key?key+' AS label, ':'')+agg+' AS value\nFROM records'+(where.length?'\nWHERE '+where.join(' AND '):'')+(key?'\nGROUP BY 1\nHAVING '+agg+' IS NOT NULL\nORDER BY '+(p.time?'1 ASC NULLS FIRST':'2 '+(p.ascending?'ASC':'DESC')+', 1 ASC NULLS FIRST'):'')+'\nLIMIT '+p.limit
 const result=data.db.exec(sql,params)[0]?.values||[]
 const values=result.map(r=>[key?String(r[0]??'(missing)'):'All rows',r.at(-1)]).filter(r=>r[1]!=null)
 if(!values.length)throw Error('No matching data. Try another filter.')
 const label=p.op==='count'?'Row count':({sum:'Total',avg:'Average',min:'Minimum',max:'Maximum'}[p.op])+' '+p.metric
 return {sql,params,values,label,group:p.time||p.group||'Scope',plan:p}
}
