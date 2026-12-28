let tick
function pauseTape(){
 clearInterval(tick);tick=undefined;$('play').textContent='▶ Пуск'
}
function playTape(){
 if(pos===path.length-1)draw(0)
 $('play').textContent='Ⅱ Пауза'
 tick=setInterval(()=>{draw(pos+1);if(pos===path.length-1)pauseTape()},Number($('speed').value))
}
$('play').onclick=()=>tick?pauseTape():playTape()
$('speed').onchange=()=>{if(tick){pauseTape();playTape()}}
for(const id of ['start','prev','next','end','go','mode','seek','word']){
 for(const evt of ['input','click','keydown','change'])$(id).addEventListener(evt,pauseTape,true)
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)pauseTape()})
const mirror=parse71(data.programs[2])
function svgTree(t){
 let count=0,depth=0,edges='',nodes=''
 function node([branch,v],y){
  depth=Math.max(depth,y)
  let x
  if(branch){
   const [a,b]=v.map(n=>node(n,y+62));x=(a+b)/2
   for(const k of [a,b])edges+='<line x1="'+x+'" y1="'+y+'" x2="'+k+'" y2="'+(y+62)+'" stroke="#6e88af" stroke-width="2"/>'
  }else x=26+count++*61
  const color=branch?'#9ebffd':v?'#67e4c5':'#d2a7ff'
  nodes+='<circle cx="'+x+'" cy="'+y+'" r="'+(branch?8:17)+'" fill="'+color+'"/>'
  if(!branch)nodes+='<text x="'+x+'" y="'+(y+6)+'" text-anchor="middle" font-size="18" fill="#101724">'+v+'</text>'
  return x
 }
 node(t,24)
 const w=Math.max(235,count*61)
 return '<svg viewBox="'+((count*61-w)/2-4)+' 0 '+w+' '+Math.max(135,depth+25)+'">'+edges+nodes+'</svg>'
}
function showTree(n){
 const i=Math.min(data.trees.length,Math.max(1,n))
 const [hex,expected,cost]=data.trees[i-1],input=decode(fromHex(hex)),[result,steps]=run71(null,mirror,input,0)
 ok(str72(result)===str72(expected)&&steps===cost)
 $('original').innerHTML=svgTree(input);$('reflected').innerHTML=svgTree(result)
 $('treeCost').textContent=steps+' шагов UAL';$('treeNum').textContent=i+' / '+data.trees.length
 $('pick').value=i;$('backTree').disabled=i===1;$('nextTree').disabled=i===data.trees.length
}
$('backTree').onclick=()=>showTree(+$('pick').value-1)
$('nextTree').onclick=()=>showTree(+$('pick').value+1)
$('pick').oninput=()=>showTree(+$('pick').value)
showTree(56)
