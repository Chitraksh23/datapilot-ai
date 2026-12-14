import assert from 'node:assert/strict'
import init from './dist/vendor/sql-asm.js'
import {ingest,plan,execute,demo} from './dist/engine.mjs'
import {Client} from '@modelcontextprotocol/sdk/client/index.js'
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js'
import Papa from './dist/vendor/papaparse.min.js'
const SQL=await init()
const d=ingest(SQL,Papa.parse('Date,Region,Revenue\n2025-01-01,South,15\n2025-02-01,South,5\n2025-02-02,West,24').data)
const run=q=>execute(d,plan(q,d.fields)).values
assert.deepEqual(run('Monthly revenue'),[['2025-01',15],['2025-02',29]])
assert.deepEqual(run('Top 1 region by revenue'),[['West',24]])
assert.equal(run('average revenue for South')[0][1],10)
assert.equal(run('count rows in 2025')[0][1],3)
assert.equal(run('minimum revenue')[0][1],5)
assert.equal(run('maximum revenue')[0][1],24)
assert.throws(()=>run('total revenue for Atlantis'))
assert.throws(()=>run('median revenue'))
assert.throws(()=>d.db.run('DELETE FROM records'))
assert.throws(()=>ingest(SQL,[['A','a'],[1,2]]))
const sales=demo(),s=ingest(SQL,sales)
const sums={}
for(const row of sales.slice(1))sums[row[2]]=(sums[row[2]]||0)+row[5]
assert.deepEqual(execute(s,plan('Top 3 products by revenue',s.fields)).values,Object.entries(sums).sort((a,b)=>b[1]-a[1]).slice(0,3))
console.log('11 data, SQL and validation checks passed')
const client=new Client({name:'test',version:'1'})
await client.connect(new StdioClientTransport({command:process.execPath,args:['mcp.mjs']}))
try{
assert.equal((await client.listTools()).tools.length,2)
assert.equal(JSON.parse((await client.callTool({name:'describe_data',arguments:{}})).content[0].text).rows,2400)
assert.equal(JSON.parse((await client.callTool({name:'analyze',arguments:{question:'Monthly revenue'}})).content[0].text).values.length,12)
console.log('3 MCP checks passed')
}finally{await client.close()}
