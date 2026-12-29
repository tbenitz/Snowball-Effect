import * as T from '../vendor/three.module.min.js'
import {random} from './objects.js'
const V=T.Vector3
const {cos,sin,PI,min,max}=Math, TAU=2*PI
export const colors=[0xdffc44,0xff603b,0x4dcdff,0xc484ff,0xffb73b,0x43edb0,0xff7faf,0x56e7ff,0xff7a32,0xb6e614,0xe6aaff,0x75ffc7,0xff4d7c]
export const skins=['Fresh powder','Packed snow','Glacier ice','Roadside snow','Frosted ice','Ice crystals','Festive lights','Polar glow','Custom color']
export function radial(sharp=false){
 const c=document.createElement('canvas');c.width=c.height=128
 const ctx=c.getContext('2d'),g=ctx.createRadialGradient(64,64,0,64,64,64)
 g.addColorStop(0,'#fff');g.addColorStop(.37,sharp?'#fff':'#ffffff80');g.addColorStop(.81,sharp?'#ffffffda':'#ffffff15');g.addColorStop(1,'#ffffff00')
 ctx.fillStyle=g;ctx.fillRect(0,0,128,128)
 return new T.CanvasTexture(c)
}
// A tiled snow-grain height field. Use the same sample for ice pits and gradients.
function grain(){
 const n=384,r=random(991),h=new Float32Array(n*n)
 for(let f=6;f<=n;f*=2){
  const a=Float32Array.from({length:f*f},()=>r()-.5)
  const get=(x,y)=>a[(y%f)*f+x%f]
  for(let j=0;j<n*n;j++){
   const x=(j%n)*f/n,y=(j/n|0)*f/n,l=x|0,t=y|0,u=x-l,v=y-t
   h[j]+=((1-v)*((1-u)*get(l,t)+u*get(l+1,t))+v*((1-u)*get(l,t+1)+u*get(l+1,t+1)))*Math.pow(6/f,.6)
  }
 }
 let c=new Uint8Array(n*n*4),normal=new Uint8ClampedArray(n*n*4)
 for(let i=0;i<h.length;i++){
  let val=h[i],gray=min(255,max(100,230+val*62+r()*18))
  c.set([gray-8,gray-3,min(255,gray+8),255],i*4)
  normal.set([128+(h[i]-h[i%n===n-1?i-n+1:i+1])*535,128+(h[i]-h[(i+n)%h.length])*535,248,255],i*4)
 }
 return [c,normal].map(a=>{
  const tex=new T.DataTexture(new Uint8Array(a.buffer),n,n)
  tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.repeat.set(4,2)
  tex.generateMipmaps=true;tex.minFilter=T.LinearMipmapLinearFilter;tex.magFilter=T.LinearFilter;tex.needsUpdate=true
  return tex
 })
}
function shell(n){
 const g=new T.SphereGeometry(1,n,n/2),p=g.attributes.position,col=[]
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
  const a=sin(x*6+y*3)*sin(z*5-y*4)*cos(y*7+x*4)
  const b=sin(x*22+y*12)*cos(z*26+y*11)+sin(x*17+y*36)*sin(z*28-y*6)
  const d=sin(x*119+z*68)*sin(y*124-z*54)
  const s=1+.047*a+.015*b+.006*d
  p.setXYZ(i,x*s,y*s,z*s)
  const m=.95+.11*a+.065*b+.055*d
  col.push(m-.02,m,m+.03)
 }
 g.setAttribute('color',new T.Float32BufferAttribute(col,3))
 g.computeVertexNormals()
 return g
}
function pineTip(rand){
 const v=[],c=[]
 function tip(p,q,width,tint){
  let a=new V(...p),b=new V(...q),n=b.clone().sub(a).normalize(),u=n.clone().cross(new V(.1,.1,1)).normalize().multiplyScalar(width),w=n.clone().cross(u)
  for(let j=0;j<5;j++){
   let r=j*TAU/5,s=r+TAU/5,o=a.clone().addScaledVector(u,cos(r)).addScaledVector(w,sin(r)),t=a.clone().addScaledVector(u,cos(s)).addScaledVector(w,sin(s))
   const color=new T.Color(tint)
   for (const k of [o,t,b]){v.push(k.x,k.y,k.z);c.push(...color.toArray())}
  }
 }
 tip([0,0,0],[.32,1,0],.042,0x603c21)
 for(let j=0;j<10;j++){
  let h=.24+j*.072,side=j%2?-1:1,dx=(.45-h*.27)*side,dz=rand()*.34-.17
  tip([.32*h,h,0],[.32*h+dx,h+.24,dz],.017,0x50321b)
  for(let k=0;k<27;k++){
   let t=rand(),x=.32*h+dx*t,y=h+.24*t,z=dz*t
   tip([x,y,z],[x+dx*.29+rand()*.2-.1,y+.045+rand()*.12,z+rand()*.19-.092],.014,rand()<.05?0xdfeeff:rand()<.5?0x1c4933:0x3f633b)
  }
 }
 const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(v,3));geo.setAttribute('color',new T.Float32BufferAttribute(c,3));geo.computeVertexNormals()
 return geo
}
export class Roller{
 constructor(scene,o,index=0,menu=false,ghost=false){
  const r=random(index+192),main=!index&&!ghost,k=main?o.skin:0
  const body=this.body=new T.Group(),spin=this.spin=new T.Group()
  scene.add(body);body.add(spin);this.main=main;this.o=o;this.menu=menu
  const tint=this.tint=new T.Color(index?0xffffff:[0xffffff,0xc1d6ed,0x64b9eb,0xab937f,0xc6ffff,0xd4eaff,0xffffff,0x61dcff,o.tint][k])
  let [map,normalMap]=main?grain():[null,null]
  if(map)map.colorSpace=T.SRGBColorSpace
  const mat=this.mat=ghost?new T.MeshBasicMaterial({color:0x71f4ff,transparent:true,opacity:.26,depthWrite:false}):
   new T.MeshStandardMaterial({vertexColors:true,map,normalMap,normalScale:new T.Vector2(.75,.75),roughness:.75,color:tint,emissive:k===7?0x0e6784:0x000000})
  let mesh=new T.Mesh(shell(main?(o.quality===0?72:144):28),mat)
  mesh.castShadow=!ghost;mesh.receiveShadow=true;spin.add(mesh)
  if(ghost)return
  if(main){
   const pale=!['night','aurora'].includes(o.weather)&&o.timeOfDay!=='night'
   mat.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
     // Diffuse bounce from the sunlit snowpack and grazing light through ice.
     float edge=pow(1.-max(0.,dot(normal,normalize(vViewPosition))),3.);
     float grain=texture2D(normalMap,vNormalMapUv*1.5).x;
     float scatter=clamp(.49+.48*normal.y+.26*normal.x,.0,1.);
     float shine=smoothstep(.77,.96,grain)*smoothstep(.5,.99,scatter);
     outgoingLight+=diffuseColor.rgb*(.35*scatter+.21*edge+shine)*${pale?'1.0':'.16'};
     #include <opaque_fragment>
    `)
   }
  }
  const sh=this.sh=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({transparent:true,color:0x133562,map:radial(),depthWrite:false,opacity:.87,polygonOffset:true,polygonOffsetFactor:-2}))
  scene.add(sh)
  const skinGeo=new T.IcosahedronGeometry(1,main?1:0)
  const clumps=new T.InstancedMesh(skinGeo,new T.MeshStandardMaterial({color:tint,roughness:.86}),main?315:28),d=new T.Object3D()
  function place(base,width,height,depth){
   d.position.setFromSphericalCoords(base,Math.acos(2*r()-1),TAU*r())
   d.quaternion.setFromUnitVectors(new V(0,1,0),d.position.clone().normalize());d.rotateY(TAU*r())
   d.scale.set(width,height,depth);d.updateMatrix()
  }
  for(let j=0;j<clumps.count;j++){
   const a=.012+r()**3*.043
   place(1-a*.53,a*1.26,a,a*1.17)
   clumps.setMatrixAt(j,d.matrix)
   clumps.setColorAt(j,new T.Color().setScalar(.66+r()*.33))
  }
  spin.add(clumps)
  const accent=new T.Color(colors[index])
  if(index||k>=5){
   let lights=new T.InstancedMesh(new T.OctahedronGeometry(1),new T.MeshBasicMaterial(),index?25:80)
   for(let i=0;i<lights.count;i++){
    const t=i/lights.count*TAU
    if(index||k===6){d.position.set(cos(t),.36*sin(t*3),sin(t)).normalize().multiplyScalar(1.013);d.scale.setScalar(index?.102:.044);d.updateMatrix()}
    else place(1,.04,k===5?r()*.16:.04,.04)
    lights.setMatrixAt(i,d.matrix)
    lights.setColorAt(i,index?accent:k===6?new T.Color(colors[i%6]):new T.Color(0xc3f6ff))
   }
   spin.add(lights)
  }
  this.halo=new T.Mesh(new T.IcosahedronGeometry(1.13,2),new T.MeshBasicMaterial({transparent:true,opacity:.34,side:T.BackSide,depthWrite:false}))
  body.add(this.halo);this.halo.visible=false
  if(main){
   this.sprig=pineTip(r)
   this.branchMat=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide})
   this.bits=[]
   this.rotRand=r
   if(menu){
    for(const [x,y,z,q] of [[-.85,.44,.29,.53],[.95,.17,.24,.41],[-.5,-.76,.3,.2],[.28,.88,.25,.24],[-.16,.62,.72,.17]])this.catch('tree',new V(x,y,z),q)
   }
  }
 }
 catch(type,n,size){
  if(!this.bits||type==='clump')return
  const r=this.rotRand
  n=n||new V(r()-.5,r()-.5,r()-.5)
  const leafy=['bush','tree'].includes(type),stone=['ice','rock'].includes(type)
  const piece=new T.Mesh(leafy?this.sprig:stone?new T.DodecahedronGeometry(.45):new T.BoxGeometry(.24,1.26,.16),
  leafy?this.branchMat:new T.MeshStandardMaterial({color:stone?0x71798a:type==='car'?0xc84b2e:0x75452b}))
  piece.position.copy(n.normalize()).multiplyScalar(leafy?.93:.99)
  piece.quaternion.setFromUnitVectors(new V(0,1,0),n);piece.rotateY(r()*TAU);piece.rotateX(.17+r()*.67)
  piece.scale.setScalar(size||(.15+r()*.33))
  piece.userData.base=piece.scale.x;piece.userData.radius=this.r||.1
  this.spin.add(piece);this.bits.push(piece)
  if(this.bits.length>22){
   const old=this.bits.shift();old.removeFromParent()
   if(old.geometry!==this.sprig){old.geometry.dispose();old.material.dispose()}
  }
 }
 update(b,w,t){
  const {x,s,y,r}=b
  this.body.position.set(x,y,-s)
  const f=b.compression||0
  this.body.scale.set(r*(1+.25*f),r*(1-.35*f),r*(1+.25*f))
  if(this.menu)this.spin.rotation.set(.07*sin(t*.4),.17*sin(t*.3),.06*cos(t*.36))
  else {
   let delta=(b.spin||0)-(this.angle||0)
   this.angle=b.spin||0
   this.spin.rotateOnWorldAxis(new V(-b.vs||-1e-5,0,-b.vx||0).normalize(),delta)
  }
  if(!this.sh)return
  this.r=r
  const ground=w.height(x,s),e=min(1,r*.45)
  const nx=w.height(x-e,s)-w.height(x+e,s),nz=w.height(x,s+e)-w.height(x,s-e)
  this.sh.position.set(x,ground+.007+r*.018,-s)
  this.sh.quaternion.setFromUnitVectors(new V(0,0,1),new V(nx,2*e,nz).normalize())
  this.sh.scale.set(3.84*r,3.16*r,1);this.sh.material.opacity=.91/(1+max(0,y-ground-r)/(r+.35))
  this.halo.visible=b.active>=0
  if(this.halo.visible){this.halo.material.color.setHSL((b.active*.16)%1,.94,.58);this.halo.scale.setScalar(1+.045*sin(t*7))}
  if(this.main){
   this.mat.color.copy(this.tint).lerp(new T.Color(0x826247),b.dirty||0)
   this.mat.roughness=([2,4].includes(this.o.skin)?.22:.85)-.17*(b.compact||0)
   if(!this.menu)for(let p of this.bits)p.scale.setScalar(p.userData.base*min(1,(p.userData.radius/r)**.65))
  }
 }
}
