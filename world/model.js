// W01. Only the environment may access global state. Controllers use local
// measurements, their own clocks and the most recent decoded reports.
const names=['Метеостанция','Энергостанция','Водозабор','Теплица А','Теплица Б','Склад','Посёлок','Водовоз','Фургон','Резерв','Механик','Электрик']
const keys=['Метель','Батарея','Запас воды','Насос','Генератор','Запас еды','Вода в посёлке','Еда в посёлке','Урожай','Груз','В пути','Питание','Полив','Задание','Урожай Б']
const units=['',' кВт·ч',' л','','',' порц.',' л',' порц.',' порц.',' ед.',' ч','','','',' порц.']
const fmt=(k,v)=>v==null?'нет данных':k===0?(v?'да':'нет'):[3,4].includes(k)?(v?'исправен':'авария'):[11,12].includes(k)?(v?'есть':'нет'):k===13?['ожидание','вода','еда','ремонт'][v]:v+units[k]
function frame(p){
 const xs=[p.kind||1,p.t,p.from,p.to,p.k,p.v]
 if(p.kind===3)xs.push(p.reply)
 return compile('',xs.map(BigInt)).bytes
}
function receive(bytes){
 const b=new DataView(Uint8Array.from(bytes).buffer)
 const xs=decode({length:b.byteLength,readUInt16BE:i=>b.getUint16(i),readUInt32BE:i=>b.getUint32(i)}).map(Number)
 const [version,t,from,to,k,v,reply]=xs
 if(![1,2,3].includes(version)||xs.length!==(version===3?7:6)||!names[from]||!names[to]||!keys[k]||!Number.isSafeInteger(v))throw Error('W01 packet')
 return version===1?{t,from,to,k,v}:{t,from,to,k,v,kind:version,reply}
}
function start(adaptive=false,fixed=null){
 return {policy:adaptive?initialPolicy(adaptive===true?4:adaptive,fixed):null,t:0,water:300,tank:180,food:72,stock:140,battery:75,pump:1,gen:1,storm:0,
  lostWater:0,lostFood:0,bytes:0,count:0,trips:0,mem:names.map(()=>({})),queue:[],sent:[],incoming:[],events:[],
  jobs:names.map(()=>({left:0,task:0,cargo:0,duration:0})),why:names.map(()=>['Начало наблюдений',[]])}
}
function tick(prev,cut=Infinity,forget=null){
 const t=prev.t+1,s={...prev,t,mem:prev.mem.map(x=>({...x})),jobs:prev.jobs.map(x=>({...x})),
  why:[],queue:[],incoming:[],sent:[],events:[]}
 const adaptive=!!prev.policy,requests=[]
 if(adaptive){s.policy=copyPolicy(prev.policy);s.notes=names.map(()=>[])}
 const event=(id,text,type='info')=>s.events.push({id,text,type})
 if(forget&&t===forget.t+1){delete s.mem[forget.id][forget.k];event(forget.id,'Удалена запись «'+keys[forget.k]+'»','edit')}
 function put(id,k,v,from=id,at=t,msg=null){
  const old=s.mem[id][k]
  if(!old||at>=old.t)s.mem[id][k]={v,from,t:at,msg}
 }
 function reason(id,text,...used){s.why[id]=[text,used]}
 for(const p of prev.queue){
  if(p.arrive>t){s.queue.push(p);continue}
  const q=receive(p.bytes)
  if(adaptive&&q.kind===2)requests.push({...q,id:p.id})
  else{
   const old=s.mem[q.to][q.k]
   put(q.to,q.k,q.v,q.from,q.t,p.id)
   if(adaptive)learnReport(s.policy,q.to,q.k,old,q,q.reply)
  }
  s.incoming.push(p)
 }
 if(adaptive)expire(s)
 function send(from,to,k,v,kind=1,reply=0){
  if(t>cut)return
  const p={t,from,to,k,v,arrive:t+1+s.storm,id:t*100+s.sent.length+1}
  if(kind!==1){p.kind=kind;if(reply)p.reply=reply}
  p.bytes=Uint8Array.from(frame(p));p.size=p.bytes.length
  s.bytes+=p.size;s.count++
  s.sent.push(p);s.queue.push(p);return p
 }
 const h=(t-1)%24,day=Math.floor((t-1)/24)
 s.storm=Number((t>=29&&t<40)||(day%5===3&&h<14))
 put(0,0,s.storm)
 reason(0,s.storm?'Метель замедляет связь и рейсы':'Видимость хорошая',0)
 if(t===1||s.storm!==prev.storm||(!adaptive&&t%12===0))for(let i=7;i<=11;i++)send(0,i,0,s.storm)
 if(t%144===32){s.pump=0;event(2,'Остановка насоса','fault')}
 if(t%216===83){s.gen=0;event(1,'Отказ генератора','fault')}
 for(let i=7;i<=11;i++){
  const j=s.jobs[i]
  if(!j.left)continue
  if(--j.left===0){
   if(i>=10){
    const broken=!(i===10?s.pump:s.gen)
    j.last=t; if(i===10)s.pump=1;else s.gen=1
    if(broken)event(i,i===10?'Насос восстановлен':'Генератор восстановлен','repair')
    else event(i,'Осмотр завершён · исправно')
   }else{
    if(j.task===1)s.tank+=j.cargo;else s.food+=j.cargo
    event(i,'Доставлено '+j.cargo+(j.task===1?' л':' порций'))
   }
   j.task=0;j.cargo=0
  }
 }
 // Local supply bus. A running pump consumes 3 units. Each farm needs 2.
 s.battery=Math.min(120,s.battery+s.gen*(s.storm?4:8))
 const pumpPower=s.battery>=3&&s.pump&&s.water<600
 if(pumpPower){s.battery-=3;s.water=Math.min(600,s.water+40)}
 for(let i=3;i<=4;i++){
  const power=Number(s.battery>=2),wet=Number(s.water>=4)
  const harvest=power&&wet?(i===3?5:4):0
  if(harvest){s.battery-=2;s.water-=4;s.stock=Math.min(360,s.stock+harvest)}
  put(i,11,power);put(i,12,wet);put(i,8,harvest)
  reason(i,harvest?'Передать на склад '+harvest+' порц.':'Рост остановлен',11,12)
  if(adaptive?prev.mem[i][8]?.v!==harvest:t%4===1||!harvest)send(i,5,i===3?8:14,harvest)
  if(adaptive)s.notes[i].push(prev.mem[i][8]?.v!==harvest?'Урожай изменился · сообщить складу':'Урожай прежний · без рассылки')
 }
 put(1,1,s.battery);put(1,4,s.gen);put(2,3,s.pump)
 reason(1,s.gen?'Поддерживать энергоснабжение':'Работа от батареи',4,1)
 reason(2,!s.pump?'Ожидать ремонт':pumpPower?'Пополнить резервуар':'Подача приостановлена',3,2)
 if((adaptive?t===1:t%6===1)||prev.pump!==s.pump)send(2,10,3,s.pump)
 if((adaptive?t===1:t%6===1)||prev.gen!==s.gen)send(1,11,4,s.gen)
 for(let i=10;i<=11;i++){
  const j=s.jobs[i],k=i===10?3:4,m=s.mem[i],report=m[k]
  if(j.left)reason(i,'Продолжить выезд',10,13)
  else if(report?.v===0&&report.t>(j.last||0)||t%24===(i===10?0:12)){
   j.left=j.duration=3+2*s.storm;j.task=3;j.last=t
   reason(i,report?.v===0&&report.t> (prev.jobs[i].last||0)?'Выезд по сообщению об аварии':'Плановый обход раз в сутки',k)
   event(i,s.why[i][0])
  }else reason(i,'Ожидать сигнал или плановый обход',k)
  put(i,10,j.left);put(i,13,j.task)
 }
 const drink=h>=7&&h<21?23:14,meal=h>=7&&h<21?8:4
 const dw=Math.max(0,drink-s.tank),df=Math.max(0,meal-s.food)
 s.lostWater+=dw;s.lostFood+=df;s.tank=Math.max(0,s.tank-drink);s.food=Math.max(0,s.food-meal)
 if(dw||df)event(6,'Не хватило '+dw+' л и '+df+' порц.','short')
 put(6,6,s.tank);put(6,7,s.food)
 reason(6,'Потребность за час · '+drink+' л и '+meal+' порц.',6,7)
 if(adaptive)settlement(s,dw,df,send)
 else if(t%2===1){
  for(const i of [7,9])send(6,i,6,s.tank)
  for(const i of [8,9])send(6,i,7,s.food)
 }
 for(let i=7;i<=9;i++){
  const j=s.jobs[i],m=s.mem[i]
  if(j.left)reason(i,'Рейс продолжается',10,9,13)
  else{
   const w=m[6]?.v,f=m[7]?.v
   const water=w===undefined?t%7===0:w<(m[0]?.v?160:115),food=f===undefined?t%7===0:f<(m[0]?.v?56:42)
   const task=i===7?(water?1:0):i===8?(food?2:0):w<55?1:f<18?2:0
   const used=i===7?[6,0]:i===8?[7,0]:[6,7]
   if(task){
    const cargo=Math.min(task===1?s.water:s.stock,task===1?128:42)
    if(cargo){
     if(task===1)s.water-=cargo;else s.stock-=cargo
     j.task=task;j.cargo=cargo;j.left=j.duration=2+s.storm*2;s.trips++
     event(i,'Отправлен груз · '+cargo+(task===1?' л':' порц.'))
    }
    reason(i,cargo?(task===1?'Везти воду':'Везти еду')+(i!==9&&m[used[0]]===undefined?' по расписанию':' по данным о запасах'):'На погрузке нет ресурса',...used,9)
   }else reason(i,i===9?'Резерв при запасах ниже 55 л или 18 порций':'Порог '+(i===7?(m[0]?.v?'160 л':'115 л'):(m[0]?.v?'56 порций':'42 порции'))+' · без данных рейс каждые 7 ч',...used)
  }
  put(i,9,j.cargo);put(i,10,j.left);put(i,13,j.task)
 }
 put(2,2,s.water);put(5,5,s.stock);reason(5,'Принять урожай и выдать груз',5)
 if(adaptive){
  for(const i of [0,1,2])s.notes[i].push(s.sent.some(q=>q.from===i)?'Новое состояние · отправка':'Нет изменения · без рассылки')
  finishPolicy(s,send,requests)
 }
 return s
}
