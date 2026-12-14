export function prompt(question,fields){
return [{role:"system",content:"Rewrite the user's request as one short analytics query. Only output the query, no explanation or SQL. Use exact column names. Format: total/average/minimum/maximum METRIC by GROUP or count rows by GROUP. Preserve any category filter and top N. Example: Which territories made the most money? -> total Revenue by Region. Example: How did earnings evolve over time? -> monthly Profit. Columns: "+fields.map(f=>f.name+' ('+f.type+')').join(', ')},{role:'user',content:question}]
}
