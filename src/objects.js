// Independent per-strip streams keep the same course when a rival explores a distant strip.
export function random(seed){
 let n=seed|0
 return ()=>{n=(n+0x6d2b79f5)|0;let t=Math.imul(n^n>>>15,1|n);t=(t+Math.imul(t^t>>>7,61|t))^t;return ((t^t>>>14)>>>0)/4294967296}
}
const sizes={tree:[1,5],bush:[.65,2],rock:[1.5,6],ice:[2,11],fence:[1.9,3],barrier:[1.7,6],sign:[.45,2],cabin:[4,15],lodge:[7,27],car:[1.8,10],plow:[2.2,14],sled:[1,5],bridge:[4,23],tunnel:[7,38],mine:[3,13],waterfall:[4,30],ski:[.3,1],lift:[.8,12],clump:[.24,.3],power:[1,0]}
const L=64
export class Field{
 constructor(world,opt,menu=false){this.w=world;this.o=opt;this.menu=menu;this.cache=new Map();this.destroyed=new Set()}
 strip(i){
  if(this.cache.has(i)) return this.cache.get(i)
  const list=[],w=this.w,o=this.o,z=i*L,r=random(o.seed+Math.imul(i,115763)+o.mount*4273),m=o.mount,obs=o.obstacles,king=o.mode==='king',endless=['sandbox','endless'].includes(o.mode)
  const add=(type,x,s,k=1,angle=0,extra)=>{
   const [rad,th]=sizes[type],id=i+'.'+list.length
   list.push({id,type,x,s,y:w.height(x,s),r:rad*k,threshold:th*k,angle,dead:this.destroyed.has(id),...extra})
  }
  const dry=(x,s)=>!['lake','shallow','deep','asphalt'].includes(w.surface(x,s))
  const open=(x,s,width)=>king?Math.hypot(x,s)<(width+26):Math.abs(x-w.center(s))<(s<55?16:width)
  const village=!king&&(endless?i%18>=14:z>=o.length-385&&z<o.length+70)
  const resort=m===1||m===6||m===9,ice=m===4||m===8,rocky=m===5||m===10
  if(village||(!king&&i>0&&(m===9||o.mode==='derby'||(resort&&i%3===0)))){
   const from=village?14:3
   for(let j=0;j<from*obs;j++){
    let s=z+5+Math.floor(j/4)*16+r()*2,side=j%2?1:-1,x=w.road(s)+side*(13+Math.floor(j%4/2)*20+r()*4)
    if(!dry(x,s)||open(x,s,village?3:7)||!endless&&Math.abs(s-o.length)<10)continue
    add(r()<.28?'lodge':'cabin',x,s,.83+r()*.27,-side*1.48)
    if(j%4<2&&r()<.55)add('car',w.road(s)+side*5.1,s,.95,-Math.atan((w.road(s+1)-w.road(s-1))/2))
   }
  }
  const forest=[1,.78,1.55,1.39,.035,.16,.82,.64,.52,.6,.12,1][m]
  for(let j=0;j<o.trees*forest*(village?7:18);j++){
   let a=r()*312-156,b=r()*L
   for(let n=0;n<6;n++){
    const s=z+(b+r()*16)%L,x=w.center(s)+a+r()*23-11
    if(!dry(x,s)||open(x,s,6)||Math.abs(w.road(s)-x)<7||list.some(p=>Math.abs(x-p.x)<p.r+1.2&&Math.abs(s-p.s)<p.r+1.2))continue
    add('tree',x,s,.51+r()**.65*1.02,r()*6.28)
   }
  }
  for(let j=0;j<(ice||rocky?39:16)*obs;j++){
   let s=z+r()*L, x=w.center(s)+r()*260-130
   if(open(x,s,4)||Math.abs(x-w.road(s))<6)continue
   let bank=Math.abs(x-w.center(s))>89
   add(ice&&r()<.68?'ice':(!rocky&&!bank&&r()<.32?'bush':'rock'),x,s,bank?1.6+r()*4:.2+r()*(ice||rocky?2.4:1.2),r()*6.28)
  }
  if(!king&&obs>0){
   if(z>=0&&r()<(.8*obs)){
    let s=z+31,x=w.road(s),ang=-Math.atan((w.road(s+1)-w.road(s-1))/2),d=r()<.5?-1:1
    if(m===7||r()<.33){
     for(let j=-3;j<=3;j++)add('barrier',w.road(s+j*3.4)+d*5.8,s+j*3.4,1,ang+1.57)
     if(i%5===3)add('tunnel',x,s,1,ang)
     else add(r()<.3?'plow':'car',x+d*3.4,s,1,ang)
    } else add('sign',x+d*5.9,s,1,ang)
   }
   if(i>0&&r()<.55*obs){
    let d=(r()<.5?-1:1),s=z+16,x=w.center(s)+d*(8+r()*20)
    for(let j=0;j<4;j++)add('fence',x+3.86*j*d,s+j,1,.25*d)
    if(r()<.38)add('sled',x,s-4,1,.8)
   }
   if(!ice&&!rocky&&i%5===0){
    const s=z+40,x=w.center(s)+(i%2?-1:1)*(32+r()*21)
    if(dry(x,s))add(m===0?'mine':'cabin',x,s,1,r()-.5)
   }
   let bs=Math.ceil((z-350)/500)*500+350
   if(bs<z+L&&bs>0){add('bridge',w.river(bs),bs,1.4,1.57);if(m===8||ice)add('waterfall',w.river(bs)-11,bs-34,1.6,.8)}
   if((resort||m===0||m===3||m===11)&&i>=-1){
    const sx=z+12
    add('lift',-33+8*Math.sin(sx/145),sx,1,0,{lane:1})
    if(i%3===0)add('ski',-30+8*Math.sin(sx/145),sx)
   }
  }
  if(i>=0&&!king){
   for(let j=0;j<7*obs;j++){
    let s=z+8+r()*53
    add('clump',w.center(s)+(r()-.5)*(i?44:10),s,.51+r()*1.65)
   }
   if(i===0&&obs>0){
    for(let j=0;j<34;j++){
     let s=.5+r()*15,x=(.48+r()*5)*(j%2?1:-1)
     add(j%3?'rock':'bush',x,s,.015+r()*.055,r()*6.28)
    }
    add('sign',5,19,.98,-.3)
   }
  }
  if(o.powers>0&&(king||i>=0)){
   let count=king?9:2.4
   for(let j=0;j<count*o.powers;j++){
    if(j+r()>count*o.powers)break
    const s=z+18+r()*44,x=king?(r()-.5)*132:w.center(s)+(j%3===0?(r()-.5)*8:(r()-.5)*107)
    if(king&&Math.hypot(x,s)>75)continue
    const power=Math.floor(r()*20)
    add('power',x,s,king?1:Math.min(3.5,.65+Math.max(0,s)*.0018),0,{power:power===18&&o.physics==='sim'?16:power})
   }
  }
  if(this.menu){
   for(let n=list.length-1;n>=0;n--){
    let {x,s,type}=list[n]
    if(type==='power'||s<20&&Math.abs(x)<14||s<80&&x>0&&x<21)list.splice(n,1)
   }
   if(i===0&&(ice||rocky)){
    for(const side of [-1,1])for(let j=0;j<14;j++){
     const s=9+j*3.5,x=side*(6+j*.65+r()*7)
     add(ice?'ice':'rock',x,s,.42+r()*2.2,r()*6.28)
    }
    if(m===8)add('waterfall',-11,27,1.3)
   }else if(i===0){
    for(const [x,s,k] of [[-11,10,1.35],[17,21,1.18],[21,18,1.5],[25,24,1.75],[13,24,.97],[11,31,.66],[14,34,1],[8,48,.74],[-7,28,.86],[-4,31,1.15],[-3,34,.8]])add('tree',x,s,k,r()*6.28)
    if(m===7){
     add('tunnel',4,43,1.2,-.2);add('plow',2,29,1,-.25)
    }else add(resort?'lodge':'cabin',4,39,.86,-.36)
    add('fence',5,33,1,.16);add('fence',8.8,33.6,1,.16)
   }
  }
  this.cache.set(i,list)
  return list
 }
 query=(x,s,r)=>{
  let out=[]
  for(let i=Math.floor((s-r)/L);i<=Math.floor((s+r)/L);i++){
   const list=this.strip(i)
   for(let j=0;j<list.length;j++){
    let p=list[j]
    if(!p.dead&&Math.abs(p.x-x)<=r&&Math.abs(p.s-s)<=r)out.push(p)
   }
  }
  return out
 }
 visible(s){
  const span=[270,390,515,660][this.o.quality],i=Math.floor(s/L),back=this.o.mode==='king'?4:3
  const key=i+'/'+span
  if(this.key===key)return this.list
  this.key=key
  let all=[]
  for(let j=i-back;j<=i+Math.ceil(span/L);j++)all.push(...this.strip(j))
  if(this.cache.size>36)for(let [j,objs] of this.cache)if(j<i-8||j>i+14){
   for(let a of objs)if(a.dead)this.destroyed.add(a.id)
   this.cache.delete(j)
  }
  return this.list=all
 }
}
