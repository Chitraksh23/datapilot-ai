import {build} from 'esbuild'
import {mkdir,copyFile,readdir,readFile,writeFile} from 'node:fs/promises'
const dir='node_modules/@electric-sql/pglite', dest='dist/vendor/pg'
await mkdir(dest,{recursive:true})
for(const f of await readdir(dir+'/dist'))if(/\.(js|data|wasm)$/.test(f))await copyFile(dir+'/dist/'+f,dest+'/'+f)
await writeFile(dest+'/package.json','{"type":"module"}')
await copyFile(dir+'/LICENSE',dest+'/LICENSE.txt')
const buildResult=await build({entryPoints:['bridge.mjs'],platform:'browser',format:'esm',bundle:true,metafile:true,minify:true,outfile:'dist/vendor/bridge.mjs',define:{'process.env.NODE_ENV':'"production"','process.env':'{}'},legalComments:'eof'})
let notices=''
for(const name of new Set(Object.keys(buildResult.metafile.inputs).map(f=>f.match(/^node_modules\/((?:@[^/]+\/)?[^/]+)/)?.[1]).filter(Boolean))){
 const base='node_modules/'+name
 const file=(await readdir(base)).find(f=>/^license(\.\w+)?$/i.test(f))
 if(file)notices+=name+'\n'+await readFile(base+'/'+file,'utf8')+'\n'
}
await writeFile('dist/vendor/notices.txt',notices)
