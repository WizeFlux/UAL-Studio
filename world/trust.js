// W05. Shadow experiment on the W04 task IDs. Replicas always have the record.
// The selector only receives personal evidence from past checks and random draws.
function rankSources(previous,peers,draw,probe){
 const scores=peers.map(peer=>{
  const prior=previous?.scores.find(x=>x.peer===peer)
  const checked=previous?.verified&&previous.primary===peer
  const good=(prior?.good||0)*.92+Number(!!checked&&previous.correct)
  const bad=(prior?.bad||0)*.92+Number(!!checked&&!previous.correct)
  return {peer,good,bad,rate:(1+good)/(2+good+bad)}
 })
 const max=Math.max(...scores.map(x=>x.rate))
 const pool=probe?scores:scores.filter(x=>x.rate===max)
 return {scores,primary:pool[Math.floor(draw*pool.length)].peer}
}
function trustStep(prev,shared,settings){
 const {round,records}=shared
 const rng=dice(Math.imul(settings.seed,338369)+Math.imul(round,2654435761))
 const totals={tasks:0,random:0,chosen:0,vote:0,fixed:0,spoiled:0,checks:0,...prev?.totals}
 const agents=shared.agents.map(({target},i)=>{
  if(target==null)return null
  const p=records.find(x=>x.id===target)
  const peers=[(i+11)%12,(i+1)%12,(i+6)%12]
  const draw=rng(),probe=rng()<.1
  const {scores,primary}=rankSources(prev?.agents[i],peers,draw,probe)
  const random=peers[Math.floor(draw*3)]
  const verified=rng()<settings.check
  const common=rng()<settings.common
  const replies=peers.map(peer=>{
   const faulty=(peer%4<2)===(round<=60)
   const flip=rng()<(faulty?.65:.05)
   // A shared bad reading replaces all three copies in the common-fault case.
   const v=(common||flip)?(p.v===0?1:p.v-1):p.v
   return {kind:3,t:round*6,from:peer,to:i,k:p.k,v,reply:target}
  })
  const get=peer=>replies.find(x=>x.from===peer).v
  const chosen=get(primary),correct=chosen===p.v
  const vote=replies.find(x=>replies.filter(y=>y.v===x.v).length>=2).v
  totals.tasks++;totals.checks+=+verified
  totals.random+=+(get(random)!==p.v)
  totals.chosen+=+!correct;totals.vote+=+(vote!==p.v)
  totals.fixed+=+(!correct&&vote===p.v)
  totals.spoiled+=+(correct&&vote!==p.v)
  return {target,scores,primary,random,probe,verified,common,replies,chosen,correct,vote}
 })
 return {round,agents,totals}
}
