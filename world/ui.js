'use strict'
const $=id=>document.getElementById(id),end=720,worlds={},workers={},when=t=>'День '+(1+Math.floor((t-1)/24))+' · '+String((t-1)%24).padStart(2,'0')+':00'
let time=34,id=10,tab='mem',mode='online',branch=null,timer=null,net=true
const current=()=>worlds[mode]?.[time],show=(s)=>{$('body').innerHTML=s;if(!$('modal').open)$('modal').showModal()}
function build(run,cut=Infinity,forget=null){
 workers[run]?.terminate()
 const worker=workers[run]=new Worker('worker.js')
 worlds[run]=[null]
 worker.onmessage=e=>{
  if(worker!==workers[run])return
  worlds[run].push(...e.data.batch)
  if(worlds[run].length>end)worker.terminate()
  render()
 }
 worker.onerror=()=>{$('status').textContent='Ошибка запуска. Перезагрузите страницу.'}
 worker.postMessage({run,cut,forget})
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
function packet(n){
 pause()
 const p=packetById(n),bytes=Array.from(p.bytes),q=receive(bytes),hex=bytes.map(x=>x.toString(16).padStart(2,'0')).join(' ')
 const text=r=>keys[r.k]+' · '+fmt(r.k,r.v)
 show('<small>W01　/　'+bytes.length+' байт</small><h2>Пакет №'+n+'</h2><p>'+names[p.from]+' → '+names[p.to]+'</p><p>Отправлен '+when(p.t)+'<br>'+(time>=p.arrive?'Доставлен ':'Ожидается ')+when(p.arrive)+'</p><b>Отправитель</b><p>'+text(p)+'</p><b>Получатель</b><p>'+(time>=p.arrive?text(q):'В пути · память не обновлена')+'</p><b>Структура UAL</b><code>[1, '+[q.t,q.from,q.to,q.k,q.v].join(', ')+']</code><small>Версия, час, источник, адресат, код признака, значение. Общий словарь W01.</small><details><summary>Исходные байты · HEX</summary><code>'+hex+'</code></details><p><button data-jump="'+p.t+'" data-id="'+p.from+'">К отправке</button> <button data-jump="'+p.arrive+'" data-id="'+p.to+'" '+(p.arrive>end?'disabled':'')+'>К получению</button></p>')
}
function truth(s,k){return [s.storm,s.battery,s.water,s.pump,s.gen,s.stock,s.tank,s.food,s.mem[3][8].v,null,null,null,null,null,s.mem[4][8].v][k]}
function facts(s,only){
 return Object.entries(s.mem[id]).filter(([k])=>!only||only.includes(+k)).sort((a,b)=>b[1].t-a[1].t).map(([key,r])=>{
  const k=Number(key),real=truth(s,k)
  return '<div class="entry"><div class="item"><b>'+keys[k]+'</b><span class="accent">'+fmt(k,r.v)+'</span></div><small>'+(r.msg?names[r.from]:'Своё наблюдение')+' · возраст '+(time-r.t)+' ч</small>'+
  (r.msg?'<br><small class="'+(real!==r.v?'warn':'')+'">В мире сейчас · '+fmt(k,real)+'</small><br>'+openButton(packetById(r.msg))+(mode==='online'&&time<end?'<button data-forget="'+k+'">Забыть в ветке</button>':''):'')+'</div>'
 }).join('')
}
function inspect(s){
 const [action,used]=s.why[id]
 let html='<div class="note"><small>Действие · '+when(time)+'</small>'+action+'</div>'
 if(tab==='mem'){
  html+='<div class="item"><small>Текущие записи · '+Object.keys(s.mem[id]).length+'</small><button id="past">Что изменилось?</button></div>'+facts(s)
 }else if(tab==='mail'){
  const messages=[]
  for(let t=time;t>=1;t--){
   const w=worlds[mode][t]
   for(const p of [...w.incoming.filter(p=>p.to===id),...w.sent.filter(p=>p.from===id)]){
    messages.push('<button class="msg" data-packet="'+p.id+'"><small>'+when(t)+' · №'+p.id+' · '+p.size+' Б</small>'+(p.from===id?'↗ '+names[p.to]:'↙ '+names[p.from])+' · '+keys[p.k]+' <b>'+fmt(p.k,p.v)+'</b></button>')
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
 if(!s)return
 $('agentId').textContent='АГЕНТ '+String(id).padStart(2,'0')
 $('weather').innerHTML=(s.storm?'❄ Метель':'◉ Ясно')+' · '+s.queue.length+' в пути'
 paint(s,id,net)
 $('kpis').innerHTML=[['Вода у жителей',s.tank+' л'],['Еда у жителей',s.food+' порц.'],['Батарея',s.battery+' кВт·ч'],['Насос',s.pump?'Работает':'Авария']].map(([a,b])=>'<div><small>'+a+'</small><b>'+b+'</b></div>').join('')
 $('cut').disabled=mode!=='online'||time===end
 $('comparison').innerHTML='<table><tr><th>Режим</th><th>Нехватка, л</th><th>Порций</th><th>Рейсы</th><th>Байт</th></tr>'+Object.entries(worlds).map(([k,rows])=>{
  const w=rows[time]
  return w?'<tr class="'+(mode===k?'accent':'')+'"><td>'+({online:'Связь',offline:'Без связи',branch:'Ветка'})[k]+'</td><td>'+w.lostWater+'</td><td>'+w.lostFood+'</td><td>'+w.trips+'</td><td>'+w.bytes.toLocaleString('ru')+'</td></tr>':''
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
function fork(t,forget){
 pause();branch={t,forget};mode='branch'
 $('scenario').options[2].disabled=false
 build(mode,forget?Infinity:t,forget)
 seek(t+1)
}
function select(i){pause();id=i;tab='mem';render();if(innerWidth<=760)document.querySelector('.inspector').scrollIntoView({block:'start'})}
document.addEventListener('click',e=>{
 const b=e.target.closest('button,[data-agent]')
 if(!b)return
 const d=b.dataset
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
$('incident').onclick=()=>{id=10;tab='mem';seek(32)}
$('filter').onchange=render
$('scenario').onchange=e=>{mode=e.target.value;seek(time)}
$('cut').onclick=()=>fork(time,null)
$('net').onclick=()=>{net=!net;$('net').setAttribute('aria-pressed',String(net));render()}
$('close').onclick=()=>$('modal').close()
$('guide').onclick=()=>{pause();show('<h2>Перевал · W01</h2><p>Нажмите «К аварии». У механика ещё есть старый отчёт об исправном насосе. Сделайте два шага по часу и откройте новый пакет. Затем переключитесь на «Без связи».</p><p>Выберите агента на карте или в списке. Пунктир показывает пакеты в пути, жёлтый — связь выбранного агента. Сплошные линии обозначают пути и инфраструктуру.</p><p>В режиме со связью можно создать одну альтернативную ветку после выбранного часа. Новая ветка заменяет предыдущую. Пакеты в пути доходят, забытое значение может прийти снова. Снимок сохраняет одну точку воспроизведения в браузере. JSON содержит историю до текущего часа.</p><p>Это модель с заданными правилами. Метель длится по сценарию, связь занимает 1–2 часа. Пополнение транспорта и обратный путь упрощены. У всех агентов общий словарь. Факты мира видны наблюдателю.</p>')}
function snapshot(){return {version:'W01.1',time,id,tab,mode,branch}}
try{$('restore').disabled=!localStorage.getItem('ual.w01')}catch{}
$('save').onclick=()=>{pause();try{localStorage.setItem('ual.w01',JSON.stringify(snapshot()));$('restore').disabled=false;$('status').textContent='Снимок сохранён'}catch{$('status').textContent='Хранилище недоступно'}}
$('restore').onclick=()=>{
 const x=JSON.parse(localStorage.getItem('ual.w01'))
 if(x?.version!=='W01.1')return
 if(x.branch)fork(x.branch.t,x.branch.forget)
 else{branch=null;workers.branch?.terminate();delete worlds.branch;$('scenario').options[2].disabled=true}
 id=x.id;tab=x.tab;mode=x.mode;seek(x.time)
}
$('download').onclick=()=>{
 pause()
 const a=document.createElement('a')
 a.download='UAL-World-'+mode+'-'+time+'.json'
 a.href=URL.createObjectURL(new Blob([JSON.stringify({...snapshot(),names,keys,history:worlds[mode].slice(1,time+1)},(k,v)=>v instanceof Uint8Array?Array.from(v):v)],{type:'application/json'}))
 a.click();setTimeout(()=>URL.revokeObjectURL(a.href),20000)
}
build('online');build('offline',0);render()
