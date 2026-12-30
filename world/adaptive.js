// W02. Each link keeps statistics about its own accepted reports.
// Expiration removes the observation but keeps aggregate experience.
const plans=['Ждать запросов','Вода','Еда','Вода и еда']
const subscriptions={7:[6,0],8:[7,0],9:[6,7],10:[3],11:[4]}
const owner={0:0,3:2,4:1,6:6,7:6,8:3,14:4}
function initialPolicy(threshold,fixed=null){
 return {threshold,fixed,links:{},totals:[0,0,0,0],counts:[0,0,0,0],arm:0,bill:0,seed:9702,
  requests:0,answers:0,expired:0,skipped:0,loss:[0,0],rounds:0}
}
function copyPolicy(p){
 return {...p,links:Object.fromEntries(Object.entries(p.links).map(([k,v])=>[k,{...v}])),
  totals:p.totals.slice(),counts:p.counts.slice(),loss:p.loss.slice()}
}
function link(p,i,k){
 return p.links[i+'.'+k]??={n:0,changes:0,elapsed:0,delta:0,pending:0}
}
function changeBand(k,v){
 return k===6?Math.floor(v/48):k===7?Math.floor(v/16):v
}
function learnReport(p,i,k,old,r,reply){
 const a=link(p,i,k)
 if(reply===a.pending)a.pending=0
 if(!old||old.t>=r.t)return
 const gap=r.t-old.t
 a.n++;a.elapsed+=gap
 a.changes+=Number(changeBand(k,r.v)!==changeBand(k,old.v))
 a.delta+=Math.abs(r.v-old.v)/gap
}
function risk(a,k,age){
 const rate=(1+a.changes)/(16+a.elapsed)
 const drift=((k===0||k===3||k===4 ? .04 : 1)+a.delta)/(2+a.n)
 const scale=k===6?128:k===7?42:1
 return Math.min(1,age*Math.max(rate,drift/scale))
}
function lifetime(a){return Math.max(6,Math.min(36,Math.ceil((16+a.elapsed)/(1+a.changes))))}
function expire(s){
 for(let i=0;i<names.length;i++)for(const [key,r] of Object.entries(s.mem[i])){
  if(!r.msg)continue
  const k=Number(key),a=link(s.policy,i,k)
  const limit=lifetime(a)
  if(s.t-r.t<=limit)continue
  delete s.mem[i][k];s.policy.expired++
  const text='Забыто · '+keys[k]+' · возраст '+(s.t-r.t)+' ч, предел '+limit+' ч'
  s.notes[i].push(text);s.events.push({id:i,text,type:'expire'})
 }
}
// Called only with local state, a clock and a send capability.
function ask(p,i,k,t,r,busy,send,notes){
 const a=link(p,i,k),age=r?t-r.t:0
 if(a.pending&&t-Math.floor(a.pending/100)>=5)a.pending=0
 const severity=k===0?3:k===3||k===4?6:i===9?4:8
 const value=r?risk(a,k,age)*severity:severity
 const threshold=p.threshold
 const prefix=keys[k]+' · '+(r?'возраст '+age+' ч':'нет записи')+' · оценка '+value.toFixed(2)+' / порог '+threshold
 let why=a.pending?'ждём ответ №'+a.pending:busy?'агент в пути':value<=threshold?'подождать':''
 if(!why){
  const q=send(i,owner[k],k,0,2)
  if(q){a.pending=q.id;p.requests++;why='запрос №'+q.id}
  else why='канал отключён'
 }
 notes.push(prefix+' · '+why)
}
function choosePlan(p){
 if(p.fixed!==null)return [p.fixed,'план закреплён']
 const first=p.counts.indexOf(0)
 if(first!==-1)return [first,'первая проба']
 p.seed=(Math.imul(p.seed,1664525)+1013904223)>>>0
 if(p.seed<536870912)return [(p.seed>>>16)&3,'случайная проба']
 const avg=p.totals.map((v,i)=>v/p.counts[i])
 return [avg.indexOf(Math.min(...avg)),'минимум среднего счёта']
}
function settlement(s,dw,df,send){
 const p=s.policy
 if((s.t-1)%12===0){
  const [arm,why]=choosePlan(p)
  p.arm=arm;p.bill=0
  const text='Выбор · '+plans[arm]+' · '+why
  s.notes[6].push(text);s.events.push({id:6,text,type:'plan'})
 }
 p.bill+=dw*60+df*180
 p.loss[0]=p.loss[0]*.94+dw*60;p.loss[1]=p.loss[1]*.94+df*180
 if(s.t%2===1){
  for(const [j,value,limit,targets] of [[0,s.tank,115,[7,9]],[1,s.food,42,[8,9]]]){
   const urgent=value<limit*(.55+Math.min(.45,p.loss[j]/3000))
   const enabled=!!(p.arm&(1<<j))
   if(enabled||urgent)for(const to of targets)send(6,to,6+j,value)
   else p.skipped+=2
   s.notes[6].push((j?'Еда':'Вода')+' · '+(enabled?'рассылка по плану':urgent?'низкий запас · внеплановая рассылка':'ждём запроса')+' · вес потерь '+Math.round(p.loss[j]))
  }
 }
}
function finishPolicy(s,send,requests){
 const p=s.policy
 for(const q of requests){
  const v=s.mem[q.to][q.k===14?8:q.k]?.v
  if(owner[q.k]===q.to&&v!==undefined){
   const reply=send(q.to,q.from,q.k,v,3,q.id)
   if(reply){p.answers++;s.notes[q.to].push('Ответ №'+reply.id+' на запрос №'+q.id)}
  }
 }
 for(const [key,fields] of Object.entries(subscriptions)){
  const i=Number(key)
  for(const k of fields)ask(p,i,k,s.t,s.mem[i][k],s.jobs[i].left>1,send,s.notes[i])
 }
 for(const q of s.sent)if(q.from===6||q.to===6)p.bill+=q.size/100
 if(s.t%12===0){
  p.counts[p.arm]++;p.totals[p.arm]+=p.bill;p.rounds++
  s.notes[6].push('Окно закрыто · счёт '+p.bill.toFixed(2))
 }
}
