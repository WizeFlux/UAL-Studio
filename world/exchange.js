// W04. Each 5-day case uses six immutable observations. Decisions are simultaneous.
// Only the archive and the experiment observer see all the source readings.
const ledger=()=>({local:0,remote:0,archive:0,queries:0,bytes:0,slots:0,ops:0,cost:0})
function transfer(p){
 const bytes=Uint8Array.from(frame(p))
 return {bytes,q:receive(bytes)}
}
function exchange(prev,batch,cfg,wire=transfer){
 const round=(prev?.round||0)+1,reset=(round-1)%20===0
 const recent=[...(prev?.recent||[]),...batch.filter(p=>p.kind!==2)].slice(-6)
 const records=reset?recent:prev.records
 const catalog=records.map(p=>p.id)
 const rng=dice(Math.imul(cfg.seed,134775813)+Math.imul(round,2654435761))
 const total={...(prev?.total||ledger())}
 const n=names.length
 const agents=names.map((_,i)=>{
  const old=prev?.agents[i]
  const cache=reset?[]:old.cache
  const hints=reset?{}:{...old.hints}
  const target=catalog[Math.floor(rng()*catalog.length)]
  const near=[(i+n-1)%n,(i+1)%n]
  const fallback=near[Math.floor(2*rng())] // fixed draw count keeps all workloads paired
  const peer=hints[target]??fallback
  const explore=rng()<0.1
  return {cache,peer,hints,target,explore,served:[],sent:[],spent:ledger(),evicted:reset&&old?old.cache.map(x=>x.id):[]}
 })
 // A lookup uses the neighbours' previous caches. No cascading fills within a round.
 for(const [i,a] of agents.entries()){
  const {target,peer,hints,spent}=a
  if(target==null)continue
  const local=a.cache.find(x=>x.id===target)
  spent.ops=1
  let value=local?.value
  if(local)spent.local++
  else if(cfg.link&&(a.explore||cfg.price*0.8+1 < (hints[target]!=null?9:3))){
   const p=records.find(x=>x.id===target)
   const ask=wire({kind:2,t:round*6,from:i,to:peer,k:p.k,v:target})
   a.sent.push(ask);spent.queries++;spent.ops++
   const holder=agents[ask.q.to],item=holder.cache.find(x=>x.id===ask.q.v)
   holder.served.push({from:i,id:target,hit:!!item})
   if(item){
    const reply=wire({kind:3,t:round*6,from:peer,to:i,k:p.k,v:item.value,reply:target})
    a.sent.push(reply);spent.remote++;spent.ops++
    value=reply.q.v;hints[target]=peer
   }else delete hints[target]
   spent.bytes=a.sent.reduce((v,x)=>v+x.bytes.length,0)
  }
  if(value==null){
   spent.archive++;spent.ops+=10
   value=receive(records.find(x=>x.id===target).bytes).v
  }
  a.value=value
 }
 for(const a of agents){
  const {spent,target,served}=a
  const candidates=a.cache.map(x=>({...x,score:x.score*0.8}))
  if(target!=null&&!candidates.some(x=>x.id===target))candidates.push({id:target,value:a.value,score:0})
  // A peer hit is cheaper to repeat. A successful incoming request increases retention.
  for(const x of candidates){
   if(x.id===target)x.score+=spent.remote&&!cfg.neutral?0.15:1
   if(!cfg.neutral)x.score+=served.filter(r=>r.id===x.id&&r.hit).length
  }
  candidates.sort((a,b)=>b.score-a.score)
  a.cache=candidates.filter(x=>x.score*2>=cfg.rent).slice(0,cfg.capacity)
  a.evicted.push(...candidates.filter(x=>!a.cache.includes(x)).map(x=>x.id))
  spent.slots=a.cache.length
  spent.cost=spent.ops+spent.slots*cfg.rent+spent.bytes*cfg.price/1000
  for(const k in total)total[k]+=spent[k]
 }
 return {round,recent,records,agents,total}
}
