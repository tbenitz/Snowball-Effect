import {defaults,mountains,modes,weather} from './config.js'
import {skins,colors} from './ball.js'
import {badges,upgrades} from './profile.js'
import {powers,effects} from './sim.js'
const icons={
 left:'m15 5-7 7 7 7',right:'m9 5 7 7-7 7',arrow:'M2 12h19m-8-8 8 8-8 8',
 close:'M5 5l14 14M5 19 19 5',pause:'M7 5h2v14H7zm8 0h2v14h-2z',
 sound:'M3 9h4l5-4v14l-5-4H3zM16 8q4 4 0 8m3-11q6 7 0 14',
 mute:'M3 9h4l5-4v14l-5-4H3zM17 9l5 6m0-6-5 6',
 settings:'M9 4l1-2h4l1 2 2 .9 2-.3 2 3.5-1.3 1.8v4.2L21 16l-2 3.5-2-.4-2 .9-1 2h-4l-1-2-2-.9-2 .4L3 16l1.3-1.9V9.9L3 8l2-3.4 2 .3z M15.5 12a3.5 3.5 0 1 0-7 0 3.5 3.5 0 1 0 7 0',
 full:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
 mountain:'M2 20 9 5l4 7 3-6 6 14ZM6 12l3 2 3-3m1 1 4 8',
 mode:'M7 3h10v6c0 8-10 8-10 0zM7 5H3q0 7 5 7m9-7h4q0 7-5 7m-4 3v5m-5 1h10',
 controls:'M6 6h12q3 0 4 11 0 4-5-1H7q-5 5-5 1Q3 6 6 6ZM6 11h4m-2-2v4m7-1h.25M18 10h.25',
 records:'M4 20v-7h4v7zm6 0V4h4v16zm6 0V9h4v11z',
 locker:'M4 6h3m4 0h9M4 12h10m4 0h2M4 18h2m4 0h10M7 4h4v4H7zm7 6h4v4h-4zm-8 6h4v4H6z',
 sun:'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5',
 cloud:'M6 18a4 4 0 1 1 0-8 6 6 0 0 1 12 0 4 4 0 1 1 0 8z',
 moon:'M21 14A9 9 0 0 1 10 3 9 9 0 1 0 21 14Z',
 snow:'M12 2v20M3 7l18 10M3 17 21 7M9 4l3 2 3-2M9 20l3-2 3 2M4 10l3-.8-.6-3M20 14l-3 .8.6 3M4 14l3 .8-.6 3M20 10l-3-.8.6-3',
 shuffle:'M3 6h3q3 0 6 6t6 6h3m-3-3 3 3-3 3M3 18h3q2 0 4-3m4-6q2-3 4-3h3m-3-3 3 3-3 3'
}
export const $=id=>document.getElementById(id)
export const icon=k=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+icons[k]+'"/></svg>'
export const btn=(id,label,cls='btn')=>'<button class="'+cls+'" data-act="'+id+'">'+label+'</button>'
const ic=(k,id,label)=>'<button class="icon" title="'+label+'" aria-label="'+label+'" data-act="'+id+'">'+icon(k)+'</button>'
export const modeList=Object.keys(modes)
export const mountainList=[...mountains,'Random Mountain']
const weatherNames=['Sunny','Sunrise','Sunset','Overcast','Light snow','Heavy snow','Blizzard','Moonlight','Northern lights','Mountain fog']
const descriptions=['Beat the other snowballs to the finish.','Build the widest ball before the finish.','Smash as much of the resort as you can.','Clock the fastest speed on the mountain.','Stay ahead of the avalanche. Three seconds buried ends the run.','Aim with A/D and launch with Space. Reach the flag in the fewest shots.','Score for time in the center ring and for bumping rivals out. Most points after 75 s wins.','Keep rolling through new terrain. Finish from the pause menu.','Choose your starting size, physics and upgrades. No time limit or rankings.','One course and objective worldwide, reset at midnight UTC.']
const terrainNames=['Timberline and mines','Chalets and gondolas','Forests and frozen lakes','Deep powder through firs','Blue ice and crevasses','Steep ridges and crags','Chairlifts and empty lodges','Tunnels and winding asphalt','Narrow ice canyons','Snow-covered streets','Dark rock and loose gravel','Aurora over the pines','A fresh seed every run']
export const dist=x=>x>=1000?(x/1000).toFixed(2)+' km':Math.round(x)+' m'
export const diam=x=>x<1?Math.round(x*100)+' cm':x.toFixed(2)+' m'
export const mass=x=>x>=1e6?(x/1e6).toFixed(2)+' kt':x>=1e3?(x/1000).toFixed(1)+' t':x>=1?x.toFixed(1)+' kg':Math.round(x*1000)+' g'
export const speed=x=>(x*3.6).toFixed(1)+' km/h'
export const clock=t=>{const n=Math.round(t*10);return Math.floor(n/600)+':'+((n%600)/10).toFixed(1).padStart(4,'0')}
const dailySeed=()=>Math.floor(Date.now()/86400000)
export function options(cfg,menu=false){
 const o=structuredClone(cfg)
 if(o.mode==='daily'){
  let d=dailySeed()
  Object.assign(o,{...structuredClone(defaults),quality:o.quality,map:o.map,ghost:o.ghost,volume:o.volume,shake:o.shake,camera:o.camera,skin:o.skin,tint:o.tint,mode:['mass','speed','derby','race'][d%4],mount:(d*7)%12,seed:d*193,weather:weather[d%10],daily:true})
 }
 if(o.mount===12){
  o.random=true
  o.mount=menu?o.seed%12:Math.floor(Math.random()*12)
  if(!menu)o.seed=Math.floor(Math.random()*999999)
 }
 if(o.mode==='sandbox')o.upgrades=o.freeUpgrades||Array(9).fill(0)
 else if(o.mode==='king')o.start=Math.max(2.5,o.start)
 if(o.mode==='golf')o.opponents=0
 if(o.mode==='king')o.opponents=Math.max(1,o.opponents)
 if(o.mode==='derby'&&!o.daily&&o.obstacles===1)o.obstacles=1.5
 if(o.mount===11&&o.weather==='sunny'&&o.timeOfDay==='auto')o.weather='aurora'
 if(menu)o.mode='race'
 return o
}
export function initUI(){
 $('links').innerHTML=[['controls','Controls'],['locker','Customize'],['records','Records']].map(([k,l])=>btn(k,icon(k)+l,'')).join('')
 $('pause').innerHTML=icon('pause');$('close').innerHTML=icon('close');$('goArrow').innerHTML=icon('arrow')
 $('touch').innerHTML=[['left','right'],['down','up','boost','use']].map(g=>'<div>'+g.map(k=>'<button data-key="'+k+'">'+({left:'◀',right:'▶',down:'S',up:'W',boost:'↑',use:'Q'}[k])+'</button>').join('')+'</div>').join('')
}
export function home(cfg){
 const o=options(cfg,true),d=cfg.mode==='daily'
 $('tools').innerHTML=ic(cfg.volume?'sound':'mute','sound',cfg.volume?'Mute sound':'Enable sound')+ic('settings','settings','Run settings')+ic('full','full','Fullscreen')
 function choice(id,label,value){
  return '<div class="choice">'+btn(id,icon(id)+'<div><small>'+label+'</small><b>'+value+'</b></div>','')+'<div class="arrows">'+ic('left',id+'-','Previous '+label)+ic('right',id+'+','Next '+label)+'</div></div>'
 }
 $('choices').innerHTML=choice('mountain','Mountain',mountainList[d?o.mount:cfg.mount])+choice('mode','Game mode',modes[cfg.mode])
 const wi=weather.indexOf(o.weather)
 $('weather').innerHTML=icon(wi<3?'sun':wi===3||wi===9?'cloud':wi<7?'snow':'moon')+weatherNames[wi]+'<em></em>'+(cfg.mode==='king'?'75 s':cfg.mode==='endless'||cfg.mode==='sandbox'?'Unltd.':(o.length/1000).toFixed(1)+' km')+'<em></em>'+((cfg.mode==='daily')?modes[options(cfg).mode]:o.opponents+' rival'+(o.opponents===1?'':'s'))
}
export function panel(label,html,buttons='',keep=false){
 $('home').inert=true
 $('title').textContent=label;$('content').innerHTML=html;$('actions').innerHTML=buttons
 $('overlay').hidden=false;if(!keep){$('content').scrollTop=0;$('close').focus()}
}
export function choose(type,cfg){
 const m=type==='mountain',arr=m?mountainList:Object.values(modes)
 const selected=m?cfg.mount:modeList.indexOf(cfg.mode)
 panel(m?'Choose a mountain':'Choose a mode','<div class="tiles">'+arr.map((label,i)=>btn(type+'='+i,'<em>'+String(i+1).padStart(2,'0')+'</em><span><b>'+label+'</b><span>'+(m?terrainNames:descriptions)[i]+'</span></span>','item'+(i===selected?' picked':''))).join('')+'</div>')
}
const tabs=(id,list,active)=>'<div class="pills">'+list.map((x,i)=>btn(id+'='+i,x,'tab'+(i===active?' on':''))).join('')+'</div>'
const ranges=[
 [['quality','Graphics',['Low','Medium','High','Ultra']],['volume','Sound',0,1,.05],['camera','Camera distance',.72,1.7,.05],['shake','Camera shake',0,1,.1],['map','Minimap'],['ghost','Personal best ghost'],['assist','Recovery assistance']],
 [['seed','Mountain seed','number'],['length','Course length',600,6000,100,' m'],['slope','Steepness',.65,1.8,.05],['depth','Snow depth',.25,3,.05],['trees','Forest density',0,2,.1],['obstacles','Obstacles',0,2,.1],['avalanche','Avalanches',0,3,.1],['weather','Weather',weatherNames,weather],['timeOfDay','Time of day',['Automatic','Dawn','Day','Dusk','Night'],['auto','sunrise','day','sunset','night']],['wind','Wind',0,3,.1]],
 [['physics','Physics',['Arcade','Simulation'],['arcade','sim']],['difficulty','Difficulty',['Relaxed','Standard','Expert'],[.65,1,1.45]],['opponents','AI opponents',0,12,1,''],['powers','Power-up frequency',0,3,.25],['start','Starting diameter','diameter'],['max','Maximum diameter',1,120,1,' m'],['growth','Accumulation',0,4,.1],['gravity','Gravity',1,20,.1,' m/s²'],['resistance','Resistance',0,3,.1],['destruction','Impact strength',0,3,.1]]
]
export function control(cfg,[key,l,a,b,step,suffix='×']){
 let v=cfg[key],el=''
 const name=' data-option="'+key+'"'
 if(Array.isArray(a))el='<select'+name+'>'+a.map((s,i)=>'<option value="'+(b?.[i]??i)+'" '+(v===(b?.[i]??i)?'selected':'')+'>'+s+'</option>').join('')+'</select>'
 else if(a==='number'||a==='diameter')el='<input type="number" '+(a==='number'?'min="0" max="99999999" step="1"':'min=".08" max="120" step=".01"')+name+' value="'+v+'">'
 else if(a==null)el='<input type="checkbox" '+(v?'checked':'')+name+'>'
 else el='<input type="range" min="'+a+'" max="'+b+'" step="'+step+'" value="'+v+'"'+name+' data-suffix="'+suffix+'"><output>'+(suffix==='×'?Number(v).toFixed(2):v)+suffix+'</output>'
 return '<label class="row">'+l+(key==='start'?' (m)':'')+el+'</label>'
}
export function settings(o,tab=0){
 panel('Run settings',tabs('settings',['Display & audio','Mountain','Physics'],tab)+(o.mode==='daily'?'<p>Daily challenges use fixed mountain and physics settings.</p>':'')+ranges[tab].map(s=>control(o,s)).join(''),btn('reset','Reset defaults')+btn('apply','Apply','btn primary'))
}
export function help(tab=0){
 const controls=[['W / ↑','Accelerate downhill'],['A D / ← →','Steer or aim in golf'],['S / ↓','Brake or roll back in the arena'],['Space','Boost and hop, or launch in golf'],['Shift','Compact the snow'],['Q','Use held power-up'],['R','Recover at checkpoint'],['C','Cycle cameras'],['Drag / scroll','Orbit and zoom'],['H / F','Hide HUD / fullscreen'],['Esc','Pause or resume']]
 panel('Field guide',tabs('help',['Controls','Snow & terrain','Power-ups'],tab)+(tab===0?controls.map(([k,v])=>'<div class="row"><kbd>'+k+'</kbd>'+v+'</div>').join(''):tab===1?'<p>Hold W to gain speed. Look for bright drifts to grow fast. Packed runs trade growth for speed. Blue ice carries your momentum, so steer early. Skip the dark water and rough gravel.</p><p>At 30 cm you can gather snow clumps. Around 3 m you can break fences. At 5 m look for small trees, at 10 m try vehicles, then aim for the village. A fast direct hit packs more force.</p><p>Shift firms up the shell at the cost of size. Checkpoints are 200 m apart. Collect floating crystals, then press Q to trigger a power. Use the one you hold before picking up another.</p><p>Arcade encourages extreme growth. Simulation gathers a finite strip of snow. Set power-up frequency to zero to run without pickups.</p>':powers.map((p,i)=>'<div class="row"><b>'+p+'</b><span>'+effects[i]+'</span></div>').join('')))
}
export function customize(profile,tab=0,keep=false){
 const o=profile.data.settings,free=o.mode==='sandbox'
 const level=free?(o.freeUpgrades??=Array(9).fill(0)):o.upgrades
 const skinContent=control(o,['skin','Snow finish',skins])+'<label class="row">Custom tint<input data-option="tint" type="color" value="'+o.tint+'"></label><p>Choose Custom color to use your tint.</p>'
 const upContent='<p>'+(free?'Sandbox upgrades are free and separate from your racing setup.':profile.data.xp+' XP earned · '+profile.points+' points available. Earn one point per 150 XP. Click + Level to improve it.')+'</p>'+level.map((v,i)=>'<div class="row">'+upgrades[i]+'<b>'+v+' / 3</b>'+btn('upgrade='+i,v===3?'Max':'+ Level')+'</div>').join('')
 panel('Customize',tabs('custom',['Snowball','Upgrades'],tab)+(tab?upContent:skinContent),(tab?btn('refund','Reset upgrades'):'')+btn('apply','Done','btn primary'),keep)
}
const metrics=obj=>'<dl>'+Object.entries(obj).map(([k,v])=>'<div><dt>'+k+'</dt><dd>'+v+'</dd></div>').join('')+'</dl>'
export function records(p,tab=0){
 let html=tabs('records',['History','Personal','Courses','Seeds','Cup'],tab)
 if(!p.history.length)html+='<p>Complete your first run to set a record.</p>'
 else if(!tab)html+=p.history.map((r,i)=>'<div class="row"><span><b>'+mountains[r.o.mount]+'</b><br>'+modes[r.o.mode]+' · '+r.stats.score.toLocaleString()+' pts<small>'+new Date(r.when).toLocaleDateString()+' · Seed '+r.o.seed+'</small></span>'+btn('inspect='+i,'Review')+'</div>').join('')
 else if(tab===1){
  const b=p.overall
  if(b.score!=null)html+=metrics({'High score':b.score,'Top speed':speed(b.maxSpeed),'Size':diam(b.diameter),'Mass':mass(b.mass),'Distance':dist(b.distance),'Drop':dist(b.descent),'Air':dist(b.longestJump),'Trees':b.trees,'Objects':b.destruction})
  html+='<h3>Achievements</h3>'+Object.keys(badges).map(k=>'<div class="row">'+k+'<b>'+(p.badges.includes(k)?'Earned':'—')+'</b></div>').join('')
 }else if(tab===4)html+='<p>Championship points from your completed Grand Prix races, awarded by position when you crossed the line.</p>'+Object.entries(p.trophy).sort((a,b)=>b[1]-a[1]).map(([k,v],i)=>'<div class="row">'+(i+1)+' · '+k+'<b>'+v+' pts</b></div>').join('')
 else html+=Object.values(tab===2?p.course:p.best).sort((a,b)=>b.stats.score-a.stats.score).map(v=>'<div class="row"><span>'+mountains[v.o.mount]+'<small>'+modes[v.o.mode]+' · Seed '+v.o.seed+'</small></span><b>'+v.stats.score+' pts</b></div>').join('')||'<p>Finish a scored run to set a personal best.</p>'
 panel('Records',html)
}
export function report(r,xp){
 let s=r.stats
 panel(r.result,'<p>'+mountains[r.o.mount]+' · '+modes[r.o.mode]+' · Seed '+r.o.seed+(xp?' · +'+xp+' XP':'')+'</p>'+metrics({'Score':s.score.toLocaleString(),'Position':s.rank+' / '+r.standings.length,'Time':clock(s.time),'Diameter':diam(s.diameter),'Mass':mass(s.mass),'Snow gained':mass(s.accumulated),'Peak speed':speed(s.maxSpeed),'Mean speed':speed(s.averageSpeed),'Distance':dist(s.distance),'Vertical drop':dist(s.descent),'Longest jump':dist(s.longestJump),'Largest hit':s.largest,'Destroyed':s.destruction,'Trees':s.trees,'Impacts':s.collisions,'Rivals beaten':s.defeated,...(r.o.mode==='golf'?{'Shots':s.strokes}:{})})+'<canvas id="graph" width="1100" height="350"></canvas>',btn('home','Menu')+btn('watch','Replay')+btn('retry','Run again','btn primary'))
 const c=$('graph').getContext('2d')
 c.font='bold 20px UI';c.fillStyle='#fff'
 const p=r.path,peak=Math.max(1,s.maxSpeed)
 function line(index,x,y,width,height,color,label){
  let lo=Infinity,hi=-Infinity,front=Infinity,back=-Infinity
  for(let a of p){lo=Math.min(lo,a[index]);hi=Math.max(hi,a[index]);front=Math.min(front,a[3]);back=Math.max(back,a[3])}
  c.beginPath();c.strokeStyle=color;c.lineWidth=3
  for(let a of p){
   let u=x+width*a[0]/Math.max(.01,s.time),v=y+height*(1-(a[index]-lo)/Math.max(1,hi-lo))
   if(index===1)c.lineTo(v+496,285-(a[3]-front)/Math.max(1,back-front)*216)
   else c.lineTo(u,v)
  }
  c.stroke();c.fillStyle=color;c.fillText(label,x,y-15)
 }
 line(2,32,65,460,90,'#90cfff','Elevation')
 line(5,32,218,460,90,'#defd43','Speed · '+speed(peak)+' peak')
 line(1,561,65,160,135,'#ff9460','Route')
 for(const [x,diameter] of [[821,p[0][4]*2],[983,s.diameter]]){
  c.beginPath();c.arc(x,172,Math.max(3,65*diameter/Math.max(s.diameter,p[0][4]*2)),0,Math.PI*2)
  c.fillStyle='#e7f3ff';c.fill();c.fillText(diam(diameter),x-46,279)
 }
 c.fillText('Start',783,50);c.fillText('Finish',944,50)
}
const surfaces={powder:'Powder',packed:'Packed',wet:'Wet snow',ice:'Ice',slush:'Slush',dirt:'Dirt',gravel:'Gravel',asphalt:'Asphalt',shallow:'Shallows',deep:'Deep water',lake:'Frozen lake'}
function minimap(sim){
 const ctx=$('mini').getContext('2d'),p=sim.player,w=sim.world,arena=sim.king
 ctx.clearRect(0,0,220,268);ctx.save();ctx.beginPath()
 ctx.roundRect(0,0,220,268,25);ctx.clip();ctx.fillStyle='#071c34bb';ctx.fillRect(0,0,220,268)
 const base=arena?0:p.s,start=arena?134:206
 function pt(x,s){return [110+(x-w.center(base))*(arena?1:.79),start-(s-base)*(arena?1:.75)]}
 function line(fn,color,width){
  ctx.beginPath()
  for(let s=base-150;s<base+300;s+=5)ctx.lineTo(...pt(fn(s),s))
  ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke()
 }
 if(arena){
  ctx.fillStyle='#c4e6ff26';ctx.beginPath();ctx.arc(110,134,85,0,7);ctx.fill()
  ctx.strokeStyle='#d0ff30';ctx.lineWidth=4;ctx.beginPath();ctx.arc(110,134,24,0,7);ctx.stroke()
 }else{
  line(s=>w.center(s),'#dbeaff22',164);line(s=>w.river(s),'#61dbff80',15)
  line(s=>w.road(s),'#9eb3c290',7);ctx.setLineDash([6,7]);line(s=>w.center(s),'#dceaff80',2.5);ctx.setLineDash([])
  if(!['sandbox','endless'].includes(sim.o.mode)){ctx.fillStyle='#defd43';ctx.fillRect(0,pt(0,sim.o.length)[1],220,4)}
 }
 for(const b of sim.avalanches){
  ctx.fillStyle='#ffffff66';ctx.beginPath();ctx.arc(...pt(b.x,b.s),b.r*.7,0,Math.PI*2);ctx.fill()
 }
 for(let i=sim.balls.length-1;i>=0;i--){
  const b=sim.balls[i]
  ctx.beginPath();ctx.arc(...pt(b.x,b.s),Math.max(i?5:8,b.r*.65),0,Math.PI*2)
  ctx.fillStyle='#'+colors[i].toString(16).padStart(6,'0');ctx.fill()
  ctx.strokeStyle='#142737';ctx.lineWidth=2;ctx.stroke()
 }
 ctx.restore()
}
export function hud(sim){
 const b=sim.player,s=sim.stats,o=sim.o,unlimited=['endless','sandbox'].includes(o.mode)
 $('rank').innerHTML=sim.golf?s.strokes+' SHOTS':o.mode==='race'||sim.king?'<strong>'+sim.rank+'</strong> / '+sim.balls.length:s.score.toLocaleString()+' PTS'
 $('courseName').textContent=sim.king?'King of the Mountain':mountains[o.mount]
 $('distance').textContent=sim.king?clock(Math.max(0,75-s.time)):dist(unlimited?s.distance:Math.max(0,o.length-b.s))
 $('progress').style.width=Math.min(100,Math.max(0,100*(sim.king?s.time/75:unlimited?(b.s%1000)/1000:b.s/o.length)))+'%'
 $('mini').hidden=!o.map
 if(o.map)minimap(sim)
 $('speed').innerHTML='<strong>'+Math.round(3.6*b.speed)+'</strong> KM/H<small>'+surfaces[b.surface]+'</small>'
 $('size').innerHTML='<b>Ø '+diam(s.diameter)+' · '+mass(s.mass)+'</b><small>'+Math.round(sim.world.height(b.x,b.s)+o.length*.44+860).toLocaleString()+' m alt · '+Math.round(100*b.integrity)+'% shell</small>'
 $('goal').innerHTML=sim.golf?(b.stopped?'Space to launch<div class="rail"><div style="width:'+100*sim.charge+'%"></div></div>':'S to brake · '+dist(Math.hypot(b.s-sim.target.s,b.x-sim.target.x))+' to flag'):sim.king?b.points.toFixed(1)+' pts · Hold the ring':sim.escape?(sim.buried?'Buried · '+(3-sim.buried).toFixed(1)+' s':Math.floor(b.s-sim.avalanches[0].s)+' m ahead of slide'):o.mode==='derby'?s.destruction+' smashed':o.mode==='speed'?'Best · '+speed(s.maxSpeed):clock(s.time)+' · '+s.score.toLocaleString()+' pts'
 $('pickup').innerHTML=(b.active>=0?powers[b.active]+' · '+b.remaining.toFixed(1)+' s<br>':'')+(b.power>=0?'<kbd>Q</kbd> '+powers[b.power]:!sim.golf?(b.cooldown>0?'Boost · '+b.cooldown.toFixed(1)+' s':'<kbd>Space</kbd> Boost'):'')
 $('hint').textContent=sim.time<5?sim.golf?'A / D to aim · Space to launch':sim.king?'WASD to move · Bump rivals out of the ring':o.mode==='race'?'W to accelerate · A / D to steer · S to brake':descriptions[modeList.indexOf(o.mode)]:''
}
