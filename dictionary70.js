function fromHex(s){
  ok(typeof s==='string'&&s.length<=524288&&/^(?:[0-9a-f]{2})+$/i.test(s))
  const a=Uint8Array.from(s.match(/../g),h=>parseInt(h,16)),v=new DataView(a.buffer)
  return {length:a.length,readUInt16BE:i=>v.getUint16(i),readUInt32BE:i=>v.getUint32(i)}
}
const states70=[[0,0],[1,0],[0,1],[1,1]]
function require70(ok,msg='shape'){if(!ok)throw Error(msg)}
function id70(s,k){require70(nat(s)&&nat(k));return s+'.'+k}
function inspect70(t,refs,params){
  require70(Array.isArray(t))
  const [op,x,y]=t
  if(op===21n&&t.length===2&&(x===0n||x===1n)){params.add(x);return}
  if(op===6n&&t.length===2)return inspect70(x,refs,params)
  if(op===22n&&t.length===5)refs.add(id70(x,y))
  else require70(op===7n&&t.length===3)
  t.slice(-2).forEach(v=>inspect70(v,refs,params))
}
function index70(a,b){return (a[0]+2*a[1])*4+b[0]+2*b[1]}
function build70(t,known){
  function evalTerm(node,args){
    const [op,x,y]=node
    if(op===21n)return args[Number(x)]
    if(op===6n){const [p,n]=evalTerm(x,args);return [n,p]}
    const [a,b]=node.slice(-2).map(v=>evalTerm(v,args))
    if(op===7n)return [a[0]&b[0],a[1]|b[1]]
    return known.get(id70(x,y)).table[index70(a,b)]
  }
  return states70.flatMap(a=>states70.map(b=>evalTerm(t,[a,b])))
}
function agent70(){
  let known=new Map()
  function receive(hex){
    const data=decode(fromHex(hex))
    require70(Array.isArray(data)&&data.length===2&&data[0]===116n&&Array.isArray(data[1])&&data[1].length)
    const next=new Map(known), batch=new Map()
    for(const row of data[1]){
      require70(Array.isArray(row)&&row.length===3)
      const id=id70(row[0],row[1]),refs=new Set(),params=new Set()
      require70(!batch.has(id),'duplicate')
      inspect70(row[2],refs,params);require70(params.size===2)
      const text=JSON.stringify(row,(_,x)=>nat(x)?String(x):x)
      batch.set(id,{body:row[2],refs,text})
    }
    for(const [id,r] of batch){
      require70(!known.has(id)||known.get(id).text===r.text,'conflict')
      for(const d of r.refs)require70(known.has(d)||batch.has(d),'missing')
    }
    const path=new Set()
    function visit(id){
      if(next.has(id))return
      require70(!path.has(id),'cycle')
      path.add(id)
      const r=batch.get(id)
      r.refs.forEach(visit)
      next.set(id,{text:r.text,table:build70(r.body,next)})
      path.delete(id)
    }
    for(const id of batch.keys())visit(id)
    known=next
  }
  return {receive,ids:()=>[...known.keys()].sort(),call(id,a,b){
    require70(known.has(id),'missing')
    require70([a,b].every(x=>Array.isArray(x)&&x.length===2&&x.every(i=>i===0||i===1)))
    return known.get(id).table[index70(a,b)].slice()
  }}
}
