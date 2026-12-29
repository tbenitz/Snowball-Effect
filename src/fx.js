import * as T from '../vendor/three.module.min.js'
import {radial,colors} from './ball.js'
const {min,max,abs,sin,cos,PI,random:rand}=Math
const V=T.Vector3
class Powder{
 constructor(scene,n,sharp){
  this.n=n;this.i=0;this.data=[]
  this.pos=new T.BufferAttribute(new Float32Array(n*3),3)
  this.sizes=new T.BufferAttribute(new Float32Array(n*2),2)
  this.rgb=new T.BufferAttribute(new Float32Array(n*3),3)
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',this.pos);geo.setAttribute('particle',this.sizes);geo.setAttribute('tint',this.rgb)
  const mat=new T.ShaderMaterial({
   uniforms:{sprite:{value:radial(sharp)},res:{value:700}},
   vertexShader:`attribute vec2 particle;attribute vec3 tint;uniform float res;
    varying vec4 shade;
    void main(){vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;
    gl_PointSize=clamp(res*particle.x/max(.05,-p.z),1.,210.);shade=vec4(tint,particle.y);}`,
   fragmentShader:`uniform sampler2D sprite;varying vec4 shade;
    void main(){gl_FragColor=texture2D(sprite,gl_PointCoord)*shade;
    #include <colorspace_fragment>
    }`,transparent:true,depthWrite:false
  })
  this.mesh=new T.Points(geo,mat);this.mesh.frustumCulled=false
  scene.add(this.mesh)
 }
 add(x,y,z,vx,vy,vz,d,l,g,c=0xf0f9ff,a=.83){
  const i=this.i++%this.n
  this.pos.setXYZ(i,x,y,z)
  const color=new T.Color(c)
  this.rgb.setXYZ(i,color.r,color.g,color.b)
  this.data[i]={vx,vy,vz,d,l,g,t:0,a}
 }
 tick(dt){
  this.mesh.material.uniforms.res.value=innerHeight
  for(let i=0;i<this.data.length;i++){
   const p=this.data[i];if(!p)continue
   p.t+=dt;p.vy-=dt*p.g
   const f=p.t/p.l
   if(f>=1){this.data[i]=null;this.sizes.setXY(i,0,0);continue}
   const j=i*3,a=this.pos.array
   a[j]+=p.vx*dt;a[j+1]+=p.vy*dt;a[j+2]+=p.vz*dt
   this.sizes.setXY(i,p.d*(1+f*.5),p.a*min(1,2-2*f))
  }
  this.pos.needsUpdate=this.sizes.needsUpdate=this.rgb.needsUpdate=true
 }
}
class Tracks{
 constructor(scene,w,limit){
  this.w=w;this.limit=limit;this.k=0;this.last=[]
  const p=this.p=new T.BufferAttribute(new Float32Array(limit*14*3),3)
  const c=this.c=new T.BufferAttribute(new Float32Array(limit*14*4),4)
  const g=new T.BufferGeometry(),ix=[]
  for(let j=0;j<limit;j++)for(let u=0;u<6;u++){
   const k=j*14+u;ix.push(k,k+1,k+7,k+7,k+1,k+8)
  }
  this.g=g;g.setIndex(ix);g.setDrawRange(0,0);g.setAttribute('position',p);g.setAttribute('color',c)
  const m=new T.Mesh(g,new T.MeshBasicMaterial({vertexColors:true,transparent:true,side:T.DoubleSide,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1}))
  m.frustumCulled=false;scene.add(m)
 }
 mark(b){
  const {x,s,r,index:i}=b,w=this.w
  if(!b.grounded){this.last[i]=null;return}
  const prev=this.last[i],gap=prev?Math.hypot(x-prev.x,s-prev.s):0
  if(prev&&gap<min(2.3,.1+r*.46)+(i?.4:0))return
  const ang=Math.atan2(b.vx,b.vs),arr=[],t=this.k%this.limit,wide=r*.97
  if(!i)w.track?.(x,s,r)
  let j=0
  for(const side of [-1.1,-.93,-.71,0,.71,.93,1.1]){
   const u=x+cos(ang)*wide*side,v=s-sin(ang)*wide*side
   const a=abs(side),ice=b.active===11,crust=b.dirty>.32||r>18
   let h=w.deformedHeight(u,v)+.012+min(.14,r*.045)*(a===.93?1:.36)
   const tint=ice?0x53dcff:a===.93?0xfaffff:a===0?(crust?0x806b57:0x8fb2d1):0x45729c
   arr.push([u,h,-v,...new T.Color(tint).toArray(),a>1?0:a===.93?.93:(i?.25:.49)])
   if(prev&&gap<max(6,2*r)){
    for(let n=0;n<2;n++){
     const vs=n?arr[j]:prev.arr[j],k=t*14+n*7+j
     this.p.setXYZ(k,vs[0],vs[1],vs[2]);this.c.setXYZW(k,vs[3],vs[4],vs[5],vs[6])
    }
   }
   j++
  }
  if(prev&&gap<max(6,2*r)){this.k++;this.g.setDrawRange(0,min(this.limit,this.k)*36);for(let a of [this.c,this.p]){a.addUpdateRange(t*14*a.itemSize,14*a.itemSize);a.needsUpdate=true}}
  this.last[i]={x,s,arr}
 }
}
function token(scene,geo,mat,n){
 const mesh=new T.InstancedMesh(geo,mat,n);mesh.frustumCulled=false;scene.add(mesh);mesh.count=0
 return mesh
}
const dummy=new T.Object3D()
function put(m,x,y,z,r,angle,c){
 if(m.count>=m.instanceMatrix.count)return
 dummy.position.set(x,y,z);dummy.rotation.set(0,angle,0);dummy.scale.setScalar(r);dummy.updateMatrix()
 m.setMatrixAt(m.count,dummy.matrix);m.setColorAt(m.count++,new T.Color(c))
}
export class Effects{
 constructor(scene,w,o,menu=false){
  this.w=w;this.o=o;this.menu=menu
  this.dark=['night','aurora'].includes(o.weather)||o.timeOfDay==='night'
  const count=[310,640,1120,1800][o.quality]
  this.flakes=new Powder(scene,count*2,true)
  this.cloud=new Powder(scene,count,false)
  this.tracks=new Tracks(scene,w,menu?2:2600)
  this.rings=token(scene,new T.TorusGeometry(.88,.075,5,24),new T.MeshBasicMaterial(),64)
  this.gems=token(scene,new T.OctahedronGeometry(.67),new T.MeshStandardMaterial({metalness:.24,roughness:.18,emissive:0x445222}),64)
  this.snow=token(scene,new T.IcosahedronGeometry(1,1),new T.MeshStandardMaterial({roughness:.8}),130)
  this.rubble=token(scene,new T.DodecahedronGeometry(1),new T.MeshStandardMaterial(),48)
 }
 puff(b,n=28,power=-1){
  const r=max(.18,b.r),{x,y,s}=b
  for(let i=0;i<n;i++){
   let k=rand()*6.28,f=r*(.5+rand())
   this.flakes.add(x+cos(k)*r,y-r*.38,-s+sin(k)*r,cos(k)*f*4,rand()*4*f,sin(k)*f*4,.03*f+rand()*.11*f,.28+rand()*.85,6*f,power>=0?colors[power%13]:0xffffff)
   if(i%5===0)this.cloud.add(x+cos(k)*r,y-r*.45,-s+sin(k)*r,cos(k)*f*2,f*1.5,sin(k)*f*2,f*1.7,1.08,f*.5,0xeef8ff,.55)
  }
 }
 update(sim,b,items,time,dt){
  let o=this.o,w=this.w,{s,x,y,r}=b
  const {cloud,flakes,rings,gems,snow,rubble}=this
  for(const m of [rings,gems,snow,rubble])m.count=0
  const wind=o.wind*(o.weather==='blizzard'?12:1.2)
  const rate=({light:65,heavy:225,blizzard:480}[o.weather]||0)+(b.active===8?300:0)
  const sz=this.menu?1:min(11,max(.4,r*.78))
  for(let i=0;i<rate*dt+rand()-.999;i++)flakes.add(x+(rand()-.5)*32*sz,y+(rand()*12-2)*sz,-s+(rand()-.6)*33*sz,wind*sz,-1.5*sz,sz*.55,(.014+rand()*.082)*sz,3,0,0xffffff,.74)
  if(!this.menu){
   for(let p of items){
    if(p.type!=='power'||p.dead||abs(p.s-s)>168)continue
    let u=p.r+.14,yy=p.y+u*(1.49+sin(time*3+p.s)*.2)
    const c=colors[p.power%13]
    put(rings,p.x,yy,-p.s,u,sin(time*1.7)*.63,c);put(gems,p.x,yy,-p.s,u,time*2+.3,c)
   }
   for(let a of sim.shots||[])put(snow,a.x,a.y,-a.s,a.r,time,0xc1fcff)
   for(let a of sim.avalanches||[]){
    if(abs(s-a.s)>210)continue
    for(let j=0;j<33;j++){
     let k=2.4*j,f=(1-j/33)**.45,px=a.x+cos(k)*a.r*f,ps=a.s+sin(k)*a.r*f*.65,h=w.height(px,ps),v=a.r*(.12+.06*sin(k*8+time))
     put(snow,px,h+v*.39,-ps,v*1.53,time+k,0xe2f1ff)
     if(j%4===0)put(rubble,px,h+v*1.46,-ps,v*.54,time*4+k,0x514943)
     if(j%2===0&&dt>0)cloud.add(px,h+v*1.2,-ps,wind,rand()*v,-a.vs*.5,v*5,1,0,0xe3f3ff,.87)
    }
   }
  }
  for(const roll of this.menu?[b]:sim.balls){
   if(abs(roll.s-s)>115||dt<=0)continue
   if(!this.menu)this.tracks.mark(roll)
   if(!roll.grounded&&!this.menu)continue
   const m=this.menu?128:roll.index?12:min(90,roll.speed*3)
   for(let i=0;i<Math.floor(m*dt+rand());i++){
    const a=rand()<.5?1:-1,q=roll.r,xx=roll.x+q*a*(.49+rand()*.39),yy=roll.y-q*.77,zz=-roll.s+q*(rand()*.92-.62)
    const p=this.dark?0x8cb3dc:0xf7fbff
    cloud.add(xx,yy,zz,a*q*(.56+rand()*1.4),rand()*q*1.22,q*.48,q*(.21+rand()*.84),.77,.36*q,p,.36)
    for(let j=0;j<3;j++)flakes.add(xx,yy,zz,a*q*rand()*2.46,q*rand()*3.35,q*rand()*1.5,q*(.005+rand()**4*.062),.6,6*q,p,.92)
   }
  }
  if(this.menu&&dt>0){
   for(let i=0;i<Math.floor(dt*91+rand());i++)flakes.add(x+(rand()-.57)*r*12,y+(rand()-.58)*r*6,-s+(rand()-.5)*r*6,-.45*r,.1*r,.21*r,r*(.004+rand()**3*.027),1.6,.4*r,0xffffff,.9)
  }
  for(const m of [rings,gems,snow,rubble]){
   if(m.count){m.instanceMatrix.needsUpdate=true;m.instanceColor.needsUpdate=true}
  }
  cloud.tick(dt);flakes.tick(dt)
 }
}
