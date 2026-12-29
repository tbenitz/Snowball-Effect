// Mountain kit. Parts share a palette and a vertex format, so whole stands of trees
// and whole streets can be drawn without a material switch for each plank.
import * as T from '../vendor/three.module.min.js'

const TAU = Math.PI * 2, {sin,cos,abs,min,max,sqrt} = Math
const SNOW=0xf3f8ff, FROST=0xd9e7f0, SHADE=0xaabed3, PINE=0x193e3d, SPRUCE=0x29564d
const TIMBER=0x713b23, BARK=0x4f3526, BOARD=0xb77948, STEEL=0x455466, IRON=0x202a37
const INK=0x101c2b, LAMP=0xffbb57, GLASS=0x396080, HAZARD=0xed431d
const specs = {
  tree:1,bush:.65,clump:.24,rock:1.5,ice:2,fence:1.9,barrier:1.7,sign:.45,
  cabin:4,lodge:7,car:1.8,plow:2.2,sled:1,bridge:4,tunnel:7,mine:3,
  waterfall:4,ski:.3,lift:.8,carriage:1,wire:1
}
const rand = seed => () => ((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296
function hash(id){
  let n=5381
  for(let i=0;i<id.length;i++) n=((n<<5)+n)^id.charCodeAt(i)
  return n>>>0
}
const plus=(a,b,k=1)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k]
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
const unit=a=>{const d=Math.hypot(...a)||1;return a.map(v=>v/d)}
const palette=new Map()
function paint(rgb){
  if(!palette.has(rgb)) palette.set(rgb,new T.Color(rgb))
  return palette.get(rgb)
}

// The optional part index pre-fractures buildings and machines. Only build
// each piece's GPU buffers on impact, and reuse them for all matching props.
class Kit {
  constructor(){ this.pos=[];this.col=[];this.glow=[];this.parts=[];this.part=0 }
  tri(a,b,c,rgb,l=1){
    this.pos.push(...a,...b,...c)
    const tint=paint(rgb), light=rgb===LAMP?1:0
    for(let i=0;i<3;i++){
      const f=typeof l==='number'?l:l[i]
      this.col.push(tint.r*f,tint.g*f,tint.b*f)
      this.glow.push(light)
    }
    this.parts.push(this.part)
  }
  quad(a,b,c,d,rgb,l=1) {
    this.tri(a,b,c,rgb,l)
    this.tri(a,c,d,rgb,typeof l==='number'?l:[l[0],l[2],l[3]])
  }
  box(x,y,z,w,h,d,rgb,tilt=0,axis='z'){
    const u=w/2,v=h/2,t=d/2
    const pts=[[-u,-v,-t],[u,-v,-t],[u,v,-t],[-u,v,-t],[-u,-v,t],[u,-v,t],[u,v,t],[-u,v,t]]
    const C=cos(tilt),S=sin(tilt)
    for(const p of pts){
      const [a,b,c]=p
      if(tilt){
        if(axis==='z'){p[0]=a*C-b*S;p[1]=a*S+b*C}
        if(axis==='x'){p[1]=b*C-c*S;p[2]=b*S+c*C}
        if(axis==='y'){p[0]=a*C+c*S;p[2]=c*C-a*S}
      }
      p[0]+=x;p[1]+=y;p[2]+=z
    }
    this.cube(pts,rgb)
  }
  cube(p,rgb){
    const [a,b,c,d,e,f,g,h]=p
    const ao=[.77,.77,.98,.98]
    this.quad(a,d,c,b,rgb,[.77,.98,.98,.77])
    this.quad(e,f,g,h,rgb,ao)
    this.quad(f,b,c,g,rgb,ao)
    this.quad(a,e,h,d,rgb,ao)
    this.quad(d,h,g,c,rgb)
    this.quad(a,b,f,e,rgb,.64)
  }
  // A tapered beam with round or squared cross section in any direction.
  rod(a,b,r,rgb,end=r,sides=6){
    const dir=unit(plus(b,a,-1))
    const vx=unit(cross(dir,abs(dir[1])>.92?[1,0,0]:[0,1,0]))
    const vz=cross(dir,vx),low=[],high=[]
    for(let i=0;i<sides;i++){
      const angle=TAU*(i+.5)/sides
      const v=plus(vx.map(n=>n*cos(angle)),vz,sin(angle))
      low.push(plus(a,v,r));high.push(plus(b,v,end))
    }
    for(let i=0;i<sides;i++){
      const j=(i+1)%sides
      this.quad(low[i],low[j],high[j],high[i],rgb,[.82,.82,1,1])
      if(i>0&&i<sides-1){
        this.tri(low[0],low[j],low[i],rgb)
        this.tri(high[0],high[i],high[j],rgb)
      }
    }
  }
  bake(){
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(this.pos,3))
    geo.setAttribute('color',new T.Float32BufferAttribute(this.col,3))
    geo.setAttribute('lamp',new T.Float32BufferAttribute(this.glow,1))
    geo.computeVertexNormals()
    geo.computeBoundingSphere()
    return geo
  }
  pieces(){
    const pieces=new Map()
    this.parts.forEach((tag,i)=>{
      if(!pieces.has(tag)) pieces.set(tag,new Kit())
      const p=pieces.get(tag)
      p.pos.push(...this.pos.slice(i*9,i*9+9))
      p.col.push(...this.col.slice(i*9,i*9+9))
      p.glow.push(...this.glow.slice(i*3,i*3+3))
    })
    return [...pieces.values()].map(part=>{
      const geo=part.bake(), center=geo.boundingSphere.center.clone()
      geo.translate(-center.x,-center.y,-center.z)
      geo.computeBoundingBox()
      return {geo,center}
    })
  }
}

