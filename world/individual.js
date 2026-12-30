// W03. Replay delivered messages through a separate audit queue.
// Only the choices and bounded personal reward history enter the controller.
const streams=['Вода','Еда','Службы']
const topic=k=>[2,3,6].includes(k)?0:[5,7,8,14].includes(k)?1:2
function dice(seed){
 let x=seed>>>0
 // Mulberry32
 return ()=>{
  x=(x+0x6D2B79F5)>>>0
  let z=Math.imul(x^(x>>>15),1|x)
  z^=z+Math.imul(z^(z>>>7),61|z)
  return ((z^(z>>>14))>>>0)/4294967296
 }
}
function choose(history,rng,random){
 const counts=[0,0,0],scores=[0,0,0]
 for(const h of history){counts[h.arm]++;scores[h.arm]+=h.reward}
 const avg=scores.map((v,k)=>counts[k]?v/counts[k]:null)
 const arms=[0,1,2],fresh=arms.filter(k=>!counts[k])
 const probe=rng()<1/8
 const pool=random||probe?arms:fresh.length?fresh:arms.filter(k=>avg[k]===Math.max(...avg))
 return {arm:pool[Math.floor(rng()*pool.length)],avg,reason:random?'Контроль':probe?'Случайная проба':fresh.length?'Нет опыта в памяти':'Лучшая средняя награда'}
}
function audit(prev,batch,config,random=false,check=receive){
 const {slots,quota,seed,shift}=config
 const round=(prev?.round||0)+1
 const price=shift?(round<=60?[3,1,1]:[1,3,1]):[1,1,1]
 const rng=dice(Math.imul(seed,2246822519)+Math.imul(round,2654435761))
 const agents=names.map((_,i)=>{
  const history=prev?.agents[i].history||[]
  return {...choose(history,rng,random),history,ids:[]}
 })
 // Shuffle volunteers independently of roles, serve one packet per pass.
 const order=agents.slice()
 for(let i=order.length-1;i>0;i--){
  const j=Math.floor(rng()*(i+1))
  ;[order[i],order[j]]=[order[j],order[i]]
 }
 const pools=price.map((_,k)=>order.filter(a=>a.arm===k))
 const used=[0,0,0]
 for(const p of batch){
  const k=topic(p.k),pool=pools[k]
  if(used[k]>=pool.length*quota)continue
  const a=pool[used[k]++%pool.length]
  const q=check(p.bytes)
  if(['t','from','to','k','v','kind','reply'].some(f=>(q[f]??(f==='kind'?1:0))!==(p[f]??(f==='kind'?1:0))))throw Error('W03 mismatch '+p.id)
  a.ids.push(p.id)
 }
 let points=prev?.points||0
 for(const a of agents){
  const reward=a.ids.length*price[a.arm]
  points+=reward
  a.history=[...a.history,{round,arm:a.arm,reward,ids:a.ids}].slice(-slots)
 }
 return {round,price,agents,points,total:(prev?.total||0)+batch.length,done:(prev?.done||0)+used.reduce((a,b)=>a+b,0)}
}
