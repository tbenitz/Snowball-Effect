import * as T from '../vendor/three.module.min.js'

// Reproject scene depth against the last camera pose. Give the tracked ball a
// short shutter so camera motion doesn't smear a stationary foreground subject.
export class Optics {
 constructor(gl,quality){
  const hdr=gl.extensions.has('EXT_color_buffer_float')
  this.target=new T.WebGLRenderTarget(1,1,{
   type:hdr?T.HalfFloatType:T.UnsignedByteType,
   depthTexture:new T.DepthTexture(1,1,T.UnsignedIntType),
   samples:quality===3?Math.min(2,gl.capabilities.maxSamples):0
  })
  this.pass=new T.Scene()
  this.eye=new T.OrthographicCamera(-1,1,1,-1,0,1)
  this.matrix=new T.Matrix4()
  const u=this.u={
   sceneMap:{value:this.target.texture},zMap:{value:this.target.depthTexture},
   texel:{value:new T.Vector2()},sunUV:{value:new T.Vector2()},beams:{value:0},
   oldView:{value:new T.Matrix4()},inverseVP:{value:new T.Matrix4()},
   exposure:{value:0},focus:{value:new T.Vector3()}
  }
  const material=new T.ShaderMaterial({
   uniforms:u,depthWrite:false,depthTest:false,
   vertexShader:`varying vec2 coord;
    void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}`,
   fragmentShader:`varying vec2 coord;
    uniform sampler2D sceneMap,zMap;
    uniform mat4 oldView,inverseVP;
    uniform float exposure,beams;
    uniform vec2 texel,sunUV;
    uniform vec3 focus;
    void main(){
     vec2 p=coord;
     float z=texture2D(zMap,p).r;
     vec4 v=inverseVP*vec4(p*2.-1.,z*2.-1.,1.);
     vec4 q=oldView*v;
     vec2 flow=(p-.5-.5*q.xy/max(.0001,q.w))*exposure;
     float aspect=texel.y/texel.x;
     float radius=length((p-focus.xy)*vec2(aspect,1.));
     flow*=smoothstep(focus.z*.76,focus.z*1.45,radius);
     flow/=max(1.,length(flow)*70.);
     vec3 rgb=texture2D(sceneMap,p).rgb;
     vec3 bloom=vec3(0.);
     for(int j=0;j<4;j++){
      float t=float(j)-1.5;
      vec2 dir=vec2(cos(t*1.5708),sin(t*1.5708));
      vec3 a=texture2D(sceneMap,p+flow*t*.58).rgb;
      rgb+=a;
      vec3 glow=texture2D(sceneMap,p+texel*dir*6.).rgb;
      bloom+=max(vec3(0.),glow-.93);
     }
     rgb=rgb*.2+min(vec3(.12),bloom*.031);
     vec2 toSun=sunUV-p;
     float shafts=0.;
     if(beams>.001&&length(toSun)<.52){
      for(int k=1;k<=8;k++){
       vec2 a=p+toSun*(float(k)*.104);
       shafts+=smoothstep(.99986,1.,texture2D(zMap,a).r);
      }
     }
     rgb+=beams*.009*shafts*exp(-length(toSun)*4.)*vec3(1.,.91,.74);
     // Soft shoulder retains separation between snow and bright ice.
     vec3 high=max(vec3(0.),rgb-.68);
     rgb=min(rgb,vec3(.68))+high/(1.+3.15*high);
     rgb*=1.025-.115*dot(p-.5,p-.5);
     gl_FragColor=vec4(rgb,1.);
     #include <colorspace_fragment>
    }`
  })
  this.quad=new T.Mesh(new T.PlaneGeometry(2,2),material)
  this.pass.add(this.quad)
 }
 draw(gl,scene,camera,world,b,dt){
  const {target,pass,eye,u}=this,w=gl.domElement.width,h=gl.domElement.height
  if(target.width!==w||target.height!==h){
   target.setSize(w,h)
   u.texel.value.set(1/w,1/h)
   this.first=true
  }
  gl.setRenderTarget(target);gl.render(scene,camera);gl.setRenderTarget(null)
  const point=new T.Vector3(b.x,b.y,-b.s)
  const distance=point.distanceTo(camera.position)
  point.project(camera)
  u.focus.value.set(point.x*.5+.5,point.y*.5+.5,b.r*camera.projectionMatrix.elements[5]*.52/Math.max(distance,.05))
  const light=world.light.uniforms
  const sun=light.moon.value.clone().multiplyScalar(1000).add(camera.position).project(camera)
  u.sunUV.value.set(sun.x*.5+.5,sun.y*.5+.5)
  u.beams.value=sun.z<1?light.strength.value*(1-light.coverage.value):0
  this.matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
  u.inverseVP.value.copy(this.matrix).invert()
  u.exposure.value=this.first||dt<=0?0:Math.min(.58,.009/dt)*Math.min(1,(b.speed||0)/34)
  gl.render(pass,eye)
  u.oldView.value.copy(this.matrix)
  this.first=false
 }
 dispose(){
  this.target.dispose();this.quad.geometry.dispose();this.quad.material.dispose()
 }
}