// Individual whorls have bowed spines, small downward-facing needle sprays,
// ragged snow pillows and a tapering silver-green underlayer.
function fir(g,variant,lod,rng){
  const width=[2.2,1.86,2.35][variant], h=[10.4,11.2,9.65][variant]
  const needles=[PINE,0x254844,SPRUCE][variant]
  const base=[1.58,2.15,1.39][variant], tierCount=[15,13,6][lod], phase=rng()*TAU
  g.rod([0,-1.45,0],[0,h,0],.225,BARK,.035,[8,5,4][lod])
  if(lod===0) for(let i=0;i<7;i++){
    const a=i*2.4
    g.rod([.55*cos(a),-.12,.55*sin(a)],[0,.52+rng()*.55,0],.115,BARK,.09,4)
  }
  if(lod<2){
    // Clustered inner evergreen boughs fill the deepest shadow in the canopy.
    g.rod([0,base+.04,0],[0,h-.23,0],width*.46,needles,.12,8)
  }
  for(let layer=0;layer<tierCount;layer++){
    const t=layer/tierCount, y=base+(h-base)*t
    const reach=width*Math.pow(1-t,.69)*(.88+rng()*.25)
    const lift=t>.76?.18*t:0
    const count=lod===2?7:lod===1?6:(t>.76?6:8)
    const a0=phase+layer*2.39
    if(lod===2){
      let first,prev
      const crown=[0,min(h+.14,y+2.48),0]
      for(let i=0;i<=count;i++){
        const a=a0+i*TAU/count, k=(i%2?.61:.9)+rng()*.22
        const rim=i===count?first.rim:[cos(a)*reach*k,y-(.45+rng()*.89)*k,sin(a)*reach*k]
        const lip=i===count?first.lip:plus(rim,[0,.26+rng()*.26,0])
        if(prev){
          g.quad(prev.rim,prev.lip,lip,rim,needles)
          const tint=rng()<.22?SPRUCE:SHADE
          g.tri(prev.lip,crown,lip,tint,[.97,.41,.79])
        }else first={rim,lip}
        prev={rim,lip}
      }
      continue
    }
    for(let i=0;i<count;i++){
      const a=a0+(i+rng()*.36)*TAU/count, C=cos(a),S=sin(a)
      const length=reach*(.74+rng()*.47)
      const spread=min(.65,length*.43)
      const down=(.39+rng()*.41)*length-lift+.17, bend=min(.24,.08*length+rng()*.13)
      const cover=(rng()>(variant===1?.33:.13)||t>.7)
      const cap=cover?(rng()*.24+.18)*min(1,spread*3):.07
      const branchY=y+(rng()-.5)*.39
      const spine=(u,v=0,b=0)=>[C*length*u-S*spread*v,branchY-u*down+b+u*u*bend,S*length*u+C*spread*v]
      // Modulate the edges of each branch independently to break up the silhouette.
      const segments=lod===0?4:2
      let prev
      for(let j=0;j<=segments;j++){
        const u=j/segments,w=(1-u*.81)*(.83+rng()*.37)
        const low=-(.14+rng()*.36)*(1.13-t*.41)
        const left=spine(u,-w,low),right=spine(u,w,low*.76)
        const L=spine(u,-w*.89,.02),R=spine(u,w*.89,.02)
        const top=spine(u+.035,.05,cap*(1.15-u*.65))
        const tint=cover?(j===segments&&variant===1?FROST:SNOW):needles
        if(prev){
          const light=min(1,.45+u*.57+t*.19)
          if(lod===0){
            g.quad(prev.left,left,right,prev.right,needles)
            g.quad(prev.L,L,left,prev.left,needles)
            g.quad(prev.R,prev.right,right,R,needles)
          }else{
            g.tri(prev.left,prev.L,left,needles)
            g.tri(prev.right,right,prev.R,needles)
          }
          g.quad(prev.top,top,L,prev.L,tint,[light*.85,light,light*.9,light*.72])
          g.quad(prev.R,R,top,prev.top,tint,[light*.70,light*.94,light,light*.82])
          if(lod===0){
            for(const d of [-1,1]){
              const origin=d===1?prev.R:prev.L,end=d===1?R:L
              const tip=spine(u+rng()*.14,d*(w+.21+rng()*.34),low-.26*rng())
              g.tri(origin,end,tip,needles)
              const needle=spine(u+.12,d*(w+.16+rng()*.42),low-.26*rng())
              g.tri(origin,end,needle,needles,[.68,.83,1.08])
              if(cover&&rng()>.26)g.tri(prev.top,top,plus(tip,[0,.12,0]),FROST,[.65,.9,.86])
            }
          }
        }
        prev={left,right,L,R,top}
      }
      g.tri(prev.left,prev.top,prev.right,needles)
    }
  }
  if(lod<2){
    for(let j=0;j<9;j++){
      const phi=phase+j*2.39,reach=.19+.039*j
      const end=[cos(phi)*reach,h-.22-j*.147,sin(phi)*reach]
      const left=plus(end,[-sin(phi),0,cos(phi)],.13)
      const right=plus(end,[-sin(phi),0,cos(phi)],-.14)
      const top=[.032,h+.14-j*.092,-.025]
      g.tri(left,top,right,FROST,[.71,.96,.87])
      g.tri(left,plus(end,[0,-.18,0]),right,needles)
    }
  }
}

// Eroded strata, snow cornice and fractures. Each ring reuses the same
// radial profile, so the different layers overhang without visible holes.
function crag(g,variant,lod,rng,type){
  const ice=type==='ice'||type==='waterfall', pile=type==='clump'
  const n=pile?(lod===0?7:3):ice&&type==='waterfall'?14:lod===0?6:3
  for(let b=0;b<n;b++){
    const a=b*2.4,scale=b===0?1:.28+rng()*.39
    const radius=(pile?.255:ice?.95:1.53)*scale
    const cx=type==='waterfall'?b*.56-3.63:b?cos(a)*(pile?.19:1.12):0
    const cz=type==='waterfall'?rng()-.5:b?sin(a)*(pile?.19:1.04):0
    const h=type==='waterfall'?11+rng()*6:(ice?6.8:pile?.24:1.55+variant*.31)*scale
    const count=lod===0?9:6
    const radial=Array.from({length:count},(_,i)=>{
      const u=i*TAU/count,v=.69+rng()*.52
      return [cos(u)*v,rng()*.34+.14*sin(u),sin(u)*v]
    })
    const rock=[0x625d62,0x595d62,0x544c4b][variant]
    g.part=b
    let prev
    const rings=[[1.21,-1.57],[1.05,.18],[.81,.69],[.84,.74],[.45,.93],[.02,1]]
    for(let k=0;k<rings.length;k++){
      const [w,y]=rings[k],curr=radial.map(([x,f,z])=>[
        cx+radius*(x*w+y*.31),h*(y+.68*f),cz+radius*(z*w-y*.22)])
      if(prev)for(let j=0;j<count;j++){
        const l=(j+1)%count
        const rgb=pile||k>=4?SNOW:k===3?FROST:ice?[0x91c6df,0x69acd1,0x8ac5e2][j%3]:rock
        const t=k>=3?.96:.41+rng()*.88
        g.tri(prev[j],curr[j],curr[l],rgb,[t*.72,t,t])
        g.tri(prev[j],curr[l],prev[l],rgb,[t*.64,t*.95,t*.72])
      }
      prev=curr
    }
    if(type==='waterfall'&&lod<2){
      for(let k=0;k<5;k++){
        const x=cx+rng()-.55,z=cz+.7+rng()*.27
        g.rod([x,h*.95,z],[x,h*(.13+rng()*.67),z],.155,0xaddef3,.006,5)
      }
    }
  }
}

