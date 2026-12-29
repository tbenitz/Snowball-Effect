import * as T from '../vendor/three.module.min.js'
import { defaults } from './config.js'
import { atmosphere, horizon, grainTexture } from './sky.js'
import { snowMaterial, seedlings } from './snow.js'

const { abs, cos, sin, floor, max, min, sqrt } = Math
const wave = 2 * Math.PI
const clamp = t => min(1, max(0,t))
function ease(a,b,t) {
  const k = clamp((t-a)/(b-a))
  return k*k*(3-2*k)
}
function hash(n) {
  n = Math.imul(n ^ n>>>16, 0x7feb352d)
  n = Math.imul(n ^ n>>>15, 0x846ca68b)
  return ((n ^ n>>>16)>>>0) / 4294967296
}
function value(x,y,k) {
  const u=floor(x), v=floor(y), a=ease(0,1,x-u), b=ease(0,1,y-v), i=u+v*9013+k
  return (hash(i)*(1-a)+hash(i+1)*a)*(1-b)+(hash(i+9013)*(1-a)+hash(i+9014)*a)*b
}

// Palette and physical surface are driven by the exact same field. A channel of
// the field attribute stores gloss so that saturated slush and open water catch the sun.
const palette = {
  powder: [0xffffff,0.0], wet: [0xcce3f2,.31], packed: [0xe2efff,.08],
  slush: [0x9dafa9,.36], ice: [0x80c8e4,.82], lake: [0x71bddf,.91],
  gravel: [0x888685,0], dirt: [0x9f7458,0], asphalt: [0x4a535d,.05],
  deep: [0x064563,1], shallow: [0x4199b5,.93],
}
for (const data of Object.values(palette)) data[0] = new T.Color(data[0])
const CHUNK = 64

export class World {
  constructor(options = {}) {
    this.o={...defaults,...options}
    const {seed, mount, mode, slope, depth, quality, weather}=this.o
    this.seed=(Number(seed)|0)+Math.imul(mount,974921)
    this.m=mount
    this.q=quality
    this.arena=mode==='king'
    this.urban=mount===7 || mount===9
    this.glacier=mount===4
    this.end=mode==='endless'||mode==='sandbox' ? Infinity : this.o.length
    this.grade=slope*[.296,.306,.252,.282,.268,.363,.29,.25,.293,.236,.331,.289][mount]
    this.depth=depth*(mount===3?1.55:1)*({light:1.14,heavy:1.5,blizzard:1.28}[weather]||1)
    this.a=wave*hash(this.seed+3)
    this.b=wave*hash(this.seed+13)
    this.phase=14*sin(this.a)+8*sin(this.b)
    this.origin=this.level(0)
    this.columns=[]
    this.chunks=new Map()
    this.ruts=new Map()
    this.frustum=new T.Frustum()
    this.projection=new T.Matrix4()
    this.group=new T.Group()
  }

  center(s) {
    if (this.arena) return 0
    return (14*sin(s*.009+this.a)+8*sin(s*.022+this.b)-this.phase)*.78
  }
  road(s) {
    return this.center(s)+(this.urban?30*sin(s*.019):47+17*sin(s*.017+this.b))
  }
  river(s) {
    return this.center(s)-70+14*sin(s*.009+this.a+1.8)
  }

  // Integral of a positive, varying grade. Longer shelves through settlements
  // lead into a gentle runout below the finish, without a sudden change of tilt.
  level(s) {
    const t=max(0,s-this.end+455)
    const ramp=t<130 ? t*t/260 : t-65
    const extra=max(0,t-130)
    const taper=extra<130?extra*extra/260:extra-65
    const w=wave/500
    return -this.grade*(s-.68*ramp-.34/w*sin((s-.68*ramp-350)*w)-.09*taper)
  }
  section(s) {
    if(this.last?.s===s) return this.last
    const x0=this.center(s), river=this.river(s), road=this.road(s)
    const shelf=cos((s-350)*wave/500)
    const basin=ease(.29,.92,shelf)
    const lakeCenter=350+500*Math.round((s-350)/500)
    const lakeLift=basin*(this.level(lakeCenter)-this.level(s))
    const phase=((s%1152)+1152)%1152
    const village=this.end===Infinity ? ease(798,906,phase)*(1-ease(1080,1152,phase)) : ease(this.end-455,this.end-270,s)
    const jump=(s-110+29*sin(this.a))%213
    const launch=jump>=0&&jump<22?ease(0,16,jump)*(1-ease(16,22,jump)):0
    const origin=this.level(s)-this.origin
    const asphalt=this.urban || (this.m===6 && village>.1) || (this.m===0 && village>.43)
    const riverWidth=5+(this.m===2?33:this.glacier?28:this.m===8?11:7)*basin
    const wave1=sin(.075*s+this.b), wave2=cos(.036*s+this.a)
    const ice=this.glacier?22:9
    const valley=sin(s*.041+this.a)*4.3+sin(s*.017+this.b)*9
    return this.last={s,x0,road,river,riverWidth,origin,asphalt,ice,village,basin,lakeLift,
      wave1,wave2,valley,launch,side:sin((floor((s-110+29*sin(this.a))/213))*2+this.b)<0?-22:21,
      wet:sin(s*.042+this.a), line:32+8*cos(s*.023+this.a)}
  }

