const sites=[[354,43],[99,93],[96,326],[301,150],[301,238],[520,127],[525,367],[217,382],[583,224],[367,321],[101,207],[203,55]]
const labels=['Метео','Энергия','Насос','Теплица А','Теплица Б','Склад','Посёлок','Водовоз','Фургон','Резерв','Механик','Электрик']
const symbols=[
'M0 12V-7 M-7 12L0 -7 7 12M-6 4H6M-7 -10Q-14 -5 -7 0M7 -10Q14 -5 7 0',
'M4 -13L-9 2H0L-3 13 10 -3H1Z',
'M0 -13Q-17 5 -6 10Q0 15 6 10Q17 5 0 -13Z',
'M-11 9V-3L0 -11 11 -3V9ZM0 8V-3M0 5L-5 0M0 2L5 -3',
'M-11 9V-3L0 -11 11 -3V9ZM0 8V-3M0 5L-5 0M0 2L5 -3',
'M-12 10V-5L0 -11 12 -5V10ZM-7 10V0H7V10M-6 5H6',
'M-13 9V-2L-5 -9 3 -2V9ZM3 9H13V-5L7 -10 1 -5M-7 8V3H-4V8',
...Array(3).fill('M-13 5V-7H3V5ZM3 -3H9L13 2V5H3M-9 6a2 2 0 1 0 4 0M6 6a2 2 0 1 0 4 0'),
...Array(2).fill('M-10 7L0 -3Q-3 -12 6 -11L2 -6 6 -2 11 -6Q12 3 3 1L-6 11Z')]
function terrain(){
 let z='<defs><pattern id="grid" width="34" height="34" patternUnits="userSpaceOnUse"><path d="M0 34V0H34" fill="none" stroke="#25414a" stroke-width=".7"/></pattern></defs><rect width="680" height="456" fill="url(#grid)"/>'
 for(const [x,y] of [[0,-50],[673,20],[340,548],[-70,255]]){
  for(let r=30;r<245;r+=12){
   let path=''
   for(let k=0;k<=96;k++){
    const a=k*Math.PI/48,d=r*(1+.11*Math.cos(3*a)+.06*Math.sin(7*a))
    path+=(k?'L':'M')+(x+d*Math.cos(a)).toFixed(1)+' '+(y+d*.75*Math.sin(a)).toFixed(1)
   }
   z+='<path d="'+path+'" fill="none" stroke="#285053" opacity=".56"/>'
  }
 }
 z+='<path d="M-10 270C78 281 6 364 142 411S372 418 440 475" fill="none" stroke="#226487" stroke-width="13"/><path d="M-10 270C78 281 6 364 142 411S372 418 440 475" fill="none" stroke="#5094b0" stroke-width="2"/>'
 for(const [x,y] of [[21,138],[608,315],[381,182],[208,255],[620,57],[435,58],[49,40],[300,425],[160,149]]){
  for(let n=0;n<8;n++)z+='<path transform="translate('+(x+(n*17)%43)+' '+(y+(n*13)%39)+')" d="M0 -10L-5 0H-2L-7 6H7L2 0H5Z" fill="#32625d" stroke="#0d252a"/>'
 }
 for(const ids of [[2,7,6],[5,8,6],[10,2],[11,1],[3,5],[4,5],[2,9,6],[9,5],[1,3,4],[1,10]]){
  const pts=ids.map(i=>sites[i].join(',')).join(' ')
  z+='<polyline points="'+pts+'" fill="none" stroke="#415460" stroke-width="6"/><polyline points="'+pts+'" fill="none" stroke="#869698" stroke-width="1" stroke-dasharray="6 6"/>'
 }
 return z
}
function paint(s,id,show){
 const el=document.getElementById('map')
 if(!el.firstChild)el.innerHTML=terrain()+'<g id="live"></g>'
 let z=''
 const pos=sites.map(([x,y],i)=>{
  const j=s.jobs[i]
  if(!j.left)return [x,y]
  const [tx,ty]=sites[i>=10?i===10?2:1:6]
  const p=.63*(1-j.left/j.duration)
  return [x+(tx-x)*p,y+(ty-y)*p]
 })
 if(show)for(const p of s.queue){
  const [x,y]=pos[p.from],[a,b]=pos[p.to],focus=p.from===id||p.to===id
  z+='<path d="M'+x+' '+y+' Q'+((x+a)/2+34)+' '+((y+b)/2-41)+' '+a+' '+b+'" fill="none" stroke="'+(focus?'#f5d47b':'#7cf7e2')+'" opacity="'+(focus?1:.47)+'" stroke-width="'+(focus?3:2)+'" class="wire"/>'
 }
 for(const i of [...pos.keys()].sort((a,b)=>(a===id)-(b===id))){
  const [x,y]=pos[i],active=i===id,fault=(i===1&&!s.gen)||(i===2&&!s.pump)
  const col=fault?'#ff926f':i>=10?'#f7c576':i>=7?'#a6cfff':'#81e4c5'
  z+='<g class="node" tabindex="0" role="button" aria-label="'+names[i]+'" data-agent="'+i+'" transform="translate('+x+' '+y+')">'+
  (active?'<circle r="28" stroke="#c3f6ec" stroke-width="2" fill="#63f6cb30"/>':'')+
  '<circle r="21" stroke="'+col+'" stroke-width="2" fill="'+(active?col:'#132a33')+'"/><path fill="none" stroke="'+(active?'#123239':col)+'" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="'+symbols[i]+'"/><text text-anchor="middle" y="42" font-size="16" fill="'+(fault?col:'#fff')+'">'+labels[i]+(fault?' !':'')+'</text></g>'
 }
 document.getElementById('live').innerHTML=z
}
