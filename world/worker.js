importScripts('../kernel.js','../wire68.js','model.js?v=3','adaptive.js?v=3')
onmessage=({data:{cut,forget,run,adaptive,fixed}})=>{
 let s=start(adaptive,fixed),batch=[]
 for(let t=1;t<=720;t++){
  s=tick(s,cut,forget);batch.push(s)
  if(t===48||t%120===0){postMessage({run,batch});batch=[]}
 }
}