function shrub(g,lod,rng){
  for(let i=0;i<(lod===0?26:10);i++){
    const a=i*2.39,k=rng()*.72
    const end=[cos(a)*k,.57+rng()*.54-k*.36,sin(a)*k]
    g.rod([0,-.13,0],end,.038,TIMBER,.013,4)
    const v=plus(end,[0,.19,0])
    g.rod(plus(end,[0,-.2,0]),v,.23,SPRUCE,.08,4)
    g.rod(end,v,.27,FROST,.12,4)
  }
}

function chalet(g,variant,lod,rng,isLodge){
  const w=isLodge?14:8,d=isLodge?9:6,eaves=isLodge?6.15:3.5,rise=isLodge?3.55:2.75
  const timber=[0x814325,0x814e35,0x5b3832][variant]
  const accent=[0x9d3023,0x215e57,0x4f7182][variant],plaster=0xe4d6bc
  const a=Math.atan2(rise,w/2)
  g.box(0,-.68,0,w+.18,2.38,d+.18,0x756a61)
  if(lod===0) for(let i=0;i<w*1.7;i++){
    const x=i*.58-w/2+.24
    g.box(x,.14,d/2+.09,.54,.52+rng()*.25,.18,i%3===0?0x76675a:0x948576)
  }
  for(const side of [-1,1]){
    const z=side*d/2
    g.part=side>0?1:2
    g.box(0,eaves/2,z-.12*side,w,eaves,.27,timber)
    if(isLodge)g.box(0,1.7,z-.1*side,w,2.75,.26,plaster)
    g.tri([-w/2,eaves,z],[w/2,eaves,z],[0,eaves+rise,z],timber)
    if(!lod){
      for(let j=isLodge?11:2;j<eaves/.26;j++){
        g.box(0,j*.26,z+.02*side,w+.14,.235,.042,j%3?timber:0x80482b)
      }
      for(let j=-5;j<=5;j++){
        const x=j*w/12,h=rise*(1-abs(x)*2/w)
        g.box(x,eaves+h*.5,z+.045*side,.12,h,.17,BOARD)
      }
    }
    const windowPane=(x,y,b,shutters=true)=>{
      g.box(x,y,z+.105*side,b+.19,b+.27,.18,BARK)
      const pane=rng()>.22?LAMP:GLASS
      g.box(x,y,z+.19*side,b,b+.04,.055,pane)
      if(lod>=2)return
      g.box(x,y,z+.23*side,.085,b+.06,.07,BARK)
      g.box(x,y+.08,z+.23*side,b,.09,.07,BARK)
      g.box(x,y-b*.5-.05,z+.27*side,b+.36,.115,.28,SNOW)
      if(shutters)for(const k of [-1,1]){
        const sx=x+k*(b*.5+.32)
        g.box(sx,y,z+.11*side,.39,b+.17,.09,accent)
        if(!lod)for(const l of [-1,1])g.box(sx,y+b*l*.29,z+.18*side,.37,.055,.055,IRON)
      }
    }
    const n=isLodge?2:1
    for(let i=-n;i<=n;i++){
      const x=i*w/(isLodge?5.35:3.25)
      if(i!==0)windowPane(x,1.76,1.15)
      if(isLodge)windowPane(x,4.54,1.36)
      if(lod<2&&i!==0)g.box(x,2.57,z+.18*side,1.95,.14,.33,FROST)
    }
    windowPane(0,eaves+rise*.29,.92,false)
    g.box(0,1.44,z+.145*side,1.48,2.5,.22,BARK)
    g.box(0,1.4,z+.23*side,1.12,2.2,.13,accent)
    g.box(0,1.94,z+.3*side,.71,.69,.04,LAMP)
    if(!lod){
      g.box(.39,1.25,z+.35*side,.1,.1,.12,LAMP)
      for(let j=0;j<3;j++)g.box(0,.32-j*.16,z+side*(.45+j*.29),2.04,.15,.29,BOARD)
    }
    if(isLodge&&lod<2){
      g.part=side>0?3:4
      g.box(0,3.37,z+.63*side,w+.18,.2,1.4,BARK)
      g.box(0,4.33,z+1.28*side,w+.2,.11,.14,TIMBER)
      g.box(0,4.41,z+1.28*side,w+.25,.09,.17,SNOW)
      for(let i=-17;i<=17;i++){
        g.box(i*.397,3.85,z+1.28*side,.21,.89,.1,timber)
        if(!lod)g.box(i*.397,3.98,z+1.34*side,.15,.15,.02,BOARD,Math.PI/4)
      }
      for(const k of [-1,1])g.box((w*.5-.43)*k,1.65,z+side*1.18,.29,3.52,.31,BARK)
    }
    g.part=side>0?5:6
    const x=side*w/2
    g.box(x-.13*side,eaves*.5,0,.27,eaves,d,timber)
    if(isLodge)g.box(x-.1*side,1.7,0,.26,2.75,d,plaster)
    for(const k of [-1,1]){
      g.box(x,eaves*.48,d*k/2,.29,eaves+.39,.28,BARK)
      for(let j=0;j<(isLodge?2:1);j++){
        g.box(x+side*.09,1.7+j*2.8,d*k*.249,.22,1.48,1.31,BARK)
        g.box(x+side*.2,1.7+j*2.8,d*k*.249,.09,1.22,1.08,j===0?GLASS:LAMP)
        if(lod===0){
          g.box(x+side*.26,1.7+j*2.8,d*k*.249,.08,1.24,.07,TIMBER)
          g.box(x+side*.26,1.7+j*2.8,d*k*.249,.08,.07,1.07,TIMBER)
        }
      }
    }
    g.part=side>0?7:8
    const over=.78, length=(w*.5+over)/cos(a),cx=side*(w*.5+over)/2,cy=eaves+rise-length*sin(a)/2
    g.box(cx,cy,0,length,.31,d+2.1,0x44251e,-side*a)
    g.box(cx,cy+.38,0,length+.09,.48,d+2.29,SNOW,-side*a)
    if(lod<2){
      for(const k of [-1,1]){
        g.box(cx,cy-.085,(d*.5+1.06)*k,length,.25,.09,accent,-side*a)
        g.box(cx,cy+.07,(d*.5+1.08)*k,length,.075,.09,BOARD,-side*a)
      }
      for(let i=0;i<=d;i++){
        g.box(side*(w*.5+.28),eaves-.58,i-d*.5,1.07,.22,.15,TIMBER,-side*a)
      }
      if(!lod)for(let i=0;i<24;i++){
        const p=side*(w*.5+.84),y=eaves-.64,z=(rng()-.5)*(d+2.2)
        g.rod([p,y+.2,z],[p,y-rng()*.59,z],.049,0xc4daed,.003,4)
      }
    }
  }
  g.part=9
  const x=w*.27,z=-d*.23,peak=eaves+rise+.65
  g.box(x,peak-1.98,z,.86,3.98,.85,0x955d50)
  g.box(x,peak,z,1.17,.18,1.13,0x493c36)
  g.box(x,peak+.16,z,1.18,.16,1.13,FROST)
  g.box(x,peak+.29,z,.72,.28,.64,IRON)
}

