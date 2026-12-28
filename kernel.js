function compile(src,tree,historyValues){
 const nodes=[null],depth=[0],keys=new Map(),vars=new Map()
 function U(a,b){
  if(a>b)[a,b]=[b,a]
  const k=a+','+b
  if(!keys.has(k)){
   let d=1+Math.max(depth[a],depth[b])
   if(d>256)throw Error('Глубина превышает 256')
   keys.set(k,nodes.length);nodes.push([a,b]);depth.push(d)
  }
  return keys.get(k)
 }
 let root,level=0
 if(tree!==undefined){
  const pair=(a,b)=>U(U(a,a),U(a,b)),one=U(0,0),two=U(one,one),three=U(two,two)
  let fuel=10000
  function put(t){
   if(--fuel<0)throw Error("Лимит пакета в 10 000 значений")
   let v=0
   if(Array.isArray(t)){
    for(let i=t.length-1;i>=0;i--)v=pair(three,pair(put(t[i]),v))
    return v
   }
   if(t<0n||t>=2n**63n)throw Error("Число вне диапазона UAL")
   while(t){v=pair(Number(t&1n),v);t>>=1n}
   return pair(one,v)
  }
  root=historyValues?historyValues.reduce((head,x)=>pair(head,put(x)),0):put(tree)
 }else src.split('\n').forEach((line,i)=>{
  let s=line.split('#')[0].trim()
  if(!s)return
  function fail(m){throw Error('Строка '+(i+1)+' · '+m)}
  function token(){let t=s.match(/^[a-zA-Z_]\w*|^./)?.[0]||'';s=s.slice(t.length).trimStart();return t}
  function need(t){if(token()!=t)fail('Ожидается «'+t+'»')}
  function expr(){
   let t=token()
   if(t==='0')return 0
   if(vars.has(t))return vars.get(t)
   if(!['U','P','preserve'].includes(t))fail(t?'Неизвестное имя «'+t+'»':'Введите выражение')
   if(++level>256)fail('Слишком глубокое выражение')
   need('(');let a=expr();need(',');let b=expr();need(')');level--
   return t==='U'?U(a,b):U(U(a,a),U(a,b))
  }
  let name=s.match(/^([A-Za-z_]\w*)\s*=/)?.[1]
  if(name){if(['P','U','preserve'].includes(name)||vars.has(name))fail('Имя уже занято');token();need('=')}
  root=expr();if(s)fail('Лишний текст после выражения')
  if(name)vars.set(name,root)
 })
 if(root===undefined)throw Error('Введите выражение')
 const layers=[],seen=new Set()
 function visit(x){if(seen.has(x))return;seen.add(x);(layers[depth[x]]??=[]).push(x);nodes[x]?.forEach(visit)}
 visit(root)
 let ids=new Map([[0,0]]),rows=[null],bytes=[85,65,76,1],names=[[]]
 for(let layer of layers.slice(1)){
  let batch=layer.map(x=>[...nodes[x].map(c=>ids.get(c)).sort((a,b)=>a-b),x]).sort((a,b)=>a[0]-b[0]||a[1]-b[1])
  for(let [a,b,x] of batch){ids.set(x,rows.length);names.push([]);rows.push([a,b]);bytes.push(a>>8,a&255,b>>8,b&255)}
 }
 for(let [n,x] of vars)if(ids.has(x))names[ids.get(x)].push(n)
 return {rows,names,bytes,layers:layers.map(l=>l.map(x=>ids.get(x)).sort((a,b)=>a-b))}
}
