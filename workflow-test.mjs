import {analyze} from './dist/workflow.mjs'
import init from './dist/vendor/sql-asm.js'
import {demo,ingest} from './dist/engine.mjs'
import {clearPg} from './dist/postgres.mjs'
import assert from 'node:assert/strict'
const SQL=await init()
const d=ingest(SQL,demo())
for(let q of ['Monthly revenue','Profit by region','Average revenue for South','Count rows by channel','Top 3 products by revenue']){
 const r=await analyze(d,q)
 console.log(q,r.values[0],r.trace.length)
 assert.equal(r.trace.length,6)
}
const roles=[]
const r=await analyze(d,'Profit by region',{model:async role=>{roles.push(role);return {planner:'Revenue by product',review:'NO',analyst:'B'}[role]}})
assert.equal(r.interpreted,'Profit by region')
assert.deepEqual(roles,['planner','review','analyst'])
const small=ingest(SQL,[['Group','Amount'],['A',-1],['B',0],['C',2]])
assert.equal((await analyze(small,'Amount by Group')).values[0][1],2)
await clearPg()
console.log('Workflow checks passed')
