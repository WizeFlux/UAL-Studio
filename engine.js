const hexOf=bytes=>Array.from(bytes,x=>x.toString(16).padStart(2,'0')).join('')
const pack116=rows=>hexOf(compile('',[116n,rows]).bytes)
function parseBody(s){
 let depth=0
 function take(re){s=s.trimStart();const match=s.match(re);if(!match)throw Error('Проверьте выражение около «'+s.slice(0,18)+'»');s=s.slice(match[0].length);return match[0]}
 function term(){
  if(++depth>128)throw Error('Слишком глубокая формула')
  const t=take(/^(?:NOT|AND|A|B|\d+\.\d+)/)
  let out
  if(t==='A'||t==='B')out=[21n,t==='A'?0n:1n]
  else{
   take(/^\(/);const a=term()
   if(t==='NOT')out=[6n,a]
   else{take(/^,/);const b=term();out=t==='AND'?[7n,a,b]:[22n,...t.split('.').map(BigInt),a,b]}
   take(/^\)/)
  }
  depth--;return out
 }
 const t=term();if(s.trim())throw Error('Лишний текст после формулы');return t
}
function pretty([op,x,y,a,b]){
 if(op===21n)return x?'B':'A'
 if(op===6n)return 'NOT('+pretty(x)+')'
 return op===7n?'AND('+pretty(x)+', '+pretty(y)+')':id70(x,y)+'('+pretty(a)+', '+pretty(b)+')'
}
function dictionary(frames){
 const agent=agent70(),rows=new Map()
 for(const hex of frames){
  agent.receive(hex)
  for(const r of decode(fromHex(hex))[1])rows.set(id70(...r),r)
 }
 function closure(k){
  const seen=new Set()
  function visit(key){
   if(seen.has(key))return
   seen.add(key)
   let refs=new Set();inspect70(rows.get(key)[2],refs,new Set());refs.forEach(visit)
  }
  visit(k)
  return pack116([...seen].map(key=>rows.get(key)).sort(([s,k],[u,v])=>Number(s-u||k-v)))
 }
 function trace(k,a,b){
  let fuel=500
  function step(t,args){
   let [op,x,y]=t
   if(--fuel<0)throw Error('trace')
   if(op===21n)return {label:x?'B':'A',value:args[Number(x)],kids:[]}
   let kids=(op===6n?[x]:t.slice(-2)).map(c=>step(c,args))
   const [p,n]=kids[0].value
   if(op===6n)return {label:'NOT',value:[n,p],kids}
   const [q,m]=kids[1].value
   if(op===7n)return {label:'AND',value:[p&q,n|m],kids}
   const key=id70(x,y),inputs=kids.map(c=>c.value),value=agent.call(key,...inputs)
   let inner
   if(fuel>0 && !expanded.has(key+index70(...inputs))){
    expanded.add(key+index70(...inputs))
    try{inner=step(rows.get(key)[2],inputs)}catch(e){if(e.message!=='trace')throw e;fuel=0}
    if(inner&&String(inner.value)!==String(value))throw Error('Ошибка сверки')
   }
   return {label:key,value,kids,inner}
  }
  const expanded=new Set()
  return step([22n,...k.split('.').map(BigInt),[21n,0n],[21n,1n]],[a,b])
 }
 return {rows,closure,trace,call:agent.call}
}
