const $=id=>document.getElementById(id)
let seq=[28,28]
function unpackHistory(rows){
 function split(id){
  const [a,b]=rows[id]
  for(const [i,j] of [[a,b],[b,a]]){
   const [x,y]=rows[i],[u,v]=rows[j]
   if(x===y&&(x===u||x===v))return [x,x===u?v:u]
  }
  throw Error('pair')
 }
 let h=rows.length-1,out=[]
 while(h){
  let v;[h,v]=split(h)
  let [,bits]=split(v),n=0
  while(bits){let bit;[bit,bits]=split(bits);n=2*n+Number(!!bit)}
  out.unshift(n)
 }
 return out
}
function frame(values){return compile('',0n,values.map(BigInt))}
function draw(i){
 const {rows,bytes,layers}=frame(seq.slice(0,i))
 $('chain').innerHTML=[0,...seq].map((v,j)=>(j?'→':'')+'<button aria-pressed="'+(i===j)+'">H'+j+'<b>'+(j?v:'∅')+'</b></button>').join('')
 $('chain').querySelectorAll('button').forEach((b,j)=>b.onclick=()=>draw(j))
 $('heading').textContent='История H'+i
 $('formula').textContent=i?'H'+i+' = P(H'+(i-1)+', NUM('+seq[i-1]+'))':'H0 = 0'
 $('read').textContent='Восстановлено из структуры U　'+(unpackHistory(rows).join(' → ')||'∅')
 $('meta').textContent=bytes.length+' байт　·　Узлов: '+rows.length+'　·　Глубина: '+(layers.length-1)
 $('bytes').textContent=bytes.map(b=>b.toString(16).padStart(2,'0')).join(' ')
 document.querySelectorAll('[data-v]').forEach(b=>b.disabled=seq.length>=6)
}
document.querySelectorAll('[data-v]').forEach(b=>b.onclick=()=>{seq.push(+b.dataset.v);draw(seq.length)})
$('reset').onclick=()=>{seq=[];draw(0)}
function checkHistories(){
 const seen=new Set()
 function visit(xs){
  const {rows,bytes}=frame(xs)
  if(unpackHistory(rows).join()!==xs.join())throw Error('history')
  seen.add(bytes.join(','))
  if(xs.length<6)for(const x of [27,28,29])visit([...xs,x])
 }
 visit([])
 if(seen.size!==1093)throw Error('duplicate')
 return seen.size
}
$('check').onclick=()=>{try{$('status').textContent=checkHistories()+' разных голов. Все истории восстановлены.'}catch{$('status').textContent='Ошибка проверки истории'}}
draw(2)
