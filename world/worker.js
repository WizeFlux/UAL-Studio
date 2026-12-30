importScripts('../kernel.js','../wire68.js','model.js')
onmessage=({data:{cut,forget,run}})=>{
 let s=start(),batch=[]
 for(let t=1;t<=720;t++){
  s=tick(s,cut,forget);batch.push(s)
  if(t===48||t%120===0){postMessage({run,batch});batch=[]}
 }
}