  height(x,s) {
    if(this.arena) {
      const d=sqrt(x*x+s*s)
      return .00038*d*d + .0115*max(0,d-55)**2/(1+max(0,d-90)*.028)
    }
    const p=this.section(s), dx=x-p.x0, ax=abs(dx)
    const road=abs(x-p.road), river=abs(x-p.river)
    const mellow=(1-p.village*.78)*(1-ease(17,5,road)*.91)
    const drifts=sin(.147*dx+p.wave2*1.7)*p.wave1*.48
                +sin(.38*dx+s*.23+this.a)*sin(s*.131+this.b+dx*.24)*.088
                +sin(dx*.092-.031*s+this.b)*sin(.049*s+this.a)*1.47
    const kick=p.launch*ease(18,4,abs(dx-p.side))*(this.m===6?3.9:2.6)
    const rise=ease(14,87,ax)*3.1 + ease(66,148,ax)*9
    const banks=ease(p.riverWidth+12,p.riverWidth-2,river)
    // Guaranteed central traverse. Outside it, asymmetric buttresses, cirques,
    // fluted rock walls, and a separate meltwater channel follow the watershed.
    let h=rise + (drifts*ease(0,68,s)*min(this.depth,1.6)+kick)*mellow
    if(ax>50) {
      const n=value(x*.019,s*.023,this.seed)
      const r=value(x*.052+3,s*.05,this.seed+141)
      const g=value(x*.15,s*.135,this.seed+99)
      const spur=ease(this.m===8?55:76,168,ax)
      const crest=(this.m===8?1.52:this.m===5?1.32:this.m===2?.65:1)
      h+=((n-.23)*117+abs(r-.44)*44+(g-.4)*12+23)*spur*crest
      h+=ease(55,115,ax)*(r-.46)*12*mellow
      h+=ease(180,360,ax)*(38+66*sin(.015*s+this.a+dx*.027))
    }
    h=h*(1-banks) - (3.4+.6*p.basin-p.lakeLift)*banks
    return p.origin + h
  }

  surface(x,s) {
    if(this.arena) {
      const r=Math.hypot(x,s)
      return r<15?'ice':r>53?'powder':'packed'
    }
    const p=this.section(s), dx=x-p.x0
    const water=abs(x-p.river)
    if(water<p.riverWidth) {
      if(p.basin>.46 || this.glacier) return 'lake'
      if(this.m===8 || this.m===10 || this.m===0 || this.m===7 || this.m===9)
        return water<p.riverWidth*.45?'deep':'shallow'
      return 'ice'
    }
    const road=abs(x-p.road)
    if(p.asphalt && road<5.7) return 'asphalt'
    if(p.asphalt && road<7.5) return 'gravel'
    if(road<5.4 && this.m!==3 && !this.glacier) return 'packed'
    const iceRoute=dx+p.line+2*sin(s*.087)
    if(abs(iceRoute)<p.ice*.63 && (this.glacier || (p.wave2>.26 && s>55)))
      return 'ice'
    const vein=sin(dx*.143+.013*s+this.b)+sin(s*.081+this.a)*.76+sin(dx*.54-s*.104)*.23
    if(abs(dx)>13 && s>75 && vein>(this.m===10?1.03:1.59) && (this.m===10 || this.depth<.74 || p.village>.3 || abs(dx)>49))
      return vein>1.82?'gravel':'dirt'
    if(road<10 && p.wet>.12 && p.village>.12 && !this.glacier) return 'slush'
    if(this.glacier && abs(dx)>8 && vein<-.47) return 'ice'
    if(this.o.weather==='sunny' && p.wet>.51 && vein<-.92 && s>80) return 'wet'
    if(abs(dx-p.valley)<max(3,10/this.depth) && s>24 && this.m!==3) return 'packed'
    return 'powder'
  }

