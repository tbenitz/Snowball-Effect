import * as T from '../vendor/three.module.min.js'
import {Optics} from './optics.js'
import {World} from './world.js'
import {Scenery} from './models.js'
import {Field} from './objects.js'
import {Roller} from './ball.js'
import {Effects} from './fx.js'
const V=T.Vector3
const {max,min,sin,cos,abs,PI}=Math
const damp=(dt,k)=>1-Math.exp(-k*dt)
export const cameras=['Chase','Ground','Cinematic','Aerial','Overhead','Snowball POV','Free camera']
export function renderer(canvas){
 // Software WebGL has no hardware MSAA and can queue seconds of work.
 const probe=document.createElement('canvas').getContext('webgl2')
 const extension=probe?.getExtension('WEBGL_debug_renderer_info')
 const device=extension?probe.getParameter(extension.UNMASKED_RENDERER_WEBGL):''
 const cpu=/swiftshader|llvmpipe|softpipe|software rasterizer|basic render driver/i.test(device)
 probe?.getExtension('WEBGL_lose_context')?.loseContext()
 const gl=new T.WebGLRenderer({canvas,antialias:!cpu,powerPreference:'high-performance',alpha:false})
 gl.software=cpu
 gl.shadowMap.type=T.PCFShadowMap
 return gl
}
function finish(scene,w,o){
 if(['sandbox','endless'].includes(o.mode))return
 const group=new T.Group()
 scene.add(group)
 const s=o.mode==='king'?0:o.length,x=w.center(s)
 const golf=o.mode==='golf',arena=o.mode==='king',r=golf?12:arena?24:135
 const mat=new T.MeshBasicMaterial({color:0xe1ff33,side:T.DoubleSide})
 let n=128,pts=[],col=[],ix=[]
 for(let j=0;j<=n;j++)for(let k=0;k<2;k++){
  const a=j/n*PI*2,l=r+k*(golf||arena?1.2:0)
  let u=x+(arena||golf?l*cos(a):r*(j/n*2-1)),v=s+(golf||arena?l*sin(a):3*k)
  pts.push(u,w.height(u,v)+.19,-v)
  col.push(...new T.Color(golf||arena?0xddff28:(j%4<2?0x102237:0xffffff)).toArray())
  const p=j*2;if(!k&&j<n)ix.push(p,p+1,p+2,p+2,p+1,p+3)
 }
 let g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(pts,3));g.setAttribute('color',new T.Float32BufferAttribute(col,3));g.setIndex(ix)
 group.add(new T.Mesh(g,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})))
 if(arena)return group
 for(let dx of golf?[0]:[-90,-54,-24,24,54,90]){
  let height=golf?13:23,base=w.height(x+dx,s)
  const pole=new T.Mesh(new T.CylinderGeometry(.09,.2,height,9),new T.MeshStandardMaterial({color:0x172338}))
  pole.position.set(x+dx,base+height*.5,-s);group.add(pole)
  const flag=new T.Mesh(new T.PlaneGeometry(6,3.75,10,4),mat)
  flag.position.set(x+dx+3,base+height-2,-s)
  const p=flag.geometry.attributes.position
  for(let i=0;i<p.count;i++)p.setZ(i,sin((p.getX(i)+3)*1.25)*.52)
  group.add(flag)
 }
 return group
}
export class View{
 constructor(gl,o,menu=false){
  this.gl=gl;this.o=o;this.menu=menu
  const scene=this.scene=new T.Scene(),w=this.w=new World({...o,economy:gl.software&&o.quality===0})
  this.camera=new T.PerspectiveCamera(54,1,.02,4500)
  gl.shadowMap.enabled=o.quality>0
  this.field=new Field(w,o,menu)
  if(o.quality>1)this.optics=new Optics(gl,o.quality)
  this.ratio=1
  this.resize()
  w.mount(scene)
  this.scenery=new Scenery(scene,w,o)
  this.fx=new Effects(scene,w,o,menu)
  this.rollers=[new Roller(scene,o,0,menu)]
  this.pos=new V();this.aim=new V()
  this.yaw=0;this.pitch=0;this.zoom=1;this.mode=o.mode==='king'?4:0
  this.target=!menu&&finish(scene,w,o)
  if(o.mode==='golf'&&!menu){
   this.arrow=new T.ArrowHelper(new V(0,0,-1),new V(),6,0xe85721,.8,.6)
   scene.add(this.arrow)
  }
 }
 resize(){
  const {camera,gl,o,menu}=this
  camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix()
  const maxPixels=gl.software?(menu?510000:[225000,415000,700000,925000][o.quality]):
   menu?[910000,1540000,1900000,2100000][o.quality]:[620000,1040000,1650000,2690000][o.quality]
  gl.setPixelRatio(min(devicePixelRatio,Math.sqrt(maxPixels/(innerWidth*innerHeight)))*this.ratio)
  gl.setSize(innerWidth,innerHeight,false)
 }
 menuFrame(time,dt){
  const {camera:c,w,field,o}=this,portrait=c.aspect<.85
  const depth=6.25,r=portrait?.88:1.36,slide=sin(time*.21)*.13
  const x=portrait?depth*.104:depth*min(.47,.21*c.aspect),s=depth
  const y=w.height(x,s)+r*1.02
  const b={x,y,s,r,vx:0,vs:0,active:-1,grounded:true}
  c.fov=portrait?60:52
  const eyeY=max(.41,y+depth*.217)+.041*sin(time*.4)
  c.position.set(slide,eyeY,0)
  const pitch=Math.atan2(eyeY-y,depth)
  c.rotation.set(-pitch+(portrait?-.085:.082),slide*.08,0)
  c.updateProjectionMatrix()
  this.rollers[0].update(b,w,time)
  const list=field.visible(0)
  w.update(0,0,time,c)
  this.scenery.sync(list,0,0,dt,c)
  this.fx.update(null,b,list,time,dt)
  this.render(b,dt)
 }
 event(type,d,b){
  if(!d.ball)return
  const {obj,ball,speed,dirX,dirS}=d
  if(type==='break'){
   if(!d.slide&&!ball.index){this.rollers[0].r=ball.r;this.rollers[0].catch(obj.type)}
   if(abs(obj.s-b.s)<130+2*b.r&&abs(obj.x-b.x)<90+b.r){
    this.scenery.breakObject(obj,speed,dirX,dirS)
    this.fx.puff({...obj,y:obj.y+obj.r,r:min(5,obj.r*1.5)},12)
   }
  }
  if(abs(ball.s-b.s)<70&&['jump','land','hit','collect','use','recover'].includes(type))this.fx.puff(ball,type==='collect'?14:28,d.power)
  if(type==='recover'&&!ball.index)this.snap=true
 }
 changeCam(replay){
  this.mode=(this.mode+1)%(replay?7:6)
  this.pitch=this.yaw=0;this.zoom=1
  return cameras[this.mode]
 }
 orbit(dx,dy){
  this.yaw-=dx*.005;this.pitch=max(-.5,min(1.4,this.pitch+dy*.005))
 }
 follow(b,sim,dt,keys){
  const {camera:c,w,o,mode:m}=this,r=b.r,t=sim.time
  let size=r+.036+.046*Math.sqrt(r),look=new V(b.x,b.y,-b.s)
  const factor=min(1,b.speed/43)
  const heading=o.mode==='king'?0:o.mode==='golf'&&b.stopped?b.aim:.4*Math.atan2(b.vx,max(6,b.vs))
  const f=modeFov(m)+factor*9
  c.fov+=((c.aspect<1?f+7:f)-c.fov)*damp(dt,5)
  let dist=size*(m===1?3.4:m===2?7.6:m===3?11:m===4?13:5.15)+min(b.speed*.097,3.6)+min(.33,sim.time*.15)
  if(o.mode==='king')dist=max(dist,76)
  if(o.mode==='golf')dist=max(dist,6)
  dist=Math.min(242,dist*o.camera*this.zoom)
  let yaw=heading+this.yaw+(m===2?sin(t*.24)*1.24:0)
  let elevation=(m===1?.33:m===2?.42:m===3?1.04:m===4?1.566:.57)+this.pitch
  elevation=min(1.566,max(.065,elevation))
  const offset=new V(-sin(yaw)*cos(elevation),sin(elevation),cos(yaw)*cos(elevation)).multiplyScalar(dist)
  const desired=look.clone().add(offset)
  if(m===5){
   desired.copy(look).add(new V(0,r*.62,0));look.add(new V(sin(yaw),-.22-this.pitch,-cos(yaw)).multiplyScalar(max(.6,r)))
  }else if(m===6){
   if(!this.free)this.free=c.position.clone()
   let amount=dt*max(12,r*5)*(keys.compact?3:1),a=amount*((+!!keys.right)-(+!!keys.left)),d=amount*((+!!keys.up)-(+!!keys.down))
   this.free.add(new V(a*cos(yaw)+d*sin(yaw),d*sin(this.pitch),a*sin(yaw)-d*cos(yaw)))
   desired.copy(this.free);look.copy(this.free).add(new V(sin(yaw),-this.pitch,-cos(yaw)))
  }else {
   this.free=null
   if(m<4)look.y+=dist*(m===1?.108:.158)
   if(m<3){
    const nearby=this.field.query(b.x,b.s,dist+8)
    for(const a of nearby){
     if(!['tree','lodge','lift','cabin','tunnel','ice','rock'].includes(a.type))continue
     const f=((a.x-b.x)*offset.x+(b.s-a.s)*offset.z)/max(.001,offset.x**2+offset.z**2)
     if(f<.16||f>1.08||Math.hypot(b.x+offset.x*f-a.x,b.s-offset.z*f-a.s)>a.r*(a.type==='tree'?2.1:1.2))continue
     const roof=a.y+a.r*(['tree','lift'].includes(a.type)?10.6:2.35)
     if(roof>b.y+offset.y*f)desired.y=max(desired.y,min(b.y+dist*1.3,roof+1))
    }
   }
  }
  const shake=(b.lastImpact||0)*o.shake*size*.14
  desired.x+=sin(t*89)*shake;desired.y+=cos(t*126)*shake
  const immediate=this.snap||!this.last||this.last.distanceToSquared(new V(b.x,b.y,-b.s))>(dist*3+7)**2
  if(!immediate&&m<6){
   let shift=new V(b.x,b.y,-b.s).sub(this.last)
   this.pos.add(shift);this.aim.add(shift)
  }
  this.last=new V(b.x,b.y,-b.s)
  this.pos.lerp(desired,immediate?1:damp(dt,m===6?18:7))
  this.aim.lerp(look,immediate?1:damp(dt,m===6?20:10))
  this.pos.y=max(w.height(this.pos.x,-this.pos.z)+max(.028,r*.18),this.pos.y)
  c.position.copy(this.pos);c.lookAt(this.aim)
  if(m===5)c.rotateZ(b.spin*.45)
  c.near=min(1,max(.009,r*.037));c.updateProjectionMatrix()
  this.snap=false
 }
 draw(sim,dt,keys={},ghost,elapsed=dt){
  const {w,field,camera:c,scene}=this
  const b=sim.balls[0],t=sim.time
  this.follow(b,sim,dt,keys)
  w.update(b.x,b.s,t,c)
  const items=field.visible(b.s)
  this.scenery.sync(items,b.x,b.s,elapsed,c)
  for(let i=0;i<sim.balls.length;i++){
   const p=sim.balls[i]
   let a=this.rollers[i]??=new Roller(scene,this.o,i)
   a.body.visible=!(i===0&&this.mode===5)&&abs(p.s-b.s)<400
   a.sh.visible=a.body.visible
   if(a.body.visible)a.update(p,w,t)
  }
  if(ghost){
   this.ghost??=new Roller(scene,this.o,0,false,true)
   this.ghost.update(ghost,w,t)
  }
  if(this.ghost)this.ghost.body.visible=!!ghost
  if(this.target)this.target.visible=['golf','king'].includes(this.o.mode)||abs(b.s-this.o.length)<365
  if(this.arrow){
   this.arrow.visible=b.stopped
   this.arrow.position.set(b.x,b.y+.18,-b.s)
   this.arrow.setDirection(new V(sin(b.aim),-.125,-cos(b.aim)).normalize())
   this.arrow.setLength(1+sim.charge*3,.4,.27)
  }
  this.fx.update(sim,b,items,t,elapsed)
  this.gl.render(scene,c)
 }
 ready(){
  if(!this.fence)return true
  const context=this.gl.getContext()
  if(context.clientWaitSync(this.fence,0,0)===context.TIMEOUT_EXPIRED)return false
  context.deleteSync(this.fence);this.fence=null
  return true
 }
 render(b,dt){
  if(this.optics)this.optics.draw(this.gl,this.scene,this.camera,this.w,b,dt)
  else this.gl.render(this.scene,this.camera)
  if(this.gl.software){
   const context=this.gl.getContext()
   if(this.fence)context.deleteSync(this.fence)
   this.fence=context.fenceSync(context.SYNC_GPU_COMMANDS_COMPLETE,0)
   context.flush()
  }
 }
 dispose(){
  if(this.fence)this.gl.getContext().deleteSync(this.fence)
  this.optics?.dispose()
  this.scenery.dispose()
  this.w.dispose()
  this.scene.environment?.dispose()
  const gone=new Set()
  function drop(o){if(o?.dispose&&!gone.has(o)){o.dispose();gone.add(o)}}
  this.scene.traverse(o=>{
   if(o.isInstancedMesh)drop(o)
   drop(o.geometry)
   if(o.material){drop(o.material.map);drop(o.material.normalMap);drop(o.material.uniforms?.sprite?.value);drop(o.material)}
  })
  this.scene.clear()
  this.gl.renderLists.dispose()
 }
}
function modeFov(i){return [55,65,53,49,48,73,62][i]}