function barrier(g,type,lod){
  if(type==='sign'){
    g.rod([0,-.35,0],[0,2.7,0],.084,STEEL)
    g.part=1
    for(const s of [-1,1]){
      g.box(0,2.32,s*.066,.91,.91,.085,0xf1c240,Math.PI/4)
      g.box(0,2.32,s*.115,.79,.79,.027,IRON,Math.PI/4)
      g.box(0,2.32,s*.14,.68,.68,.025,0xf1c240,Math.PI/4)
      g.box(0,2.4,s*.16,.11,.37,.02,INK)
      g.box(0,2.09,s*.16,.11,.11,.02,INK)
    }
    return
  }
  const rail=type==='barrier', width=rail?3.42:4.06
  for(const side of [-1,1]){
    g.part=side>0?1:0
    const x=side*(width/2-.18),h=rail?.91:1.31
    g.box(x,h/2-.24,0,.21,h+.61,.23,rail?STEEL:BARK)
    g.box(x,h+.12,0,.234,.15,.27,FROST)
  }
  if(rail){
    g.part=3
    g.box(0,.65,.13,width,.39,.096,0xa4afba)
    for(const side of [-1,1]){
      g.box(0,.65+side*.121,.21,width,.124,.13,0x8493a3)
      g.box(side*1.36,.65,.286,.21,.13,.025,HAZARD)
    }
    g.box(0,.9,.13,width,.12,.24,FROST)
  }else{
    for(let i=0;i<2;i++){
      g.part=2+i
      g.box(0,.54+i*.54,.11,width,.21,.115,BOARD)
      g.box(0,.69+i*.54,.11,width+.025,.105,.143,SNOW)
      if(!lod)for(const sign of [-1,1])g.box(sign*1.85,.54+i*.54,.17,.047,.047,.035,IRON)
    }
    g.part=4
    g.box(0,.83,-.114,3.89,.137,.08,TIMBER,.17)
  }
}

function transport(g,type,lod,variant){
  const plow=type==='plow',sled=type==='sled',paint=plow?0xf5791b:[0xae2922,0x245277,0x59856a][variant]
  if(sled){
    g.box(0,.29,.45,.76,.57,1.39,INK)
    g.box(0,.64,0,.84,.51,1.91,paint,.14,'x')
    g.box(0,.92,.57,.61,.22,1.09,INK)
    g.box(0,1,-.54,.83,.55,.16,GLASS,.62,'x')
    g.box(0,.75,-.91,.42,.22,.15,LAMP)
    g.box(0,1.14,-.12,.95,.08,.08,IRON)
    for(const s of [-1,1]){
      g.part=s>0?1:2
      g.box(s*.47,.13,-.76,.17,.096,1.24,IRON)
      g.box(s*.47,.24,-1.49,.17,.089,.41,IRON,.56,'x')
      g.rod([s*.48,.15,-.81],[s*.22,.61,-.47],.051,STEEL)
    }
    return
  }
  const y=plow?.32:0,w=plow?2.37:1.91,d=plow?5.03:4.37
  const R=plow?.59:.39, roof=plow?2.92:1.78
  g.box(0,.51+y,0,w-.09,.34,d,INK)
  g.box(0,.861+y,0,w,.68,d-.11,paint)
  g.box(0,1.21+y,-d*.36,w-.09,.11,d*.23,SNOW)
  g.box(0,.83+y,-d*.5,.88,.37,.04,INK)
  g.box(0,.49+y,-d*.5,w,.18,.17,STEEL)
  if(!lod)for(let i=-2;i<=2;i++)g.box(0,.85+y+i*.067,-d*.5-.028,.77,.029,.022,STEEL)
  const front=plow?-1.59:-1.46, rear=plow?.32:1.94,base=1.14+y
  const c=(front+rear)/2, inset=plow?.15:.66
  g.part=1
  g.cube([[-w*.49,base,front],[w*.49,base,front],[w*.413,roof,front+inset],[-w*.413,roof,front+inset],
    [-w*.49,base,rear],[w*.49,base,rear],[w*.413,roof,rear-.21],[-w*.413,roof,rear-.21]],GLASS)
  g.box(0,roof,c+inset*.34,w*.89,.14,rear-front-inset+.09,paint)
  g.box(0,roof+.113,c+inset*.34,w*.92,.13,rear-front-inset+.14,SNOW)
  for(const side of [-1,1]){
    g.rod([w*.49*side,base,front],[w*.413*side,roof,front+inset],.066,paint,.066,4)
    g.rod([w*.49*side,base,c],[w*.413*side,roof,c],.085,INK,.075,4)
    g.rod([w*.49*side,base,rear],[w*.413*side,roof,rear-.21],.093,paint,.103,4)
    g.box(side*.35*w,.89+y,-d*.5,.36,.23,.07,LAMP)
    g.box(side*.36*w,.84+y,d*.5,.31,.35,.08,0xee2710)
    g.box(side*.539*w,base+.079,front+.39,.23,.16,.24,paint)
    if(plow)g.box(side*.34*w,roof+.23,-.71,.26,.27,.29,LAMP)
    for(let j=0;j<2;j++){
      g.part=2+j+(side>0?2:0)
      const z=(j?1:-1)*d*.325
      g.rod([side*w*.36,R,z],[side*w*.535,R,z],R,INK,R,lod?7:12)
      g.rod([side*w*.53,R,z],[side*w*.55,R,z],R*.58,0x84919b,R*.58,8)
      if(!lod)g.rod([side*w*.54,R,z],[side*w*.56,R,z],R*.31,STEEL,R*.31,6)
    }
  }
  if(plow){
    g.part=6
    g.box(0,1.87,1.47,2.24,.75,1.94,STEEL)
    g.box(0,2.26,1.47,2.23,.16,1.93,SNOW)
    for(const side of [-1,1]){
      g.rod([side*.53,.47,-2.43],[side*.76,.41,-3.07],.107,STEEL)
      g.box(side*.81,.66,-3.07,1.78,1.19,.18,HAZARD,-side*.31,'y')
      g.box(side*.81,.12,-3.1,1.8,.17,.29,IRON,-side*.31,'y')
      g.box(side*1.52,1.37,-2.85,.073,.82,.074,IRON)
    }
  }
}

