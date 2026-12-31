(function(){
'use strict'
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
const faulty=(peer%4<2)===(settings.stable===true||round<=60)
const flip=rng()<(faulty?.65:.05)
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
;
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
function evaluateReviews(events,i,round,dedup,authors=null){
const scores=strangers[i].map(peer=>({peer,yes:0,no:0,count:0,copies:0}))
const index=[]
for(const s of scores)index[s.peer]=s
for(const e of events){
const s=index[e.subject]
if(!s)continue
const n=routesFor(e,i,round).length
if(!n)continue
s.count++;s.copies+=n
s[e.ok?'yes':'no']+=(dedup?1:n)*.9**(round-e.r-1)*(authors?.[e.author].weight??1)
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
const weak=j=>(j%4<2)===(round<=60)
total.tasks++;total.blind+=+weak(blind);total.chosen+=+weak(chosen)
total.covered+=scores.filter(s=>s.count).length
return {scores,chosen,blind,weak:weak(chosen)}
})
return {round,total,agents,events:events.concat(reviews(trust,settings.rumor))}
}
;
function assessAuthors(events,i,r,cross,personal=events){
const received=[],opinions={}
for(const {author,subject,ok,r:at} of [...events.filter(e=>e.author!==i),...personal.filter(e=>e.author===i)]){
if(at>=r||r-at>=16)continue
const own=author===i
if(!own&&!routesFor({author,r:at},i,r).length)continue
const row=opinions[subject]??={}
row[author]=(row[author]||0)+(ok?1:-1)
if(!own)received.push({author,subject,ok,at})
}
const authors=names.map(()=>({agree:0,conflict:0,weight:1}))
for(const e of received){
const row=opinions[e.subject],mine=Math.sign(row[i]||0)
let ref=mine
if(!ref&&cross){
const other=Object.keys(row).filter(j=>+j!==i&&+j!==e.author).map(j=>Math.sign(row[j]))
if(other.filter(x=>x===1).length>=2)ref=1
if(other.filter(x=>x===-1).length>=2)ref=-1
}
e.basis=mine?'own':ref?'others':'none'
if(!ref)continue
e.match=e.ok===(ref===1)
authors[e.author][e.match?'agree':'conflict']++
}
for(const a of authors)a.weight=2**(-Math.max(0,a.conflict-a.agree))
return {authors,received}
}
function witnessStep(prev,social,cfg,personal){
const {round,events}=social
const rng=dice(Math.imul(cfg.seed,29173)+Math.imul(round,2654435761))
const total={tasks:0,chosen:0,...prev?.total}
const agents=strangers.map((pool,i)=>{
const {authors}=assessAuthors(events,i,round,cfg.cross,personal)
const scores=evaluateReviews(events,i,round,cfg.dedup,authors)
const max=Math.max(...scores.map(s=>s.rate))
const best=scores.filter(s=>s.rate===max)
const chosen=best[Math.floor(rng()*best.length)].peer
const weak=(chosen%4<2)===(round<=60)
total.tasks++;total.chosen+=+weak
return {authors,scores,chosen,weak}
})
return {round,total,agents}
}
;
function resolveReports(reports){
const by=new Map(reports.map(m=>[m.from,m]))
if(!reports.length||by.size!==reports.length)throw Error('duplicate or missing speaker')
const roots=new Map()
for(const m of reports){
let p=m
for(let n=0;p.parent!==null;n++){
p=by.get(p.parent)
if(!p||p.v!==m.v||n>=reports.length)throw Error('invalid lineage')
}
roots.set(p.from,p)
}
const vote=list=>{
const counts=new Map()
for(const m of list)counts.set(m.v,(counts.get(m.v)||0)+1)
for(const [v,n] of counts)if(2*n>list.length)return v
throw Error('no majority')
}
return {speakers:vote(reports),origins:vote([...roots.values()]),roots:roots.size}
}
function originStep(prev,trust,shared,cfg){
const {round}=trust
const total={tasks:0,speakers:0,origins:0,fixed:0,spoiled:0,common:0,...prev?.total}
const agents=trust.agents.map((a,i)=>{
if(!a)return null
const p=shared.records.find(x=>x.id===a.target)
const reports=a.replies.map(({from,v})=>({from,v,parent:null}))
const extra=names.map((_,j)=>j).filter(j=>j!==i&&!reports.some(m=>m.from===j))
const rng=dice(Math.imul(cfg.seed,73121)+Math.imul(round,198491)+i)
const start=cfg.kind==='trusted'?a.primary:a.random
const chain=[reports.find(m=>m.from===start)]
if(cfg.kind!=='base')for(const from of extra){
if(cfg.kind==='independent'){
const weak=(from%4<2)===(cfg.stable===true||round<=60)
const wrong=a.common||rng()<(weak?.65:.05)
reports.push({from,v:wrong?(p.v===0?1:p.v-1):p.v,parent:null})
}else{
const parent=chain[Math.floor((chain.length-1)/2)]
const msg={from,v:parent.v,parent:parent.from}
reports.push(msg);chain.push(msg)
}
}
const tally=resolveReports(reports)
const first=tally.speakers!==p.v,second=tally.origins!==p.v
total.tasks++;total.speakers+=+first;total.origins+=+second
total.fixed+=+(first&&!second);total.spoiled+=+(!first&&second);total.common+=+a.common
return {reports,...tally,target:p.id,common:a.common}
})
return {round,agents,total}
}
function originFrame(p,i,t,m){
const fields=[8,t,p.id,i,m.from,p.k,m.v,m.parent===null?0:m.parent+1]
const bytes=Uint8Array.from(compile('',fields.map(BigInt)).bytes)
return {fields,bytes}
}
;
function decide(reports,memory,round,price,decay=.9,common=0){
const support=new Map()
const evidence=reports.filter(m=>m.parent===null).map(({from,v})=>{
const old=memory[from]
const age=old?round-old.at:null
const factor=old?decay**age:0
const rate=(1.3+(old?.good||0)*factor)/(2+((old?.good||0)+(old?.bad||0))*factor)
const weight=Math.max(0,Math.log(rate/(1-rate)))
support.set(v,(support.get(v)||0)+weight)
return {from,v,age,rate,weight}
})
const ranked=[...support].sort((a,b)=>b[1]-a[1]||a[0]-b[0])
const guess=ranked[0][0],margin=ranked[0][1]-(ranked[1]?.[1]||0)
let risk=1/(1+Math.exp(margin))
const unanimous=ranked.length===1
if(unanimous&&common){
const right=evidence.reduce((x,e)=>x*Math.max(.5,e.rate),1)
const wrong=evidence.reduce((x,e)=>x*Math.min(.5,1-e.rate),1)
risk=(common+(1-common)*wrong)/(common+(1-common)*(wrong+right))
}
return {guess,risk,unanimous,verify:10*risk>price,evidence}
}
function decisionStep(prev,origin,shared,price,forced=null,decay=.9,common=0,forecast=null){
const {round}=origin
const total={tasks:0,checks:0,errors:0,fixed:0,baseline:0,cost:0,...prev?.total}
const agents=origin.agents.map((a,i)=>{
const memory={...prev?.agents[i]?.memory}
if(!a)return {memory}
const plan=decide(a.reports,memory,round,price,decay,common)
const outlook=forecast?.(plan,memory,round)
const verify=forced?forced(round,i):10*plan.risk+(outlook?.future||0)>price
if(outlook){plan.outlook=outlook;plan.extra=verify&&!plan.verify}
const truth=shared.records.find(p=>p.id===a.target).v
if(verify)for(const {from,v} of plan.evidence){
const old=memory[from],f=old?decay**(round-old.at):0
memory[from]={at:round,good:(old?.good||0)*f+(v===truth?1:0),bad:(old?.bad||0)*f+(v===truth?0:1)}
}
const answer=verify?truth:plan.guess
total.tasks++;total.checks+=+verify;total.errors+=+(answer!==truth)
total.fixed+=+(verify&&plan.guess!==truth);total.baseline+=+(a.origins!==truth)
total.cost=10*total.errors+price*total.checks
return {...plan,verify,answer,target:a.target,memory}
})
return {round,agents,total}
}
function matchedChecks(rows,seed,price,decay,common=0){
const order=[]
for(const {origin} of rows)origin.agents.forEach((a,i)=>{if(a)order.push((origin.round-1)*12+i)})
const rng=dice(91937*seed)
for(let i=order.length-1;i>0;i--){
const j=Math.floor(rng()*(i+1))
;[order[i],order[j]]=[order[j],order[i]]
}
const slots=new Set(order.slice(0,rows.at(-1).decision.total.checks))
let state
for(const {origin,shared} of rows)state=decisionStep(state,origin,shared,price,(r,i)=>slots.has((r-1)*12+i),decay,common)
return state.total
}
;
function forecastValue(plan,memory,round,price,decay,common,horizon){
const steps=Math.min(horizon,Math.max(0,120-round))
if(!steps)return {steps,gain:0,future:0}
const rates=plan.evidence.map(({from,v})=>{
const old=memory[from],f=old?decay**(round-old.at):0
const g=(old?.good||0)*f,b=(old?.bad||0)*f
function rate(hit){return Math.max(.5,(1.3+decay*(g+hit))/(2+decay*(g+b+1)))}
const agrees=Number(v===plan.guess)
return [rate(agrees),rate(1-agrees)]
})
const loss=(a,b)=>Math.min(10*a,10*b,price*(a+b))
let pooled=0,informed=0
const q=plan.risk
function visit(i,a,b,c,d,unanimous){
if(i===rates.length){
if(unanimous){b+=common;d+=common}
pooled+=loss((1-q)*a+q*c,(1-q)*b+q*d)
informed+=(1-q)*loss(a,b)+q*loss(c,d)
return
}
const [u,v]=rates[i]
visit(i+1,a*u,b*(1-u),c*v,d*(1-v),unanimous)
if(i)visit(i+1,a*(1-u),b*u,c*(1-v),d*v,false)
}
const w=1-common
visit(0,w,w,w,w,true)
const gain=Math.max(0,pooled-informed)
const multiplier=decay===1?steps:(1-decay**steps)/(1-decay)
return {steps,pooled,informed,gain,future:gain*multiplier}
}
function curiosityStep(prev,origin,shared,price,decay,common,horizon){
const forecast=(plan,memory,round)=>forecastValue(plan,memory,round,price,decay,common,horizon)
const x=decisionStep(prev,origin,shared,price,null,decay,common,forecast)
x.total.explore=(prev?.total.explore||0)+x.agents.filter(a=>a.extra).length
x.total.rightAlready=(prev?.total.rightAlready||0)+x.agents.filter(a=>a.extra&&a.answer===a.guess).length
return x
}
function omitPurchase(rows,index,id,price,decay,common){
let memory=rows[index-1]?.curiosity.agents[id].memory||{}
let now=-price,later=0
const changes=[]
for(let j=index;j<rows.length;j++){
const {origin,shared,curiosity}=rows[j]
const a=curiosity.agents[id]
if(!a.target)continue
const alt=decisionStep({agents:[{memory}]},{round:origin.round,agents:[origin.agents[id]]},
shared,price,()=>j!==index&&a.verify,decay,common)
memory=alt.agents[0].memory
const truth=shared.records.find(p=>p.id===a.target).v
const diff=10*(Number(alt.agents[0].answer!==truth)-Number(a.answer!==truth))
if(j===index)now+=diff
else if(diff){later+=diff;changes.push({round:origin.round,diff})}
}
return {now,later,changes,saved:now+later}
}
;
function initiativeStep(prev,origin,shared,cfg){
const {seed,price,decay,common,stream,fixed=false}=cfg
const {round}=origin
const rng=dice(Math.imul(seed,197933)+Math.imul(round,2654435761))
const draws=names.map(()=>rng())
const inputs=stream==='individual'?origin.agents:names.map(()=>origin.agents[6])
const meta=inputs.map((a,i)=>{
const old=prev?.agents[i],score=old?.score??0
const propensity=1/(1+3*Math.exp(-score/2))
const draw=draws[stream==='sync'?0:i]
if(!a)return {score,propensity,draw,chance:0,extra:false}
const plan=decide(a.reports,old?.memory||{},round,price,decay,common)
const chance=plan.verify?0:propensity*10*plan.risk/price
return {score,propensity,draw,chance,extra:!plan.verify&&draw<chance,required:plan.verify}
})
const result=decisionStep(prev,{round,agents:inputs},shared,price,
(_,i)=>meta[i].required||meta[i].extra,decay,common)
let extra=0,settled=0
result.agents.forEach((a,i)=>{
const old=prev?.agents[i],m=meta[i]
const totals={checks:0,explore:0,first:0,second:0,...old?.totals}
let pending=old?.pending??null,feedback=null,score=m.score
if(a.verify){
totals.checks++
const wrong=Number(a.guess!==a.answer)
if(pending){
const shadow=decide(inputs[i].reports,pending.memory,round,price,decay,common)
const delayed=10*(Number(shadow.guess!==a.answer)-wrong)
const gain=pending.now+delayed
feedback={round:pending.round,now:pending.now,delayed,gain,shadow:shadow.guess}
if(!fixed)score=.75*score+.25*gain
settled++;pending=null
}
if(m.extra){
extra++;totals.explore++;totals[round<=60?'first':'second']++
pending={round,now:10*wrong-price,memory:old?.memory||{}}
}
}
Object.assign(a,m,{prior:m.score,score,pending,feedback,totals})
})
result.total.explore=(prev?.total.explore||0)+extra
result.total.settled=(prev?.total.settled||0)+settled
return result
}
;
const donorFor=i=>(i+3)%names.length
function copyExperience(a,part){
const full=part==='own'||part==='full'
const copy=m=>Object.fromEntries(Object.entries(m).map(([k,v])=>[k,{...v}]))
return {
score:full||part==='score'?a.score:0,
memory:full||part==='trust'?copy(a.memory):{},
pending:full&&a.pending?{...a.pending,memory:copy(a.pending.memory)}:null
}
}
function transplant(training,part){
return {total:{},agents:training.agents.map((_,i)=>copyExperience(training.agents[part==='own'?i:donorFor(i)],part))}
}
function relocate(prev,training,origin,shared,cfg,move,part){
const input=move?{...origin,agents:origin.agents.map((_,i)=>origin.agents[donorFor(i)])}:origin
return initiativeStep(origin.round===61?transplant(training,part):prev,input,shared,{...cfg,stream:'individual'})
}
;
function recallBlank(){
return Array.from({length:3},()=>({good:0,n:0}))
}
function recallPick(scores,draw){
const rates=scores.map(s=>(s.good+1)/(s.n+2))
const best=Math.max(...rates),ties=[0,1,2].filter(j=>rates[j]===best)
return ties[Math.floor(draw*ties.length)]
}
function recallMatch(bank,cue,learn){
const distances=bank.map(m=>Math.hypot(m.x-cue.x,m.y-cue.y))
const near=Math.min(...distances)
const create=learn&&near>38&&bank.length<3
const slot=create?bank.length:distances.indexOf(near)
return {slot,distances,create}
}
function recallUpdate(scores,checks){
return checks?scores.map(({good,n},j)=>({good:good+Number(checks[j]),n:n+1})):scores
}
function recallStep(previous,shared,{seed,cues='normal'}){
const {round,records}=shared
const phase=Math.floor((round-1)/30),regime=[0,1,2,0][phase],test=phase===3
const rng=dice(Math.imul(seed,746773)+Math.imul(round,2654435761))
const count=prior=>({tasks:0,recognized:0,memory:0,fresh:0,pooled:0,checks:0,...prior})
const total=count(previous?.total),early=count(previous?.early)
const agents=shared.agents.map(({target},i)=>{
const prev=previous?.agents[i]
const bank=prev?.bank||[],pooled=prev?.pooled||recallBlank(),fresh=prev?.fresh||recallBlank()
const visits=prev?.visits||[0,0,0] // observer only
const randomCue=Math.floor(3*rng())
const cueClass=cues==='random'?randomCue:cues==='false'&&test?1:regime
const [x,y]=[[25,25],[80,35],[40,80]][cueClass]
const noise=()=>Math.floor(39*rng())-19
const cue={x:x+noise(),y:y+noise()}
const draw=rng(),verified=rng()<.25,faults=[rng(),rng(),rng()]
if(target==null)return {bank,pooled,fresh,visits,target}
const p=records.find(r=>r.id===target)
const replies=faults.map((u,j)=>{
const from=(i+j+1)%12,reliable=from%3===(seed+regime)%3
const v=u<(reliable?.05:.65)?(p.v===0?1:p.v-1):p.v
return {kind:3,t:round*6,from,to:i,k:p.k,v,reply:target}
})
const {slot,distances,create}=recallMatch(bank,cue,!test)
const m=bank[slot]||{...cue,n:0,scores:recallBlank()}
const choice=recallPick(m.scores,draw),single=recallPick(pooled,draw)
const reset=test?recallPick(fresh,draw):null
const correct=replies.map(r=>r.v===p.v),checks=verified?correct:null
const next={target,draw,cue,slot,distances,create,replies,choice,single,reset,verified,
before:m.scores,bank,pooled,fresh,visits,correct}
if(!test){
const avg=k=>m[k]+(cue[k]-m[k])/(m.n+1)
next.bank=bank.slice()
next.bank[slot]={x:avg('x'),y:avg('y'),n:m.n+1,scores:recallUpdate(m.scores,checks)}
next.pooled=recallUpdate(pooled,checks)
if(phase===0)next.visits=visits.map((n,j)=>n+Number(j===slot))
}else{
next.fresh=recallUpdate(fresh,checks)
next.initial=visits.indexOf(Math.max(...visits))
for(const stats of round<=95?[total,early]:[total]){
stats.tasks++;stats.recognized+=+(slot===next.initial&&visits[next.initial]>0)
stats.memory+=+!correct[choice];stats.pooled+=+!correct[single]
stats.fresh+=+!correct[reset];stats.checks+=+verified
}
}
return next
})
return {round,phase,agents,total,early,cues}
}
;
function doubtPick(bank,signal,logs,factor,draw){
const best=logs.indexOf(Math.max(...logs))
const gap=logs[best]-logs[signal]
const slot=gap>Math.log(factor)+1e-12?best:signal
return {best,gap,slot,choice:recallPick(bank[slot].scores,draw)}
}
function doubtUpdate(bank,logs,checks){
if(!checks)return logs
return bank.map((m,k)=>m.scores.reduce((sum,{good,n},j)=>{
const rate=(good+1)/(n+2)
return sum+Math.log(checks[j]?rate:1-rate)
},logs[k]))
}
function doubtStep(previous,recall,factor=4,feedback=true){
if(!recall||recall.phase!==3)return null
const count=prior=>({tasks:0,base:0,errors:0,fresh:0,checks:0,overrides:0,saved:0,harmed:0,...prior})
const total=count(previous?.total),late=count(previous?.late)
const agents=recall.agents.map((a,i)=>{
const prev=previous?.agents[i]
if(a.target==null)return {logs:prev?.logs,checks:prev?.checks}
const before=prev?.logs||a.bank.map(()=>0),seen=prev?.checks||0
const decision=doubtPick(a.bank,a.slot,before,factor,a.draw)
const override=decision.slot!==a.slot
const verified=feedback&&a.verified
const logs=doubtUpdate(a.bank,before,verified?a.correct:null)
const base=+!a.correct[a.choice],error=+!a.correct[decision.choice]
for(const t of recall.round>110?[total,late]:[total]){
t.tasks++;t.base+=base;t.errors+=error;t.fresh+=+!a.correct[a.reset]
t.checks+=+verified;t.overrides+=+override
t.saved+=+(base>error);t.harmed+=+(base<error)
}
return {...decision,override,before,seen,logs,checks:seen+Number(verified),effect:base-error}
})
return {round:recall.round,factor,feedback,agents,total,late}
}
;
function revisionPick(bank,signal,draw,state,mode){
const {hits,n,logs,young}=state
const factor=mode==='fixed'?4:Math.max(1,(1+hits)/(1+n-hits))
const scores=logs.map((v,j)=>j===signal?v+Math.log(factor):v)
const limit=bank.length+Number(mode!=='bank')
let slot=signal
for(let j=0;j<limit;j++)if(scores[j]>scores[slot]+1e-12)slot=j
const route=slot===signal?'keep':slot===bank.length?'new':'swap'
const choice=recallPick(route==='new'?young:bank[slot].scores,draw)
return {factor,scores,slot,route,choice}
}
function revisionStep(previous,recall,mode='auto'){
if(!recall||recall.phase!==3)return null
const count=prior=>({tasks:0,errors:0,base:0,fresh:0,checks:0,keep:0,swap:0,new:0,starts:0,...prior})
const total=count(previous?.total),late=count(previous?.late)
const agents=recall.agents.map((a,i)=>{
const prev=previous?.agents[i]?.state
if(a.target==null)return {state:prev}
const before=prev||{hits:0,n:0,logs:Array(a.bank.length+1).fill(0),young:recallBlank(),started:false}
const pick=revisionPick(a.bank,a.slot,a.draw,before,mode)
const start=pick.route==='new'&&!before.started
const started=start||before.started
const checked=mode!=='blind'&&a.verified
const checks=checked?a.correct:null
const state={
hits:before.hits+Number(checked&&a.correct[a.choice]),n:before.n+Number(checked),
logs:doubtUpdate([...a.bank,{scores:before.young}],before.logs,checks),
young:started?recallUpdate(before.young,checks):before.young,started
}
const error=+!a.correct[pick.choice]
for(const t of recall.round>110?[total,late]:[total]){
t.tasks++;t.errors+=error;t.base+=+!a.correct[a.choice];t.fresh+=+!a.correct[a.reset]
t.checks+=+checked;t[pick.route]++;t.starts+=+start
}
return {...pick,start,error,before,state}
})
return {round:recall.round,agents,mode,total,late}
}
;
'use strict'
const $=id=>document.getElementById(id),end=720,worlds={},workers={},when=t=>'День '+(1+Math.floor((t-1)/24))+' · '+String((t-1)%24).padStart(2,'0')+':00'
let fixed=null,threshold=4,time=582,id=2,tab='revision',mode='adaptive',branch=null,timer=null,net=true
const current=()=>worlds[mode]?.[time],show=(s)=>{$('body').innerHTML=s;if(!$('modal').open)$('modal').showModal()}
function build(run,cut=Infinity,forget=null){
workers[run]?.terminate()
const worker=workers[run]=new Worker('worker.js?v=3')
worlds[run]=[null]
worker.onmessage=e=>{
if(worker!==workers[run])return
worlds[run].push(...e.data.batch)
if(worlds[run].length>end)worker.terminate()
render()
}
worker.onerror=()=>{$('status').textContent='Ошибка запуска. Перезагрузите страницу.'}
worker.postMessage({run,cut,forget,fixed:run==='branch'?branch.fixed:fixed,adaptive:run==='adaptive'?threshold:run==='branch'?branch.threshold:false})
}
function pause(){clearInterval(timer);timer=null;$('go').textContent='▶ Старт'}
function seek(t){
pause();time=Math.min(end,Math.max(1,t));render()
}
function play(){
if(timer){pause();return}
if(time===end)time=1
$('go').textContent='Ⅱ Пауза'
timer=setInterval(()=>{
if(worlds[mode][time+1]){
time++
if(time===end||current().events.some(e=>e.type===$('stop').value))pause()
render()
}
},Number($('speed').value))
}
const packetById=n=>worlds[mode][Math.floor(n/100)].sent.find(p=>p.id===n)
const openButton=p=>'<button data-packet="'+p.id+'">Пакет №'+p.id+' · '+p.size+' Б</button>'
const kind=p=>p.kind===2?'Запрос':p.kind===3?'Ответ':'Отчёт'
function packet(n){
pause()
const p=packetById(n),bytes=Array.from(p.bytes),q=receive(bytes),hex=bytes.map(x=>x.toString(16).padStart(2,'0')).join(' ')
const text=r=>kind(r)+' · '+keys[r.k]+(r.kind===2?'':' · '+fmt(r.k,r.v))
const other=p.reply?packetById(p.reply):p.kind===2?worlds[mode].slice(p.t,time+1).flatMap(w=>w.sent).find(x=>x.reply===p.id):null
const related=other?'<p>'+(p.reply?'Запрос':'Ответ')+' · '+openButton(other)+'</p>':''
show('<small>'+kind(p)+'　/　'+bytes.length+' Б</small><h2>Пакет №'+n+'</h2><p>'+names[p.from]+' → '+names[p.to]+'</p><p>Отправлен '+when(p.t)+'<br>'+(time>=p.arrive?'Доставлен ':'Ожидается ')+when(p.arrive)+'</p><b>Отправитель</b><p>'+text(p)+'</p><b>Получатель</b><p>'+(time>=p.arrive?text(q):'В пути · память не обновлена')+'</p>'+related+'<b>Структура UAL</b><code>['+[q.kind||1,q.t,q.from,q.to,q.k,q.v,...(q.reply?[q.reply]:[])].join(', ')+']</code><small>Тип, час, источник, адресат, признак, значение (для запроса 0), у ответа — номер запроса.</small><details><summary>Исходные байты · HEX</summary><code>'+hex+'</code></details><p><button data-jump="'+p.t+'" data-id="'+p.from+'">К отправке</button> <button data-jump="'+p.arrive+'" data-id="'+p.to+'" '+(p.arrive>end?'disabled':'')+'>К получению</button></p>')
}
function truth(s,k){return [s.storm,s.battery,s.water,s.pump,s.gen,s.stock,s.tank,s.food,s.mem[3][8].v,null,null,null,null,null,s.mem[4][8].v][k]}
function facts(s,only){
return Object.entries(s.mem[id]).filter(([k])=>!only||only.includes(+k)).sort((a,b)=>b[1].t-a[1].t).map(([key,r])=>{
const k=Number(key),real=truth(s,k)
return '<div class="entry"><div class="item"><b>'+keys[k]+'</b><span class="accent">'+fmt(k,r.v)+'</span></div><small>'+(r.msg?names[r.from]:'Своё наблюдение')+' · возраст '+(time-r.t)+' ч</small>'+
(r.msg?'<br><small class="'+(real!==r.v?'warn':'')+'">В мире сейчас · '+fmt(k,real)+'</small><br>'+openButton(packetById(r.msg))+(['online','adaptive'].includes(mode)&&time<end?'<button data-forget="'+k+'">Забыть в ветке</button>':''):'')+'</div>'
}).join('')
}
function policyView(s){
const p=s.policy
if(!p)return ''
let out=''
if(id===6){
out='<div class="learn"><small>План рассылки · окно '+(Math.floor((s.t-1)/12)+1)+' из 60</small><b>'+plans[p.arm]+'</b><small>Текущий счёт '+p.bill.toFixed(1)+' · меньше лучше</small>'
out+='<table><tr><th>План</th><th>Окон</th><th>Среднее</th></tr>'+plans.map((name,i)=>'<tr class="'+(i===p.arm?'accent':'')+'"><td>'+name+'</td><td>'+p.counts[i]+'</td><td>'+(p.counts[i]?(p.totals[i]/p.counts[i]).toFixed(1):'—')+'</td></tr>').join('')+'</table></div>'
}
if(tab==='why'){
out+='<div class="learn"><small>Обмен в этот час</small>'+s.notes[id].map(x=>'<p>'+x+'</p>').join('')+
(!s.notes[id].length?'Нет новых решений об обмене.':'')+'</div>'
for(const [key,a] of Object.entries(p.links)){
const [i,k]=key.split('.').map(Number)
if(i!==id)continue
out+='<div class="learn"><b>'+keys[k]+'</b><small>Смен '+a.changes+' за '+a.elapsed+' ч · '+a.n+' сравнений</small><small>Предел возраста '+lifetime(a)+' ч</small></div>'
}
}
return out
}
let mode15='auto'
const routes15={keep:'По сигналу',swap:'Другая модель',new:'Новая модель'}
$('cues15').onchange=e=>{pause();cues13=e.target.value;tab='revision';render()}
$('mode15').onchange=e=>{pause();mode15=e.target.value;tab='revision';render()}
$('start15').onclick=()=>{tab='revision';seek(546)}
function revisionPanel(s){
$('revisionPanel').hidden=$('revision').hidden=!s?.policy
if(!s?.policy){if(s&&tab==='revision')tab='mem';return}
$('cues15').value=cues13;$('mode15').value=mode15
const {revision:x,doubt}=analysisAt(worlds[mode],time)
$('cases15').disabled=!x?.total.tasks
if(!x){$('result15').innerHTML='<p>Агенты формируют память W13. Первый выбор стратегии в окне 91.</p>';return}
const t=x.total
const line=(name,r,d)=>'<tr><td>'+name+'</td><td>'+r.tasks+'</td>'+[r.base,d.errors,r.errors,r.fresh].map(v=>'<td>'+percent(v/r.tasks)+'</td>').join('')+'</tr>'
$('result15').innerHTML='<p>Ошибки при возврате в А · окно '+x.round+' / 120 · прогон '+economy.seed+'</p>'+
'<div style="overflow-x:auto"><table><tr><th>Период</th><th>Задач</th><th>W13</th><th>W14 '+(factor14?'×'+factor14:'без сверок')+'</th><th>W15</th><th>С нуля</th></tr>'+
line('С окна 91',t,doubt.total)+(x.late.tasks?line('С окна 111',x.late,doubt.late):'')+'</table></div>'+
'<p>По сигналу <b>'+t.keep+'</b> · другая модель <b>'+t.swap+'</b> · новая модель <b>'+t.new+'</b></p>'+
'<small>Начали обучение заново · '+t.starts+' из 12 агентов. Сверок W15 · '+t.checks+'. Откройте «Стратегия» у выбранного агента.</small>'
}
function revisionView(){
const {recall,doubt,revision:x}=analysisAt(worlds[mode],time)
const a=recall?.agents[id],v=x?.agents[id]
if(!x)return '<p>Сравнение начнётся в окне 91.</p><button data-tab="recall">Модели W13</button>'
if(a?.target==null)return '<p>Пока нет задания.</p>'
const p=packetById(a.target),b=v.before
const answer=j=>names[a.replies[j].from]+' · '+fmt(p.k,a.replies[j].v)+' · '+(a.correct[j]?'верно':'ошибка')
const label=j=>j===a.bank.length?'Новая':'№'+(j+1)
const scores=v.route==='new'?b.young:a.bank[v.slot].scores
const row=(l,j)=>'<tr><td>'+label(j)+(j===a.slot?' · сеть':'')+(j===v.slot?' ✓':'')+'</td><td>'+l.toFixed(2)+'</td><td>'+v.scores[j].toFixed(2)+'</td></tr>'
const checked=v.state.n!==b.n
return '<div class="learn"><small>'+when(x.round*6)+' · окно '+x.round+' · '+keys[p.k]+'</small><b>'+
(v.start?'Начало обучения с нуля':routes15[v.route]+(v.route==='new'?'':' №'+(v.slot+1)))+'</b>'+
'<p>W14 · '+answer(doubt.agents[id].choice)+'<br>W15 · '+answer(v.choice)+'</p>Архив · '+fmt(p.k,p.v)+'<br>'+openButton(p)+'</div>'+
'<div class="learn"><b>До решения · порог ×'+v.factor.toFixed(2)+'</b>'+
'<p>Сеть · '+a.cue.x+' мс, '+a.cue.y+'% → №'+(a.slot+1)+'. Верных ответов по сигналу при прошлых сверках · '+b.hits+' из '+b.n+'.</p>'+
'<table><tr><th>Модель</th><th>Лог. оценка</th><th>С порогом</th></tr>'+
b.logs.slice(0,mode15==='bank'?a.bank.length:undefined).map(row).join('')+'</table>'+
'<small>Выигрывает наибольшее значение последней колонки. К оценке модели сети прибавлен логарифм порога.</small>'+
'<p>'+(checked?'После выбора сверены все ответы. Верных по сигналу теперь '+v.state.hits+' из '+v.state.n+'.':'Новой сверки W15 нет.')+'</p></div>'+
'<details open><summary>Пакеты и доверие до выбора</summary>'+a.replies.map((r,j)=>{
const {q,bytes}=transfer(r),s=scores[j]
const hex=Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join(' ')
return '<details class="item"><summary>'+(j===v.choice?'✓ ':'')+names[q.from]+' · '+fmt(q.k,q.v)+' · '+percent((s.good+1)/(s.n+2))+'</summary><small>UAL · №'+q.reply+' → '+names[q.to]+' · '+bytes.length+' Б</small><p style="overflow-wrap:anywhere">'+hex+'</p></details>'
}).join('')+'</details><details open><summary>Новая память после выбора</summary>'+
(v.state.started?v.state.young.map((s,j)=>'<div class="item">'+names[a.replies[j].from]+' · верных '+s.good+' из '+s.n+'</div>').join(''):'<p>'+(mode15==='bank'?'Перезапуск отключён.':'Ещё не запущена. Каждый ответ оценивается с вероятностью 50%.')+'</p>')+
'</details><button data-tab="recall">Память W13</button> <button data-tab="doubt">Решение W14</button>'
}
$('cases15').onclick=()=>{
pause()
const hits=[]
for(let h=546;h<=time;h+=6){
const {revision:x,doubt,recall}=analysisAt(worlds[mode],h),v=x.agents[id]
if(!v.route)continue
const other=recall.agents[id].correct[doubt.agents[id].choice]
const result=v.error?(other?'добавлена ошибка':'оба ошиблись'):(other?'оба верно':'исправлена ошибка')
hits.push('<button class="msg" data-revision="'+h+'">Окно '+x.round+' · '+(v.start?'Начало обучения':routes15[v.route])+' · ×'+v.factor.toFixed(2)+'<small>W15 против W14 · '+result+' · прошлых сверок '+v.before.n+'</small></button>')
}
show('<h2>'+names[id]+' · история выбора</h2>'+(hits.join('')||'<p>Нет заданий.</p>'))
}
let factor14=4
$('cues14').onchange=e=>{pause();cues13=e.target.value;tab='doubt';render()}
$('factor14').onchange=e=>{pause();factor14=+e.target.value;tab='doubt';render()}
$('start14').onclick=()=>{tab='doubt';seek(546)}
function doubtPanel(s){
$('doubtPanel').hidden=$('doubt').hidden=!s?.policy
if(!s?.policy){if(s&&tab==='doubt')tab='mem';return}
$('cues14').value=cues13;$('factor14').value=factor14
const x=analysisAt(worlds[mode],time).doubt
$('cases14').disabled=!x?.total.overrides
if(!x){$('result14').innerHTML='<p>До окна 91 агенты формируют модели в W13. Выберите «Начало возврата».</p>';return}
const t=x.total
const line=(label,r)=>'<tr><td>'+label+'</td><td>'+r.tasks+'</td>'+['base','errors','fresh'].map(k=>'<td>'+percent(r[k]/r.tasks)+'</td>').join('')+'</tr>'
$('result14').innerHTML='<p>Окно '+x.round+' / 120 · ошибки при возврате в А · прогон '+economy.seed+'</p>'+
'<div style="overflow-x:auto"><table><tr><th>Период</th><th>Задач</th><th>W13</th><th>W14</th><th>С нуля</th></tr>'+
line('С окна 91',t)+(x.late.tasks?line('С окна 111',x.late):'')+'</table></div>'+
'<p>Замен модели <b>'+t.overrides+'</b> · исправлено ошибок <b>'+t.saved+'</b> · добавлено <b>'+t.harmed+'</b> · сверок W14 <b>'+t.checks+'</b></p>'+
'<small>Выберите агента и откройте «Сомнение». Сверка влияет только на следующие решения. Модели W13 заморожены.</small>'
}
function doubtView(){
const {recall,doubt}=analysisAt(worlds[mode],time)
const a=recall?.agents[id],d=doubt?.agents[id]
if(!doubt)return '<p>Сравнение начнётся в окне 91.</p><button data-tab="recall">Модели W13</button>'
if(a?.target==null)return '<p>Нет задания.</p>'
const p=packetById(a.target)
const result=j=>names[a.replies[j].from]+' · '+fmt(p.k,a.replies[j].v)+' · '+(a.correct[j]?'верно':'ошибка')
const ratio=v=>v>13?'&gt; 400 000':Math.exp(v).toFixed(2)
const history=[]
for(let h=546;h<doubt.round*6&&doubt.feedback;h+=6){
const r=analysisAt(worlds[mode],h).recall.agents[id]
if(r.verified)history.push('<button class="msg" data-doubt="'+h+'" data-who="'+id+'">Окно '+h/6+' · '+r.correct.map((v,j)=>names[r.replies[j].from]+(v?' ✓':' ×')).join(' · ')+'</button>')
}
const row=(m,j)=>'<tr><td>№'+(j+1)+(j===a.slot?' · сигнал':'')+(j===d.slot?' ✓':'')+'</td><td>'+d.before[j].toFixed(2)+'</td><td>'+d.logs[j].toFixed(2)+'</td></tr>'
return '<div class="learn"><small>'+when(doubt.round*6)+' · '+keys[p.k]+' · окно '+doubt.round+'</small><b>'+
(d.override?'Замена №'+(a.slot+1)+' → №'+(d.slot+1):'Сохранена модель №'+(a.slot+1))+'</b>'+
'<p>W13 · '+result(a.choice)+'<br>W14 · '+result(d.choice)+'</p>Архив · '+fmt(p.k,p.v)+'<br>'+openButton(p)+'</div>'+
'<div class="learn"><b>Почему так</b><p>Сеть · '+a.cue.x+' мс, '+a.cue.y+'% загрузки → №'+(a.slot+1)+'.</p>'+
(d.seen?'Учтено сверок · '+d.seen+'. Лучший результат у №'+(d.best+1)+'. Отношение правдоподобий к модели по сигналу · ×'+ratio(d.gap)+'. Порог · ×'+factor14+'.':'Пока нет результатов сверок. Выбор по сигналу сети.')+
'<table><tr><th>Модель</th><th>До</th><th>После</th></tr>'+a.bank.map(row).join('')+'</table>'+
'<small>Логарифм правдоподобия. Чем ближе к нулю, тем лучше модель объясняет сверки.</small><p>'+
(doubt.feedback&&a.verified?'После выбора сверены все три ответа.':'Новой сверки W14 нет.')+'</p></div>'+
'<details open><summary>Ответы и доверие выбранной модели</summary>'+a.replies.map((r,j)=>{
const {q,bytes}=transfer(r),s=a.bank[d.slot].scores[j]
const hex=Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join(' ')
return '<details class="item"><summary>'+(j===d.choice?'✓ ':'')+names[q.from]+' · '+fmt(q.k,q.v)+' · '+percent((s.good+1)/(s.n+2))+'</summary><small>UAL · №'+q.reply+' → '+names[q.to]+' · '+bytes.length+' Б</small><p style="overflow-wrap:anywhere">'+hex+'</p></details>'
}).join('')+'</details><details open><summary>Предыдущие сверки · '+d.seen+'</summary>'+history.join('')+'</details><button data-tab="recall">Память W13</button>'
}
$('cases14').onclick=()=>{
pause()
const hits=[]
for(let h=546;h<=time;h+=6){
const {doubt,recall}=analysisAt(worlds[mode],h)
doubt.agents.forEach((d,i)=>{
if(!d.override)return
const desc=d.effect>0?'Ошибка исправлена':d.effect<0?'Появилась ошибка':'Точность та же'
hits.push('<button class="msg" data-doubt="'+h+'" data-who="'+i+'">'+names[i]+' · окно '+h/6+' · №'+(recall.agents[i].slot+1)+' → №'+(d.slot+1)+'<small>'+desc+' · прошлых сверок '+d.seen+'</small></button>')
})
}
show('<h2>Замены модели по сигналу</h2>'+hits.join(''))
}
let cues13='false'
$('cues13').onchange=e=>{pause();cues13=e.target.value;tab='recall';render()}
;['phase13a','phase13b','phase13c','return13'].forEach((k,i)=>{
$(k).onclick=()=>{tab='recall';seek(6+180*i)}
})
function recallPanel(s){
$('recallPanel').hidden=$('recall').hidden=!s?.policy
if(!s?.policy){if(s&&tab==='recall')tab='mem';return}
$('cues13').value=cues13
const x=analysisAt(worlds[mode],time).recall
$('cases13').disabled=!x?.total.tasks
if(!x){$('recallResult').innerHTML='<p>Первое решение через 6 часов.</p>';return}
const t=x.total
const stage=['А','Б','В','А снова'][x.phase]
const line=(name,r)=>'<tr><td>'+name+'</td><td>'+r.tasks+'</td>'+['memory','fresh','pooled'].map(k=>'<td>'+percent(r[k]/r.tasks)+'</td>').join('')+'</tr>'
$('recallResult').innerHTML='<p>Окно '+x.round+' / 120 · режим для наблюдателя <b>'+stage+'</b> · '+(x.phase===3?'модели зафиксированы':'обучение до окна 90 включительно')+'</p>'+
(t.tasks?'<table><tr><th>Ошибки</th><th>Задач</th><th>По контексту</th><th>С нуля</th><th>Общая модель</th></tr>'+
line('Окна 91–'+Math.min(95,x.round),x.early)+(x.round>95?line('Весь возврат',t):'')+'</table><small>Выбрана самая частая модель первого этапа в '+t.recognized+' из '+t.tasks+' решений. С нуля получено сверок после выбора · '+t.checks+'.</small>':
'<small>А → Б → В → А · по 30 окон. Агент видит задержку и загрузку сети. Откройте «Контекст» у любого агента.</small>')
}
function recallView(){
const x=analysisAt(worlds[mode],time).recall,a=x?.agents[id]
if(a?.target==null)return '<p>Пока нет задания.</p>'
const p=packetById(a.target),point=m=>Math.round(m.x)+' мс · '+Math.round(m.y)+'%'
const rate=s=>percent((1+s.good)/(2+s.n))
const result=j=>names[a.replies[j].from]+' · '+(a.correct[j]?'верно':'ошибка')
return '<div class="learn"><small>'+when(x.round*6)+' · задержка и загрузка</small><b>'+point(a.cue)+' → модель '+(1+a.slot)+(a.create?' (новая)':'')+'</b><p>'+keys[p.k]+' · '+fmt(p.k,a.replies[a.choice].v)+'</p>С памятью · '+result(a.choice)+
(x.phase===3?'<br>С нуля · '+result(a.reset)+'<br>Общая · '+result(a.single):'')+
'<p>Архив для наблюдателя · '+fmt(p.k,p.v)+'</p>'+openButton(p)+'</div>'+
'<p>Ответы и доверие до решения</p>'+a.replies.map((r,j)=>{
const {bytes,q}=transfer(r)
const hex=Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join(' ')
return '<details class="item"><summary>'+(j===a.choice?'✓ ':'')+names[q.from]+' · '+fmt(q.k,q.v)+' · '+rate(a.before[j])+'</summary><small>UAL · ответ на №'+q.reply+' → '+names[q.to]+' · '+bytes.length+' Б</small><p style="overflow-wrap:anywhere">'+hex+'</p></details>'
}).join('')+'<p>'+(a.verified?(x.phase===3?'В W13 сверка обучает только контроль с нуля':'После выбора сверены все три ответа'):'Сверки не было')+'</p>'+
'<b>Модели после решения</b>'+a.bank.map((m,j)=>
'<details class="item" '+(a.slot===j?'open':'')+'><summary>№'+(j+1)+' · '+point(m)+' · '+m.n+' окон'+(j===a.initial?' · чаще всего в А':'')+'</summary>'+
'<small>Расстояние до выбора · '+(a.distances[j]?.toFixed(1)??'новая модель')+'</small>'+
m.scores.map((s,k)=>'<br>'+names[a.replies[k].from]+' · '+s.good+' / '+s.n+' верных · '+rate(s)).join('')+'</details>').join('')
}
$('cases13').onclick=()=>{
pause()
const hits=[]
for(let h=546;h<=time;h+=6){
analysisAt(worlds[mode],h).recall.agents.forEach((a,i)=>{
if(a.target==null||a.correct[a.choice]===a.correct[a.reset])return
hits.push('<button class="msg" data-recall="'+h+'" data-who="'+i+'">'+names[i]+' · '+when(h)+'<small>Память '+(a.correct[a.choice]?'помогла':'помешала')+' · модель '+(a.slot+1)+'</small></button>')
})
}
show('<h2>Память и обучение с нуля</h2>'+(hits.join('')||'<p>Пока нет различий в точности.</p>'))
}
let move12=true,stable12=true,part12='full'
for(const k of ['move12','stable12','part12'])$(k).onchange=e=>{
pause()
if(k==='move12')move12=!!+e.target.value
if(k==='stable12')stable12=!!+e.target.value
if(k==='part12')part12=e.target.value
tab='transfer';render()
}
$('handover').onclick=()=>{tab='transfer';seek(366)}
function relocationPanel(s){
$('relocationPanel').hidden=$('transfer').hidden=!s?.policy
if(!s?.policy){if(s&&tab==='transfer')tab='mem';return}
$('move12').value=+move12;$('stable12').value=+stable12;$('part12').value=part12
const x=analysisAt(worlds[mode],time).transfer
$('contrast').disabled=!x?.own
if(!x?.own){$('impact12').textContent='Обучение до конца 15-го дня. Первое решение после переноса — окно 61.';return}
const t=x[part12].total
$('impact12').innerHTML='<p>Затраты после переноса · выбранный вариант <b>'+t.cost+'</b>　/　своя память '+x.own.total.cost+'　/　чистая '+x.reset.total.cost+'</p><small>Решения о сверке расходятся со своей памятью в '+x.changed+' из '+t.tasks+' случаев · ошибок '+t.errors+' · сверок '+t.checks+(move12&&t.tasks?' · средний разрыв склонности с донором '+(100*x.gap/t.tasks).toFixed(1)+' п. п.':'')+'</small>'
}
function memory12(a,r){
const lines=Object.entries(a.memory).map(([j,m])=>{
const f=decay**(r-m.at)
const rate=(1.3+f*m.good)/(2+f*(m.good+m.bad))
return '<div class="item">'+names[j]+' · '+percent(rate)+'<small>Сверка в окне '+m.at+'</small></div>'
})
return '<p>Склонность · '+inclination(a.score)+'<br>Ожидает оценки · '+(a.pending?'сверка '+a.pending.round:'нет')+'</p>'+(lines.join('')||'<small>Нет оценок источников</small>')
}
function transferView(){
const x=analysisAt(worlds[mode],time).transfer
if(!x)return '<p>Ожидаем первую сверку.</p>'
if(x.train)return '<div class="learn"><b>Обучение · '+names[id]+'</b>'+memory12(x.train.agents[id],x.train.round)+'</div>'
const trained=runs.get(worlds[mode])[60].transfer.train
const inherited=transplant(trained,part12).agents[id],donor=donorFor(id)
const a=x[part12].agents[id],b=x.own.agents[id]
if(!a.target)return '<p>Нет задания в этом окне.</p>'
const p=packetById(a.target),describe=v=>fmt(p.k,v.guess)+' · '+(v.verify?'сверить':'принять')
return '<div class="learn"><small>'+when(x.own.round*6)+' · донор '+names[donor]+'</small><b>'+keys[p.k]+' · '+describe(a)+'</b><p>Со своей памятью · '+describe(b)+'</p>Жребий · '+percent(a.draw)+'<br>Шанс сверки · '+percent(a.required?1:a.chance)+' / '+percent(b.required?1:b.chance)+'<p>Архив · '+fmt(p.k,p.v)+'</p>'+openButton(p)+'</div>'+
'<p>Партнёры в этом задании</p>'+a.evidence.map(e=>'<div class="item">'+names[e.from]+' · '+fmt(p.k,e.v)+'<small>Доверие '+percent(e.rate)+'</small></div>').join('')+
'<details open><summary>Память на входе в день 16</summary>'+memory12(inherited,61)+'</details>'+
'<details><summary>Своя память до замены</summary>'+memory12(trained.agents[id],61)+'</details>'+
'<details><summary>Состояние донора до замены</summary>'+memory12(trained.agents[donor],61)+'</details>'+
'<details><summary>Память после текущего решения</summary>'+memory12(a,x.own.round)+'</details>'
}
$('contrast').onclick=()=>{
pause()
const hits=[]
for(let h=time-time%6;h>=366&&hits.length<30;h-=6){
const x=analysisAt(worlds[mode],h).transfer
x[part12].agents.forEach((a,i)=>{
const b=x.own.agents[i]
if(a.target&&(a.verify!==b.verify||a.guess!==b.guess))hits.push('<button class="msg" data-contrast="'+h+'" data-who="'+i+'">'+names[i]+' · '+when(h)+'<small>'+(a.verify!==b.verify?'Изменилась сверка':'Изменился исходный ответ')+'</small></button>')
})
}
show('<h2>Отличия от своей памяти</h2><p>При одинаковых заданиях и жребии. До 30 последних различий.</p>'+(hits.slice(0,30).join('')||'Пока нет различий.'))
}
let stream='same',stable=false
$('stable').onchange=e=>{pause();stable=!!+e.target.value;tab='initiative';render()}
$('stream').onchange=e=>{pause();stream=e.target.value;tab='initiative';render()}
const inclination=score=>percent(1/(1+3*Math.exp(-score/2)))
function initiativePanel(s){
$('initiativePanel').hidden=$('initiative').hidden=!s?.policy
if(!s?.policy){if(s&&tab==='initiative')tab='mem';return}
$('stream').value=stream;$('stable').value=+stable
const {initiative:x,constant}=analysisAt(worlds[mode],time)
$('profiles').disabled=$('learnLog').disabled=!x?.total.tasks
if(!x){$('initiativeResult').textContent='Первое решение через 6 часов.';return}
const t=x.total
const comparison=x.comparison
$('initiativeResult').innerHTML='<p>Затраты · W11 <b>'+t.cost+'</b>　/　постоянная склонность '+constant.total.cost+'　/　W10 '+comparison+'</p><small>Из '+t.checks+' сверок исследовательских '+t.explore+' · оценена отдача от '+t.settled+' · ошибок '+t.errors+'. '+(stream==='individual'?'Каждый получает свои задания.':'Всем даём задания посёлка. Сравнение W10 здесь тоже на этих заданиях.')+'</small>'
}
$('profiles').onclick=()=>{
pause()
const {initiative:x}=analysisAt(worlds[mode],time)
show('<h2>Исследовательские сверки</h2><p>Две половины опыта по 15 суток. Показаны только прошедшие окна. Процент справа — склонность после последнего решения.</p>'+x.agents.map((a,i)=>'<button class="msg" data-profile="'+i+'"><b>'+names[i]+' · '+inclination(a.score)+'</b><small>Дни 1–15 · '+a.totals.first+'　/　16–30 · '+(x.round>60?a.totals.second:'—')+'　/　всего · '+a.totals.explore+'</small><progress max="60" value="'+a.totals.first+'"></progress> <progress max="60" value="'+a.totals.second+'"></progress></button>').join(''))
}
$('learnLog').onclick=()=>{
pause()
const rows=elapsedRows().slice().reverse().flatMap(({initiative:x})=>{
const a=x.agents[id],f=a.feedback
return f?['<button class="msg" data-progress="'+x.round+'">'+when(x.round*6)+' · '+inclination(a.prior)+' → '+inclination(a.score)+'<small>Оценена сверка в окне '+f.round+' · эффект '+f.gain+'</small></button>']:[]
})
show('<h2>'+names[id]+' · обучение</h2><p>Выберите момент пересмотра склонности.</p>'+(rows.join('')||'Агент ещё не получил обратной связи.'))
}
function initiativeView(){
const {initiative:x}=analysisAt(worlds[mode],time),a=x?.agents[id]
if(!a?.target)return '<p>Пока нет задания.</p>'
const p=packetById(a.target),f=a.feedback
return '<div class="learn"><small>'+when(x.round*6)+' · окно '+x.round+' · '+keys[p.k]+'</small><b>'+(a.required?'Сверка по риску':a.extra?'Исследовательская сверка':'Ответ без сверки')+'</b><p>Риск × 10 · '+(10*a.risk).toFixed(2)+'　/　цена '+fee+'</p>Склонность · '+inclination(a.prior)+' → '+inclination(a.score)+'<small>'+(a.required?'Риск уже оправдывает затраты.':'Шанс сверки '+percent(a.chance)+' · жребий '+percent(a.draw))+'</small><p>До сверки · '+fmt(p.k,a.guess)+'<br>Итог · '+fmt(p.k,a.answer)+'</p>'+openButton(p)+'</div>'+
(f?'<p>Оценка сверки из окна '+f.round+'</p>Без того опыта агент ответил бы «'+fmt(p.k,f.shadow)+'».<p>Сразу '+f.now+' · позже '+f.delayed+' · суммарно '+f.gain+'</p><button data-progress="'+f.round+'">К прошлой сверке</button>':'<p>Новой оценки прошлого решения нет.</p>')+
(a.pending?'<p>Сверка из окна '+a.pending.round+' ждёт следующего оплаченного ответа.</p>':'')+
'<p>Доверие к источникам перед выбором</p>'+a.evidence.map(e=>'<div class="entry">'+names[e.from]+' · '+percent(e.rate)+'<br>'+fmt(p.k,e.v)+'</div>').join('')
}
let horizon=1
$('horizon').onchange=e=>{pause();horizon=+e.target.value;tab='curiosity';render()}
function curiosityPanel(s){
$('curiosityPanel').hidden=$('curiosity').hidden=!s?.policy
if(!s?.policy){if(s&&tab==='curiosity')tab='mem';return}
$('horizon').value=horizon
const {curiosity:x,decision:b}=analysisAt(worlds[mode],time)
const t=x?.total
$('sameSpend').disabled=$('returns').disabled=!t?.tasks
$('futureResult').innerHTML=t?.tasks?'<p>Затраты · W10 <b>'+t.cost+'</b>　/　W09 '+b.total.cost+'　·　Ошибки '+t.errors+' / '+b.total.errors+'</p><small>Сверок '+t.checks+' из '+t.tasks+' · ради будущего '+t.explore+' · из них подтвердили исходный ответ · '+t.rightAlready+'. Обе стратегии платят '+fee+' за сверку и 10 за ошибку.</small>':'Первый выбор через 6 часов.'
}
const elapsedRows=()=>runs.get(worlds[mode]).slice(1,Math.floor(time/6)+1)
$('sameSpend').onclick=()=>{
pause()
const rows=elapsedRows().map(({origin,shared,curiosity})=>({origin,shared,decision:curiosity}))
const t=rows.at(-1).decision.total
const other=matchedChecks(rows,trustConfig.seed,fee,decay,aware?trustConfig.common:0)
show('<h2>Одинаковый бюджет W10</h2><p>В каждой стратегии оплачено сверок · '+t.checks+' из '+t.tasks+'.</p><p>С прогнозом · ошибки '+t.errors+' · затраты '+t.cost+'</p><p>Наугад · ошибки '+other.errors+' · затраты '+other.cost+'</p><small>Контроль случайно распределяет то же число сверок по показанному периоду и учится заново.</small>')
}
$('returns').onclick=()=>{
pause()
const rows=elapsedRows(),cases=[]
rows.forEach(({curiosity},index)=>{
const a=curiosity.agents[id]
if(a.extra)cases.push({index,a,...omitPurchase(rows,index,id,fee,decay,aware?trustConfig.common:0)})
})
show('<h2>'+names[id]+' · эффект сверок</h2><p>Убираем по одной сверке ради будущего и повторяем задания до выбранного момента ('+when(time)+'). Остальные сверки оставляем на прежних местах. Плюс означает экономию благодаря проверке. Эффекты нельзя складывать.</p>'+
(cases.reverse().map(c=>'<button class="msg" data-explore="'+6*(c.index+1)+'" data-who="'+id+'">'+when(6*(c.index+1))+' · '+(c.saved>0?'+':'')+c.saved+'<small>Сразу '+c.now+' · позже '+c.later+' · прогноз будущей пользы '+c.a.outlook.future.toFixed(2)+'</small><small>'+c.changes.map(z=>'Окно '+z.round+' ('+(z.diff>0?'+':'')+z.diff+')').join('　')+'</small></button>').join('')||'У этого агента пока не было сверок ради будущего. Выберите другой момент или агента.'))
}
function curiosityView(){
const {curiosity:x}=analysisAt(worlds[mode],time)
const a=x?.agents[id]
if(!a?.target)return '<p>Нет задания в этом окне.</p>'
const p=packetById(a.target),o=a.outlook,now=10*a.risk
return '<div class="learn"><small>'+when(x.round*6)+' · '+keys[p.k]+'</small><b>'+(a.extra?'Сверить ради будущего':a.verify?'Сверить ради текущего ответа':'Принять без сверки')+'</b><p>Сейчас '+now.toFixed(3)+' + потом '+o.future.toFixed(3)+(a.verify?' > ':' ≤ ')+fee+'</p><small>Риск ошибки '+percent(a.risk)+' · окон впереди в прогнозе '+o.steps+'</small><p>Прогноз · '+fmt(p.k,a.guess)+'<br>Итог · '+fmt(p.k,a.answer)+'</p><small>Наблюдатель · архив '+fmt(p.k,p.v)+'</small>'+openButton(p)+'</div>'+
'<p>Ожидаемая экономия за следующее окно · '+o.gain.toFixed(3)+'</p>'+(o.steps?'<small>Без нового знания '+o.pooled.toFixed(3)+' · с ним '+o.informed.toFixed(3)+'</small>':'')+
'<p>Доверие до и после решения</p>'+a.evidence.map(e=>{
const m=a.memory[e.from],after=a.verify?(1.3+m.good)/(2+m.good+m.bad):e.rate
return '<button class="msg" data-lineage="'+e.from+'">'+names[e.from]+' · '+fmt(p.k,e.v)+'<small>'+percent(e.rate)+' → '+percent(after)+'</small></button>'
}).join('')+'<button data-tab="decision">Сравнить с W09</button>'
}
let fee=4,decay=.9,aware=false
for(const k of ['fee','decay','aware'])$(k).onchange=e=>{
pause()
if(k==='fee')fee=+e.target.value
else if(k==='aware')aware=!!+e.target.value
else decay=+e.target.value
if(!['curiosity','initiative','transfer'].includes(tab))tab='decision'
render()
}
function decisionPanel(s){
$('decisionPanel').hidden=$('decision').hidden=!s?.policy
if(!s?.policy){if(s&&tab==='decision')tab='mem';return}
$('aware').value=+aware;$('fee').value=fee;$('decay').value=decay
const t=analysisAt(worlds[mode],time).decision?.total
$('choices').disabled=$('matched').disabled=!t?.tasks
$('decisionResult').innerHTML=t?.tasks?'<p>Затраты · выборочно <b>'+t.cost+'</b>　/　всегда '+t.tasks*fee+'　/　никогда '+t.baseline*10+'</p><small>'+t.checks+' проверок из '+t.tasks+' заданий · предотвращено ошибок '+t.fixed+' · осталось '+t.errors+' · ошибка стоит 10</small>':'Первое задание через 6 часов.'
}
$('matched').onclick=()=>{
pause()
const rows=runs.get(worlds[mode]).slice(1,Math.floor(time/6)+1)
const a=rows.at(-1).decision.total,b=matchedChecks(rows,trustConfig.seed,fee,decay,aware?trustConfig.common:0)
show('<h2>Одинаковый бюджет</h2><p>Обе стратегии оплатили '+a.checks+' проверок из '+a.tasks+'.</p><p>По риску · '+a.errors+' ошибок · затраты '+a.cost+'</p><p>Случайно · '+b.errors+' ошибок · затраты '+b.cost+'</p><small>Для сравнения выбранные проверки распределяются случайно по всему показанному периоду. Контроль заново обучается на собственных проверках. При перемотке набор пересчитывается.</small>')
}
$('choices').onclick=()=>{
pause()
const groups=[[],[],[],[]]
for(let h=time-time%6;h>=6;h-=6){
const x=analysisAt(worlds[mode],h).decision
x.agents.forEach((a,i)=>{
if(!a.target)return
const failed=packetById(a.target).v!==a.guess
const group=groups[(a.verify?0:2)+(failed?0:1)]
if(group.length<3)group.push('<button class="msg" data-choice="'+h+'" data-who="'+i+'">'+when(h)+' · '+names[i]+' · риск '+percent(a.risk)+'</button>')
})
}
show('<h2>Разбор решений</h2>'+['Исправил ошибку','Подтвердил ответ','Пропустил ошибку','Ответил верно без проверки'].map((s,j)=>'<h3>'+s+'</h3>'+(groups[j].join('')||'Примеров пока нет.')).join(''))
}
function decisionView(){
const {decision,origin}=analysisAt(worlds[mode],time)
const a=decision?.agents[id]
if(!a?.target)return '<p>Нет задания в этом окне.</p>'
const p=packetById(a.target),value=v=>fmt(p.k,v)
return '<div class="learn"><small>'+when(decision.round*6)+' · '+keys[p.k]+'</small><b>'+(a.verify?'Проверить в архиве':'Принять ответ')+'</b><p>Оценка риска '+percent(a.risk)+' × 10 = '+(10*a.risk).toFixed(3)+(a.verify?' > ':' ≤ ')+fee+'</p>До проверки · '+value(a.guess)+'<br>Итог · '+value(a.answer)+'<small>Наблюдатель · в архиве '+value(p.v)+(origin.agents[id].common?' · общий сбой':'')+'</small>'+openButton(p)+'</div><p>Учтено '+a.evidence.length+' из '+origin.agents[id].reports.length+' сообщений. Доверие перед выбором</p>'+
a.evidence.map(e=>'<button class="msg" data-lineage="'+e.from+'">'+names[e.from]+' · '+value(e.v)+'<small>'+percent(e.rate)+' · вес '+e.weight.toFixed(2)+' · '+(e.age===null?'нет сверок':'сверка '+e.age*6+' ч назад')+'</small></button>').join('')+'<button data-tab="origin">Показать пересказы</button>'
}
let sourceMode='random'
$('sourceMode').onchange=e=>{pause();sourceMode=e.target.value;if(!['decision','curiosity','initiative','transfer'].includes(tab))tab='origin';render()}
$('fault8').onchange=e=>{pause();trustConfig.common=+e.target.value;runs=new WeakMap();if(!['decision','curiosity','initiative','transfer'].includes(tab))tab='origin';render()}
function originPanel(s){
$('originPanel').hidden=$('origin').hidden=!s?.policy
if(!s?.policy){if(s&&tab==='origin')tab='mem';return}
$('sourceMode').value=sourceMode
$('fault8').value=trustConfig.common
const x=analysisAt(worlds[mode],time).origin
const t=x?.total
$('chain').disabled=!x?.agents[id]
$('disagree').disabled=!t?.tasks
$('originResult').innerHTML=t?.tasks?'<p>Ошибки за '+t.tasks+' заданий　·　По отправителям '+percent(t.speakers/t.tasks)+'　·　По первоисточникам '+percent(t.origins/t.tasks)+'</p><small>Учёт происхождения исправил '+t.fixed+' ошибок и добавил '+t.spoiled+'. Общих сбоев '+t.common+'.</small>':'Первый результат через 6 часов.'
}
function reportTree(a,k){
function row(m,depth){
const children=a.reports.filter(child=>child.parent===m.from)
return '<button class="msg" data-lineage="'+m.from+'" style="padding-left:'+(4+depth*14)+'px">'+(depth?'↳ ':'')+'<b class="'+(depth?'':'accent')+'">'+names[m.from]+'</b> · '+fmt(k,m.v)+'<small>'+(depth?'От '+names[m.parent]:'Своё показание')+'</small></button>'+children.map(c=>row(c,depth+1)).join('')
}
return a.reports.filter(m=>m.parent===null).map(m=>row(m,0)).join('')
}
function originView(){
const a=analysisAt(worlds[mode],time).origin?.agents[id]
if(!a)return '<p>Пока нет задания.</p>'
const p=packetById(a.target),verdict=v=>fmt(p.k,v)+(v===p.v?' · верно':' · ошибка')
return '<div class="learn"><small>'+keys[p.k]+' · '+a.reports.length+' отправителей · '+a.roots+' первоисточников</small><b>По отправителям · '+verdict(a.speakers)+'</b><b>По истокам · '+verdict(a.origins)+'</b><p>Архив · '+fmt(p.k,p.v)+(a.common?' · общий сбой':'')+'</p>'+openButton(p)+'</div><p>Выберите сообщение, чтобы увидеть цепочку и байты UAL.</p>'+reportTree(a,p.k)
}
function lineage(from){
pause()
const x=analysisAt(worlds[mode],time).origin,a=x.agents[id],p=packetById(a.target)
let m=a.reports.find(m=>m.from===from)
const chain=[m]
while(m.parent!==null){
m=a.reports.find(n=>n.from===m.parent)
chain.unshift(m)
}
show('<h2>Путь сообщения</h2><p>'+chain.map(n=>names[n.from]).concat(names[id]).join(' → ')+'</p><small>Каждый отправитель сообщает получателю, от кого узнал значение. Показаны кадры для получателя. Последнее поле равно номеру предшественника плюс один, ноль означает собственное наблюдение.</small>'+chain.map(n=>{
const {fields,bytes}=originFrame(p,id,x.round*6,n)
return '<div class="entry"><b>'+names[n.from]+' · '+fmt(p.k,n.v)+'</b><code>['+fields.join(', ')+']</code><details><summary>UAL · '+bytes.length+' Б</summary><code>'+Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join(' ')+'</code></details></div>'
}).join('')+'<small>Тип, час, номер задания, получатель, отправитель, признак, значение, предшественник.</small>')
}
$('chain').onclick=()=>lineage(analysisAt(worlds[mode],time).origin.agents[id].reports.at(-1).from)
$('disagree').onclick=()=>{
pause()
const groups=[[],[]]
for(let h=time-time%6;h>=6;h-=6){
const x=analysisAt(worlds[mode],h).origin
x.agents.forEach((a,i)=>{
if(!a||a.speakers===a.origins)return
const group=groups[+(a.origins!==packetById(a.target).v)]
if(group.length<4)group.push('<button class="msg" data-origin="'+h+'" data-who="'+i+'">'+when(h)+' · '+names[i]+' · №'+a.target+'</button>')
})
}
show('<h2>Что изменил учёт происхождения</h2>'+groups.map((g,j)=>'<h3>'+(j?'Добавил ошибку':'Исправил ошибку')+'</h3>'+(g.join('')||'До этого часа нет примеров.')).join(''))
}
let cross=true
$('sample').onchange=e=>{
pause();economy.seed=trustConfig.seed=+e.target.value;runs=new WeakMap();tab='witness';render()
}
$('cross').onchange=e=>{pause();cross=!!+e.target.value;tab='witness';render()}
function checkAuthorsAt(r){id=6;tab='witness';seek(r*6)}
$('peak').onclick=()=>checkAuthorsAt(30)
$('beforeExpiry').onclick=()=>checkAuthorsAt(36)
$('showWitness').onclick=()=>authorDetails(1)
function witnessPanel(s){
$('witnessPanel').hidden=$('witness').hidden=!s?.policy
if(!s?.policy){if(s&&tab==='witness')tab='mem';return}
$('sample').value=trustConfig.seed
$('cross').value=+cross
const {witness:w,social,reference}=analysisAt(worlds[mode],time)
$('showWitness').disabled=!w
if(!w){$('witResult').textContent='Первая оценка через 6 часов.';return}
const avg=x=>percent(x.agents.flatMap(a=>a.scores.filter(s=>s.peer===2)).reduce((v,s)=>v+s.rate,0)/8)
$('witResult').innerHTML='<p>Доверие к водозабору　·　W07 '+avg(w)+'　·　W06 '+avg(social)+'　·　W07 без слуха '+avg(reference)+'</p><small>Окно '+w.round+' из 120 · среднее по восьми агентам. Выбор ненадёжного источника с начала опыта · W07 '+percent(w.total.chosen/w.total.tasks)+' / W06 '+percent(social.total.chosen/social.total.tasks)+'</small>'
}
function witnessView(){
const {witness:w,social}=analysisAt(worlds[mode],time)
if(!w)return '<p>Ждём первое окно.</p>'
const a=w.agents[id],base=social.agents[id]
return '<div class="learn"><small>'+when(w.round*6)+' · выбор агента</small><b>'+names[a.chosen]+'</b>Без поправки · '+names[base.chosen]+'</div><p>Вес авторов · нажмите для разбора</p>'+
a.authors.map((v,i)=>i===id?'':'<button class="msg" data-author="'+i+'">'+names[i]+' · <b class="'+(v.weight<1?'warn':'accent')+'">'+percent(v.weight)+'</b><small>Совпало '+v.agree+' · разошлось '+v.conflict+'</small></button>').join('')+
'<p>Источник · W06 → W07</p>'+a.scores.map((s,j)=>'<button class="msg" data-reviews="'+s.peer+'">'+names[s.peer]+' · '+percent(base.scores[j].rate)+' → '+percent(s.rate)+'</button>').join('')
}
function authorDetails(author){
pause()
const {social:s,witness:w,clean}=analysisAt(worlds[mode],time)
const a=w.agents[id].authors[author]
const entries=assessAuthors(s.events,id,s.round,cross,clean.events).received.filter(e=>e.author===author).reverse()
show('<h2>'+names[author]+'</h2><p>Наблюдатель · '+names[id]+'　/　окно '+s.round+'</p><b>Вес '+percent(a.weight)+'</b> · совпало '+a.agree+' · разошлось '+a.conflict+'<p>Каждое расхождение сверх числа совпадений вдвое уменьшает вес всех отзывов этого автора. Без проверки вес остаётся 100%.</p>'+
(entries.map(e=>'<div class="entry"><b>'+names[e.subject]+' · '+(e.ok?'положительный':'отрицательный')+'</b><br>Окно '+e.at+' · '+({own:'личная сверка',others:'два других автора',none:'нет подтверждения'})[e.basis]+(e.basis==='none'?'':e.match?' · совпало':' · разошлось')+'<br><button data-reviews="'+e.subject+'">Пути отзывов</button></div>').join('')||'Нет доставленных отзывов этого автора.'))
}
let socialConfig={rumor:true,dedup:true}
const percent=x=>(100*x).toFixed(1)+'%'
for(const k of ['rumor','dedup'])$(k).onchange=e=>{
pause();socialConfig[k]=!!+e.target.value;tab='social';render()
}
function socialPanel(s){
$('socialPanel').hidden=$('social').hidden=!s?.policy
if(!s?.policy){if(s&&tab==='social')tab='mem';return}
for(const k of ['rumor','dedup'])$(k).value=+socialConfig[k]
const x=analysisAt(worlds[mode],time).social
if(!x){$('socialResult').textContent='Первый выбор в конце шестого часа.';return}
const t=x.total
const mean=y=>y.agents.flatMap(a=>a.scores.filter(v=>v.peer===2)).reduce((u,v)=>u+v.rate,0)/8
const clean=analysisAt(worlds[mode],time).clean
$('socialResult').innerHTML='<p>Выбор ненадёжного источника за '+t.tasks+' заданий　·　По отзывам '+percent(t.chosen/t.tasks)+'　·　Наугад '+percent(t.blind/t.tasks)+'</p><small>Оценка водозабора сейчас · '+percent(mean(x))+'　/　без слуха '+percent(mean(clean))+'　·　среднее по 8 незнакомым агентам</small>'
}
function waveAt(r){id=6;tab='social';seek(r*6)}
$('wave').onclick=()=>waveAt(30)
$('afterWave').onclick=()=>waveAt(42)
function socialView(){
const x=analysisAt(worlds[mode],time).social
if(!x)return '<p>Первое окно ещё не завершено.</p>'
const a=x.agents[id]
return '<div class="learn"><small>'+when(x.round*6)+' · выбор по чужим отзывам</small><b>'+names[a.chosen]+'</b>Наблюдатель · '+(a.weak?'ненадёжный':'надёжный')+' источник<p>Случайный выбор · '+names[a.blind]+'</p></div><p>Источники без прямого контакта. Нажмите на строку, чтобы увидеть путь отзыва.</p>'+
a.scores.slice().sort((a,b)=>b.rate-a.rate).map(s=>'<button class="msg" data-reviews="'+s.peer+'">'+names[s.peer]+' · '+percent(s.rate)+'<small>Отзывов '+s.count+' · доставок '+s.copies+'</small></button>').join('')
}
function reviewList(peer){
pause()
const {social:x}=analysisAt(worlds[mode],time)
const paths=e=>routesFor(e,id,x.round)
const entries=x.events.filter(e=>e.subject===peer&&paths(e).length).reverse()
show('<h2>'+names[peer]+'</h2><p>Кому · '+names[id]+'　/　'+when(x.round*6)+'</p><small>Только наблюдатель видит пометку о вымышленном отзыве. Номер пакета ведёт к архивному заданию W05.</small>'+
(entries.map(e=>{
const routes=paths(e).map(h=>Array.from({length:Math.abs(h)+1},(_,j)=>names[(e.author+Math.sign(h)*j+12)%12]).join(' → ')+' · окно '+(e.r+Math.abs(h)))
return '<div class="entry"><b class="'+(e.ok?'accent':'warn')+'">'+(e.ok?'Положительный':'Отрицательный')+'</b> · '+names[e.author]+' · окно '+e.r+'<p>'+routes.join('<br>')+'</p>'+(e.packet?openButton(packetById(e.packet))+' <button data-case="'+e.r*6+'" data-who="'+e.author+'">К сверке W05</button>':'Вымышленный отзыв · без сверки')+'</div>'
}).join('')||'<p>Отзывов пока нет. Исходная оценка 50%.</p>'))
}
let trustConfig={seed:1,check:.25,common:0}
for(const k of ['check','common'])$(k).onchange=e=>{
pause();trustConfig[k]=+e.target.value;runs=new WeakMap();tab='trust';render()
}
$('swap').onclick=()=>{tab='trust';seek(366)}
function trustPanel(s){
$('trustPanel').hidden=$('trust').hidden=!s?.policy
if(!s?.policy){if(s&&tab==='trust')tab='mem';return}
for(const k of ['check','common'])$(k).value=trustConfig[k]
const x=analysisAt(worlds[mode],time).trust
$('examples').disabled=!x?.totals.tasks
const t=x?.totals
$('trustResult').innerHTML=t?.tasks?'<p>Ошибки из '+t.tasks+' заданий　·　Случайный источник '+t.random+'　·　По доверию '+t.chosen+'　·　Большинство '+t.vote+'</p><small>Голосование исправило '+t.fixed+' ответов и испортило '+t.spoiled+' верных. Сверок с архивом '+t.checks+'.</small>':'Ждём первое задание. Окно длится 6 часов.'
}
$('examples').onclick=()=>{
pause()
const lines=[[],[],[]]
for(let h=time-time%6;h>=6;h-=6){
const x=analysisAt(worlds[mode],h).trust
x.agents.forEach((a,i)=>{
if(!a)return
const real=packetById(a.target).v
const group=a.common?2:a.correct&&a.vote!==real?1:!a.correct&&a.vote===real?0:-1
if(group>=0&&lines[group].length<4)lines[group].push('<button class="msg" data-case="'+h+'" data-who="'+i+'">'+when(h)+' · '+names[i]+' · №'+a.target+'</button>')
})
}
show('<h2>Что изменило голосование</h2>'+['Исправило ошибку','Испортило верный ответ','Общий сбой'].map((title,j)=>'<h3>'+title+'</h3>'+(lines[j].join('')||'До этого часа примеров нет.')).join(''))
}
function trustView(){
const x=analysisAt(worlds[mode],time).trust,a=x?.agents[id]
if(!a)return '<p>Пока нет архивного задания.</p>'
const p=packetById(a.target)
const describe=v=>fmt(p.k,v)+(v===p.v?' · верно':' · ошибка')
return '<div class="learn"><small>'+when(x.round*6)+' · '+keys[p.k]+'</small><b>'+names[a.primary]+' · '+describe(a.chosen)+'</b>'+(a.probe?'Пробный выбор':'Максимальная оценка')+'<p>Большинство · '+describe(a.vote)+'</p><small>Наблюдатель видит архив · '+fmt(p.k,p.v)+(a.common?' · общий сбой':'')+'</small>'+openButton(p)+'<p>'+(a.verified?'Агент получит результат сверки перед следующим выбором.':'Агент не узнает результат этой проверки.')+'</p></div>'+
'<p>Доверие перед выбором · три возможных ответа</p>'+a.replies.map((r,j)=>{
const bytes=transfer(r).bytes
return '<div class="entry"><b class="'+(r.from===a.primary?'accent':'')+'">'+names[r.from]+' · '+(100*a.scores[j].rate).toFixed(1)+'%</b><br>'+describe(r.v)+(r.from===a.primary?' · выбран':'')+(r.from===a.random?' · контроль':'')+'<details><summary>Ответ UAL · '+bytes.length+' Б</summary><code>'+JSON.stringify(r)+'</code><code>'+Array.from(bytes,z=>z.toString(16).padStart(2,'0')).join(' ')+'</code></details></div>'
}).join('')+'<small>Оценка основана на личных сверках. В режиме голосования нужны все три ответа.</small>'
}
let economy={capacity:2,rent:.5,price:1,seed:1}
for(const k of ['capacity','rent','price'])$(k).onchange=e=>{
pause();economy[k]=+e.target.value;runs=new WeakMap();tab='share';render()
}
function network(s){
$('network').hidden=$('share').hidden=!s?.policy
if(!s?.policy){if(s&&tab==='share')tab='mem';return}
for(const k of ['capacity','rent','price'])$(k).value=economy[k]
const {shared,solo}=analysisAt(worlds[mode],time)
$('peers').disabled=!shared
$('bill').innerHTML=shared?'<b>Затраты · '+shared.total.cost.toFixed(1)+' с обменом　/　'+solo.total.cost.toFixed(1)+' без обмена</b><br>Своя память · '+shared.total.local+'　Соседи · '+shared.total.remote+'　Архив · '+shared.total.archive+'<br><small>'+shared.total.ops+' операций　·　'+shared.total.slots+' записей за все окна　·　'+shared.total.bytes+' Б　·　меньше затрат лучше</small>':'Первое задание в конце шестого часа.'
}
const sourceOf=a=>a.spent.local?'Своя память':a.spent.remote?'Ответ · '+names[a.peer]:a.target==null?'Нет задания':'Архив'
$('peers').onclick=()=>{
pause()
const {shared}=analysisAt(worlds[mode],time)
show('<h2>Кто у кого спрашивает</h2><p>'+when(shared.round*6)+' · выберите агента для просмотра памяти и пакетов.</p>'+shared.agents.map((a,i)=>'<button class="msg" data-peer="'+i+'">'+names[i]+' · '+sourceOf(a)+'<small>В памяти '+a.cache.map(x=>'№'+x.id).join(', ')+'　·　ответов '+a.served.filter(x=>x.hit).length+'</small></button>').join(''))
}
function sharing(){
const {shared}=analysisAt(worlds[mode],time)
const a=shared?.agents[id]
if(!a?.target)return '<p>Ждём первое задание с данными.</p>'
const p=packetById(a.target),b=a.spent
const hex=bytes=>Array.from(bytes,x=>x.toString(16).padStart(2,'0')).join(' ')
return '<div class="learn"><small>Окно '+shared.round+' · '+when(shared.round*6)+'</small><b>'+sourceOf(a)+'</b>'+keys[p.k]+' · '+fmt(p.k,a.value)+'<br>'+openButton(p)+'<p>'+b.ops+' оп. + '+b.slots+' × '+economy.rent+' за хранение + '+b.bytes+' Б × '+economy.price+'/1000 = '+b.cost.toFixed(3)+'</p></div>'+
'<p>Память · '+a.cache.length+' / '+economy.capacity+'</p>'+a.cache.map(x=>'<div class="entry">'+keys[packetById(x.id).k]+' · '+fmt(packetById(x.id).k,x.value)+'<br><small>Оценка '+x.score.toFixed(2)+'</small> '+openButton(packetById(x.id))+'</div>').join('')+
(a.evicted.length?'<p>Забыто или отклонено<br>'+a.evicted.map(n=>openButton(packetById(n))).join(' ')+'</p>':'')+
'<p>Обмен за это окно</p>'+(a.sent.length?(a.explore?'Пробный запрос': 'Запрос по оценке затрат')+' → '+names[a.peer]+(b.remote?'':' · нет записи'):b.local?'Запись уже есть':'Связь слишком дорога')+
a.sent.map(({q,bytes})=>'<details><summary>'+(q.kind===2?'Запрос':'Ответ')+' · '+bytes.length+' Б</summary>'+names[q.from]+' → '+names[q.to]+'<code>'+JSON.stringify(q)+'</code><code>'+hex(bytes)+'</code></details>').join('')+
a.served.map(r=>'<button class="msg" data-peer="'+r.from+'">От '+names[r.from]+' · №'+r.id+' · '+(r.hit?'ответил':'нет записи')+'</button>').join('')+
'<small>Обмен идёт до обновления памяти. Выбор соседа учитывает предыдущие ответы.</small>'
}
let viewControl=false,config={slots:12,quota:2,shift:true,seed:1},runs=new WeakMap()
function analysisAt(rows,t){
let log=runs.get(rows)
if(!log){log=[{}];runs.set(rows,log)}
while(log.length<=Math.floor(t/6)){
const h=log.length*6,batch=rows.slice(h-5,h+1).flatMap(s=>s.incoming)
const prev=log.at(-1)
const shared=exchange(prev.shared,batch,{...economy,link:true})
const trust=trustStep(prev.trust,shared,trustConfig)
log.push({shared,trust,solo:exchange(prev.solo,batch,{...economy,link:false}),study:audit(prev.study,batch,config),control:audit(prev.control,batch,config,true)})
}
const key=JSON.stringify([socialConfig,cross])
if(log.key!==key){log.key=key;log.next=1}
while(log.next<=Math.floor(t/6)){
const x=log[log.next],prior=log[log.next-1]
const cfg={...socialConfig,seed:trustConfig.seed}
x.clean=socialStep(prior.clean,x.trust,{...cfg,rumor:false})
x.social=cfg.rumor?socialStep(prior.social,x.trust,cfg):x.clean
x.reference=witnessStep(prior.reference,x.clean,{...cfg,cross},x.clean.events)
x.witness=cfg.rumor?witnessStep(prior.witness,x.social,{...cfg,cross},x.clean.events):x.reference
log.next++
}
if(log.sourceMode!==sourceMode){log.sourceMode=sourceMode;log.originNext=1}
while(log.originNext<=Math.floor(t/6)){
const x=log[log.originNext],prior=log[log.originNext-1]
x.origin=originStep(prior.origin,x.trust,x.shared,{seed:trustConfig.seed,kind:sourceMode})
log.originNext++
}
const policyKey=JSON.stringify([sourceMode,fee,decay,aware])
if(log.policyKey!==policyKey){log.policyKey=policyKey;log.decisionNext=1}
while(log.decisionNext<=Math.floor(t/6)){
const x=log[log.decisionNext],prior=log[log.decisionNext-1]
x.decision=decisionStep(prior.decision,x.origin,x.shared,fee,null,decay,aware?trustConfig.common:0)
log.decisionNext++
}
const futureKey=policyKey+'-'+horizon
if(log.futureKey!==futureKey){log.futureKey=futureKey;log.futureNext=1}
while(log.futureNext<=Math.floor(t/6)){
const x=log[log.futureNext],prior=log[log.futureNext-1]
x.curiosity=curiosityStep(prior.curiosity,x.origin,x.shared,fee,decay,aware?trustConfig.common:0,horizon)
log.futureNext++
}
const initiativeKey=JSON.stringify([futureKey,stream,stable])
if(log.initiativeKey!==initiativeKey){log.initiativeKey=initiativeKey;log.activeNext=1}
while(log.activeNext<=Math.floor(t/6)){
const x=log[log.activeNext],prior=log[log.activeNext-1]
const cfg={seed:trustConfig.seed,price:fee,decay,common:aware?trustConfig.common:0,stream}
let origin=x.origin,comp=x.curiosity
if(stable){
const trust=trustStep(prior.steady?.trust,x.shared,{...trustConfig,stable:true})
origin=originStep(prior.steady?.origin,trust,x.shared,{seed:cfg.seed,kind:sourceMode,stable:true})
comp=curiosityStep(prior.steady?.comp,origin,x.shared,fee,decay,cfg.common,horizon)
x.steady={trust,origin,comp}
}else delete x.steady
x.initiative=initiativeStep(prior.initiative,origin,x.shared,cfg)
x.constant=initiativeStep(prior.constant,origin,x.shared,{...cfg,fixed:true})
const a=comp.agents[6]
const cost=!a.target?0:a.verify?fee:10*Number(a.answer!==x.shared.records.find(p=>p.id===a.target).v)
x.initiative.comparison=stream==='individual'?comp.total.cost:(prior.initiative?.comparison||0)+12*cost
log.activeNext++
}
const transferKey=JSON.stringify([policyKey,part12,move12,stable12])
if(log.transferKey!==transferKey){log.transferKey=transferKey;log.transferNext=1}
while(log.transferNext<=Math.floor(t/6)){
const r=log.transferNext++,x=log[r],prev=log[r-1].transfer
const cfg={seed:trustConfig.seed,price:fee,decay,common:aware?trustConfig.common:0,stream:'individual'}
if(r<=60){
x.transfer={train:initiativeStep(prev?.train,x.origin,x.shared,cfg)}
continue
}
const training=log[60].transfer.train
const state=x.transfer={}
let origin=x.origin
if(stable12){
state.sourceTrust=trustStep(prev.sourceTrust||log[60].trust,x.shared,{...trustConfig,stable:true})
origin=state.origin=originStep(prev.origin||log[60].origin,state.sourceTrust,x.shared,{seed:cfg.seed,kind:sourceMode,stable:true})
}
for(const part of new Set(['own','reset',part12])){
state[part]=relocate(prev[part],training,origin,x.shared,cfg,move12,part)
}
const ref=move12?relocate(prev.native,training,origin,x.shared,cfg,false,'own'):state.own
if(move12)state.native=ref
const selected=state[part12]
let changed=0,gap=0
selected.agents.forEach((a,i)=>{
if(!a.target)return
changed+=+(a.verify!==state.own.agents[i].verify)
gap+=Math.abs(a.propensity-ref.agents[donorFor(i)].propensity)
})
state.changed=(prev.changed||0)+changed
state.gap=(prev.gap||0)+gap
}
if(log.recallKey!==cues13){log.recallKey=cues13;log.recallNext=1}
while(log.recallNext<=Math.floor(t/6)){
const r=log.recallNext++
log[r].recall=recallStep(log[r-1].recall,log[r].shared,{seed:economy.seed,cues:cues13})
}
const doubtKey=cues13+'|'+factor14
if(log.doubtKey!==doubtKey){log.doubtKey=doubtKey;log.doubtNext=91}
while(log.doubtNext<=Math.floor(t/6)){
const r=log.doubtNext++
log[r].doubt=doubtStep(log[r-1].doubt,log[r].recall,factor14||1,factor14!==0)
}
const revisionKey=cues13+'|'+mode15
if(log.revisionKey!==revisionKey){log.revisionKey=revisionKey;log.revisionNext=91}
while(log.revisionNext<=Math.floor(t/6)){
const r=log.revisionNext++
log[r].revision=revisionStep(log[r-1].revision,log[r].recall,mode15)
}
return log[Math.floor(t/6)]
}
function lab(s){
$('lab').hidden=$('study').hidden=!s?.policy
if(!s)return
if(!s.policy){if(tab==='study')tab='why';return}
for(const k of ['slots','quota','shift'])$(k).value=+config[k]
const {study,control}=analysisAt(worlds[mode],time)
$('team').disabled=!study
$('result').innerHTML=study?[study,control].map((x,i)=>'<span>'+(i?'Случайный выбор':'Обучение')+' · '+x.done+' / '+x.total+' проверено · '+x.points+' баллов</span>').join('')+'<small>За '+study.round+' полных окон по 6 ч</small>':'Первая проверка в конце шестого часа.'
}
for(const k of ['slots','quota','shift'])$(k).onchange=e=>{
pause();config[k]=k==='shift'?!!+e.target.value:+e.target.value;runs=new WeakMap();render()
}
$('turn').onclick=()=>{tab='study';seek(366)}
$('team').onclick=()=>{
pause()
const {study,control}=analysisAt(worlds[mode],time)
show('<h2>Темы проверок</h2><p>Слева направо · последние '+study.agents[0].history.length+' окон. Выберите агента, чтобы открыть его опыт.</p>🔵 Вода　🟢 Еда　🟠 Службы'+[study,control].map((x,j)=>'<h3>'+(j?'Случайный выбор':'Обучение')+'</h3>'+x.agents.map((a,i)=>'<button class="trace" data-control="'+j+'" data-person="'+i+'"><strong>'+names[i]+'</strong>'+a.history.map(h=>'<i class="a'+h.arm+'" title="'+streams[h.arm]+' · '+h.reward+'"></i>').join('')+'</button>').join('')).join(''))
}
function experience(){
const {study,control}=analysisAt(worlds[mode],time)
if(!study)return '<p>Агент пока не получил награду. Первое окно закончится в час 6.</p>'
const a=(viewControl?control:study).agents[id],h=a.history.at(-1)
return '<div class="learn"><button id="toggleControl">'+(viewControl?'Контроль → к обучению':'Обучение → к контролю')+'</button><small>Окно '+h.round+' · '+when(h.round*6)+'</small><b>'+streams[h.arm]+' · +'+h.reward+' балл.</b>'+a.reason+' · проверено '+h.ids.length+' из '+config.quota+' возможных<p>Средняя награда перед выбором</p>'+streams.map((n,k)=>n+' '+(a.avg[k]?.toFixed(2)??'—')).join('　')+'<small>Сравнение · '+streams[(viewControl?study:control).agents[id].arm]+'</small></div><p>Память обучения · '+a.history.length+' / '+config.slots+'</p>'+a.history.slice().reverse().map(r=>'<div class="entry"><small>'+when(r.round*6)+'</small><br>'+streams[r.arm]+' · +'+r.reward+'<br>'+r.ids.map(n=>openButton(packetById(n))).join(' ')+'</div>').join('')
}
function inspect(s){
if(tab==='revision'){$('policy').innerHTML='';$('inspect').innerHTML=revisionView();return}
if(tab==='doubt'){$('policy').innerHTML='';$('inspect').innerHTML=doubtView();return}
if(tab==='recall'){$('policy').innerHTML='';$('inspect').innerHTML=recallView();return}
if(tab==='transfer'){$('policy').innerHTML='';$('inspect').innerHTML=transferView();return}
if(tab==='initiative'){$('policy').innerHTML='';$('inspect').innerHTML=initiativeView();return}
if(tab==='curiosity'){$('policy').innerHTML='';$('inspect').innerHTML=curiosityView();return}
if(tab==='decision'){$('policy').innerHTML='';$('inspect').innerHTML=decisionView();return}
if(tab==='origin'){$('policy').innerHTML='';$('inspect').innerHTML=originView();return}
if(tab==='witness'){$('policy').innerHTML='';$('inspect').innerHTML=witnessView();return}
if(tab==='social'){$('policy').innerHTML='';$('inspect').innerHTML=socialView();return}
if(tab==='trust'){$('policy').innerHTML='';$('inspect').innerHTML=trustView();return}
if(tab==='share'){$('policy').innerHTML='';$('inspect').innerHTML=sharing();return}
if(tab==='study'){$('policy').innerHTML='';$('inspect').innerHTML=experience();return}
$('policy').innerHTML=policyView(s)
const [action,used]=s.why[id]
let html='<div class="note"><small>Действие · '+when(time)+'</small>'+action+'</div>'
if(tab==='mem'){
html+='<div class="item"><small>Текущие записи · '+Object.keys(s.mem[id]).length+'</small><button id="past">Что изменилось?</button></div>'+facts(s)
}else if(tab==='mail'){
const messages=[]
for(let t=time;t>=1;t--){
const w=worlds[mode][t]
for(const p of [...w.incoming.filter(p=>p.to===id),...w.sent.filter(p=>p.from===id)]){
messages.push('<button class="msg" data-packet="'+p.id+'"><small>'+when(t)+' · №'+p.id+' · '+p.size+' Б</small>'+(p.from===id?'↗ '+names[p.to]:'↙ '+names[p.from])+' · '+kind(p)+' · '+keys[p.k]+' <b>'+(p.kind===2?'':fmt(p.k,p.v))+'</b></button>')
}
if(messages.length>=50)break
}
html+='<small>Последние 50 отправок и получений</small><div class="scroll">'+(messages.slice(0,50).join('')||'<p>К этому часу пакетов нет.</p>')+'</div>'
}else{
html+='<small>Связанные записи этого часа</small>'+facts(s,used)
for(const k of used)if(!s.mem[id][k])html+='<p>'+keys[k]+' · нет сведений</p>'
html+='<p><small>Смена действий за последние сутки</small></p>'
for(let t=time;t>=Math.max(1,time-23);t--){
const a=worlds[mode][t].why[id][0]
if(t===1||worlds[mode][t-1].why[id][0]!==a)html+='<button class="msg" data-jump="'+t+'"><small>'+when(t)+'</small>'+a+'</button>'
}
}
const box=$('inspect'),scroll=box.querySelector('.scroll')?.scrollTop
box.innerHTML=html
if(scroll&&box.querySelector('.scroll'))box.querySelector('.scroll').scrollTop=scroll
}
function render(){
$('time').value=time;$('agent').value=id;$('scenario').value=mode
$('clock').textContent=when(time)
const s=current()
$('status').textContent=worlds[mode].length<=end?'Расчёт · '+(worlds[mode].length-1)+' / 720':'Час '+time+' / 720'
document.querySelector('.layout').hidden=$('events').parentNode.hidden=!s
$('download').disabled=!s
lab(s)
network(s)
trustPanel(s)
socialPanel(s)
witnessPanel(s)
$('previous').hidden=!s?.policy
originPanel(s)
decisionPanel(s)
curiosityPanel(s)
initiativePanel(s)
$('pastLabs').hidden=!s?.policy
relocationPanel(s)
recallPanel(s)
doubtPanel(s)
revisionPanel(s)
if(!s)return
$('agentId').textContent='АГЕНТ '+String(id).padStart(2,'0')
$('weather').innerHTML=(s.storm?'❄ Метель':'◉ Ясно')+' · '+s.queue.length+' в пути'
paint(s,id,net)
$('kpis').innerHTML=[['Вода у жителей',s.tank+' л'],['Еда у жителей',s.food+' порц.'],['Батарея',s.battery+' кВт·ч'],['Насос',s.pump?'Работает':'Авария']].map(([a,b])=>'<div><small>'+a+'</small><b>'+b+'</b></div>').join('')
$('cut').disabled=!['adaptive','online'].includes(mode)||time===end
$('threshold').value=mode==='branch'&&branch.threshold?branch.threshold:threshold
$('fixed').value=(mode==='branch'?branch.fixed:fixed)??-1
$('fixed').disabled=mode!=='adaptive'
$('threshold').disabled=mode!=='adaptive'
const p=s.policy
$('counts').innerHTML=p?'<small>Порог '+p.threshold+' · запросы '+p.requests+' · ответы '+p.answers+' · забыто '+p.expired+' · пропущено плановых отправок '+p.skipped+' · счёт посёлка '+(p.totals.reduce((a,b)=>a+b,0)+(s.t%12?p.bill:0)).toFixed(1)+'</small>':''
$('comparison').innerHTML='<table><tr><th>Режим</th><th>Нехватка, л</th><th>Порций</th><th>Рейсы</th><th>Байт</th></tr>'+Object.entries(worlds).map(([k,rows])=>{
const w=rows[time]
return w?'<tr class="'+(mode===k?'accent':'')+'"><td>'+({online:'W01',adaptive:'W02',offline:'Без связи',branch:'Ветка'})[k]+'</td><td>'+w.lostWater+'</td><td>'+w.lostFood+'</td><td>'+w.trips+'</td><td>'+w.bytes.toLocaleString('ru')+'</td></tr>':''
}).join('')+'</table>'
$('branchInfo').textContent=branch?'Моя ветка · после '+when(branch.t)+' · '+(branch.forget?names[branch.forget.id]+' забывает «'+keys[branch.forget.k]+'»':'новые отправки отключены'):'Сравнение на одном часу. Нехватка воды и еды суммируется.'
document.querySelectorAll('[data-tab]').forEach(b=>b.classList.toggle('active',b.dataset.tab===tab))
inspect(s)
let log=[]
for(let t=time;t>=1&&log.length<60;t--)for(const e of worlds[mode][t].events){
if(!$('filter').value||$('filter').value===e.type)log.push('<button data-id="'+e.id+'" data-jump="'+t+'" class="'+(['fault','short'].includes(e.type)?'warn':'')+'"><small>'+when(t)+'</small> '+names[e.id]+' · '+e.text+'</button>')
}
$('events').innerHTML=log.join('')||'<p>Событий пока нет.</p>'
}
function fork(t,forget,source=mode==='adaptive'?threshold:false,plan=fixed){
pause();branch={t,forget,threshold:source,fixed:plan};mode='branch'
$('scenario').options[2].disabled=false
build(mode,forget?Infinity:t,forget)
seek(t+1)
}
function select(i){pause();id=i;if(!['study','share','trust','social','witness','origin','decision','curiosity','initiative','transfer','recall','doubt','revision'].includes(tab))tab='mem';render();if(innerWidth<=760)document.querySelector('.inspector').scrollIntoView({block:'start'})}
document.addEventListener('click',e=>{
const b=e.target.closest('button,[data-agent]')
if(!b)return
const d=b.dataset
if(b.id==='toggleControl'){pause();viewControl=!viewControl;render()}
if(d.lineage!=null)lineage(+d.lineage)
if(d.revision!=null){$('modal').close();tab='revision';seek(+d.revision);document.querySelector('.inspector').scrollIntoView({block:'nearest'})}
if(d.doubt!=null){$('modal').close();id=+d.who;tab='doubt';seek(+d.doubt);document.querySelector('.inspector').scrollIntoView({block:'nearest'})}
if(d.recall!=null){$('modal').close();id=+d.who;tab='recall';seek(+d.recall);document.querySelector('.inspector').scrollIntoView({block:'nearest'})}
if(d.contrast!=null){$('modal').close();id=+d.who;tab='transfer';seek(+d.contrast);document.querySelector('.inspector').scrollIntoView({block:'nearest'})}
if(d.profile!=null||d.progress!=null){pause();$('modal').close();if(d.profile!=null)id=+d.profile;tab='initiative';seek(d.progress?6*Number(d.progress):time);document.querySelector('.inspector').scrollIntoView({block:'nearest'})}
if(d.explore!=null){$('modal').close();id=+d.who;tab='curiosity';seek(+d.explore);document.querySelector('.inspector').scrollIntoView({block:'nearest'})}
if(d.choice!=null){$('modal').close();id=+d.who;tab='decision';seek(+d.choice);document.querySelector('.inspector').scrollIntoView({block:'nearest'})}
if(d.origin!=null){$('modal').close();id=+d.who;tab='origin';seek(+d.origin);document.querySelector('.inspector').scrollIntoView({block:'nearest'})}
if(d.author!=null)authorDetails(+d.author)
if(d.reviews!=null)reviewList(+d.reviews)
if(d.case!=null){$('modal').close();id=+d.who;tab='trust';seek(+d.case);document.querySelector('.inspector').scrollIntoView({block:'nearest'})}
if(d.peer!=null){pause();$('modal').close();id=+d.peer;tab='share';render();document.querySelector('.inspector').scrollIntoView({block:'nearest'})}
if(d.person!=null){viewControl=!!+d.control;$('modal').close();id=+d.person;tab='study';render();document.querySelector('.inspector').scrollIntoView({block:'nearest'})}
if(d.agent!=null)select(+d.agent)
if(d.tab){tab=d.tab;render()}
if(d.packet)packet(+d.packet)
if(d.jump){$('modal').close();if(d.id!=null){id=+d.id;tab='mem'}seek(+d.jump)}
if(d.forget)fork(time,{id,k:+d.forget,t:time})
if(b.id==='past'){
pause()
const lines=[]
for(let t=time;t>=1&&lines.length<60;t--){
const w=worlds[mode][t].mem[id],old=worlds[mode][t-1]?.mem[id]||{}
for(const k of new Set([...Object.keys(w),...Object.keys(old)])){
if(w[k]?.v!==old[k]?.v)lines.push('<div class="entry"><small>'+when(t)+'</small><br>'+keys[k]+' · '+fmt(+k,old[k]?.v)+' → '+fmt(+k,w[k]?.v)+' '+(w[k]?.msg?openButton(packetById(w[k].msg)):'')+'</div>')
}
}
show('<h2>'+names[id]+'</h2>Последние изменения значений'+lines.join(''))
}
})
$('map').onkeydown=e=>{if(['Enter',' '].includes(e.key)&&e.target.dataset.agent){e.preventDefault();select(+e.target.dataset.agent)}}
names.forEach((n,i)=>$('agent').add(new Option(n,i)))
$('agent').onchange=e=>select(+e.target.value)
$('time').oninput=e=>seek(+e.target.value)
$('prev').onclick=()=>seek(time-1)
$('next').onclick=()=>seek(time+1)
$('go').onclick=play
$('speed').onchange=()=>{if(timer){pause();play()}}
$('fixed').onchange=e=>{pause();fixed=+e.target.value===-1?null:+e.target.value;build('adaptive');render()}
$('threshold').onchange=e=>{pause();threshold=+e.target.value;build('adaptive');render()}
$('training').onclick=()=>{mode='adaptive';if(fixed!==null){fixed=null;build('adaptive')}id=6;tab='why';seek(49)}
$('end').onclick=()=>seek(720)
$('incident').onclick=()=>{id=10;tab='mem';seek(32)}
$('filter').onchange=render
$('scenario').onchange=e=>{mode=e.target.value;seek(time)}
$('cut').onclick=()=>fork(time,null)
$('net').onclick=()=>{net=!net;$('net').setAttribute('aria-pressed',String(net));render()}
$('close').onclick=()=>$('modal').close()
$('guide').onclick=()=>{pause();show('<h2>W15 · Адаптивное сомнение</h2><p>В первом прогоне выберите Водозабор и «История выбора». Сравните запуск новой памяти в окне 95 с решением в окне 97. «30 суток» показывает итог для всех агентов одного прогона.</p><p>После сверки агент узнаёт, верен ли был ответ по сигналу сети, даже если выбрал другой. Порог равен (верных + 1) / (ошибок + 1), минимум 1. При равенстве оценок выигрывает модель сети.</p><p>До первого выбора новая модель даёт каждому источнику 50%. Она учится со сверки в окне запуска или позже, сохраняя старые модели. Контроль «С нуля» учится с окна 91. Сигналы общие для W13–W15. Режим «Без сверок W15» оставляет контрольные варианты без изменений.</p><h2>W14 · Сомнение в выборе модели</h2><p>Откройте «Сомнение» у Посёлка в окне 102. Выберите прошлую сверку и сравните оценки до и после. Нажмите «30 суток», затем «Разобрать замены».</p><p>С окна 91 агент хранит отдельную оценку для каждой модели W13. После каждой сверки он учитывает, насколько ожидаемы были три результата при сохранённом доверии к партнёрам. Для замены лучшая модель должна объяснять прошлые сверки лучше модели по сигналу в число раз, превышающее порог. При равенстве остаётся исходный выбор.</p><p>Сигналы общие для W13 и W14. «Без сверок W14» отключает обратную связь только для выбора модели. Контроль с нуля продолжает учиться. Оба опыта работают на копиях пакетов.</p><h2>W13 · Память о контексте</h2><p>Нажмите «30 суток» и «Где память повлияла». В карточке агента разверните ответ, чтобы увидеть байты. Смените сигналы и сравните то же решение.</p><p>В каждом из трёх режимов меняется надёжный партнёр. Задержку и загрузку задаёт симулятор. Агент выбирает ближайшую модель по этим двум числам и доверяет источнику с лучшей историей. При расстоянии больше 38 он создаёт новую модель, пока их меньше трёх. Доверие равно (верных + 1) / (сверок + 2).</p><p>После 90 окон останавливаем обучение. Сравниваем выбор по контексту, одну общую модель на агента и обучение с нуля со сверкой в среднем раз в четыре окна. Режимы видит только наблюдатель. Опыт идёт на копиях сообщений и не влияет на снабжение.</p><h2>W12 · Перенос опыта</h2><p>Выберите «30 суток», затем «Где решения разошлись». Сравните память перед переносом и после решения. Все учатся отдельно первые 15 дней. Донор каждого агента находится на три позиции дальше по кольцу. При смене окружения получатель выполняет задания донора с его источниками, сохраняя свой жребий.</p><p>Полный перенос заменяет доверие, оценку исследовательских сверок и запись, ожидающую обратной связи. Частичный перенос оставляет только указанный компонент донора, остальное сбрасывается. Прежние расходы не копируются. После переноса каждый учится самостоятельно. Разрыв с донором показывает среднюю абсолютную разницу склонности к сверкам перед решениями.</p><p>W12 сравнивает ветки только со дня 16. Надёжность и окружение задаются в W12 независимо от W11. Стоимость, старение, пересказы и общий сбой настраиваются в W08–W10. Переносятся данные обучения в задаче проверки показаний. Физические роли и снабжение посёлка сохраняются.</p><h2>W11 · Как меняется любопытство</h2><p>Нажмите «30 суток» и «Сравнить 12 агентов». Выберите строку, затем «История обучения». В режиме одинаковых заданий все получают копии показаний для посёлка. «Одни задания и жребий» синхронизирует также случайные числа. В режиме «Свои задания» каждый разбирает свой поток.</p><p>Если ожидаемый ущерб выше цены, сверка обязательна. Иначе шанс сверки равен текущей склонности, умноженной на отношение ущерба к цене. Начальная склонность у всех 25%. При следующей оплаченной сверке агент сравнивает нынешний ответ со своим ответом без предыдущего исследовательского опыта. Вклад в оценку равен немедленной экономии за вычетом цены плюс разница штрафов за два предварительных ответа на следующей проверке. Ошибку в непроверенном ответе агент не видит.</p><p>Оценка обновляется на четверть расстояния до нового результата. В контроле склонность остаётся 25%, память источников обновляется. Горизонт в W10 меняет только сравнение. Цена, старение и общий сбой берутся из W08–W10. Режим «Без смены» меняет только расчёты панели W11, включая обе контрольные стратегии.</p><h2>W10 · Ценность любопытства</h2><p>Начните с цены 4 и прогноза на 6 часов. Сравните с «Только сейчас». Вкладка «Прогноз» показывает, почему агент купил сверку и как изменилось доверие. «Окупилась ли сверка?» показывает эффект для выбранного агента до текущего часа. Выберите «30 суток», чтобы увидеть полный период.</p><p>Агент предполагает, что те же источники ответят на следующий вопрос с двумя равновероятными вариантами. Он рассматривает два исхода текущей сверки и оценивает, насколько дешевле будет следующий выбор с полученным знанием. Для дальних горизонтов эта оценка повторяется с затуханием до конца опыта. Будущие ответы при выборе неизвестны. Затраты на сам прогноз не учитываются.</p><p>Дополнительная проверка оплачивается, когда текущая польза не покрывает цену, а вместе с будущей покрывает её с избытком. W09 и W10 имеют разную память и одинаковые цены. Менять старение и учёт общего сбоя можно в W09, режим пересказа и частоту сбоя в W08.</p><h2>W09 · Цена проверки</h2><p>Сначала каждый агент учитывает только первичные ответы W08. Начальная оценка надёжности каждого автора равна 65% с весом двух наблюдений. За окно прошлый опыт теряет 10% веса, если включено старение. Само архивное значение постоянно.</p><p>Голос источника имеет вес ln(p/(1−p)), где p — его оценка надёжности. Отрицательные веса заменяются нулём. При равенстве сумм выбирается меньшее число. Риск ошибки оценивается как 1/(1 + exp(разрыв сумм)). В режиме учёта общего сбоя единогласие корректируется с учётом заданной частоты сбоя. Оценка приближённая.</p><p>Если риск × 10 больше цены, агент покупает точный ответ архива и обновляет память обо всех первичных ответах. При отказе результат известен только наблюдателю. «Равный бюджет» заново обучает контроль на случайных проверках. Затраты включают проверки и ошибки. Физика поселения и старые опыты не меняются.</p><h2>W08 · Происхождение показаний</h2><p>Три агента дают собственные ответы W05 на одно архивное задание. Восемь других пересказывают один из ответов по цепочкам внутри того же окна. Источник пересказа выбирается случайно или по доверию W05. В контроле доступны три либо одиннадцать собственных показаний.</p><p>Откройте «Где выбор изменился» и выберите случай. Во вкладке «Истоки» нажмите на автора, чтобы увидеть путь и поля сообщения UAL. Один способ считает каждый ответ, второй идёт по ссылкам на предшественников и даёт каждому исходному показанию один голос. Ссылки в опыте полны и верны. Ошибки разных первоисточников могут зависеть от общего сбоя.</p><p>Это отдельное сравнение на заданиях W04 и ответах W05. Карта и снабжение не меняются. Параметр общего сбоя синхронизирован с W05.</p><h2>W07 · Доверие к авторам</h2><p>Выбор прогона меняет начальное число W04–W07. Выберите прогон 2 для примера сверки с двумя авторами или 1 для примера личного расхождения. Нажмите «Во время слуха», затем «Разобрать отзывы». Посёлок оценивает энергостанцию по доступным сейчас отзывам. «До удаления» показывает окно 36, когда все шесть вымышленных отзывов ещё в пределах срока хранения. Управление слухом находится в W06.</p><p>При проверке отзыва агент сначала берёт большинство своих сверок по той же теме за последние 15 окон. Если перевеса нет, в расширенном режиме нужны два других автора с одинаковым знаком большинства. Каждый автор даёт один голос. Отзывы без опоры не меняют вес. За каждое превышение числа расхождений над совпадениями вес автора уменьшается вдвое. Все его доступные отзывы пересчитываются с этим весом.</p><p>Совпадение мнений не гарантирует истинности сведений. При выборе агент не видит пометку о вымысле. Контроль без слуха используется для сравнения. W07 не меняет поставки и сверки предыдущих опытов.</p><h2>W06 · Социальная память</h2><p>Выберите «Волна слухов», затем «Водозабор» в отзывах посёлка. В окне 30 видны отрицательные отзывы энергостанции. «После слухов» переносит в окно 42. В этот момент все вымышленные отзывы уже истекли.</p><p>После сверки W05 автор отправляет отзыв в обе стороны по кольцу. Копия проходит один узел за 6 часов и максимум 9 переходов. Агент выбирает из восьми источников за пределами своих прямых контактов. При равных оценках выбор случаен. В таблице сравнивается частота выбора ненадёжного источника. Это отдельное задание без влияния на W05 и снабжение.</p><p>Вес отзыва убывает на 10% за окно после первого шага. В возрасте 16 окон отзыв удаляется. Оценка равна (1 + вес положительных) / (2 + общий вес). Сравните учёт отзыва один раз с подсчётом всех копий. В окнах 21–26 в режиме слуха энергостанция добавляет по одному вымышленному отрицательному отзыву о водозаборе. Параметры сверки и общих ошибок W05 влияют на реальные отзывы.</p><h2>W05 · Доверие</h2><p>В этой задаче три источника имеют копии показаний из заданий W04. Два находятся рядом на кольце, третий напротив. У шести источников вероятность ошибки 65%, у остальных 5%. В день 16 группы меняются местами. В режиме общего сбоя в 15% заданий все три копии одновременно неверны. Для остальных заданий ошибки независимы. Неверные копии одного показания совпадают.</p><p>Агент видит результат сверки только для своего выбранного ответа и только при назначенной проверке, начиная со следующего окна. Числа удачных и неудачных сверок убывают на 8% за окно. Доверие равно (1 + удачные) / (2 + все). В 10% случаев агент пробует случайный источник, иначе выбирает максимальное доверие. При равенстве выбор случаен.</p><p>Откройте «Разобрать ошибки» и выберите событие. Наблюдателю доступны исходное показание, оценки и три возможных ответа. Сравниваем точность выбора с одним случайным ответом и голосованием трёх. Для голосования нужно три ответа. Расходы на него и сверку в W04 не входят. Снабжение W02 не меняется.</p><h2>W04 · Общая память</h2><p>Каждые пять дней берём шесть последних доставленных показаний W02. Каждые шесть часов все независимо ищут по одному случайному показанию из этого набора. Это отдельная архивная задача. Обмен W04 проходит внутри окна по собственному каналу и не влияет на снабжение. Отключение связи на карте касается W02.</p><p>Выберите «Кто у кого спрашивает» или «Обмен». Если своей записи нет, агент оценивает цену запроса. Из двух соседей по кольцу он предпочитает того, кто помог раньше. При отсутствии ответа он восстанавливает показание из архива. Номер исходного пакета передаётся в поле v запроса и reply ответа. Разверните строку запроса для просмотра байтов.</p><p>Поиск стоит 1, запрос и ответ ещё по 1, чтение архива 10. Хранение оплачивается за запись в конце каждого окна. Связь оплачивается за 1000 байт. Контроль без обмена получает те же задания.</p><p>Оценка записи за окно уменьшается на 20%. За собственное обращение прибавляется 1, за получение от соседа 0,15, за каждый ответ соседу 1. Остаются лучшие записи с оценкой не ниже половины цены хранения. В начале пятидневки память очищается.</p><h2>W03 · Индивидуальное обучение</h2><p>Поверх W02 двенадцать агентов раз в 6 часов независимо выбирают одну тему проверки копий доставленных пакетов. Службы включают погоду и энергетику. Для каждой темы очередь делится по кругу в случайном порядке. Остаток пропускается. Одна проверка означает декодирование и сверку полей. Результаты не влияют на снабжение и трафик.</p><p>Агент помнит последние 6, 12 или 24 результата. Он пробует незнакомые темы, затем выбирает лучшую среднюю награду. С вероятностью 1/8 выбирает наугад. В контроле выбор всегда случайный. Лимиты касаются только проверки и её истории. Цена проверки равна 1, в режиме смены приоритета вода стоит 3 первые 15 дней, затем еда стоит 3. Агент узнаёт награду после работы.</p><p>Откройте «Все агенты» и выберите строку. В разделе «Опыт» можно открыть проверенный пакет. Время указывает конец окна. «День 16» показывает первую проверку после смены цены.</p><h2>Перевал · W02</h2><p>Выбор плана и порога пересчитывает W02 с начала суток 1. «К обучению» включает автовыбор и показывает первый выбор после четырёх проб по 12 часов. В посёлке сравниваются счета за связь и дефицит. За 100 байт обмена с посёлком начисляется 1 балл, за недостающий литр — 60, за порцию — 180. При низком запасе отправляется экстренное сообщение вне плана. После первых проб с вероятностью 1/8 выбирается случайный план.</p><p>Выберите водовоз и «Решения». Чем старше запись и быстрее менялись показания, тем выше оценка пользы проверки. Запрос отправляется выше порога, если нет незакрытого запроса и агент доступен. Порог меняет весь прогон W02. Отчёты об аварии отправляются независимо от порога. Старая запись исчезает через 6–36 часов, опыт сохраняется.</p><p>«30 суток» показывает итог. Ветка наследует порог на момент создания. В W01 связь идёт по расписанию.</p><p>Нажмите «К аварии». У механика ещё есть старый отчёт об исправном насосе. Сделайте два шага по часу и откройте новый пакет. Затем переключитесь на «Без связи».</p><p>Выберите агента на карте или в списке. Пунктир показывает пакеты в пути, жёлтый — связь выбранного агента. Сплошные линии обозначают пути и инфраструктуру.</p><p>В режиме со связью можно создать одну альтернативную ветку после выбранного часа. Новая ветка заменяет предыдущую. Пакеты в пути доходят, забытое значение может прийти снова. Снимок сохраняет одну точку воспроизведения в браузере. JSON содержит историю до текущего часа.</p><p>Обучается план рассылки, роли и физические правила заданы. Метель длится по сценарию, связь занимает 1–2 часа. Пополнение транспорта и обратный путь упрощены. У всех агентов общий словарь. Факты мира видны наблюдателю.</p>')}
function snapshot(){return {version:'W15.1',mode15,factor14,cues13,move12,stable12,part12,stream,stable,horizon,fee,decay,aware,sourceMode,cross,socialConfig,trustConfig,economy,viewControl,config,threshold,fixed,time,id,tab,mode,branch}}
try{$('restore').disabled=!localStorage.getItem('ual.w01')}catch{}
$('save').onclick=()=>{pause();try{localStorage.setItem('ual.w01',JSON.stringify(snapshot()));$('restore').disabled=false;$('status').textContent='Снимок сохранён'}catch{$('status').textContent='Хранилище недоступно'}}
$('restore').onclick=()=>{
const x=JSON.parse(localStorage.getItem('ual.w01'))
if(!['W01.1','W02.1','W03.1','W04.1','W05.1','W06.1','W07.1','W08.1','W09.1','W10.1','W11.1','W12.1','W13.1','W14.1','W15.1'].includes(x?.version))return
mode15=x.mode15??'auto'
factor14=x.factor14??4
cues13=x.cues13??'normal'
move12=x.move12??true;stable12=x.stable12??true;part12=x.part12??'full'
stream=x.stream??'same';stable=!!x.stable
horizon=x.horizon??1
fee=x.fee??2;decay=x.decay??.9;aware=x.aware??false
sourceMode=x.sourceMode??"random"
cross=x.cross??true
socialConfig=x.socialConfig??{rumor:true,dedup:true}
trustConfig=x.trustConfig??{seed:1,check:.25,common:0}
economy=x.economy??{capacity:2,rent:.5,price:1,seed:1};runs=new WeakMap()
viewControl=!!x.viewControl
if(x.config){config=x.config;runs=new WeakMap()}
if(x.threshold&&(threshold!==x.threshold||fixed!==(x.fixed??null))){threshold=x.threshold;fixed=x.fixed??null;build('adaptive')}
if(x.branch)fork(x.branch.t,x.branch.forget,x.branch.threshold||false,x.branch.fixed??null)
else{branch=null;workers.branch?.terminate();delete worlds.branch;$('scenario').options[2].disabled=true}
id=x.id;tab=x.tab;mode=x.mode;seek(x.time)
}
$('download').onclick=()=>{
pause()
const a=document.createElement('a')
a.download='UAL-World-'+mode+'-'+time+'.json'
a.href=URL.createObjectURL(new Blob([JSON.stringify({...snapshot(),names,keys,audits:current().policy?Array.from({length:Math.floor(time/6)},(_,i)=>analysisAt(worlds[mode],6*(i+1))):[],history:worlds[mode].slice(1,time+1)},(k,v)=>v instanceof Uint8Array?Array.from(v):v)],{type:'application/json'}))
a.click();setTimeout(()=>URL.revokeObjectURL(a.href),20000)
}
build('adaptive');build('online');build('offline',0);render()
})();
