import * as T from '../vendor/three.module.min.js'

// Macro drifts are geometry. The same wind-aligned noise bands form smaller
// compression folds, granular relief and view-dependent crystal highlights.
export function snowMaterial(light,o,noise) {
  const mat = new T.MeshLambertMaterial({vertexColors:true})
  mat.onBeforeCompile = shader => {
    Object.assign(shader.uniforms,light.uniforms)
    shader.vertexShader=`
      attribute vec3 field;
      attribute float rut;
      varying vec3 vField,vTerrain;
      varying float vRut;
    `+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      transformed.y-=.11*rut;
      vTerrain=transformed;
      vField=field;
      vRut=rut;
    `)
    shader.fragmentShader=`
      uniform vec3 sun, warmth, horizonTint, zenith;
      uniform float coverage,night,dusk,elapsed,volcanic,strength;
      uniform sampler2D grain;
      varying vec3 vField,vTerrain;
      varying float vRut;
    `+shader.fragmentShader.replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      vec3 worldN=(vec4(normal,0.)*viewMatrix).xyz;
      vec3 eye=normalize(cameraPosition-vTerrain);
      vec2 p=vTerrain.xz + vTerrain.y*vec2(.15,-.03);
      float gap=length(vViewPosition);
      float clarity=1.-smoothstep(5.,55.,gap);
      float gloss=vField.x;
      vec4 drift=texture2D(grain,p*vec2(.047,.113)+p.yx*vec2(.031,-.058));
      vec4 ridges=texture2D(grain,p*vec2(.38,.21)+drift.rg*.125);
      vec4 frost=texture2D(grain,p*1.62+ridges.rg*.04);
      float exposed=smoothstep(60.,102.,vField.z);
      vec2 cut=vec2(vTerrain.z*.114,(vTerrain.y+vTerrain.z*.18)*.202);
      vec4 seams=texture2D(grain,cut+drift.rg*.094);
      float rock=exposed*(1.-smoothstep(.58,.78,worldN.y+seams.r*.37+ridges.g*.37-.344));
      vec3 stone=vec3(.108,.147,.216)*(.107+ridges.g+seams.g)*mix(1.,.38,volcanic);
      diffuseColor.rgb=mix(diffuseColor.rgb,stone,rock);
      float ridge=drift.g-.5;
      float grainy=frost.b+frost.a-1.;
      float wave=(ridges.r-.5)*.104 + ridge*.15 + grainy*.09;
      float road=abs(vField.y);
      if (road<6.35){
        // Worn double yellow center line and paint exposed by the snowplow.
        float aa=min(.46,max(.035,fwidth(road)*.86));
        vec3 asphalt=vec3(.064,.083,.103)*(.6+drift.r+grainy*.38);
        float lines=1.-smoothstep(.061,.061+aa,abs(road-.135));
        float edge=1.-smoothstep(.08,.08+aa,abs(road-4.89));
        float wear=smoothstep(.02,.48,ridges.g+.24*grainy);
        asphalt=mix(asphalt,vec3(1.,.65,.12),lines*wear);
        asphalt=mix(asphalt,vec3(.86,.95,1.),edge*wear);
        diffuseColor.rgb=mix(asphalt,diffuseColor.rgb,smoothstep(5.1,6.33,road+ridge*.91));
      }
      diffuseColor.rgb*=vec3(1.+wave*1.45,1.+wave*1.15,1.+wave*.75);
      diffuseColor.rgb*=1.-.24*max(0.,vRut);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.32,.231,.159),smoothstep(.74,1.,vRut)*smoothstep(.5,.76,drift.r+wave));
      float broken=1.-smoothstep(.28,.89,gloss);
      vec2 slopes=(drift.rg-.5)*.267+(ridges.rg-.5)*.34+(frost.ba-.5)*.27;
      if(gloss>.71) {
        float flow=smoothstep(.913,.932,gloss);
        vec2 ripples=texture2D(grain,p*vec2(.19,.42)+vec2(.0,.132)*elapsed).rg-.5;
        slopes+=ripples*flow*1.64;
        float fissure=abs(drift.r+.22*(ridges.g-.5)+.05*(frost.g-.5)-.49);
        float streak=(1.-smoothstep(.0,.021,fissure))*(1.-flow);
        diffuseColor.rgb+=vec3(.25,.32,.41)*streak;
        diffuseColor.rgb+=vec3(.035,.069,.09)*flow*max(0.,.5+2.*ripples.y);
      }
      worldN=normalize(worldN+vec3(slopes.x,0.,slopes.y)*(.21+.91*broken+.63*rock));
      normal=normalize((viewMatrix*vec4(worldN,0.)).xyz);
    `).replace('#include <opaque_fragment>',`
      vec3 H=normalize(sun+eye);
      float lightAmt=clamp(dot(worldN,sun),0.,1.);
      float sheen=max(0.,dot(worldN,H));
      float fres=pow(1.-max(0.,dot(worldN,eye)),4.);
      float lit=smoothstep(.095,.52,reflectedLight.directDiffuse.r*2.);
      float sunGlint=pow(sheen,29.)*.12+pow(sheen,240.)*gloss*1.22;
      float crystal=pow(max(.0,dot(sun,-eye)),5.)*.03;
      float sparkle=0.;
      if(clarity>.001){
        vec2 grit=texture2D(grain,p*.54+frost.rg*.056).ba;
        float twinkle=dot(eye,normalize(vec3(grit.x-.5,grit.y,-grit.x)));
        sparkle=smoothstep(.73,.955,max(grit.x,grit.y))*smoothstep(.93,1.,sin(twinkle*47.));
      }
      outgoingLight+=lit*warmth*(sunGlint+crystal+sparkle*clarity*1.75)*strength;
      // Forward-scattered light through the surface and a sky-tinted ice sheen.
      outgoingLight+=vec3(.027,.057,.088)*strength*diffuseColor.rgb*(1.-lightAmt);
      vec3 reflected=reflect(-eye,worldN);
      vec3 sky=mix(horizonTint,zenith,smoothstep(.0,.83,reflected.y));
      outgoingLight=mix(outgoingLight,sky,gloss*(.08+.56*fres));
      #include <opaque_fragment>
    `)
  }
  return mat
}

