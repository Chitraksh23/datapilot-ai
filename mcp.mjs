import {McpServer} from '@modelcontextprotocol/sdk/server/mcp.js'
import {StdioServerTransport} from '@modelcontextprotocol/sdk/server/stdio.js'
import {z} from 'zod'
import {readFileSync,statSync} from 'node:fs'
import {demo,ingest,plan,execute} from './dist/engine.mjs'
import init from './dist/vendor/sql-asm.js'
import Papa from './dist/vendor/papaparse.min.js'
const file=process.argv[2]
if(file&&statSync(file).size>5000000)throw Error('CSV exceeds 5 MB')
const csv=file?Papa.parse(readFileSync(file,'utf8'),{skipEmptyLines:'greedy'}):null
if(csv?.errors.some(e=>e.code!=='UndetectableDelimiter'))throw Error('Malformed CSV')
const data=ingest(await init(),csv?.data||demo())
const server=new McpServer({name:'datapilot',version:'1.0.0'})
const wrap=value=>({content:[{type:'text',text:JSON.stringify(value)}]})
server.registerTool('describe_data',{description:'List columns and row count of the configured data source.',inputSchema:{}},async()=>wrap({rows:data.size,columns:data.fields.map(({name,type})=>({name,type}))}))
server.registerTool('analyze',{description:'Aggregate one metric by category or month, e.g. monthly revenue, count rows by region, top 3 products by revenue.',inputSchema:{question:z.string().min(1).max(350)}},async({question})=>wrap(execute(data,plan(question,data.fields))))
await server.connect(new StdioServerTransport())
