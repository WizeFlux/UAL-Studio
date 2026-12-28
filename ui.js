const $=id=>document.getElementById(id),src=$('src'),plot=$('plot')
const examples={
'Общие подвыражения':'a = U(0, 0)\nb = U(0, a)\nc = U(a, a)\n\nd = U(b, c)\ne = U(c, c)\n\nU(d, e)',
'Упорядоченная пара':'a = U(0, 0)\nb = U(0, a)\n\nP(a, b)',
'История наблюдений':'x = U(0, 0)\nh = preserve(0, x)\n\npreserve(h, x)'}
let initial=Object.values(examples)[0],data,selected,W,H,z,dx,dy,drag
function paint(){
 $('paint').innerHTML=src.value.split('\n').map((s,i)=>'<i>'+(i+1)+'</i>'+s.replaceAll('&','&amp;').replaceAll('<','&lt;').replace(/\b(U|P|preserve|0)\b|#.*/g,t=>t[0]==='#'?'<small>'+t+'</small>':t==='U'?'<b>U</b>':'<em>'+t+'</em>')).join('\n')
 src.onscroll()
}
src.onscroll=()=>$('paint').style.transform='translate('+(-src.scrollLeft)+'px,'+(-src.scrollTop)+'px)'
function clearOutput(msg){
 for(let id of ['plot','hex','stats','depth','size','info'])$(id).textContent=''
 $('save').disabled=$('copy').disabled=true
 $('status').textContent=msg;$('status').style.color='#ffb28b'
}
src.oninput=()=>{paint();clearOutput('Есть изменения')}
src.onkeydown=e=>{if((e.metaKey||e.ctrlKey)&&e.key==='Enter'){e.preventDefault();run()}}
function choose(i){
 selected=i
 $('info').textContent='#'+i+(data.names[i].length?' · '+data.names[i].join(', '):'')+'  =  '+(i?'U('+data.rows[i].map(x=>'#'+x).join(', ')+')':'0 · атом')
 plot.querySelectorAll('rect').forEach((r,j)=>r.setAttribute('stroke-width',j===i?3:1.3))
 ;[...$('hex').children].forEach((el,j)=>el.style.color=j===i?'#67e4c5':'')
}
function view(){plot.setAttribute('viewBox',[dx-W/2/z,dy-H/2/z,W/z,H/z].join(' '))}
$('fit').onclick=()=>{dx=dy=0;z=1;view()}
$('plus').onclick=()=>{z=Math.min(100,z*1.3);view()}
$('minus').onclick=()=>{z=Math.max(.4,z/1.3);view()}
plot.onpointerdown=e=>{if(e.target.closest('.node'))return;plot.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY,dx,dy]}
plot.onpointermove=e=>{if(!drag)return;let f=Math.max(W/plot.clientWidth,H/plot.clientHeight)/z;dx=drag[2]+(drag[0]-e.clientX)*f;dy=drag[3]+(drag[1]-e.clientY)*f;view()}
plot.onlostpointercapture=()=>drag=null
function draw(){
 const {layers,rows}=data,pos=[]
 W=Math.max(350,Math.max(...layers.map(l=>l.length))*175);H=Math.max(245,layers.length*78+40)
 layers.forEach((l,k)=>l.forEach((i,j)=>pos[i]=[(j-(l.length-1)/2)*166,(layers.length-1-2*k)*39-9]))
 let edges='',nodes=''
 rows.forEach((pair,i)=>{
 let [x,y]=pos[i],root=i===rows.length-1,color=root?'#67e4c5':i?'#92b7ff':'#c49aff'
 if(pair)pair.forEach((c,k)=>{
 let [a,b]=pos[c],off=pair[0]===pair[1]?k?5:-5:0
 let bend=b-y>85?(x<=0?-83:83):0
 edges+='<path d="M'+(x+off)+' '+(y+19)+' C'+[x+off+bend,y+46,a+off+bend,b-46,a+off,b-19].join(' ')+'" fill="none" stroke="'+(root?'#52bda9':'#607ca4')+'" stroke-width="1.8"/>'
 })
 nodes+='<g class="node" tabindex="0" role="button" data-i="'+i+'" transform="translate('+x+' '+y+')"><rect x="-50" y="-19" width="100" height="38" rx="11" fill="'+(root?'#123c39':i?'#192c49':'#302345')+'" stroke="'+color+'"/><text font-family="monospace" font-size="17" font-weight="600" fill="'+color+'" text-anchor="middle" y="6">'+(i?'U':'0')+'　#'+i+'</text></g>'
 })
 plot.innerHTML=edges+nodes;plot.querySelectorAll('.node').forEach(el=>{el.onclick=()=>choose(+el.dataset.i);el.onkeydown=e=>{if(e.key==='Enter')el.onclick()}})
 $('fit').click();choose(rows.length-1)
}
function run(){
 paint()
 try{data=compile(src.value)}catch(e){clearOutput(e.message);return}
 const {rows,layers,bytes}=data
 $('status').textContent='✓ Готово';$('status').style.color='var(--mint)'
 $('stats').textContent='Узлов: '+rows.length+' · Байт: '+bytes.length
 $('depth').textContent='Глубина '+(layers.length-1)
 $('size').textContent=bytes.length+' Б'
 $('hex').innerHTML=rows.map((_,i)=>'<span>'+bytes.slice(i*4,i*4+4).map(b=>b.toString(16).padStart(2,'0').toUpperCase()).join(' ')+'</span>').join('')
 $('save').disabled=$('copy').disabled=false
 draw();try{localStorage.setItem('ual010',src.value)}catch{}
}
$('save').onclick=()=>{let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([new Uint8Array(data.bytes)]));a.download='expression.ual';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)}
$('copy').onclick=async()=>{let s=$('hex').innerText;try{await navigator.clipboard.writeText(data.bytes.map(b=>b.toString(16).padStart(2,'0')).join(''));$('copy').textContent='Скопировано'}catch{window.getSelection().selectAllChildren($('hex'));$('copy').textContent='Выделено'}setTimeout(()=>$('copy').textContent='Копировать HEX',1700)}
function loadCode(s){src.value=s;src.scrollTop=src.scrollLeft=0;run()}
for(let [name,s] of Object.entries(examples)){let btn=document.createElement('button');btn.textContent=name;btn.onclick=()=>loadCode(s);$('list').append(btn)}
$('run').onclick=run;$('reset').onclick=()=>loadCode(initial)
let saved;try{saved=localStorage.getItem('ual010')}catch{}
loadCode(saved||initial)