function structure(g,type,lod){
  if(type==='mine'){
    // Timber headframe with hoist drums, bracing, and a tarred shed roof.
    for(const x of [-1,1])for(const z of [-1,1]){
      g.part++
      g.rod([x*2.62,-1,z*2.47],[x*1.61,9,z*1.77],.297,BARK,.217,4)
      for(let i=0;i<3;i++){
        const a=[x*(2.63-i*.34),i*3,z*(2.48-i*.23)]
        const b=[-x*(2.29-i*.34),i*3+3,z*(2.25-i*.23)]
        g.rod(a,b,.131,BOARD,.127,4)
        g.rod(a,[-b[0],b[1],-b[2]],.159,TIMBER,.121,4)
      }
    }
    for(let i=0;i<3;i++){
      g.part++
      const w=5.4-i*.68
      g.box(0,3+i*3,0,w,.26,w+.19,BARK)
      g.box(0,3.16+i*3,0,w,.11,w+.19,FROST)
    }
    g.part++
    g.box(0,10.15,0,2,2,2.44,TIMBER)
    for(const s of [-1,1]){
      g.rod([s*.9,10,0],[s*1.39,10,0],.93,IRON,.93,10)
      g.rod([s*1.39,10,0],[s*1.44,10,0],.57,STEEL,.57,10)
    }
    g.box(0,11.49,0,4,.35,4.5,FROST,.27)
  }else if(type==='bridge'){
    for(let i=0;i<25;i++){
      g.part=i%5
      g.box(0,.021,i*.48-5.76,8.16,.21,.466,i%3?BOARD:TIMBER)
      if(i%5===0)g.box(0,.135,i*.48-5.76,8.24,.056,.44,SHADE)
    }
    for(const s of [-1,1]){
      g.part=5+(s>0?1:0)
      g.box(s*3.97,.68,0,.18,.24,12,BOARD)
      g.box(s*3.97,1.26,0,.22,.18,12,BOARD)
      g.box(s*3.97,1.39,0,.24,.12,12,SNOW)
      g.box(s*3.52,-.42,0,.53,.75,12,BARK)
      for(let i=-3;i<=3;i++){
        g.box(s*3.97,.08,i*1.94,.27,2.78,.28,TIMBER)
        g.box(s*3.97,1.53,i*1.94,.32,.09,.32,SNOW)
      }
    }
  }else if(type==='tunnel'){
    for(const sign of [-1,1]){
      g.part=sign>0?0:1
      g.box(6.1*sign,.55,0,1.96,6.14,14,STEEL)
      g.box(5.07*sign,1.15,0,.11,.72,14,0xeb923f)
    }
    const seg=17
    for(let i=0;i<seg;i++){
      const a=Math.PI*(i+.5)/seg,x=6.1*cos(a),y=3.51+6.1*sin(a)
      g.part=2+i%5
      g.box(x,y,0,2,1.39,14,i%2?0x607084:0x718396,a)
      if(i>1&&i<seg-2)g.box(x*1.143,y+.89*sin(a),0,.63,1.47,14.3,SNOW,a)
      if(i%4===0)for(const side of [-1,1]){
        g.box(x*.84,y-.99*sin(a),3.6*side,.14,.39,1.3,LAMP,a)
      }
    }
  }
}

function ski(g){
  for(const sign of [-1,1]){
    g.part=sign>0?1:0
    g.box(sign*.151,.86,0,.165,1.96,.073,sign>0?HAZARD:0x2a72af,-sign*.105)
    g.box(sign*.255,1.89,.049,.165,.19,.071,SNOW,.52,'x')
    g.box(sign*.144,.82,.076,.138,.31,.113,IRON,-sign*.105)
    g.rod([sign*.17,0,.18],[sign*.39,1.47,-.13],.019,STEEL)
    g.box(sign*.385,1.39,-.118,.063,.25,.062,IRON,-sign*.151)
  }
}

function lift(g,lod){
  g.rod([0,-.72,0],[0,.92,0],.81,0x758494,.61,8)
  g.rod([0,.66,0],[0,11.64,0],.42,STEEL,.26,8)
  g.box(0,1.49,0,.86,1.46,.81,HAZARD)
  if(!lod)for(let i=0;i<21;i++){
    g.box(.43,2.19+i*.44,.02,.29,.054,.54,0x8395a3)
  }
  g.part=1
  g.box(0,11.43,0,7.72,.39,.69,IRON)
  g.box(0,11.67,0,7.76,.11,.73,SNOW)
  for(const side of [-1,1]){
    g.rod([0,9.36,0],[side*2.89,11.42,0],.135,STEEL,.135,5)
    g.box(side*3.54,11.53,0,.31,.34,3.39,STEEL)
    for(let i=-1;i<=1;i++){
      g.rod([side*3.29,11.72,1.25*i],[side*3.78,11.72,1.25*i],.28,INK,.28,8)
    }
  }
}

