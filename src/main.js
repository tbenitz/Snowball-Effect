import {defaults,modes,mountains} from './config.js'
import {Sim,powers} from './sim.js'
import {View,renderer,cameras} from './view.js'
import {Profile,sample,encode,decode,ghostAt} from './profile.js'
import {Sound} from './audio.js'
import { $,btn,panel,home,settings,choose,help,customize,records,report,options,initUI,modeList,clock,hud,diam } from './ui.js'

const profile=new Profile(),sound=new Sound(),step=1/90
let cfg,view,gl,sim,state='menu',keys={},last=0,dtBank=0,then=0,countdown=0,hudTime=0
let nextSize=0,breaks=0,lastBreak=-1
const sizes=[[.3,'Scoop up snow clumps'],[1,'Roll over small rocks'],[3,'Break through fences'],[5,'Knock down trees'],[10,'Send cars flying'],[20,'Smash cabins'],[40,'Flatten the village'],[75,'Mountain-sized!']]
let run,ghost,input=[],path=[],hits=[],replayTick=0,rate=1,playing=false,hide=false,recorder,pausedHelp=false
let drawStamp=0,replayFrame=0,renderCount=0,renderStart=0,noticeUntil=0,menuKey='',scrollID,drag,quiet=false
const canvas=$('view')
const keyMap={KeyW:'up',KeyS:'down',KeyA:'left',KeyD:'right',ArrowUp:'up',ArrowDown:'down',ArrowLeft:'left',ArrowRight:'right',ShiftLeft:'compact',ShiftRight:'compact',Space:'boost',KeyR:'recover',KeyQ:'use'}
const flash=(msg,ms=2600)=>{
 $('flash').textContent=msg
 clearTimeout(scrollID);scrollID=setTimeout(()=>$('flash').textContent='',ms)
}
function stateTo(next){
 state=document.body.dataset.state=next
 $('replay').hidden=state!=='replay'
 $('hud').hidden=hide||!['race','ready'].includes(next)
 $('overlay').hidden=true
 keys={};dtBank=0
 if(!['race','ready'].includes(next))sound.mute()
 $('home').inert=false
}
function notify(msg,seconds=1.2){
 $('notice').textContent=msg;noticeUntil=(sim?.time||0)+seconds
}
function menu(){
 if(recorder?.state==='recording')recorder.stop()
 stateTo('menu')
 const o=options(cfg,true)
 home(cfg)
 const key=JSON.stringify([o.mount,o.seed,o.weather,o.quality,o.slope,o.trees,o.obstacles,o.timeOfDay,o.skin,o.tint,o.depth,o.wind,o.length])
 if(!view?.menu||menuKey!==key){
  view?.dispose()
  menuKey=key
  view=new View(gl,o,true)
  view.menuFrame(performance.now()*.001,.03)
 }
 $('goText').textContent='START RUN';$('start').disabled=false
}
function event(type,d){
 if(quiet){
  if(type==='break'&&!d.slide&&!d.ball.index){
   view.rollers[0].r=d.ball.r;view.rollers[0].catch(d.obj.type)
  }
  return
 }
 let b=d.ball,player=sim?.player||b
 view.event(type,d,player)
 if(state==='race')sound.event(type,d,player)
 if(!b||b.index||state!=='race')return
 if(['hit','break','crash'].includes(type)&&!d.slide&&(hits.length===0||sim.time-hits.at(-1)>.7))hits.push(sim.time)
 switch(type){
  case 'break':
   if(!d.slide){
    breaks=sim.time-lastBreak<1.35?breaks+1:1;lastBreak=sim.time
    if(breaks===3||breaks%5===0)notify('Smash streak · '+breaks+' objects',.88)
   }
   break
  case 'collect':if(d.power>=0)notify('Q · '+powers[d.power]);break
  case 'use':notify(powers[d.power]);break
  case 'recover':notify('Back at checkpoint');view.snap=true;break
  case 'checkpoint':notify('Checkpoint · '+b.checkpoint+' m',.86);break
  case 'crash':notify('Shell cracked!');break
  case 'notice':notify(d.text);break
  case 'avalanche':notify('Avalanche!',1.65);break
 }
}
function setup(o,replay=false){
 view?.dispose();view=new View(gl,o)
 sim=null
 sim=new Sim(view.w,o,view.field.query,event)
 if(replay){replayTick=0;view.snap=true}
 else{
  input=[];hits=[];path=[sample(sim)]
  nextSize=0;breaks=0;lastBreak=-1
  while(sizes[nextSize]&&sizes[nextSize][0]<=sim.stats.diameter)nextSize++
  ghost=o.ghost?profile.data.best[profile.id(o)]?.path:null
 }
 drawStamp=renderStart=performance.now();replayFrame=0;renderCount=0;hudTime=-1
}
function start(o=options(cfg)){
 hide=false;stateTo('ready');countdown=3
 $('notice').textContent='';noticeUntil=0
 $('count').textContent='3'
 sound.init(cfg.volume)
 setup(structuredClone(o))
 view.draw(sim,.015)
 hud(sim)
 last=performance.now()
}
function pause(){
 if(!['race','ready'].includes(state))return
 stateTo('pause')
 showPause()
}
function showPause(){
 pausedHelp=false
 panel('Paused','<p>'+mountains[sim.o.mount]+' · '+modes[sim.o.mode]+'<br>Seed '+sim.o.seed+' · '+clock(sim.time)+' · '+diam(sim.stats.diameter)+'</p><div class="tiles">'+btn('pauseHelp','Controls')+btn('cam','Camera · '+cameras[view.mode])+btn('pauseSound',cfg.volume?'Mute':'Enable sound')+btn('full','Fullscreen')+btn('restart','Restart')+btn('home','Leave run')+'</div>',(['sandbox','endless'].includes(sim.o.mode)?btn('finish','Finish here'):'')+btn('resume','Resume','btn primary'))
}
function resume(){stateTo(countdown>0?'ready':'race');last=performance.now();sound.init(cfg.volume)}
function complete(){
 const o=sim.o
 stateTo('result')
 const standings=sim.balls.slice().sort((a,b)=>sim.king?b.points-a.points:(a.finishTime||Infinity)-(b.finishTime||Infinity)||b.s-a.s).map(b=>({name:b.name,s:b.s,time:b.finishTime,points:b.points}))
 path.push(sample(sim))
 run={when:Date.now(),o,stats:{...sim.stats},result:sim.result,standings,path,inputs:Uint8Array.from(input),hits}
 report(run,profile.add(run))
}
function frame(now){
 const elapsed=Math.max(0,(now-last)*.001),dt=Math.max(.0001,Math.min(.125,elapsed));last=now
 if(state==='menu'){
  if(now-then>=1000/(gl.software?6:25)&&$('overlay').hidden&&view.ready()){view.menuFrame(now*.001,Math.min(.09,(now-then)*.001));then=now}
 }else if(state==='ready'){
  countdown-=elapsed
  $('count').textContent=countdown>0?Math.ceil(countdown):'GO!'
  if(countdown<=0){state='race';document.body.dataset.state='race';renderStart=now;renderCount=0}
 }else if(state==='race'){
  dtBank+=dt
  while(dtBank>=step&&!sim.finished){
   input.push(encode(keys));sim.step(step,keys);keys.boost=keys.recover=keys.use=false
   if(sim.tick%9===0)path.push(sample(sim))
   dtBank-=step
  }
  if(sizes[nextSize]&&sim.stats.diameter>=sizes[nextSize][0]){
   const [v,label]=sizes[nextSize++]
   if(!sim.golf&&!sim.king)notify(diam(v)+' · '+label,1.48)
  }
  if(sim.time>.65)$('count').textContent=''
  if(sim.time>noticeUntil)$('notice').textContent=''
  if(now-hudTime>75||hudTime<0){hud(sim);hudTime=now}
  if(view.ready()||sim.finished){
   tune(now)
   view.draw(sim,Math.max(dt,Math.min(.12,(now-drawStamp)*.001)),keys,ghost&&ghostAt(ghost,sim.time))
   drawStamp=now
  }
  sound.update(sim,sim.o)
  if(sim.finished)complete()
 }else if(state==='replay'){
  if(playing){
   dtBank+=dt*rate
   while(dtBank>=step&&replayTick<run.inputs.length){
    sim.step(step,decode(run.inputs[replayTick++]));dtBank-=step
   }
   if(replayTick>=run.inputs.length){playing=false;$('rpToggle').textContent='Play'}
  }
  if(view.ready()){
   view.draw(sim,Math.max(dt,Math.min(.12,(now-drawStamp)*.001)),keys,null,Math.min(.25,(replayTick-replayFrame)*step))
   drawStamp=now;replayFrame=replayTick
  }
  showPosition()
 }
 requestAnimationFrame(frame)
}
function tune(now){
 renderCount++
 if(now-renderStart>1800){
  let fps=renderCount*1000/(now-renderStart),r=view.ratio
  if(fps<26)r=Math.max(.62,r-.09)
  if(fps>50)r=Math.min(1,r+.035)
  if(r!==view.ratio){view.ratio=r;view.resize()}
  renderCount=0;renderStart=now
 }
}
function watch(){
 stateTo('replay')
 setup(run.o,true);rate=1;playing=true
 $('replay').innerHTML='<div class="spread"><b id="at"></b><small id="rpCam">C · '+cameras[view.mode]+'</small></div><input type="range" aria-label="Seek replay" id="seek" min="0" max="'+run.inputs.length+'" step="1" value="0"><nav><button class="btn primary" id="rpToggle" data-act="toggle">Pause</button>'+btn('step','Step')+btn('rate','1×')+btn('cam','Camera')+(run.hits.length?btn('impact','Next impact'):'')+btn('shot','Screenshot')+(canvas.captureStream&&window.MediaRecorder&&MediaRecorder.isTypeSupported('video/webm')?btn('record','Record WebM'):'')+btn('back','Back')+'</nav>'
 $('seek').onchange=e=>seek(+e.target.value)
 $('seek').oninput=()=>{playing=false;$('rpToggle').textContent='Play'}
 last=performance.now()
}
function showPosition(){
 $('at').textContent=clock(sim.time)+' / '+clock(run.stats.time)
 if(!$('seek').matches(':active'))$('seek').value=replayTick
}
function seek(t){
 playing=false;dtBank=0
 const cam=view.mode
 if(replayTick>t){setup(run.o,true);view.mode=cam}
 try{
  while(replayTick<t){
   quiet=replayTick<t-90
   sim.step(step,decode(run.inputs[replayTick++]))
  }
 }finally{quiet=false}
 view.snap=true
 replayFrame=replayTick;view.scenery.time=sim.time
 view.draw(sim,.016,keys,null,step)
 $('rpToggle').textContent='Play'
 showPosition()
}
function download(blob,ext){
 if(!blob)return flash('Capture unavailable')
 const a=document.createElement('a')
 a.href=URL.createObjectURL(blob);a.download='snowball-'+Date.now()+'.'+ext;a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),20000)
}
function record(button){
 if(recorder?.state==='recording'){recorder.stop();return}
 const data=[]
 const stream=canvas.captureStream(30)
 recorder=new MediaRecorder(stream,{mimeType:'video/webm',videoBitsPerSecond:5000000})
 recorder.ondataavailable=e=>data.push(e.data)
 recorder.onstop=()=>{stream.getTracks().forEach(t=>t.stop());button.textContent='Record WebM';download(new Blob(data,{type:'video/webm'}),'webm')}
 recorder.start(1000);button.textContent='Stop recording'
}
function camera(){
 const name=view.changeCam(state==='replay')
 if(state==='pause')showPause()
 else if(state==='replay')$('rpCam').textContent=name+(view.mode===6?' · WASD + drag':' · C')
 else notify(name)
}
function cycle(what,dir){
 if(what==='mountain'){
  if(cfg.mode==='daily')cfg.mode='race'
  cfg.mount=(cfg.mount+dir+13)%13
 }else cfg.mode=modeList[(modeList.indexOf(cfg.mode)+dir+modeList.length)%modeList.length]
 profile.save();menu()
}
async function fullscreen(){
 try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{flash('Fullscreen unavailable in this window')}
}
function soundToggle(){
 cfg.volume=cfg.volume?0:.55;sound.volume(cfg.volume)
 if(state==='pause')showPause();else home(cfg)
 profile.save()
}
function close(){
 if(state==='pause'){if(pausedHelp)showPause();else resume()}
 else if(state==='result')menu()
 else {profile.save();menu()}
}
function handle(act,button){
 const [k,value]=act.split('='),i=+value||0
 if(act.endsWith('+')||act.endsWith('-'))return cycle(act.slice(0,-1),act.endsWith('+')?1:-1)
 switch(k){
  case 'start':start();break
  case 'mountain':case 'mode':
   if(value==null)choose(k,cfg)
   else if(k==='mountain')cycle(k,i-cfg.mount)
   else cycle(k,i-modeList.indexOf(cfg.mode))
   break
  case 'full':fullscreen();break
  case 'sound':case 'pauseSound':soundToggle();break
  case 'settings':settings(cfg,i);break
  case 'controls':case 'help':case 'pauseHelp':pausedHelp=state==='pause';help(i);break
  case 'records':records(profile.data,i);break
  case 'inspect':run=profile.data.history[i];stateTo('result');report(run);break
  case 'locker':case 'custom':customize(profile,i);break
  case 'refund':cfg[cfg.mode==='sandbox'?'freeUpgrades':'upgrades']=Array(9).fill(0);customize(profile,1,true);break
  case 'upgrade':{
   const free=cfg.mode==='sandbox',u=free?cfg.freeUpgrades:cfg.upgrades
   if(u[i]>=3)flash('Maximum level reached')
   else if(!free&&!profile.points)flash('Earn 150 XP per upgrade point')
   else {u[i]++;customize(profile,1,true);profile.save()}
   break
  }
  case 'reset':Object.assign(cfg,structuredClone(defaults),{upgrades:cfg.upgrades});settings(cfg);break
  case 'apply':case 'close':close();break
  case 'pause':pause();break
  case 'resume':resume();break
  case 'home':menu();break
  case 'restart':start(sim.o);break
  case 'finish':sim.end();complete();break
  case 'retry':start(run.o);break
  case 'watch':watch();break
  case 'toggle':
   if(replayTick>=run.inputs.length)seek(0)
   playing=!playing;$('rpToggle').textContent=playing?'Pause':'Play';break
  case 'step':seek(Math.min(run.inputs.length,replayTick+1));break
  case 'rate':rate=rate===1?.25:rate===.25?.5:rate===.5?2:1;button.textContent=rate+'×';break
  case 'impact':{
   const when=run.hits.find(t=>t>sim.time+1.02)||run.hits[0]
   seek(Math.max(0,Math.round(when*90)-90));view.mode=2;rate=.5;playing=true
   $('rpCam').textContent='Cinematic · C';$('rpToggle').textContent='Pause';document.querySelector('[data-act=rate]').textContent='0.5×'
   break
  }
  case 'cam':camera();break
  case 'shot':view.render(sim.player,0);canvas.toBlob(blob=>download(blob,'png'));break
  case 'record':record(button);break
  case 'back':if(recorder?.state==='recording')recorder.stop();stateTo('result');report(run);break
 }
}
function bind(){
 document.addEventListener('click',e=>{
  const button=e.target.closest('button[data-act]')
  if(button){button.blur();handle(button.dataset.act,button)}
  else if(e.target===$('overlay'))close()
 })
 $('content').addEventListener('input',e=>{
  const a=e.target,k=a.dataset.option
  if(!k)return
  if(a.type==='number'&&(!a.value||!a.validity.valid))return
  cfg[k]=a.type==='checkbox'?a.checked:typeof defaults[k]==='number'?+a.value:a.value
  if(a.type==='range')a.nextElementSibling.textContent=a.value+a.dataset.suffix
  if(k==='start'&&cfg.max<cfg.start){
   cfg.max=Math.ceil(cfg.start)
   const maxSize=document.querySelector('[data-option=max]')
   maxSize.value=cfg.max;maxSize.nextElementSibling.textContent=cfg.max+' m'
  }
  if(k==='max'&&cfg.start>cfg.max){
   cfg.start=cfg.max;document.querySelector('[data-option=start]').value=cfg.start
  }
  if(k==='volume')sound.volume(cfg.volume)
 })
 document.addEventListener('keydown',e=>{
  if(e.code==='Escape'&&!e.repeat){
   if(state==='replay')handle('back')
   else if(!$('overlay').hidden)close()
   else pause()
   return
  }
  if(!$('overlay').hidden||e.target.matches('input:not(#seek),select'))return
  if(e.code==='KeyF'&&!e.repeat){fullscreen();return}
  if(state==='menu'){
   if(e.code==='Enter'&&!e.repeat&&!$('start').disabled&&e.target.tagName!=='BUTTON')start()
   return
  }
  if(!['race','ready','replay'].includes(state))return
  const k=keyMap[e.code]
  if(k)e.preventDefault()
  if(e.repeat){
   if(k&&!['boost','recover','use'].includes(k))keys[k]=true
   return
  }
  if(state==='replay'&&e.code==='Space')handle('toggle')
  else if(k)keys[k]=true
  else if(e.code==='KeyC')camera()
  else if(e.code==='KeyH'&&state!=='replay')$('hud').hidden=hide=!hide
 })
 document.addEventListener('keyup',e=>{const k=keyMap[e.code];if(k&&!['recover','use','boost'].includes(k))keys[k]=false})
 window.addEventListener('blur',()=>{keys={};if(state==='race')pause()})
 window.addEventListener('resize',()=>{
  if(!view)return
  view.resize()
  if(sim&&['pause','result','ready'].includes(state))view.render(sim.player,0)
 })
 document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()})
 canvas.addEventListener('pointerdown',e=>{canvas.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY]})
 canvas.addEventListener('pointermove',e=>{if(drag){view.orbit(e.clientX-drag[0],e.clientY-drag[1]);drag=[e.clientX,e.clientY]}})
 canvas.addEventListener('lostpointercapture',()=>drag=null)
 canvas.addEventListener('wheel',e=>{view.zoom=Math.max(.62,Math.min(2.7,view.zoom+e.deltaY*.001))})
 for(let b of $('touch').querySelectorAll('button')){
  b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);keys[b.dataset.key]=true}
  b.onlostpointercapture=()=>{if(!['boost','use'].includes(b.dataset.key))keys[b.dataset.key]=false}
 }
}
async function main(){
 initUI()
 profile.onError=()=>flash('Storage unavailable. Progress will last for this tab only.',5000)
 try{await profile.open()}catch{profile.onError()}
 cfg=profile.data.settings={...structuredClone(defaults),...profile.data.settings}
 gl=renderer(canvas)
 if(gl.software&&!profile.returning)cfg.quality=0
 canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();pause();flash('Graphics interrupted. Waiting for Chrome to restore the scene.',7000)})
 canvas.addEventListener('webglcontextrestored',()=>{view.fence=null;view.resize();flash('Graphics restored')})
 bind();menu()
 requestAnimationFrame(frame)
}
main().catch(err=>{console.error(err);flash('Could not start the mountain. Check WebGL 2 in Chrome and reload. '+err.message,60000)})
