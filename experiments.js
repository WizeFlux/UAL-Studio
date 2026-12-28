const experimentId=()=>studioLabs.find(r=>'#exp-'+r.id===location.hash)?.id
const showExperiments=(()=>{
 const host=document.getElementById('exp')
 const rows=studioLabs.slice().reverse()
 let active=rows.find(r=>r.url).id,frame,watch,resize
 const $=s=>host.querySelector(s)
 function list(){
   const q=$('input').value.trim().toLowerCase()
   const found=rows.filter(r=>(!$('#live').checked||r.url)&&(r.id+' '+r.title).toLowerCase().includes(q))
   $('aside').replaceChildren()
   $('select').replaceChildren(new Option('Выберите опыт · '+found.length,''))
   for(const r of found){
     const b=document.createElement('button')
     const code=document.createElement('code')
     code.textContent=r.id
     b.append(code,document.createTextNode(r.title))
     b.dataset.id=r.id
     b.setAttribute('aria-pressed',r.id===active)
     b.onclick=()=>select(r.id)
     $('aside').append(b)
     $('select').add(new Option(r.id+' · '+r.title,r.id))
   }
   $('select').value=found.some(r=>r.id===active)?active:''
   $('output').textContent=found.length?'Найдено '+found.length:'Совпадений нет'
 }
 function select(id){
   const r=rows.find(row=>row.id===id)
   if(!r)return
   active=id
   history.replaceState(null,'','#exp-'+id)
   list()
   $('.tag').textContent='Опыт '+id+(r.core?' · Core '+r.core:'')
   $('.name').textContent=r.title
   for(const key of ['url','pdf']){
     const a=$('.'+key)
     a.hidden=!r[key]
     if(r[key])a.href=r[key];else a.removeAttribute('href')
   }
   if(frame?.dataset.current===id){resize?.();return}
   watch?.disconnect()
   frame?.contentWindow?.pauseTape?.()
   const stage=$('.stage')
   stage.replaceChildren()
   frame=null
   if(!r.url){
     const p=document.createElement('p')
     p.className='paper'
     p.textContent=!r.pdf?'Отдельные материалы этого опыта пока не найдены.':r.pdf.includes('Foundations')?'Описание опыта входит в UAL Foundations 0.2. Откройте книгу в PDF.':'Этот опыт представлен отчётом. Откройте PDF для чтения.'
     stage.append(p);return
   }
   const f=frame=document.createElement('iframe')
   f.title=id+' · '+r.title;f.dataset.current=id
   f.onload=()=>{
     if(frame!==f)return
     const body=f.contentDocument?.body
     if(!body)return
     resize=()=>{if(frame===f&&!host.hidden)f.style.height=Math.ceil(body.getBoundingClientRect().height+24)+'px'}
     watch=new ResizeObserver(resize);watch.observe(body);resize()
   }
   f.src=r.url
   stage.append(f)
 }
 return visible=>{
   host.hidden=!visible
   if(!visible){
     if(experimentId())history.replaceState(null,'',location.pathname+location.search)
     frame?.contentWindow?.pauseTape?.();return
   }
   if(!host.children.length){
     host.innerHTML=`<div class="row"><h1>Опыты</h1><small>001–081 · ${rows.filter(r=>r.url).length} лаборатории</small><span class="tag push"></span></div>
     <div class="bench"><div class="finder"><input type="search" aria-label="Поиск опытов" placeholder="Номер или название">
     <div class="row"><label><input id="live" type="checkbox"> Только HTML</label><output></output></div>
     <select aria-label="Выбор опыта"></select><aside></aside></div>
     <div class="viewer"><div class="row"><b class="name"></b><a class="pdf" target="_blank" rel="noopener">PDF ↗</a><a class="url" target="_blank" rel="noopener">На весь экран ↗</a></div><div class="stage"></div></div></div>`
     $('input').oninput=list
     $('#live').onchange=list
     $('select').onchange=e=>select(e.target.value)
     $('input').onkeydown=e=>{if(e.key==='Enter')$('aside button')?.click()}
   }
   select(experimentId()||active)
 }
})()