  mount(scene) {
    this.scene=scene
    this.noise=grainTexture()
    this.light=atmosphere(scene,this.group,this.o,this.noise)
    this.hills=horizon(this.light,this.o,this.noise,this.seed)
    this.group.add(this.hills)
    this.snow=snowMaterial(this.light,this.o,this.noise)
    this.flora=seedlings(this)
    this.group.add(this.flora)
    // Keep identical x coordinates at shared chunk edges. Endpoint columns
    // flare out in the distance so the camera never looks beyond the terrain.
    for (let x=-180;x<180;) {
      this.columns.push(x)
      x+=abs(x)<20&&this.q>0?1:abs(x)<100&&this.q>1?1:abs(x)>92&&this.q<2?4:abs(x)>45&&this.q===0?3:2
    }
    if(this.columns.at(-1)<180) this.columns.push(180)
    for(let x=190;x<=450;x+=x<220?10:23) {
      this.columns.unshift(-x)
      this.columns.push(x)
    }
    scene.add(this.group)
    this.wanted=new Map()
    if(typeof Worker==='function' && !this.arena) {
      const stop=()=>{
        this.worker?.terminate()
        this.worker=null
        this.block=undefined // requeue synchronously on the next frame
      }
      try {
        this.worker=new Worker(new URL('./terrain-worker.js',import.meta.url),{type:'module'})
        this.worker.onerror=stop
        this.worker.onmessage=({data})=>{
          const {i,step}=data
          if(!this.wanted.has(i) || this.chunks.get(i)?.userData.step<=step) return
          const g=new T.BufferGeometry()
          for(const name of ['position','normal','color','field']) {
            g.setAttribute(name,new T.BufferAttribute(data[name],3))
          }
          g.setIndex(new T.BufferAttribute(data.indices,1))
          this.install(i,step,g)
        }
        this.worker.postMessage({options:this.o,columns:this.columns})
      } catch {stop()}
    }
  }

