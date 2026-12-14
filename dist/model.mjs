import {pipeline,env} from './vendor/transformers.min.js'
import {messages} from './agent-prompts.mjs'
env.allowLocalModels=false
env.backends.onnx.wasm.numThreads=1
env.backends.onnx.wasm.wasmPaths=new URL('./vendor/',import.meta.url).href
let generator
onmessage=async ({data})=>{
 try{
 generator ||= await pipeline('text-generation','onnx-community/Qwen2.5-0.5B-Instruct',{dtype:'q4',device:'wasm',progress_callback:p=>{if(p.status==='progress'&&p.file.endsWith('.onnx'))postMessage({progress:Math.floor(p.progress)})}})
 const out=await generator(messages(data.role,data.q,data.fields),{max_new_tokens:42,do_sample:false,return_full_text:false})
 postMessage({query:out[0].generated_text.at(-1).content})
 }catch(e){postMessage({error:e.message})}
}
