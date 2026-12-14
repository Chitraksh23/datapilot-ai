import {PGlite} from './vendor/pg/index.js'
let db,loaded
const id=n=>'"'+n.replaceAll('"','""')+'"'
export async function postgres(data,expected){
 if(!db){db=new PGlite();await db.waitReady}
 if(loaded!==data){
 const cols=data.fields.map(f=>id(f.name)+' '+(f.type==='number'?'double precision':'text COLLATE "C"')).join(', ')
 await db.transaction(async tx=>{
 await tx.exec('DROP TABLE IF EXISTS records; CREATE TABLE records ('+cols+')')
 const n=data.fields.length
 for(let i=0;i<data.size;i+=500){
 const rows=data.db.exec('SELECT * FROM records LIMIT 500 OFFSET '+i)[0].values
 const marks=rows.map((r,j)=>'('+r.map((_,k)=>'$'+(j*n+k+1)).join(',')+')').join(',')
 await tx.query('INSERT INTO records VALUES '+marks,rows.flat())
 }
 })
 loaded=data
 }
 let i=0
 const sql=expected.sql.replace(/"(?:[^"]|"")*"|\?/g,s=>s==='?'?'$'+(++i):s)
 const rows=await db.transaction(async tx=>{
 await tx.exec("SET TRANSACTION READ ONLY; SET LOCAL statement_timeout = '8s'")
 return (await tx.query(sql,expected.params,{rowMode:'array'})).rows
 })
 const values=rows.filter(r=>r.at(-1)!=null).map(r=>[r.length===1?'All rows':String(r[0]??'(missing)'),Number(r.at(-1))])
 if(values.length!==expected.values.length||values.some(([k,v],j)=>k!==expected.values[j][0]||Math.abs(v-expected.values[j][1])>1e-8*Math.max(1,Math.abs(v))))throw Error('Database results differ. Review the grouping or sort order.')
 return {...expected,sql,values}
}
export async function clearPg(){if(db){await db.close();db=null;loaded=null}}
