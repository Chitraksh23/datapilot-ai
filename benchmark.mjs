import init from './dist/vendor/sql-asm.js'
import {demo,ingest} from './dist/engine.mjs'
import {analyze} from './dist/workflow.mjs'
import {clearPg} from './dist/postgres.mjs'
import assert from 'node:assert/strict'
const rows=demo(), data=ingest(await init(),rows)
const [header,...body]=rows
const start=performance.now()
let n=0
for(const metric of ['Revenue','Profit','Units'])for(const group of ['Region','Product','Channel','Month'])for(const op of ['Total','Average','Minimum','Maximum'])for(const filter of ['',group==='Channel'?' for South':' for Online']){
 const selected=filter?body.filter(row=>row.includes(filter.slice(5))):body
 const buckets=new Map()
 for(const row of selected){
 const key=group==='Month'?row[0].slice(0,7):row[header.indexOf(group)]
 if(!buckets.has(key))buckets.set(key,[])
 buckets.get(key).push(row[header.indexOf(metric)])
 }
 const question=op+' '+metric+' by '+group+filter
 const {values}=await analyze(data,question)
 assert.equal(values.length,buckets.size,question)
 for(const [key,v] of values){
 const nums=buckets.get(key),sum=nums.reduce((a,b)=>a+b,0)
 const expected={Total:sum,Average:sum/nums.length,Minimum:Math.min(...nums),Maximum:Math.max(...nums)}[op]
 assert.ok(Math.abs(v-expected)<1e-7,question)
 }
 n++
}
for(const region of ['North','East','South','West']){
 const {values}=await analyze(data,'Count rows for '+region)
 assert.equal(values[0][1],body.filter(r=>r[1]===region).length)
 n++
}
await clearPg()
console.log(n+' direct-mode questions passed against independent JavaScript aggregates in '+Math.round(performance.now()-start)+' ms')
