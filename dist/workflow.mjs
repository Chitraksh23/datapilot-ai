import {StateGraph,Annotation,START,END,McpServer,Client,InMemoryTransport,z} from './vendor/bridge.mjs'
import {plan,execute} from './engine.mjs'
const pack=x=>({content:[{type:'text',text:JSON.stringify(x)}]})
const input={question:z.string().min(1).max(500)}
export async function analyze(data,question,{dual=true,model=null,notify=()=>{}}={}){
 const server=new McpServer({name:'datapilot-browser',version:'2.0.0'})
 const client=new Client({name:'datapilot-supervisor',version:'2.0.0'})
 const [a,b]=InMemoryTransport.createLinkedPair()
 const trace=[]
 const note=(agent,text)=>{trace.push({agent,text});notify(agent+' · '+text)}
 const query=q=>execute(data,plan(q,data.fields))
 server.registerTool('schema',{inputSchema:{}},()=>pack({size:data.size,fields:data.fields.map(({name,type})=>({name,type}))}))
 server.registerTool('compile',{inputSchema:input},({question:q})=>pack(plan(q,data.fields)))
 server.registerTool('sqlite',{inputSchema:input},({question:q})=>pack(query(q)))
 server.registerTool('postgres',{inputSchema:input},async({question:q})=>pack(await (await import('./postgres.mjs')).postgres(data,query(q))))
 await Promise.all([server.connect(a),client.connect(b)])
 const tool=async(name,q)=>{
 const r=await client.callTool({name,arguments:q?{question:q}:{}})
 if(r.isError)throw Error(r.content[0].text)
 return JSON.parse(r.content[0].text)
 }
 const State=Annotation.Root({q:Annotation(),schema:Annotation(),result:Annotation(),audit:Annotation(),comment:Annotation(),retry:Annotation()})
 const graph=new StateGraph(State)
 .addNode('profile',async()=>{
 const schema=await tool('schema')
 note('Schema',schema.size+' rows, '+schema.fields.length+' columns via MCP')
 return {schema}
 })
 .addNode('planner',async s=>{
 let q=question
 if(model){
 notify('Planner · interpreting your question')
 const draft=await model('planner',question,s.schema.fields)
 try{
 const drafted=await tool('compile',draft)
 let original
 try{original=await tool('compile',question)}catch{}
 q=original&&JSON.stringify(original)!==JSON.stringify(drafted)?question:draft
 if(q===question&&draft!==question)note('Planner','Preserved your explicit columns and filters.')
 }catch{note('Planner','Draft failed validation. Retrying original wording.')}
 }
 note('Planner',q)
 return {q}
 })
 .addNode('review',async s=>{
 const proposed=await tool('compile',s.q)
 if(model&&!s.retry){
 notify('Reviewer · checking the interpretation')
 const verdict=await model('review',JSON.stringify({original:question,proposed:s.q}),s.schema.fields)
 if(!/^yes\b/i.test(verdict)&&s.q!==question){
 try{await tool('compile',question);note('Reviewer','Revised the draft to preserve the original request.');return {q:question,retry:true,audit:'retry'}}catch{
 throw Error('Reviewer could not confirm the model draft: '+s.q+'. Try a more specific question.')
 }
 }
 }
 note('Reviewer','Validated '+proposed.op+' with '+proposed.filters.length+' filters. Only parameterized SELECT is permitted.')
 return {audit:'ok'}
 })
 .addNode('executeSQL',async s=>{
 notify('SQL · executing the read-only query')
 const result=await tool('sqlite',s.q)
 note('SQL','SQLite returned '+result.values.length+' results.')
 return {result}
 })
 .addNode('verify',async s=>{
 notify('Verifier · running PostgreSQL in this browser')
 const result=await tool('postgres',s.q)
 note('Verifier','PostgreSQL matched SQLite for all '+result.values.length+' results.')
 return {result}
 })
 .addNode('analyst',async s=>{
 const v=s.result.values
 let comment=''
 if(v.length>1){
 const lo=v.reduce((a,b)=>a[1]<b[1]?a:b),hi=v.reduce((a,b)=>a[1]>b[1]?a:b)
 const options=['The gap between '+hi[0]+' and '+lo[0]+' is '+(hi[1]-lo[1]).toLocaleString('en-IN',{maximumFractionDigits:3})+'.','The lowest displayed value is '+lo[1].toLocaleString('en-IN',{maximumFractionDigits:3})+' for '+lo[0]+'.']
 let choice=0
 if(model){notify('Analyst · selecting a verified finding');choice=/^B/i.test(await model('analyst',JSON.stringify({question,options}),[]))?1:0}
 comment=options[choice]
 }
 note('Analyst',comment||'Single aggregate returned.')
 return {comment}
 })
 .addEdge(START,'profile').addEdge('profile','planner').addEdge('planner','review')
 .addConditionalEdges('review',s=>s.audit==='retry'?'review':'executeSQL',['review','executeSQL'])
 .addConditionalEdges('executeSQL',()=>dual?'verify':'analyst',['verify','analyst'])
 .addEdge('verify','analyst').addEdge('analyst',END).compile()
 try{
 const state=await graph.invoke({q:question})
 return {...state.result,trace,comment:state.comment,interpreted:state.q,dual}
 }finally{await client.close();await server.close()}
}
