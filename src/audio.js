// Short procedural source buffers and continuously filtered rolling noise.
// All sound is local; a single audio graph is reused across runs.
const {min,max,sin,abs,exp,PI}=Math
const clamp=(v,a=0,b=1)=>min(b,max(a,v))
const tau=PI*2
const jitter=()=>Math.random()*2-1
const soften=(p,v,t,k=.078)=>p.setTargetAtTime(v,t,k)

// [scrape centre frequency, brush level, granular crackle, resonant ice]
const surfaces={
  powder:[770,.121,.46,0],packed:[1120,.092,.71,.01],wet:[510,.127,.36,0],
  ice:[2320,.052,.31,.62],lake:[2020,.048,.25,.79],slush:[400,.142,.43,0],
  dirt:[580,.106,.61,.02],gravel:[1560,.097,1,.08],asphalt:[420,.144,.2,.01],
  shallow:[1350,.165,.24,0],deep:[440,.195,.19,0]
}

// Create reusable single-channel sources. Exponential envelopes and modal
// resonances distinguish cracks, planks, loose scree and bent metal.
function library(ctx){
  const out={},sr=ctx.sampleRate
  function pcm(name,duration,fill,normalize=true){
    const buffer=ctx.createBuffer(1,Math.ceil(duration*sr),sr)
    const data=buffer.getChannelData(0)
    let peak=.0001
    for(let i=0;i<data.length;i++){
      const s=fill(i/sr,i,jitter())
      data[i]=s;peak=max(peak,abs(s))
    }
    const fade=Math.floor(.008*sr)
    for(let i=0;i<data.length;i++){
      if(normalize)data[i]*=.95/peak
      if(i>=data.length-fade)data[i]*=(data.length-i)/fade
    }
    out[name]=buffer
  }
  let rumble=0
  pcm('air',3.77,(t,i,w)=>w,false)
  pcm('red',4.26,(t,i,w)=>rumble=.966*rumble+.099*w)
  let grain=0,window=0
  pcm('grains',2.78,(t,i,w)=>{
    if(Math.random()<.014)window=.09+Math.random()**3
    window*=.986
    grain=.67*grain+w*.33
    return (w-grain)*window
  })
  let low=0,mid=0
  pcm('crunch',.29,(t,i,w)=>{
    low+=.072*(w-low);mid+=.32*(w-mid)
    return (low+.23*mid)*(1+.44*sin(172*t)+.23*sin(391*t))*exp(-t*22)
  })
  pcm('thump',.62,(t,i,w)=>{
    low+=.021*(w-low)
    return (low*2.6+.44*sin(tau*(48*t+1.96*(1-exp(-42*t)))))*exp(-t*12)
  })
  pcm('slide',2.9,(t,i,w)=>{
    low+=.012*(w-low);mid+=.052*(w-mid)
    return (low*3+mid*.79)*(1+.18*sin(t*22)+.14*sin(t*49))*min(t*22,1)*exp(-t*1.14)
  })
  pcm('swish',.46,(t,i,w)=>{
    low+=.093*(w-low)
    return low*min(t*13,1)*exp(-t*6)
  })
  function breakSound(key,duration,modes,decay,burst,echoes){
    const taps=[{t:0,amp:1,rate:1}]
    for(let i=0;i<echoes;i++){
      const t=(.016+.78*Math.random()**1.6)*duration
      taps.push({t,amp:(.76-.61*t/duration)*(.44+.74*Math.random()),rate:.71+Math.random()*.7})
    }
    // Damped second-order resonators, advanced without per-sample sine
    // calls. Each transient is mixed only over the audible part of its tail.
    const wave=new Float32Array(Math.ceil(duration*sr))
    const env=exp(-decay/sr),fade=env*env,burstFade=exp(-decay*3.3/sr)
    for(const tap of taps){
      const start=Math.round(tap.t*sr),end=min(wave.length,start+Math.ceil(9*sr/decay))
      let noise=tap.amp*burst
      for(let i=start;i<end;i++){
        wave[i]+=jitter()*noise
        noise*=burstFade
      }
      for(let j=0;j<modes.length;j++){
        const delta=tau*modes[j]*tap.rate/sr,factor=2*env*Math.cos(delta)
        let older=0,previous=sin(delta)*env*tap.amp/(j+1)
        for(let i=start+1;i<end;i++){
          wave[i]+=previous
          const value=factor*previous-fade*older
          older=previous;previous=value
        }
      }
    }
    pcm(key,duration,(t,i)=>wave[i])
  }
  breakSound('wood',.46,[198,361,677,1221],39,2.1,4)
  breakSound('timber',1.12,[102,227,499,1201],27,1.7,13)
  breakSound('stone',.89,[117,272,560,811],28,2.69,9)
  breakSound('metal',.85,[213,548,979,1841],12,1.89,4)
  breakSound('ice',.74,[469,1173,1789,2951],19,2.25,8)
  return out
}

