import * as T from '../vendor/three.module.min.js'

const {sin,cos,min,max,abs,floor,sqrt}=Math, tau=Math.PI*2
const clamp=x=>max(0,min(1,x))
function random(n) {
  n=Math.imul(n^n>>>16,0x045d9f3b)
  n=Math.imul(n^n>>>16,0x045d9f3b)
  return ((n^n>>>16)>>>0)/4294967296
}
function noise(x,y,seed,mask=0x7fffffff) {
  const i=floor(x),j=floor(y), u=x-i,v=y-j
  const a=u*u*(3-2*u),b=v*v*(3-2*v)
  const ix=(i&mask)+seed, ii=((i+1)&mask)+seed
  const iy=Math.imul(j&mask,8839), jj=Math.imul((j+1)&mask,8839)
  return (random(ix+iy)*(1-a)+random(ii+iy)*a)*(1-b)
         +(random(ix+jj)*(1-a)+random(ii+jj)*a)*b
}

// One small seamless texture used across all elevations. R and G are
// independent noise bands. B and A carry independent, unfiltered crystal seeds.
let cachedGrain
export function grainTexture() {
  if(!cachedGrain) {
    const data=cachedGrain=new Uint8Array(256*256*4)
    for(let y=0;y<256;y++) for(let x=0;x<256;x++) {
      const i=4*(x+256*y)
      let a=0,b=0
      for(let k=0;k<6;k++) {
        const p=4<<k, d=1/(1<<k)
        a+=noise(x*p/256,y*p/256,43+k,p-1)*d
        b+=noise(x*p/256,y*p/256,3071-k,p-1)*d
      }
      data[i]=a*129
      data[i+1]=b*129
      data[i+2]=random(i+2)*255
      data[i+3]=random(i+3)*255
    }
  }
  const t=new T.DataTexture(cachedGrain,256,256)
  t.wrapS=t.wrapT=T.RepeatWrapping
  t.minFilter=T.LinearMipMapLinearFilter
  t.magFilter=T.LinearFilter
  t.generateMipmaps=true
  t.needsUpdate=true
  return t
}

const themes={
  // zenith, horizon, sun, sky fill, ground fill, key flux, sky flux
  day:     [0x014a92,0xc7e6ff,0xfff1d7,0xaaccff,0x7b94b4,2.45,1.92],
  sunrise: [0x475a9c,0xffc69a,0xffbe79,0xb9c5ee,0x927e95,3.4,1.52],
  sunset:  [0x343f73,0xff9b79,0xff9154,0xadafdf,0x816984,3.8,1.35],
  night:   [0x040d2a,0x355285,0x8bc7ff,0x7ea8e8,0x344678,.84,.62],
  cloud:   [0x647e9b,0xdfeaf2,0xf3fbff,0xc8d8ed,0x8499b7,.89,2.24]
}
const color=value=>new T.Color(value)
const bind=value=>({value})
function domeMap(zenith,horizon,source,sun) {
  const bytes=new Uint16Array(256*128*4), f=T.DataUtils.toHalfFloat
  const c=new T.Color()
  for(let y=0;y<128;y++) {
    const el=((y+.5)/128-.5)*Math.PI, h=sin(el)
    for(let x=0;x<256;x++) {
      const az=((x+.5)/256-.5)*tau
      const alignment=max(0,sun.x*cos(az)*cos(el)+sun.y*h+sun.z*sin(az)*cos(el))
      c.copy(horizon).lerp(zenith,clamp(h)**.55).multiplyScalar(h<0?.52:1)
      const light=alignPower(alignment)
      const k=(y*256+x)*4
      bytes[k]=f(c.r+source.r*light)
      bytes[k+1]=f(c.g+source.g*light)
      bytes[k+2]=f(c.b+source.b*light)
      bytes[k+3]=f(1)
    }
  }
  const t=new T.DataTexture(bytes,256,128,T.RGBAFormat,T.HalfFloatType)
  t.mapping=T.EquirectangularReflectionMapping
  t.needsUpdate=true
  return t
}
function alignPower(x) {return 25*x**3100 + .44*x**42}