function carriage(g,chair){
  g.box(0,-.054,0,.27,.17,.71,IRON)
  g.rod([0,0,0],[.52,-.43,0],.076,STEEL)
  g.rod([.52,-.43,0],[0,-1.49,0],.073,IRON)
  if(chair){
    g.box(0,-2.83,0,2.25,.23,.71,0x8e3226)
    g.box(0,-2.67,0,2.25,.18,.71,FROST)
    g.box(0,-2.39,-.32,2.25,.89,.14,0x8e3226)
    for(const s of [-1,1])g.rod([s*1.08,-2.84,0],[0,-1.39,0],.052,IRON)
    g.box(0,-2.26,.36,2.25,.08,.08,STEEL)
    return
  }
  g.box(0,-1.56,0,2.41,.23,2.06,HAZARD)
  g.box(0,-1.41,0,2.39,.11,2.01,FROST)
  g.box(0,-2.36,0,2.19,1.44,1.85,0x223c56)
  g.box(0,-3.14,0,2.31,.59,1.95,0xdb3925)
  g.box(0,-3.47,0,2.09,.15,1.84,IRON)
  for(const side of [-1,1]){
    for(let i=-1;i<=1;i++)g.box(side*1.09,-2.32,.91*i,.113,1.41,.114,IRON)
    g.box(0,-2.34,.93*side,.08,1.47,.07,IRON)
    g.box(0,-3.04,.99*side,1.93,.14,.032,SNOW)
  }
}

function build(type,v,lod){
  const g=new Kit(), rng=rand(v*13849+333)
  switch(type){
    case 'tree': fir(g,v,lod,rng);break
    case 'clump': case 'ice': case 'rock': case 'waterfall':crag(g,v,lod,rng,type);break
    case 'bush': shrub(g,lod,rng);break
    case 'cabin': case 'lodge': chalet(g,v,lod,rng,type==='lodge');break
    case 'fence': case 'barrier': case 'sign':barrier(g,type,lod);break
    case 'car': case 'plow': case 'sled':transport(g,type,lod,v);break
    case 'mine': case 'bridge': case 'tunnel':structure(g,type,lod);break
    case 'ski':ski(g);break
    case 'lift':lift(g,lod);break
    case 'carriage':carriage(g,v===1);break
    case 'wire':g.box(0,0,0,.052,.052,1,IRON);break
  }
  return g
}

const variations=new Set(['tree','cabin','lodge','car','rock','ice','waterfall'])
const followGround=new Set(['car','plow','sled','fence','barrier','bridge','tunnel'])
const heights={tree:10.5,bush:1,rock:2,clump:.24,ice:7,fence:1.3,barrier:1,sign:3,cabin:7,lodge:10,
  car:2,plow:3,sled:1.1,bridge:1.3,tunnel:11,mine:12,waterfall:17,ski:2,lift:12}
