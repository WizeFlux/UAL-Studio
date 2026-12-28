// Standalone receiver. No Python, UAL libraries or predefined object grammar.
const ok = b => { if (!b) throw Error("invalid") }
function decode(buf) {
  ok(buf.length>=4 && buf.length<=262144 && !(buf.length%4) && buf.readUInt32BE()===0x55414c01)
  const nodes=[null], depth=[0], live=new Set([buf.length/4-1])
  let prev=0
  for(let i=4;i<buf.length;i+=4){
    const a=buf.readUInt16BE(i), b=buf.readUInt16BE(i+2)
    ok(a<=b && b<nodes.length)
    const d=1+Math.max(depth[a],depth[b]), key=d*2**32+a*65536+b
    ok(d<=256 && key>prev)
    prev=key; nodes.push([a,b]); depth.push(d)
  }
  for(let i=nodes.length-1;i;i--){
    ok(live.has(i)); nodes[i].forEach(j=>live.add(j))
  }
  function split(id){
    const [i,j]=nodes[id]
    for(const [l,r] of [[i,j],[j,i]]){
      const [a,b]=nodes[l], [c,d]=nodes[r]
      if(a===b && (a===c || a===d)) return [a,a===c?d:c]
    }
    throw Error("pair")
  }
  function tag(id,n){
    while(n--){if(!id || nodes[id][0]!==nodes[id][1])return false;id=nodes[id][0]}
    return id===0
  }
  let fuel=10000
  function read(id){
    ok(--fuel>=0)
    if(!id)return []
    const [kind,data]=split(id)
    if(tag(kind,1)){
      let n=0n,p=data
      while(p){
        const [bit,next]=split(p)
        ok(bit?tag(bit,1):p!==data)
        n=2n*n+BigInt(!!bit);p=next
      }
      ok(n<2n**63n);return n
    }
    const xs=[]
    while(id){
      const [k,v]=split(id);ok(tag(k,3))
      const [h,t]=split(v);xs.push(read(h));id=t
    }
    return xs
  }
  return read(nodes.length-1)
}
const nat=x=>typeof x==='bigint'
function vector(x){
  const arr=[]
  while(Array.isArray(x)&&x.length===3&&x[0]===113n){arr.push(x[1]);x=x[2]}
  ok(Array.isArray(x)&&x.length===1&&x[0]===114n)
  return arr
}
function accept(g,x){
  ok(Array.isArray(g)&&g.length===3&&g[0]===111n&&nat(g[1])&&g[1])
  const rules=new Map(), refs=[g[1]]
  for(const row of vector(g[2])){
    ok(Array.isArray(row)&&row.length===4&&row[0]===112n)
    const [,s,k,v]=row, args=vector(v)
    ok(nat(s)&&s&&nat(k)&&args.every(nat))
    if(!rules.has(s))rules.set(s,new Map())
    ok(!rules.get(s).has(k));rules.get(s).set(k,args);refs.push(...args)
  }
  ok(refs.every(t=>!t||rules.has(t)))
  const stack=[[g[1],x]]
  while(stack.length){
    const [s,y]=stack.pop()
    if(!s){ok(nat(y));continue}
    ok(Array.isArray(y))
    const sig=rules.get(s).get(y[0]);ok(sig&&sig.length+1===y.length)
    sig.forEach((t,i)=>stack.push([t,y[i+1]]))
  }
  return true
}