export class Sound {
  constructor(){
    this.level=.55
    this.quiet=true
    this.voices=0
    this.last={}
  }
  init(volume=this.level){
    this.volume(volume)
    const Audio=globalThis.AudioContext||globalThis.webkitAudioContext
    if(!Audio||this.unavailable)return
    try{
      if(!this.ctx){
        const c=this.ctx=new Audio({latencyHint:'interactive'})
        this.bus=c.createGain(); this.bus.gain.value=0
        const compressor=c.createDynamicsCompressor()
        compressor.threshold.value=-15;compressor.knee.value=10;compressor.ratio.value=4
        compressor.attack.value=.006;compressor.release.value=.21
        this.bus.connect(compressor);compressor.connect(c.destination)
        const room=c.createDelay(.5),returnGain=c.createGain(),damp=c.createBiquadFilter()
        room.delayTime.value=.184;returnGain.gain.value=.132;damp.frequency.value=2450
        room.connect(damp);damp.connect(returnGain);returnGain.connect(this.bus)
        this.echo=room
        this.samples=library(c)
        const bed=(clip,type,hz,q,pan)=>{
          const s=c.createBufferSource(),filter=c.createBiquadFilter(),gain=c.createGain(),stereo=c.createStereoPanner()
          s.buffer=this.samples[clip];s.loop=true;filter.type=type;filter.frequency.value=hz
          filter.Q.value=q;stereo.pan.value=pan;gain.gain.value=0
          s.connect(filter);filter.connect(gain);gain.connect(stereo);stereo.connect(this.bus)
          s.start(0,Math.random()*s.buffer.duration)
          return {hz:filter.frequency,rate:s.playbackRate,pan:stereo.pan,level:gain.gain}
        }
        this.wind=bed('air','bandpass',500,.63,-.32)
        this.gust=bed('air','bandpass',240,1.8,.53)
        this.roll=bed('red','lowpass',105,1.2,0)
        this.scrape=bed('air','bandpass',1100,.54,0)
        this.grains=bed('grains','lowpass',3600,.34,.1)
        this.frost=bed('air','bandpass',1610,12,-.12)
        this.slide=bed('red','lowpass',150,1.4,0)
        this.rivals=bed('red','bandpass',225,.87,0)
      }
      if(this.ctx.state==='suspended')this.ctx.resume().catch(()=>{})
      this.quiet=false
      this.volume(volume)
    }catch{
      // Disabled audio, e.g. by browser permissions, should never block racing.
      this.ctx?.close().catch(()=>{})
      this.ctx=null;this.unavailable=true
    }
  }

  volume(v){
    this.level=clamp(Number(v)||0)
    if(this.ctx)soften(this.bus.gain,this.quiet?0:this.level,this.ctx.currentTime,.026)
  }
  mute(){
    this.quiet=true
    this.volume(this.level)
  }

  update(sim,options){
    const c=this.ctx,b=sim.balls?.[0]
    if(!c||!b)return
    if(this.quiet){this.quiet=false;this.volume(this.level)}
    if(!this.level)return
    const t=c.currentTime
    if(this.next>t)return
    this.next=t+.024
    const speed=clamp(b.speed/50),contact=b.grounded?Math.sqrt(speed):0
    const size=clamp(Math.log1p(b.r*2)/4.32),turn=clamp(abs(b.vx)*.043,-.6,.6)
    const spin=abs(b.omega||0), flex=.91+.08*sin(b.spin||0)+.044*sin((b.spin||0)*2.7)
    const [pitch,brush,texture,ice]=surfaces[b.surface]||surfaces.packed
    const gust=.81+.18*sin(t*.92)+.11*sin(t*2.16)
    const storm=options.weather==='blizzard'?1:options.weather==='heavy'?.56:.08
    const breeze=clamp((options.wind??1)*(.5+storm),0,2)
    const layer=(track,level,hz,rate=1,pan)=>{
      soften(track.level,level,t);soften(track.hz,hz,t);soften(track.rate,rate,t)
      if(pan!=null)soften(track.pan,clamp(pan,-1,1),t)
    }
    layer(this.wind,(.034*breeze+.099*speed)*gust,350+207*gust+speed*633,.87+storm*.2,-.26+.39*sin(t*.34))
    layer(this.gust,(.061*breeze+.046*speed)*gust,222+101*gust+storm*144,1,.44+.32*sin(t*.39))
    layer(this.roll,(.11+.37*size)*contact*flex,154-96*size+19*speed,.63+.89*speed)
    layer(this.scrape,contact*brush*(1+turn*.8+.42*(b.compact||0)),pitch*(1-.27*size+.18*speed),.78+speed*.27)
    layer(this.grains,contact*(.14+texture*.57)*flex,2450+texture*2910,.52+clamp(spin/10)*.84+.16*speed)
    layer(this.frost,ice*contact*.23,1320+620*speed+sin(t*4.2)*77,1.13)
    let threat=0,side=0,pass=0,passSide=0
    for(const f of sim.avalanches||[]){
      const dx=f.x-b.x
      const v=clamp(1-(Math.hypot(dx,f.s-b.s)-f.r)/172)
      if(v>threat){threat=v;side=dx/max(16,f.r)}
    }
    for(const p of sim.balls){
      if(p===b||!p.grounded)continue
      const dx=p.x-b.x,d=Math.hypot(dx,p.s-b.s)-p.r-b.r
      const v=clamp(1-d/31)*clamp(p.speed/25)
      if(v>pass){pass=v;passSide=dx/max(4,b.r+p.r)}
    }
    layer(this.slide,threat*.52,112+threat*212,.69+threat*.59,side)
    layer(this.rivals,pass*.149,172+pass*143,1+pass*.36,passSide)
    if(ice&&contact>.26&&t>(this.chipAt||0)){
      this.chipAt=t+.42+1.4*Math.random()
      this.play('ice',.07*contact,.69+.27*Math.random(),jitter()*.52)
    }
  }

