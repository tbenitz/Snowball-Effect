import {defaults} from './config.js'
const keyNames=['left','right','up','down','boost','compact','recover','use']
export const encode=k=>keyNames.reduce((v,n,i)=>v|(k[n]?1<<i:0),0)
export const decode=m=>Object.fromEntries(keyNames.map((n,i)=>[n,!!(m&1<<i)]))
export function sample(sim){
 const p=sim.player
 return [sim.time,p.x,p.y,p.s,p.r,p.speed,p.spin]
}
export function ghostAt(samples,time){
 let a=0,z=samples.length-1
 if(z<1||time>samples[z][0])return
 while(a+1<z){const k=(a+z)>>1;if(samples[k][0]<time)a=k;else z=k}
 let v=samples[a],w=samples[z],f=(time-v[0])/(w[0]-v[0]||1)
 let [,x,y,s,r,speed,spin]=v.map((p,j)=>p*(1-f)+w[j]*f)
 return {x,y,s,r,speed,spin,vx:w[1]-v[1],vs:w[3]-v[3]}
}
export const upgrades=['Adhesion','Compaction','Integrity','Steering','Speed control','Ice traction','Heat resistance','Power duration','Recovery']
export const badges={'First tracks':s=>s.distance>=100,'High roller':s=>s.diameter>=40,'Timber!':s=>s.trees>=15,'Air time':s=>s.longestJump>=45,'Express line':s=>s.maxSpeed>=48,'Podium':(s,r)=>s.rank<=3&&r.o.mode==='race'&&r.o.opponents>=3,'Flag hunter':(s,r)=>r.o.mode==='golf','Unburied':(s,r)=>r.o.mode==='escape'&&r.result==='Avalanche outrun'}
export class Profile{
 constructor(){
  this.data={settings:structuredClone(defaults),xp:0,badges:[],history:[],best:{},trophy:{},overall:{},course:{}}
 }
 async open(){
  await new Promise((ok,err)=>{
   const db=indexedDB.open('alpine-arcade-snowball',1)
   db.onupgradeneeded=()=>db.result.createObjectStore('records')
   db.onerror=err;db.onblocked=err
   db.onsuccess=()=>{
    this.db=db.result
    const req=this.db.transaction('records').objectStore('records').get('rider')
    req.onsuccess=()=>{if(req.result){this.returning=true;Object.assign(this.data,req.result)}ok()}
    req.onerror=err
   }
  })
 }
 save(){
  if(!this.db)return
  try{
   const tx=this.db.transaction('records','readwrite')
   tx.objectStore('records').put(this.data,'rider')
   tx.onabort=()=>this.onError?.()
  }catch(e){this.onError?.()}
 }
 get points(){return Math.max(0,Math.floor(this.data.xp/150)-this.data.settings.upgrades.reduce((a,b)=>a+b,0))}
 id(o){
  const keys=['daily','mount','seed','mode','physics','length','slope','depth','weather','trees','obstacles',
   'difficulty','start','max','growth','gravity','resistance','destruction','opponents','wind','avalanche','powers','assist','upgrades']
  return JSON.stringify(keys.map(k=>o[k]))
 }
 add(run){
  const p=this.data,o=run.o,s=run.stats,id=this.id(o)
  const record={when:run.when,label:run.result,o,stats:s}
  const practice=o.mode==='sandbox'||run.result==='Buried in the slide'
  p.history.unshift(run)
  if(p.history.length>20)p.history.pop()
  if(practice){this.save();return 0}
  for(const key of ['maxSpeed','distance','descent','diameter','mass','longestJump','trees','score','destruction'])p.overall[key]=Math.max(p.overall[key]||0,s[key])
  const key=o.mount+'/'+o.mode
  if(!p.course[key]||p.course[key].stats.score<s.score)p.course[key]=record
  if(!p.best[id]||p.best[id].stats.score<s.score){
   p.best[id]={...record,path:run.path}
   // Retain the numerical record when retiring a large ghost.
   const ghosts=Object.values(p.best).filter(b=>b.path).sort((a,b)=>b.when-a.when)
   for(const old of ghosts.slice(18))delete old.path
  }
  if(o.mode==='race'){
   run.standings.forEach((r,i)=>p.trophy[r.name]=(p.trophy[r.name]||0)+([25,18,15,12,10,8,6,4,2,1][i]||0))
  }
  let fresh=0
  for(const [label,check] of Object.entries(badges))if(!p.badges.includes(label)&&check(s,run)){p.badges.push(label);fresh++}
  const xp=Math.min(570,Math.round(s.distance/14+Math.min(120,s.score/230)+s.defeated*15+fresh*75))
  p.xp+=xp
  this.save()
  return xp
 }
}
