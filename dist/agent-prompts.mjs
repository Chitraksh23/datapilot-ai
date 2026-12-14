import {prompt} from './prompt.mjs'
export function messages(role,q,fields){
 if(role==='planner')return prompt(q,fields)
 const rule=role==='review'?'Decide whether the proposed query means the same as the original. Check the metric, group, filters and ranking. Answer only YES or NO.':'Select which of two verified findings best addresses the question. Output only A for the first or B for the second.'
 return [{role:'system',content:rule},{role:'user',content:q}]
}