const up=new T.Vector3(0,1,0), front=new T.Vector3(0,0,1)
const work=new T.Matrix4(),rot=new T.Quaternion(),pos=new T.Vector3(),scale=new T.Vector3(),temp=new T.Vector3()
const forward=new T.Vector3(),surf=new T.Vector3()
const sphere=new T.Sphere()
function modelMaterial(grain){
  const mat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
  mat.customProgramCacheKey=()=>grain?'props-grain':'props-lite'
  mat.onBeforeCompile=shader=>{
    shader.vertexShader='attribute float lamp; varying float vLamp; varying vec3 localPoint;\n'+shader.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\n vLamp=lamp; localPoint=position;')
    shader.fragmentShader='varying float vLamp; varying vec3 localPoint; uniform sampler2D grainTex;\n'+shader.fragmentShader
      .replace('#include <opaque_fragment>','outgoingLight += vLamp*vec3(0.93,0.42,0.11);\n#include <opaque_fragment>')
    if(!grain)return
    shader.uniforms.grainTex={value:grain}
    shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 c=diffuseColor.rgb;
      vec3 p=localPoint;
      float wood=smoothstep(.03,.125,c.r-c.g)*(1.-vLamp);
      float white=smoothstep(.3,.86,c.b);
      vec2 uv=vec2(p.x+p.z*.71, p.y+p.z*.21);
      vec4 broad=texture2D(grainTex,uv*.22)-.5;
      vec2 fibers=vec2((p.x+p.z)*.32,p.y*2.8+broad.x*.16);
      vec4 grit=texture2D(grainTex,mix(uv*2.53,fibers,wood))-.5;
      float relief=dot(broad.rg,vec2(.5,.36))+dot(grit.rgb,vec3(.51,.48,.34));
      diffuseColor.rgb*=1.+relief*mix(.9,.27,white)*(1.-vLamp);
    `)
  }
  return mat
}

function contactTexture(){
  const rgba=new Uint8Array(64*64*4)
  for(let x=0;x<64;x++)for(let y=0;y<64;y++){
    const i=(64*y+x)*4, d=((x-31.5)**2+(y-31.5)**2)/988
    rgba[i]=rgba[i+1]=rgba[i+2]=255
    rgba[i+3]=Math.round(255*max(0,1-d)**2*(.58+.42*Math.exp(-d*14)))
  }
  const tex=new T.DataTexture(rgba,64,64)
  tex.minFilter=tex.magFilter=T.LinearFilter
  tex.needsUpdate=true
  return tex
}

function floorNormal(world,x,s,r,out){
  const h=min(2,max(.18,r*.67))
  return out.set(world.height(x-h,s)-world.height(x+h,s),h*2,world.height(x,s+h)-world.height(x,s-h)).normalize()
}

// Each active LOD is a single batch. Batches grow geometrically and are
// retained between streamed strips; an empty batch costs no draw call.
class Batch {
  constructor(parent,geo,mat,shadows){
    this.geo=geo;this.mat=mat;this.parent=parent;this.shadows=shadows
    this.capacity=0;this.n=0
  }
  put(matrix){
    if(this.n===this.capacity){
      this.capacity=this.capacity*2||8
      const next=new T.InstancedMesh(this.geo,this.mat,this.capacity)
      next.frustumCulled=false
      next.instanceMatrix.setUsage(T.DynamicDrawUsage)
      next.castShadow=this.shadows
      next.receiveShadow=!this.mat.transparent
      if(this.mesh){
        next.instanceMatrix.array.set(this.mesh.instanceMatrix.array)
        this.parent.remove(this.mesh)
        this.mesh.dispose()
      }
      this.mesh=next;this.parent.add(next)
    }
    this.mesh.setMatrixAt(this.n++,matrix)
  }
  flush(){
    if(!this.mesh)return
    this.mesh.visible=this.n>0
    if(this.n){
      this.mesh.count=this.n
      this.mesh.instanceMatrix.clearUpdateRanges()
      this.mesh.instanceMatrix.addUpdateRange(0,this.n*16)
      this.mesh.instanceMatrix.needsUpdate=true
      this.n=0
    }
  }
  dispose(){
    this.mesh?.dispose();this.geo.dispose()
  }
}

export class Scenery {
  constructor(scene,world,options){
    this.world=world
    this.o=options
    this.q=options.quality??1
    this.root=new T.Group()
    scene.add(this.root)
    this.material=modelMaterial(this.q>0&&world.noise)
    this.dark=new T.MeshBasicMaterial({
      map:contactTexture(),color:0x223955,transparent:true,opacity:.67,depthWrite:false,
      side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1})
    this.shadow=new Batch(this.root,new T.PlaneGeometry(1,1).rotateX(-Math.PI/2),this.dark,false)
    this.batches=new Map()
    this.poses=new WeakMap()
    this.crumbs=new Map()
    this.bodies=[]
    this.broken=new Map()
    this.lifts=new Map()
    this.frustum=new T.Frustum()
    this.time=0
  }

  batch(type,v,lod){
    const key=type+v+lod
    let batch=this.batches.get(key)
    if(!batch){
      const geo=build(type,v,lod).bake()
      batch=new Batch(this.root,geo,this.material,this.q>0&&lod<2&&type!=='wire')
      this.batches.set(key,batch)
    }
    return batch
  }

  pose(obj){
    const saved=this.poses.get(obj)
    if(saved)return saved
    const {x,s,y,type,r,angle=0}=obj
    const k=r/specs[type],h=heights[type]*k
    const n=floorNormal(this.world,x,s,r,new T.Vector3())
    const orient=new T.Quaternion().setFromAxisAngle(up,angle)
    const terrain=new T.Quaternion().setFromUnitVectors(up,n)
    const model=new T.Matrix4().compose(pos.set(x,y,-s),followGround.has(type)?rot.copy(terrain).multiply(orient):orient,scale.setScalar(k))
    const length=type==='tree'?5.8*k:type==='bush'?2.35*k:type==='sign'||type==='lift'?2*k:r*3.25
    const contact=new T.Matrix4().compose(pos.set(x,y+.025,-s),terrain,scale.set(length,1,length))
    const v=variations.has(type)?hash(String(obj.id))%3:0
    const pose={model,contact,v,k,h,n}
    this.poses.set(obj,pose)
    return pose
  }

  sync(objects,x,s,dt,camera){
    this.time+=dt
    this.lifts.clear()
    const q=this.q,c=camera.position,quality=[.7,1,1.31,1.64][q]
    camera.updateMatrixWorld()
    this.frustum.setFromProjectionMatrix(work.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    const range=[270,390,515,660][q], limit=range*range
    const near=20*quality,mid=72*quality, detail=[95,142,192,220][q]
    for(let i=0;i<objects.length;i++){
      const obj=objects[i],{type,x:ox,s:os,y,r}=obj
      if(!specs[type])continue
      const d2=(ox-c.x)**2+(y-c.y)**2+(os+c.z)**2
      if(d2>limit)continue
      if(type==='lift'&&!obj.dead){
        const lane=obj.lane??0
        if(!this.lifts.has(lane))this.lifts.set(lane,[])
        this.lifts.get(lane).push(obj)
      }
      const ratio=r/specs[type],height=heights[type]*ratio
      sphere.center.set(ox,y+.47*height,-os)
      sphere.radius=max(height*.71,r*2.24)+min(18,13*ratio)
      if(!this.frustum.intersectsSphere(sphere))continue
      const dist=sqrt(d2)
      if(dist>detail&&height<1.35)continue
      if(dist>max(25,detail*height))continue
      const {v,k,model,contact}=this.pose(obj)
      if(obj.dead){
        this.remains(obj,v,k)
        continue
      }
      const level=dist/(min(1.3,k)*max(1,min(2.1,r/3)))
      const lod=level<near?0:level<mid?1:2
      this.batch(type,v,lod).put(model)
      if(dist<detail&&(height>.23||dist<24)&&type!=='bridge'&&type!=='tunnel')this.shadow.put(contact)
    }
    this.cables()
    this.physics(dt,c)
    for(const batch of this.batches.values())batch.flush()
    if(this.shadow.mesh)this.shadow.flush()
  }

  cables(){
    for(const row of this.lifts.values()){
      row.sort((a,b)=>a.s-b.s)
      for(let i=1;i<row.length;i++){
        const a=row[i-1],b=row[i],ds=b.s-a.s
        if(ds>115||ds<2)continue
        const steps=this.q<2?4:8
        for(const side of [-1,1]){
          const start=a.x+3.55*side,dx=b.x-a.x,dy=b.y-a.y
          const y=a.y+12
          const bend=ds*.024
          const line=t=>y+dy*t-4*bend*t*(1-t)
          for(let j=0;j<steps;j++){
            const k=j/steps,t=(j+1)/steps,avg=(t+k)*.5
            forward.set(dx/steps,line(t)-line(k),-ds/steps)
            pos.set(start+dx*avg,(line(k)+line(t))*.5,-a.s-ds*avg)
            scale.set(1,1,forward.length()+.01)
            rot.setFromUnitVectors(front,forward.normalize())
            this.batch('wire',0,2).put(work.compose(pos,rot,scale))
          }
          const chair=this.o.mount===6
          const u=(side>0?.29:.77)+(chair?0:this.time*.069*side)
          const t=u-Math.floor(u)
          pos.set(start+dx*t,line(t),-a.s-ds*t)
          rot.setFromAxisAngle(up,Math.atan2(-dx,ds)+(side>0?0:Math.PI))
          this.batch('carriage',chair?1:0,2).put(work.compose(pos,rot,scale.setScalar(1)))
        }
      }
    }
  }

  // Dead obstacles keep a small silhouette even after their rigid bodies
  // have gone to sleep, including when returning to a previously visited strip.
  remains(obj,v,k){
    const {type,x,s,y,id}=obj
    if(['clump','bush','ski','sign'].includes(type))return
    if(this.broken.has(id))return
    const pose=this.pose(obj)
    if(pose.wreck){this.batch(type,v,2).put(pose.wreck);return}
    const angle=hash(String(id))*.005
    if(type==='tree'){
      const p=2.65*k,tx=x+sin(angle)*p,ts=s+cos(angle)*p
      const fall=Math.atan2(this.world.height(tx,ts)-y,p)
      rot.setFromAxisAngle(up,-angle).multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),fall-Math.PI*.5))
      pose.wreck=new T.Matrix4().compose(pos.set(x,y+.21*k,-s),rot,scale.setScalar(.71*k))
    }else{
      const a=obj.angle??0
      rot.setFromAxisAngle(up,a).multiply(new T.Quaternion().setFromAxisAngle(front,.21))
      pose.wreck=new T.Matrix4().compose(pos.set(x,y,-s),rot,scale.set(k*.83,k*.22,k*.76))
    }
    this.batch(type,v,2).put(pose.wreck)
  }

  breakObject(obj,impactSpeed=10,dirX=0,dirS=1){
    if(!specs[obj.type]||obj.type==='clump'||this.broken.has(obj.id))return
    const {type,id,x,s,y}=obj
    const {v,k,model}=this.pose(obj),key=type+v
    if(!this.crumbs.has(key)){
      const pieces=build(type,v,1).pieces()
      for(const p of pieces){
        p.extent=p.geo.boundingBox.getSize(new T.Vector3()).multiplyScalar(.5)
        p.batch=new Batch(this.root,p.geo,this.material,false)
        this.batches.set('debris'+key+'_'+this.batches.size,p.batch)
      }
      this.crumbs.set(key,pieces)
    }
    const rng=rand(hash(String(id))),arcade=this.o.physics==='arcade'
    const speed=min(40,impactSpeed),kick=(arcade?1:.67)*max(3,speed*.48)*min(1,k)
    const hinge=type==='tree'||type==='lift',rock=type==='rock'||type==='ice'
    const pieces=this.crumbs.get(key)
    this.broken.set(id,pieces.length)
    for(let i=0;i<pieces.length;i++){
      const part=pieces[i],center=part.center.clone().applyMatrix4(model)
      const q=new T.Quaternion().setFromRotationMatrix(work.extractRotation(model))
      const v=new T.Vector3(dirX*.66+rng()-.5,.16+rng()*.49,-dirS*.66+rng()-.5).multiplyScalar(kick)
      const axis=new T.Vector3(rng()-.5,rng()-.5,rng()-.5).normalize()
      const spin=(2+rng()*6)/(1+part.extent.length()*.18*k)
      const body={obj,part,q,v,axis,spin,k,center,rock,t:0,rest:false}
      if(i===0&&hinge){
        body.pivot=new T.Vector3(x,y,-s)
        body.axis.set(-dirS,.03,-dirX).normalize()
        body.fall=0
        body.spin=.35+min(2,speed*.032)
        // Lean into the impulse before the trunk tears free.
        body.restOrientation=q.clone()
        body.v.multiplyScalar(.39)
      }
      this.bodies.push(body)
    }
    const budget=[30,56,85,123][this.q]
    while(this.bodies.length>budget)this.drop(0)
  }

  drop(i){
    const id=this.bodies[i].obj.id
    const count=this.broken.get(id)-1
    if(count>0)this.broken.set(id,count)
    else this.broken.delete(id)
    this.bodies.splice(i,1)
  }

  physics(dt,camera){
    // Substep large frame deltas to keep the smallest boards from tunnelling.
    const gravity=this.o.gravity??9.81
    const n=min(6,Math.ceil(dt*60)),h=n?min(dt,.10)/n:0
    for(let i=this.bodies.length-1;i>=0;i--){
      const b=this.bodies[i],{part,q,center:p,axis,v,k}=b
      if(!b.obj.dead||p.distanceToSquared(camera)>160**2){
        this.drop(i);continue
      }
      for(let j=0;j<n&&!b.rest;j++){
        b.t+=h
        if(b.pivot){
          b.spin+=h*(2.64+2*sin(b.fall))
          b.fall+=h*b.spin
          q.setFromAxisAngle(axis,b.fall).multiply(b.restOrientation)
          p.copy(part.center).multiplyScalar(k).applyQuaternion(q).add(b.pivot)
          if(b.fall>1.04){
            b.pivot=null;v.y=-k*2;b.spin*=.59
          }
          continue
        }
        v.y-=gravity*h
        p.addScaledVector(v,h)
        q.premultiply(rot.setFromAxisAngle(axis,b.spin*h)).normalize()
        const ground=this.world.height(p.x,-p.z)
        const extent=part.extent
        if(p.y>ground+part.geo.boundingSphere.radius*k)continue
        floorNormal(this.world,p.x,-p.z,k,surf)
        temp.copy(surf).applyQuaternion(rot.copy(q).invert())
        const r=k*(abs(temp.x)*extent.x+abs(temp.y)*extent.y+abs(temp.z)*extent.z)
        const penetration=r*.84-(p.y-ground)*surf.y
        if(penetration<=0)continue
        p.addScaledVector(surf,penetration)
        const incoming=v.dot(surf)
        if(incoming<0)v.addScaledVector(surf,-incoming*(b.rock?1.45:1.22))
        const damping=Math.exp(-(b.rock?2.28:8.5)*h)
        v.multiplyScalar(damping)
        b.spin*=damping
        b.rest=(v.lengthSq()<.42&&b.t>.4)||b.t>7
      }
      part.batch.put(work.compose(p,q,scale.setScalar(k)))
    }
  }

  reset(){
    this.bodies.length=0
    this.broken.clear()
    this.time=0
  }

  dispose(){
    this.root.removeFromParent()
    this.reset()
    for(const b of this.batches.values())b.dispose()
    this.shadow.dispose()
    this.dark.map.dispose()
    this.dark.dispose()
    this.material.dispose()
    this.batches.clear()
    this.crumbs.clear()
    this.root.clear()
  }
}