// Scale cues at the summit. Bent seed heads and frozen sedge in a single draw.
export function seedlings(world) {
  let state=world.seed|0
  const rand=()=>((state=Math.imul(state,1664525)+1013904223|0)>>>0)/4294967296
  const pos=[],rgb=[]
  const stem=new T.Color(0x827458),tip=new T.Color(0xe1e6db)
  function put(x,y,z,r,f) {
    pos.push(x,y,z)
    rgb.push((stem.r+(tip.r-stem.r)*f)*r,(stem.g+(tip.g-stem.g)*f)*r,(stem.b+(tip.b-stem.b)*f)*r)
  }
  for(let i=0;i<(world.glacier?0:390);i++) {
    const a=rand()*6.283, d=.22+rand()**1.75*24
    const x=Math.cos(a)*d, s=Math.abs(Math.sin(a))*d
    if(Math.abs(x)<.14) continue
    const n=4+rand()*10, h=.03+.165*rand()
    for(let b=0;b<n;b++) {
      const u=x+(rand()-.5)*.09,v=s+(rand()-.5)*.05,y=world.height(u,v)-.016
      const length=h*(.45+.64*rand()),angle=rand()*6.28
      const dx=Math.cos(angle)*length*.54, dz=Math.sin(angle)*length*.54
      const w=.0009+rand()*.0018, shade=.71+rand()*.29
      const xm=u+dx*.34,zm=-v+dz*.34,ym=y+length*.59
      put(u-w,y,-v,shade,0);put(u+w,y,-v,shade,0);put(xm+w*.82,ym,zm,shade,.47)
      put(u-w,y,-v,shade,0);put(xm+w*.82,ym,zm,shade,.47);put(xm-w*.82,ym,zm,shade,.47)
      put(xm-w*.82,ym,zm,shade,.47);put(xm+w*.82,ym,zm,shade,.47)
      put(u+dx,y+length,-v+dz,shade,1)
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  g.computeVertexNormals()
  return new T.Mesh(g,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}))
}