  play(clip,level,rate,pan,delay=0){
    if(this.voices>=26||level<.003)return
    const c=this.ctx,src=c.createBufferSource(),gain=c.createGain(),p=c.createStereoPanner()
    p.pan.value=pan;src.buffer=this.samples[clip];src.playbackRate.value=clamp(rate,.43,2.35)
    gain.gain.value=level;src.connect(gain);gain.connect(p);p.connect(this.bus);p.connect(this.echo)
    this.voices++;src.onended=()=>{this.voices--;src.disconnect();gain.disconnect();p.disconnect()}
    src.start(c.currentTime+delay)
  }

  bell(hz,amp,offset,duration=.32){
    if(this.voices>=30)return
    const c=this.ctx,t=c.currentTime+offset,osc=c.createOscillator(),env=c.createGain()
    osc.frequency.setValueAtTime(hz*1.021,t)
    osc.frequency.exponentialRampToValueAtTime(hz,t+.041)
    env.gain.setValueAtTime(.00001,t)
    env.gain.exponentialRampToValueAtTime(amp,t+.009)
    env.gain.exponentialRampToValueAtTime(.00001,t+duration)
    osc.connect(env);env.connect(this.bus);env.connect(this.echo)
    this.voices++;osc.onended=()=>{this.voices--;osc.disconnect();env.disconnect()}
    osc.start(t);osc.stop(t+duration+.005)
  }

  event(type,data,player){
    if(!this.ctx||this.quiet||!this.level||!player)return
    const {obj,ball,speed,power}=data
    const local=ball===player||data.other===player||ball?.index===0
    if(!local&&!['hit','break','land','avalanche'].includes(type))return
    const src=obj||ball||player, dx=src.x-player.x
    const gap=max(0,Math.hypot(dx,src.s-player.s)-player.r-src.r)
    if(gap>112&&type!=='avalanche')return
    const strength=clamp((speed||ball?.speed||7)/30,.12,1)
    const gain=(local?1:.49)/(1+gap/17),pan=clamp(dx/max(4,player.r*1.3+src.r),-.91,.91)
    const tone=clamp(1.26-.127*Math.log1p(src.r*2)+jitter()*.062,.62,1.49)
    const hit=(name,l,r=1,delay=0)=>this.play(name,gain*l,tone*r,pan,delay)
    const notes=(list,amp=.12)=>list.forEach((hz,i)=>this.bell(hz,amp,i*.079))
    const now=this.ctx.currentTime,kind=obj?.type
    // Avalanche debris and dense villages can break dozens of props in one step.
    const bucket=type+(local?'near':'far')
    if((this.last[bucket]??-1)>now)return
    this.last[bucket]=now+(local?.037:.11)
    switch(type){
      case 'collect':
        if(power<0)hit('crunch',.28,1.25)
        else notes([659,988])
        break
      case 'use':{
        const pitch=330*2**((power%7)/12)
        hit('swish',.39,.94); notes([pitch,pitch*1.5,pitch*2],.15)
        break
      }
      case 'checkpoint':notes([587,880],.081);break
      case 'finish':notes([392,494,587,784,988],.15);break
      case 'recover':notes([660,440,550],.102);break
      case 'jump':hit('swish',.19+.31*strength,1.2);break
      case 'land':
        hit('crunch',.45+.23*strength)
        hit('thump',.11+.38*strength)
        if(['lake','ice'].includes(ball.surface))hit('ice',.22)
        break
      case 'crash':hit('ice',.48);hit('slide',.26,1.43);break
      case 'avalanche':this.play('slide',.64,.77,pan*.5);break
      case 'hit':hit('thump',.21+.37*strength);hit(kind==='rock'?'stone':'crunch',.31);break
      case 'break':
        hit('thump',.11+.29*strength)
        if(['car','plow','sled','barrier','lift','sign'].includes(kind))hit('metal',.47)
        else if(kind==='ice'||kind==='waterfall')hit('ice',.52)
        else if(kind==='rock'||kind==='tunnel')hit('stone',.52)
        else if(kind==='tree'){hit('wood',.49);hit('swish',.53,.61,.13);hit('thump',.39,.74,.56)}
        else if(['lodge','cabin','mine','bridge'].includes(kind)){hit('timber',.71);hit('stone',.43,.81,.21)}
        else hit('wood',.39,1.15)
        break
    }
  }
}