  patch(i,step) {
    const nx=this.columns.length, nz=CHUNK/step, n=nx*(nz+3)
    const pos=new Float32Array(n*3), rgb=new Float32Array(n*3), props=new Float32Array(n*3)
    const indices=new (n<65536?Uint16Array:Uint32Array)((nx-1)*(nz+2)*6)
    let k=0, j=0
    // One row of overlap for vertex normals, trimmed with drawRange.
    for(let z=-1;z<=nz+1;z++) {
      const s=CHUNK*i+z*step, p=this.section(s)
      for(let u=0;u<nx;u++,k++) {
        const x=this.columns[u], y=this.height(x,s), surface=this.surface(x,s)
        const [color,gloss]=palette[surface]
        const a=k*3
        pos[a]=x; pos[a+1]=y; pos[a+2]=-s
        rgb[a]=color.r; rgb[a+1]=color.g; rgb[a+2]=color.b
        props[a]=gloss
        props[a+1]=p.asphalt&&!this.arena ? x-p.road : 999
        props[a+2]=abs(x-p.x0)
        if(z<=nz && u<nx-1) {
          indices[j++]=k; indices[j++]=k+1; indices[j++]=k+nx
          indices[j++]=k+nx; indices[j++]=k+1; indices[j++]=k+nx+1
        }
      }
    }
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.BufferAttribute(pos,3))
    geo.setAttribute('color',new T.BufferAttribute(rgb,3))
    geo.setAttribute('field',new T.BufferAttribute(props,3))
    geo.setIndex(new T.BufferAttribute(indices,1))
    geo.computeVertexNormals()
    return geo
  }

  install(i,step,geo) {
    const older=this.chunks.get(i)
    if(older) {
      older.geometry.dispose()
      this.group.remove(older)
    }
    const nx=this.columns.length,nz=CHUNK/step,n=geo.attributes.position.count
    const deforms=new Int8Array(n)
    const history=this.ruts.get(i)
    if(history) for(let row=0;row<=nz;row++){
      deforms.set(history.subarray(row*step*nx,(row*step+1)*nx),nx*(row+1))
    }
    geo.setAttribute('rut',new T.BufferAttribute(deforms,1,true).setUsage(T.DynamicDrawUsage))
    geo.setDrawRange((nx-1)*6,nz*(nx-1)*6)
    geo.computeBoundingBox()
    geo.computeBoundingSphere()
    const mesh=new T.Mesh(geo,this.snow)
    mesh.receiveShadow=true
    mesh.userData.step=step
    this.chunks.set(i,mesh)
    this.group.add(mesh)
  }

  // Persist the compressed snow field independently of streamed render meshes.
  // A signed byte at each sample stores inward compaction or a lifted berm.
  track(x,s,r) {
    if(r<.18 || !this.columns.length) return
    const surface=this.surface(x,s)
    if(surface!=='powder'&&surface!=='packed'&&surface!=='wet'&&surface!=='slush') return
    const nx=this.columns.length, reach=r*1.45, depth=min(1,r*.035/.11)
    const first=floor((s-reach)/CHUNK), last=floor((s+reach)/CHUNK)
    for(let i=first;i<=last;i++){
      const mesh=this.chunks.get(i), attr=mesh?.geometry.getAttribute('rut')
      const step=mesh?.userData.step||1
      let bytes=this.ruts.get(i)
      if(!bytes) this.ruts.set(i,bytes=new Int8Array(nx*(CHUNK+1)))
      const a=max(0,Math.ceil(s-reach-i*CHUNK)), b=min(CHUNK,floor(s+reach-i*CHUNK))
      let left=0
      while(this.columns[left]<x-reach) left++
      let changed=false
      for(let j=a;j<=b;j++) {
        const dz=(s-i*CHUNK-j)/r
        for(let u=left;u<nx&&this.columns[u]<x+reach;u++) {
          const dx=(x-this.columns[u])/r
          const f=dx*dx+dz*dz
          if(f>2.1) continue
          const fade=1-ease(.11,1.02,f), bump=max(0,1-abs(f-1.31)*1.71)
          const key=j*nx+u, old=bytes[key]
          const v=Math.round(127*depth*(fade-.81*bump))
          if(v<0?old>0||old<=v:old>=v) continue
          bytes[key]=v
          if(attr && j%step===0) {
            attr.array[(1+j/step)*nx+u]=v
            changed=true
          }
        }
      }
      if(changed){
        attr.addUpdateRange((floor(a/step)+1)*nx,(floor(b/step)-floor(a/step)+1)*nx)
        attr.needsUpdate=true
      }
    }
  }

  deformedHeight(x,s) {
    const h=this.height(x,s), i=floor(s/CHUNK), bytes=this.ruts.get(i)
    if(!bytes) return h
    const xs=this.columns,n=xs.length
    let u=0
    while(u<n-2 && xs[u+1]<x)u++
    const j=floor(s-i*CHUNK), k=n*j+u
    const a=clamp((x-xs[u])/(xs[u+1]-xs[u])), b=s-floor(s)
    const f=(1-b)*((1-a)*bytes[k]+a*bytes[k+1])+b*((1-a)*bytes[k+n]+a*bytes[k+n+1])
    return h-f*(.11/127)
  }

  update(x,s,time,camera) {
    const block=floor(s/CHUNK), extent=[6,8,10,12][this.q]
    if(block!==this.block) {
      const adjacent=abs(block-this.block)===1
      this.block=block
      this.wanted.clear()
      const tail=max(3,Math.ceil(extent*.57))
      for(const [i,chunk] of this.chunks) {
        if(i<block-tail || i>block+extent) {
          this.chunks.delete(i)
          chunk.geometry.dispose()
          this.group.remove(chunk)
        }
      }
      for(let i=block-tail;i<=block+extent;i++) {
        const d=abs(i-block)
        const step=this.o.economy?(d<2?2:4):d<2?(this.q>0||i===0?1:2):d<4?2:4
        this.wanted.set(i,step)
        const existing=this.chunks.get(i)
        if(existing && existing.userData.step<=step) continue
        if(this.worker && adjacent && (existing || d>=3)){
          // Keep the previous LOD visible until its replacement is available.
          this.worker.postMessage({i,step})
        } else this.install(i,step,this.patch(i,step))
      }
    }
    // Wing walls make bounding spheres much too generous on a winding course.
    camera.updateMatrixWorld()
    this.frustum.setFromProjectionMatrix(this.projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    for(const piece of this.chunks.values()) piece.visible=this.frustum.intersectsBox(piece.geometry.boundingBox)
    if(this.end===Infinity && this.ruts.size>76) {
      for(const i of this.ruts.keys()) if(i<block-64) this.ruts.delete(i)
    }
    this.hills.position.set(x,this.arena?0:this.level(s)-this.origin,-s)
    this.light.update(x,s,time,camera,this.height(x,s))
    this.flora.visible=s<80
  }

  dispose() {
    this.worker?.terminate()
    this.worker=null
    this.wanted?.clear()
    this.group.removeFromParent()
    const materials=new Set()
    this.group.traverse(o=>{
      o.geometry?.dispose()
      if(o.material) materials.add(o.material)
      if(o.shadow) o.shadow.dispose()
    })
    materials.forEach(m=>m.dispose())
    this.noise?.dispose()
    if(this.scene?.environment===this.light?.env && this.scene) this.scene.environment=null
    this.light?.env.dispose()
    this.chunks.clear()
    this.ruts.clear()
    this.columns.length=0
    this.group.clear()
    this.block=undefined
    if(this.scene && this.scene.fog===this.light?.fog) this.scene.fog=null
  }
}