export function atmosphere(scene,group,o,texture) {
  const {weather:w, quality:q, timeOfDay:clock}=o
  const cover=({overcast:.95,light:.75,heavy:.92,blizzard:1,fog:.82}[w]||0)
  const type=clock!=='auto'?clock:w==='aurora'?'night':w in themes?w:cover?'cloud':'day'
  const night=type==='night', lowSun=type==='sunrise'||type==='sunset'
  const sky=themes[type], cloud=themes.cloud
  const fogColor=color(sky[1]), zenith=color(sky[0]), light=color(sky[2])
  if(cover && type!=='cloud' && !night) {
    fogColor.lerp(color(cloud[1]),cover*.75)
    zenith.lerp(color(cloud[0]),cover*.94)
  }
  const sun=new T.Vector3(.61,lowSun?.28:.56,-.60).normalize()
  const key=new T.DirectionalLight(light,sky[5]*(type==='cloud'?1:1-cover*.60))
  const ambient=new T.HemisphereLight(sky[3],sky[4],sky[6]+(type==='cloud'?0:.31*cover))
  const rim=new T.DirectionalLight(night?0xb1ccff:0xb2dfff,night?.16:.46)
  rim.position.set(-.7,.36,.58)
  key.castShadow=q>0
  key.shadow.mapSize.setScalar(q>1?2048:1024)
  key.shadow.bias=-.00025
  key.shadow.normalBias=.045
  key.shadow.radius=2
  Object.assign(key.shadow.camera,{left:-53,right:53,top:53,bottom:-53,near:.5,far:335})
  key.shadow.camera.updateProjectionMatrix()
  group.add(key,key.target,ambient,rim)

  const view=({fog:100,light:270,heavy:155,blizzard:54,overcast:285}[w]||[210,273,329,403][q])
  scene.fog=new T.FogExp2(fogColor,1/view)
  const env=domeMap(zenith,fogColor,light,sun)
  scene.environment=env
  scene.environmentIntensity=night?.15:.38
  const uniforms={
    grain:bind(texture), warmth:bind(light), zenith:bind(zenith), horizonTint:bind(fogColor),
    sun:bind(sun), elapsed:bind(0), coverage:bind(cover), night:bind(+night), dusk:bind(+lowSun),
    polar:bind(+(w==='aurora')), wind:bind(o.wind),
    haze:bind(clamp((290-view)/250)), volcanic:bind(+(o.mount===10)),
    strength:bind(night?.24:1), moon:bind(new T.Vector3(.255,lowSun?.19:.242,-1).normalize())
  }
  const dome=new T.Mesh(new T.SphereGeometry(8,32,18),new T.ShaderMaterial({
    side:T.BackSide, depthWrite:false, uniforms,
    vertexShader:`
      varying vec3 ray;
      void main() {
        ray=position;
        vec4 p=projectionMatrix * modelViewMatrix * vec4(position,1.);
        gl_Position=p.xyww;
      }`,
    fragmentShader:`
      varying vec3 ray;
      uniform vec3 zenith,horizonTint,warmth,moon;
      uniform float elapsed,coverage,night,dusk,polar,wind;
      uniform sampler2D grain;
      void main(){
        vec3 r=normalize(ray);
        float sky=max(0.,r.y), t=.001*elapsed*(1.+wind);
        float a=max(0.,dot(r,moon));
        vec3 base=mix(horizonTint,zenith,1.-exp(-sky*(10.8-5.8*night)));
        vec3 c=base;
        if (night>.5){
          vec2 cell=vec2(atan(r.x,-r.z),asin(sky))*91.;
          vec4 stars=texture2D(grain,(floor(cell)+.5)/256.);
          float dotGlow=1.-smoothstep(.007,.17,length(fract(cell)-.25-.5*stars.rg));
          c+=vec3(.74,.91,.88)*smoothstep(.898,.981,stars.b)*dotGlow*smoothstep(.01,.17,sky);
          if(polar>.5){
            float s=atan(r.x,-r.z);
            float w=.265+.085*sin(s*2.9+t*10.)+.046*sin(s*8.4+t*16.);
            float wave=texture2D(grain,vec2(s*.45+t*3.,t*6.)).r-.5;
            float j=sky-w+wave*.19;
            float shine=.053+.65*texture2D(grain,vec2(s*2.85+t*2.,t*4.+sky*.12)).r;
            vec3 tint=mix(vec3(.04,1.,.61),vec3(.33,.09,.83),smoothstep(.0,.27,j));
            c+=tint*smoothstep(-.054,.002,j)*exp(-max(j,0.)*8.8)*shine*.75;
          }
        }
        c+=warmth*(pow(a,18.)*.094+pow(a,154.)*.36+pow(a,950.)*.54);
        c+=mix(warmth,vec3(1.),.6)*smoothstep(.99980,.99986,a)*2.;
        // Two wind-sheared altitudes of wispy clouds, more diffuse in storms.
        vec2 p=r.xz/max(.019,sky+.138);
        vec2 uv=vec2(.155,.164)*p;
        vec4 n=texture2D(grain,uv+vec2(.535+t*.6,.869-t*.21));
        vec4 detail=texture2D(grain,uv*vec2(5.5,6.5)+vec2(t*.92,t*.2));
        float billow=.56*n.g+.21*n.r+.23*detail.g;
        float cloud=smoothstep(.524-coverage*.28,.682-coverage*.23,billow);
        float wisps=smoothstep(.511,.737,detail.r*.61+.39*n.g);
        vec3 lit=mix(horizonTint,vec3(1.),.59+night*.22)*mix(.93,.25,night);
        lit=mix(lit,warmth,dusk*.45);
        vec3 clouds=mix(lit,base*.8,coverage*.69*billow);
        c=mix(c,clouds,smoothstep(.02,.13,sky)*min(1.,cloud*.97+wisps*.45));
        c=mix(c,horizonTint,1.-smoothstep(-.055,.03,r.y));
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`
  }))
  dome.frustumCulled=false
  dome.renderOrder=31
  group.add(dome)
  return {
    sun,uniforms,fog:scene.fog,env,
    update(x,s,time,camera,h) {
      dome.position.copy(camera.position)
      uniforms.elapsed.value=time
      const altitude=max(0,camera.position.y-h)
      // Aerial and replay views still see the surface underneath the camera.
      scene.fog.density=1/(view+1.21*max(0,altitude-10))
      const span=min(106,11.5+1.72*altitude)
      const shadowCam=key.shadow.camera
      if(abs(shadowCam.right-span)>.025*span) {
        shadowCam.left=shadowCam.bottom=-span
        shadowCam.right=shadowCam.top=span
        key.shadow.normalBias=.0008*span
        key.shadow.bias=-.0000038*span
        shadowCam.updateProjectionMatrix()
      }
      key.target.position.set(x,h-min(3,span*.082),-s-min(12,span*.3))
      key.position.copy(key.target.position).addScaledVector(sun,156)
    }
  }
}

