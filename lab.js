(()=>{
const el=id=>document.getElementById(id),lab=el('lab')
const escape=t=>String(t).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
const states=['Нет данных','Истина','Ложь','Оба свидетельства'],index=v=>v[0]+2*v[1]
const badge=(v,full=false)=>'<span class="bit s'+index(v)+'">'+v.join('')+(full?' · '+states[index(v)]:'')+'</span>'
const defaults=()=>({revision:0,frames:[...seeds],names:{'1.8':'ИЛИ','2.9':'Импликация','3.10':'Исключающее ИЛИ','4.8':'И'},facts:[],runs:[]})
let db,base=defaults(),d=dictionary(base.frames),page=experimentId()?'exp':'logic',key='3.10',a=1,b=2,fa='',fb='',timer,busy=false
const name=k=>escape(base.names[k]||'Операция')+' · '+k
function message(s){clearTimeout(timer);el('notice').textContent=s;timer=setTimeout(()=>el('notice').textContent='',5000)}
const errors={invalid:'Повреждённый кадр UAL',shape:'Нужен профиль 116 с параметрами A и B',missing:'Не хватает зависимого определения',conflict:'Ключ уже связан с другим определением',cycle:'Циклическая ссылка',duplicate:'Два одинаковых ключа в пакете'}
function error(e){message(errors[e.message]||e.message||'Ошибка данных')}
async function open(){
 db=await new Promise((resolve,reject)=>{
  const req=indexedDB.open('ual-studio-116',1)
  req.onupgradeneeded=()=>req.result.createObjectStore('workspace')
  req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)
 })
 const req=db.transaction('workspace').objectStore('workspace').get('main')
 const value=await new Promise((res,rej)=>{req.onsuccess=()=>res(req.result);req.onerror=()=>rej(req.error)})
 if(value){d=dictionary(value.frames);base=value}
 el('dbstate').textContent='●  IndexedDB'
}
async function change(fn,after=()=>{}){
 if(busy)return
 busy=true
 try{
  const next=structuredClone(base);fn(next)
  const updated=dictionary(next.frames)
  next.revision++
  if(db)await new Promise((resolve,reject)=>{
   const tx=db.transaction('workspace','readwrite'),store=tx.objectStore('workspace'),req=store.get('main')
   req.onsuccess=()=>{if((req.result?.revision||0)!==base.revision)tx.abort();else store.put(next,'main')}
   tx.oncomplete=resolve;tx.onabort=()=>reject(Error('Запись отменена. Обновите страницу и проверьте свободное место.'))
  })
  base=next;d=updated;after();render();message(db?'Сохранено в IndexedDB':'Только в памяти. Скачайте копию.')
 }catch(e){error(e)}finally{busy=false}
}
function download(filename,content){
 const url=URL.createObjectURL(new Blob([content])),link=document.createElement('a')
 link.href=url;link.download=filename;link.click();setTimeout(()=>URL.revokeObjectURL(url),3000)
}
const option=(val,text,current)=>'<option value="'+escape(val)+'" '+(val===current?'selected':'')+'>'+text+'</option>'
const options=(i,f='')=>states.map((s,j)=>option(''+j,states70[j].join('')+' · '+s,f?'':String(i))).join('')+base.facts.map(x=>option(x.id,escape(x.text)+' · '+states70[x.state].join(''),f)).join('')
const getFact=id=>base.facts.find(x=>x.id===id)
const title=(t,extra='')=>'<div class="row"><h1>'+t+'</h1>'+extra+'</div>'
function render(){
 document.querySelectorAll('nav button').forEach(btn=>btn.classList.toggle('active',page===btn.dataset.page))
 for(let id of ['struct','save','structHelp'])el(id).hidden=page!=='struct'
 lab.hidden=page==='struct'||page==='exp'
 showExperiments(page==='exp')
 if(page==='logic')logic()
 if(page==='dict')dict()
 if(page==='db')database()
}
function tree(n,depth=0,body=false){
 const isCall=n.label.includes('.'),label=isCall?name(n.label):n.label
 const head='<span class="step '+(!n.kids.length?'leaf':'')+'">'+(body?'<small>Тело</small>':'')+label+badge(n.value)+'</span>'
 if(!n.kids.length)return head
 return '<details '+(depth<4?'open':'')+'><summary>'+head+'</summary><ul>'+n.kids.map(x=>'<li>'+tree(x,depth+1)+'</li>').join('')+(n.inner?'<li>'+tree(n.inner,depth+1,true)+'</li>':isCall?'<li><small>Готовая таблица вызова</small></li>':'')+'</ul></details>'
}
function logic(){
 const out=d.trace(key,states70[a],states70[b])
 let matrix='<span>A / B</span>'+states70.map(x=>'<span>'+x.join('')+'</span>').join('')
 states70.forEach((x,i)=>{
  matrix+='<span>'+x.join('')+'</span>'
  states70.forEach((y,j)=>{
   const v=d.call(key,x,y)
   matrix+='<button data-cell="'+i+j+'" class="bit s'+index(v)+(a===i&&b===j?' picked':'')+'" title="A = '+x.join('')+', B = '+y.join('')+'">'+v.join('')+'</button>'
  })
 })
 lab.innerHTML=title('Логический вывод','<span class="tag push">Профиль 116</span>')+
 `<div class="grid"><div><section><div class="bar">Параметры</div><div class="pad">
 <label>Операция<select id="op">${[...d.rows.keys()].map(k=>option(k,name(k),key)).join('')}</select></label>
 <label>Аргумент A<select id="argA">${options(a,fa)}</select></label><label>Аргумент B<select id="argB">${options(b,fb)}</select></label>
 <div class="row">${badge(out.value,true)}<button class="green push" id="record">Сохранить</button></div></div></section>
 <section><div class="bar">Таблица результатов</div><div class="pad"><div class="matrix">${matrix}</div>
 <p>Строки задают A, столбцы — B. Нажмите на ячейку, чтобы разобрать результат.</p>
 <div class="row">${states70.map(x=>badge(x,true)).join('')}</div></div></section></div>
 <section><div class="bar">Дерево вычисления<button class="plain push" id="toggle">Развернуть всё</button></div>
 <div class="pad"><code>${pretty(d.rows.get(key)[2])}</code><p>Первый бит показывает свидетельство за, второй — против. Под вызовом показаны аргументы и вычисление тела с их значениями.</p></div>
 <div class="tree">${tree(out)}</div><div class="info">NOT(p,n) = (n,p)　 ·　 AND = (p₁ ∧ p₂, n₁ ∨ n₂)</div></section></div>`
 el('op').onchange=e=>{key=e.target.value;logic()}
 for(const id of ['argA','argB'])el(id).onchange=e=>{
  const val=e.target.value,f=getFact(val),i=f?f.state:+val
  if(id==='argA'){a=i;fa=f?.id||''}else{b=i;fb=f?.id||''}logic()
 }
 lab.querySelectorAll('[data-cell]').forEach(btn=>btn.onclick=()=>{[a,b]=btn.dataset.cell.split('').map(Number);fa=fb='';logic()})
 el('toggle').onclick=e=>{const expand=e.target.textContent==='Развернуть всё';lab.querySelectorAll('details').forEach(t=>t.open=expand);e.target.textContent=expand?'Свернуть всё':'Развернуть всё'}
 el('record').onclick=()=>change(x=>x.runs.unshift({id:crypto.randomUUID(),key,a,b,fa,fb,time:Date.now(),result:index(out.value)}))
}
function dict(){
 let i=1;while(d.rows.has('5.'+i))i++
 lab.innerHTML=title('Словарь','<button id="upload" class="push">Импорт .ual</button><input type="file" hidden id="packet" accept=".ual">')+
 `<div class="grid"><section><div class="bar">Определения <small class="push">${d.rows.size}</small></div>
 ${[...d.rows].map(([k,r])=>'<div class="entry '+(key===k?'current':'')+'"><button class="plain" data-key="'+k+'">'+name(k)+'</button><code>'+pretty(r[2])+'</code></div>').join('')}</section>
 <div><section><div class="bar">Новое определение<button class="plain push" id="duplicate">Копировать ${key}</button></div>
 <div class="pad"><div class="row"><label>Ключ источника и операции<input id="key" value="5.${i}" maxlength="39"></label><label>Название в Studio<input maxlength="60" id="alias" placeholder="Например, НЕ-И"></label></div>
 <label>Формула<textarea id="formula" maxlength="12000" spellcheck="false">NOT(AND(A, B))</textarea></label>
 <p>Используйте оба параметра A и B. Доступны NOT(A), AND(A, B) и вызовы по ключу, например 1.8(A, B). Для изменения скопируйте определение и задайте новый ключ.</p>
 <div class="row"><button id="check">Проверить</button><button class="green" id="add">Добавить в словарь</button></div><p id="feedback" role="status"></p></div></section>
 <section><div class="bar">Выбрано</div><div class="pad"><div class="title">${name(key)}</div><p><code>${pretty(d.rows.get(key)[2])}</code></p>
 <div class="row"><button id="try">Открыть в логике</button><button id="export">Экспорт .ual</button></div><p>Пакет 116 включает все зависимости. Названия остаются в локальной базе. Импортируйте пакеты только из доверенных источников.</p></div></section></div></div>`
 lab.querySelectorAll('[data-key]').forEach(btn=>btn.onclick=()=>{
  const fields=['key','alias','formula'].map(id=>el(id).value);key=btn.dataset.key;dict();['key','alias','formula'].forEach((id,i)=>el(id).value=fields[i])
 })
 el('duplicate').onclick=()=>{el('formula').value=pretty(d.rows.get(key)[2]);el('alias').value=((base.names[key]||key)+' · копия').slice(0,60);el('feedback').textContent=''}
 el('try').onclick=()=>{page='logic';render()}
 el('export').onclick=()=>{try{const hex=d.closure(key);download(key+'.ual',Uint8Array.from(hex.match(/../g),s=>parseInt(s,16)))}catch(e){error(e)}}
 for(const id of ['key','alias','formula'])el(id).oninput=()=>el('feedback').textContent=''
 for(const id of ['add','check'])el(id).onclick=()=>{
  try{
   const k=el('key').value.trim(),alias=el('alias').value.trim()
   if(!/^(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(k))throw Error('Укажите ключ в формате 5.1')
   if(d.rows.has(k))throw Error('Выберите свободный ключ')
   const hex=pack116([[...k.split('.').map(BigInt),parseBody(el('formula').value)]])
   const temp=dictionary([...base.frames,hex])
   if(id==='check'){el('feedback').textContent='Определение корректно. Для текущих A и B результат '+temp.call(k,states70[a],states70[b]).join('');return}
   change(x=>{x.frames.push(hex);x.names[k]=alias||'Операция'},()=>key=k)
  }catch(e){el('feedback').textContent=errors[e.message]||e.message}
 }
 el('upload').onclick=()=>el('packet').click()
 el('packet').onchange=async e=>{
  const f=e.target.files[0];if(!f)return
  try{
   if(f.size>262144)throw Error('Кадр больше 256 КиБ')
   const hex=hexOf(new Uint8Array(await f.arrayBuffer()))
   const next=dictionary([...base.frames,hex]),k=[...next.rows.keys()].find(x=>!d.rows.has(x))
   if(!k)return message('Все определения уже в базе')
   change(x=>x.frames.push(hex),()=>key=k)
  }catch(e){error(e)}finally{e.target.value=''}
 }
}
function database(){
 lab.innerHTML=title('База данных','<button id="backup" class="push">Скачать копию</button><button id="restore">Импорт JSON</button><input type="file" hidden id="json" accept=".json">')+
 `<p>${db?'Данные хранятся в IndexedDB этого браузера.':'Сейчас данные хранятся только в памяти.'} При переходе на другой сайт скачайте копию здесь и импортируйте её на новом сайте. Копия содержит словарь, наблюдения и историю. Импорт объединяет записи по идентификатору.</p>
 <div class="grid"><div><section><div class="bar">Новое наблюдение</div><div class="pad">
 <label>Утверждение<input id="fact" maxlength="160" placeholder="Например, датчик активен"></label>
 <label>Свидетельства<select id="evidence">${optionsOnly()}</select></label>
 <label>Источник<input id="source" maxlength="120" placeholder="Необязательно"></label>
 <button id="newFact" class="green">Добавить</button></div></section>
 <section><div class="bar">Наблюдения <small class="push">${base.facts.length}</small></div>
 ${base.facts.map(f=>'<div class="entry">'+escape(f.text)+'<p>'+escape(f.source)+' · '+stamp(f.time)+'</p><div class="row">'+badge(states70[f.state],true)+'<button data-f="'+f.id+'" data-arg="A">В A</button><button data-f="'+f.id+'" data-arg="B">В B</button></div></div>').join('')||'<p class="pad">Добавьте наблюдение, чтобы выбрать его в качестве A или B.</p>'}</section></div>
 <section><div class="bar">Сохранённые выводы <small class="push">${base.runs.length}</small></div>
 ${base.runs.map(r=>'<div class="entry"><div class="row">'+name(r.key)+'<small class="push">'+stamp(r.time)+'</small></div><p>A · '+escape(getFact(r.fa)?.text||'')+' '+badge(states70[r.a])+'　 B · '+escape(getFact(r.fb)?.text||'')+' '+badge(states70[r.b])+'</p><div class="row">'+badge(states70[r.result],true)+'<button class="push" data-run="'+r.id+'">Открыть вывод</button></div></div>').join('')||'<div class="pad">Пока нет сохранённых выводов.<p>Выберите операцию и входные данные в разделе «Логика», затем нажмите «Сохранить».</p><button id="start">Перейти к логике</button></div>'}</section></div>`
 function optionsOnly(){return states.map((s,i)=>option(i,states70[i].join('')+' · '+s,1)).join('')}
 function stamp(time){return escape(new Date(time).toLocaleString('ru-RU'))}
 if(el('start'))el('start').onclick=()=>{page='logic';render()}
 el('newFact').onclick=()=>{
  const text=el('fact').value.trim(),source=el('source').value.trim(),state=+el('evidence').value
  if(!text)return message('Введите утверждение')
  change(x=>x.facts.unshift({id:crypto.randomUUID(),text,source,state,time:Date.now()}))
 }
 lab.querySelectorAll('[data-f]').forEach(btn=>btn.onclick=()=>{
  const f=getFact(btn.dataset.f)
  if(btn.dataset.arg==='A'){a=f.state;fa=f.id}else{b=f.state;fb=f.id}
  page='logic';render()
 })
 lab.querySelectorAll('[data-run]').forEach(btn=>btn.onclick=()=>{
  const r=base.runs.find(x=>x.id===btn.dataset.run);({a,b,fa,fb,key}=r);page='logic';render()
 })
 el('backup').onclick=()=>download('UAL-Studio-'+Date.now()+'.json',JSON.stringify({format:'studio116',...base}))
 el('restore').onclick=()=>el('json').click()
 el('json').onchange=async e=>{
  const file=e.target.files[0];if(!file)return
  try{
   if(file.size>16000000)throw Error('Лимит импорта 16 МБ')
   const obj=JSON.parse(await file.text())
   change(x=>merge(x,obj))
  }catch(e){error(e)}finally{e.target.value=''}
 }
}
function merge(x,obj){
 function valid(test){if(!test)throw Error('Некорректная копия или конфликт записей')}
 valid(obj.format==='studio116'&&['frames','facts','runs'].every(k=>Array.isArray(obj[k])))
 x.frames=[...new Set([...x.frames,...obj.frames])]
 const next=dictionary(x.frames)
 for(const k of next.rows.keys())if(!x.names[k]&&typeof obj.names?.[k]==='string')x.names[k]=obj.names[k].slice(0,60)
 const state=i=>Number.isInteger(i)&&i>=0&&i<4
 const facts=new Map(x.facts.map(f=>[f.id,f]))
 for(const group of ['facts','runs']){
  const ids=new Map(x[group].map(r=>[r.id,r]))
  for(const r of obj[group]){
   valid(typeof r.id==='string'&&/^[0-9a-f-]{36}$/.test(r.id)&&Number.isFinite(r.time))
   if(group==='facts'){valid(typeof r.source==='string'&&typeof r.text==='string'&&state(r.state));facts.set(r.id,r)}
   else{
    valid(next.rows.has(r.key)&&state(r.a)&&state(r.b)&&['a','b'].every(t=>r['f'+t]===''||facts.get(r['f'+t])?.state===r[t]))
    valid(index(next.call(r.key,states70[r.a],states70[r.b]))===r.result)
   }
   valid(!ids.has(r.id)||JSON.stringify(ids.get(r.id))===JSON.stringify(r));ids.set(r.id,r)
  }
  x[group]=[...ids.values()].sort((a,b)=>b.time-a.time)
 }
}
document.querySelectorAll('nav button').forEach(btn=>btn.onclick=()=>{page=btn.dataset.page;render()})
window.addEventListener('hashchange',()=>{if(experimentId()){page='exp';render()}})
open().catch(()=>{db=null;el('dbstate').textContent='Только память';message('IndexedDB недоступна. Скачайте копию перед выходом.')}).finally(render)
})()
