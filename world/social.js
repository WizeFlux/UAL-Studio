// W06: two copies move around a ring, one hop per window, TTL nine.
// Their arrival times are computed from the route, without a shared reputation table.
const strangers=names.map((_,i)=>names.map((_,j)=>j).filter(j=>![i,(i+1)%12,(i+11)%12,(i+6)%12].includes(j)))
function reviews(trust,rumor){
 const r=trust.round,out=[]
 trust.agents.forEach((a,author)=>{
  if(a?.verified)out.push({author,r,subject:a.primary,ok:a.correct,packet:a.target})
 })
 if(rumor&&r>=21&&r<=26)out.push({author:1,r,subject:2,ok:false,packet:null})
 return out
}
function routesFor(e,i,round){
 const d=(i-e.author+12)%12
 if(!d||round-e.r>=16)return []
 return [d,d-12].filter(h=>Math.abs(h)<=9&&e.r+Math.abs(h)<=round)
}
function evaluateReviews(events,i,round,dedup){
 const scores=strangers[i].map(peer=>({peer,yes:0,no:0,count:0,copies:0}))
 const index=[]
 for(const s of scores)index[s.peer]=s
 for(const e of events){
  const s=index[e.subject]
  if(!s)continue
  const n=routesFor(e,i,round).length
  if(!n)continue
  s.count++;s.copies+=n
  s[e.ok?'yes':'no']+=(dedup?1:n)*.9**(round-e.r-1)
 }
 for(const s of scores)s.rate=(1+s.yes)/(2+s.yes+s.no)
 return scores
}
function socialStep(prev,trust,settings){
 const round=trust.round
 const events=(prev?.events||[]).filter(e=>round-e.r<16)
 const rng=dice(Math.imul(settings.seed,29173)+Math.imul(round,2654435761))
 const total={tasks:0,blind:0,chosen:0,covered:0,...prev?.total}
 const agents=strangers.map((pool,i)=>{
  const scores=evaluateReviews(events,i,round,settings.dedup)
  const draw=rng(),blind=pool[Math.floor(draw*pool.length)]
  const max=Math.max(...scores.map(s=>s.rate))
  const best=scores.filter(s=>s.rate===max)
  const chosen=best[Math.floor(draw*best.length)].peer
  // Hidden class is used for observer metrics only, after both choices.
  const weak=j=>(j%4<2)===(round<=60)
  total.tasks++;total.blind+=+weak(blind);total.chosen+=+weak(chosen)
  total.covered+=scores.filter(s=>s.count).length
  return {scores,chosen,blind,weak:weak(chosen)}
 })
 return {round,total,agents,events:events.concat(reviews(trust,settings.rumor))}
}