// Build the peaks as concentric ranges. Each glacial face is scored by
// progressively finer ribs, mostly running in the direction of steepest descent.
export function horizon(light,o,grain,seed) {
  const group=new T.Group()
  const mat=new T.ShaderMaterial({
    uniforms:light.uniforms, side:T.DoubleSide,
    vertexShader:`
      varying vec3 vPoint,vNormal;
      varying float layer;
      attribute float distanceBand;
      void main(){
        vNormal=normal;
        vPoint=position;
        layer=distanceBand;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec3 vPoint,vNormal;
      varying float layer;
      uniform vec3 sun,warmth,horizonTint,zenith;
      uniform float haze,night,dusk,coverage,strength,volcanic;
      uniform sampler2D grain;
      void main(){
        vec3 p=vPoint;
        float angle=p.y/length(p.xz);
        vec2 coord=vec2(atan(p.x,-p.z)*3.12,angle*3.8);
        vec4 grit=texture2D(grain,coord+vec2(angle*.75,angle*.81));
        vec4 finer=texture2D(grain,coord*6.3+grit.rg*.27);
        vec2 ridges=texture2D(grain,coord*vec2(12.,13.)+grit.rg*.98+finer.rg*.25).rg-.5;
        vec3 N=normalize(vNormal+vec3(finer.r-.5,ridges.y,finer.g-.5)*.71);
        float l=dot(N,sun);
        float ledge=N.y+grit.r*.66-.29+angle*.81+finer.r*.57-.24+ridges.x*.26-volcanic*.19;
        float snow=smoothstep(.605,.877,ledge);
        float stone=(.25+.76*grit.r+.55*finer.g+ridges.x*.65)*mix(1.,.61,volcanic);
        vec3 dark=vec3(.019,.045,.095)*stone;
        vec3 ambient=mix(vec3(.19,.362,.65),vec3(.30,.27,.48),dusk);
        ambient=mix(ambient,vec3(.17,.32,.64),night);
        vec3 rock=mix(dark,dark+vec3(.18,.151,.127)*stone,max(l,0.));
        vec3 white=ambient*(.67+.29*N.y)+warmth*max(l+.109,.0)*1.25;
        vec3 c=mix(rock,white,snow);
        c*=strength*(.56+.44*smoothstep(-.105,.051,l))*(.94+.22*ridges.x);
        if(layer>.5) {
          float trees=smoothstep(.25,.56,grit.g*.74+finer.r*.42+finer.b*.23-angle*2.);
          c=mix(c,vec3(.016,.061,.084)*strength,trees*.78);
        }
        float valley=1.-smoothstep(-.23,.13,angle);
        float aerial=clamp(.078+valley*.37+.49*coverage+.79*haze-.078*layer,0.,1.);
        vec3 fog=mix(horizonTint,zenith,.24*max(.0,1.-valley));
        c=mix(c,fog,aerial);
        c=mix(c,horizonTint,1.-smoothstep(-.32,-.075,angle));
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`
  })
  const m=o.mount
  const scale=[1,.99,.8,.94,.92,1.35,.99,.94,1.1,.98,1.06,.92][m]
  for(let band=0;band<2;band++) {
    const resolution=o.economy?68:[96,152,192,240][o.quality], sectors=8
    const nz=o.economy?(band?9:20):band?[13,18,20,24][o.quality]:[29,40,47,56][o.quality]
    const dist=band?1060:2210, k=seed+8901*band
    const peaks=[]
    for(let i=-12;i<=12;i++) {
      const u=i*.301+(random(k+i+17)-.5)*.106
      const alt=.097+.129*random(k+i+2894)
      peaks.push([u,alt,.57+.33*random(k+i+817)])
    }
    peaks.push([.365+.066*random(k+891),.254,.88])
    for(let tile=0;tile<sectors;tile++) {
      const n=Math.round(resolution*([.38,.39,.62,1,1,.62,.39,.38][tile]))
      const num=(n+1)*(nz+1), pos=new Float32Array(num*3)
      const indices=new Uint16Array(n*nz*6), d=new Float32Array(num).fill(band)
      let v=0,j=0
      for(let i=0;i<=n;i++) {
        const t=((tile+i/n)/sectors-.5)*tau, sx=sin(t), sz=-cos(t)
        const row=i*(nz+1)
        const local=peaks.filter(p=>abs(p[0]-t)<.58)
        const offset=noise(8*sx,8*sz,k+21)-.5
        for(let z=0;z<=nz;z++) {
          const f=z/nz
          const a=t*3+offset*f*.162+.072*sin(t*10+k)*f
          const u=a+.068*noise(a*2,f*3.6,k+78)
          const coarse=noise(3.2*u,4.3*f,k+21)
          const b=u+.045*coarse
          const folds=abs(.5-noise(9*b,9.1*f,k+51))*.062
                    +abs(.5-noise(21*b,19*f,k+55))*.04
                    +abs(.5-noise(39*b,32*f,k+43))*.019
                    +abs(.5-noise(97*b,58*f,k+88))*.009
          let y=-1
          for(let j=0;j<local.length;j++) {
            const peak=local[j], diff=peak[0]-t-offset*(1-f)*.43
            y=max(y,peak[1]*scale-sqrt(diff*diff+.089*(1-f)**2)*peak[2])
          }
          const rel=band?.34+.52*f:.33+.67*f
          const r=dist*(rel+offset*.08*f+(coarse-.5)*.034)
          const base=band?-.11+.071*cos(4.2*t+1.3)+.121*offset:-.019
          const ridge=base+((y+.072*(coarse-.41)-folds)*(band?.34:1))*(.82+.18*f)
          const h=dist*(ridge-(1-f)*(band?.19:.18))
          pos[v++]=sx*r; pos[v++]=h; pos[v++]=sz*r
          if(i<n&&z<nz) {
            const q=row+z
            indices[j++]=q;indices[j++]=q+nz+1;indices[j++]=q+1
            indices[j++]=q+1;indices[j++]=q+nz+1;indices[j++]=q+nz+2
          }
        }
      }
      const geo=new T.BufferGeometry()
      geo.setAttribute('position',new T.BufferAttribute(pos,3))
      geo.setAttribute('distanceBand',new T.BufferAttribute(d,1))
      geo.setIndex(new T.BufferAttribute(indices,1))
      geo.computeVertexNormals()
      geo.computeBoundingSphere()
      const mesh=new T.Mesh(geo,mat)
      mesh.renderOrder=30
      group.add(mesh)
    }
  }
  return group
}
