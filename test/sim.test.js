import test from 'node:test'
import assert from 'node:assert/strict'
import { World } from '../src/world.js'
import { Field } from '../src/objects.js'
import { Sim, powers, effects } from '../src/sim.js'
import { defaults, mountains } from '../src/config.js'

const dt = 1/90
const up = { up:true }
const planar = (surface='packed',grade=.3) => ({
  height: (_,s) => -grade*s, center: () => 0, surface: () => surface
})
const base = {opponents:0,wind:0,avalanche:0}
const plain = (o={}, surface, grade) => new Sim(planar(surface,grade),{...base,...o})

function roll(sim,seconds,keys=up) {
  const steps=Math.round(seconds/dt)
  for (let i=0; i<steps && !sim.finished; i++) {
    sim.step(dt, typeof keys==='function' ? keys(sim,i) : keys)
  }
  return sim
}

function course(options,emit) {
  const o={...defaults,...options}
  const world=new World(o), field=new Field(world,o)
  return new Sim(world,o,field.query,emit)
}

function steerCenter(sim) {
  const b=sim.player
  const offset=sim.world.center(b.s+Math.max(3,b.vs*.5))-b.x-b.vx*.22
  return {up:true,left:offset<-.3,right:offset>.3}
}

function physical(b) {
  for (const field of ['x','s','y','r','vx','vs','vy','speed','mass','spin','density']) {
    assert.ok(Number.isFinite(b[field]),field+' must stay finite')
  }
  assert.ok(b.r>=.04)
  assert.ok(Math.abs((4/3)*Math.PI*b.r**3*b.density-b.mass)<.00001)
}

test('starts at 8cm and gravity, slope, air and rolling contact drive motion',()=>{
  const a=plain({growth:0}), b=plain({start:10,growth:0})
  assert.equal(a.stats.diameter,.08)
  a.step(dt,{})
  b.step(dt,{})
  assert.ok(a.player.vs>0)
  assert.equal(a.player.vs,b.player.vs,'mass alone does not add acceleration')
  a.o.growth=1
  const before=a.player.mass
  roll(a,3)
  assert.ok(a.player.spin>0 && a.player.mass>before)
  assert.ok(a.stats.distance>0 && a.stats.accumulated>0)
  a.step(dt,{right:true})
  assert.ok(a.player.vx>0 && a.player.x<.01,'steering accelerates rather than warping')
  const speed=a.player.speed
  roll(a,.5,{down:true})
  assert.ok(a.player.speed<speed*.7)
  physical(a.player)
})

test('powder grows faster, ice carries speed and abrasive surfaces wear the ball',()=>{
  const sample = surface => roll(plain({start:2,assist:false},surface),4).player
  const packed=sample('packed'), powder=sample('powder')
  assert.ok(powder.r>packed.r)
  assert.ok(sample('lake').speed>powder.speed)
  assert.ok(sample('wet').density>powder.density)
  assert.ok(sample('asphalt').r<1)
  assert.ok(sample('dirt').dirty>0)
  assert.ok(sample('gravel').integrity<1)
  assert.ok(sample('deep').r<sample('shallow').r)
  for (const surface of ['ice','slush','packed','powder','wet','asphalt','gravel','dirt','deep','shallow','lake']) physical(sample(surface))
})

test('growth cap, simulation strip, compaction and upgrades change real physics',()=>{
  const capped=roll(plain({max:.5},'powder'),7).stats.diameter
  // Settling under its own weight can leave the ball slightly below its cap.
  assert.ok(capped<=.5 && capped>.499)
  const fresh=roll(plain({start:1}),7)
  const compact=roll(plain({start:1}),7,{...up,compact:true})
  assert.ok(compact.player.density>fresh.player.density)
  assert.ok(compact.player.r<fresh.player.r)
  const simulation=roll(plain({start:1,physics:'sim'}),7)
  assert.ok(simulation.stats.distance<fresh.stats.distance)
  const strong=roll(plain({start:1,upgrades:[3,3,3,3,3,3,3,3,3]}),7)
  assert.ok(strong.stats.accumulated>fresh.stats.accumulated)
  assert.ok(strong.player.speed>fresh.player.speed)
})

test('launch, land, jump record, checkpoint and manual recovery',()=>{
  const sim=roll(plain(),4)
  sim.step(dt,{boost:true})
  assert.ok(!sim.player.grounded && sim.player.cooldown>0)
  roll(sim,10)
  assert.ok(sim.player.grounded && sim.stats.longestJump>2)
  const checkpoint=sim.player.checkpoint
  assert.ok(checkpoint>=200)
  sim.step(dt,{recover:true})
  assert.ok(Math.abs(sim.player.s-checkpoint)<.1)
  assert.ok(sim.player.safe>0)
})

test('large balls destroy solids once, small ones can traverse bridges and tunnels',()=>{
  function through(type,diameter) {
    const obj={id:'o',type,x:0,s:10,y:-3,r:1,threshold:5,dead:false}
    const log=[]
    const sim=new Sim(planar(),{...base,start:diameter},()=>[obj],event=>log.push(event))
    roll(sim,3)
    return {obj,log,sim}
  }
  const large=through('tree',13)
  assert.equal(large.obj.dead,true)
  assert.equal(large.sim.stats.trees,1)
  assert.equal(large.log.filter(e=>e==='break').length,1)
  const small=through('tree',.08)
  assert.equal(small.obj.dead,false)
  assert.ok(small.log.includes('hit'))
  for (const type of ['tunnel','bridge']) {
    const t=through(type,.08)
    assert.equal(t.obj.dead,false)
    assert.ok(t.sim.player.s>15)
  }
})

test('powerups can be picked up, used, expired or disabled',()=>{
  assert.equal(powers.length,20)
  assert.equal(effects.length,powers.length)
  for (let id=0;id<powers.length;id++) {
    const obj={id:'p',x:0,s:0,y:0,type:'power',r:.5,power:id}
    const sim=new Sim(planar(),{...base,opponents:1},()=>[obj])
    sim.step(dt,up)
    assert.equal(sim.player.power,id)
    assert.equal(obj.dead,true)
    sim.step(dt,{...up,use:true})
    assert.equal(sim.player.power,-1)
    assert.equal(sim.player.active,id)
    if (id===9) assert.ok(sim.player.vy>1)
    if (id===11) assert.ok(sim.trails.length)
    if (id===12) assert.ok(sim.shots.length)
    if (id===15) assert.ok(sim.avalanches.length)
    if (id===18) assert.ok(sim.player.x< -1)
    sim.player.remaining=.001
    sim.step(dt)
    assert.equal(sim.player.active,-1)
    physical(sim.player)
  }
  const sim=plain({powers:0})
  sim.takePower(sim.player,3)
  assert.equal(sim.player.power,-1)
})

test('a dozen AI racers share the same initial mass, growth and terrain as the player',()=>{
  const sim=plain({opponents:20,powers:0})
  assert.equal(sim.balls.length,13)
  assert.equal(new Set(sim.balls.map(b=>b.mass)).size,1)
  assert.equal(new Set(sim.balls.slice(1).map(b=>b.style)).size,6)
  roll(sim,14)
  for (const b of sim.balls) {
    physical(b)
    assert.ok(b.s>10 && b.r>.04)
  }
})

test('seeded courses and AI decisions reproduce exactly with fixed inputs',()=>{
  const launch=seed=>roll(course({opponents:3,seed}),12,steerCenter)
  const a=launch(1024), b=launch(1024), c=launch(1025)
  assert.deepEqual(a.stats,b.stats)
  assert.deepEqual(a.balls.map(v=>[v.x,v.s,v.r]),b.balls.map(v=>[v.x,v.s,v.r]))
  assert.notDeepEqual(a.stats,c.stats)
})

test('all twelve mountain generators support a full descent with keyboard inputs',()=>{
  for (let mount=0;mount<mountains.length;mount++) {
    const sim=roll(course({mount,opponents:0}),240,steerCenter)
    assert.ok(sim.finished,mountains[mount]+' stopped at '+sim.player.s)
    assert.ok(sim.stats.distance>2000)
    assert.ok(sim.stats.diameter>1)
    assert.ok(sim.stats.descent>0)
    physical(sim.player)
  }
})

test('full Grand Prix records ranking, time and score then freezes the result',()=>{
  const sim=roll(course({}),200,steerCenter)
  assert.ok(sim.finished && sim.stats.time>20 && sim.stats.score>0)
  assert.ok(sim.rank>=1 && sim.rank<=sim.balls.length)
  assert.equal(sim.stats.defeated,sim.balls.length-sim.rank)
  const saved={...sim.stats}
  sim.step(dt,up)
  sim.end()
  assert.deepEqual(sim.stats,saved)
})

test('mass, speed and derby score their respective goals',()=>{
  const mass=roll(plain({mode:'mass',length:220}),25)
  const speed=roll(plain({mode:'speed',length:220}),25)
  const derby=roll(course({mode:'derby',length:650,start:20,opponents:0}),90,steerCenter)
  assert.equal(mass.stats.score,Math.round(mass.stats.diameter*1000))
  assert.equal(speed.stats.score,Math.round(speed.stats.maxSpeed*360))
  assert.ok(derby.finished && derby.stats.destruction>0)
  assert.equal(derby.stats.damagePoints,derby.stats.score)
})

test('avalanche escape can be won by racing or lost by braking',()=>{
  const win=roll(plain({mode:'escape',length:900}),80)
  const buried=roll(plain({mode:'escape',length:900}),80,{down:true})
  assert.ok(win.finished && win.player.s>=900)
  assert.ok(buried.finished && buried.player.s<900 && buried.buried>=3)
})

test('golf waits for a launch and counts strokes at the target',()=>{
  const sim=roll(plain({mode:'golf',length:100}),1)
  assert.equal(sim.stats.strokes,0)
  assert.equal(sim.player.s,0)
  sim.step(dt,{boost:true})
  roll(sim,15,s=>({down:s.player.s>82}))
  assert.equal(sim.stats.strokes,1)
  assert.ok(sim.finished && sim.player.grounded)
})

test('arena has a playable starting size, timed control and rival collisions',()=>{
  const sim=course({mode:'king',opponents:4})
  assert.equal(sim.stats.diameter,2.5)
  roll(sim,76,({player:b})=>({left:b.x>0,right:b.x<0,up:b.s<0,down:b.s>0}))
  assert.ok(sim.finished && sim.stats.time>=75)
  assert.ok(sim.player.points>0 && sim.stats.collisions>0)
})

test('endless and sandbox cross a nominal finish and require manual completion',()=>{
  for (const mode of ['endless','sandbox']) {
    const sim=roll(plain({mode,length:300}),300)
    assert.ok(sim.player.s>10000 && !sim.finished)
    assert.ok(sim.stats.diameter<=sim.o.max)
    physical(sim.player)
    sim.end()
    assert.ok(sim.finished)
  }
})

test('unbounded generated terrain streams past several villages without NaN',()=>{
  for (const mode of ['endless','sandbox']) {
    const o={...defaults,...base,mode,length:300}
    const world=new World(o), field=new Field(world,o), sim=new Sim(world,o,field.query)
    for (const s of [0,128,640,1800,4800,15200,100000]) {
      for (const x of [-119,-32,0,45,110]) assert.ok(Number.isFinite(world.height(x,s)),mode+' at '+s)
    }
    roll(sim,125,(s,i)=>{
      if (i%30===0) field.visible(s.player.s)
      return steerCenter(s)
    })
    physical(sim.player)
    assert.ok(!sim.finished && sim.player.s>2200)
    assert.ok(Number.isFinite(sim.stats.score))
    assert.ok(field.cache.size<=40)
  }
})

test('input replays reproduce races when draw calls occur on different ticks',async()=>{
  const {encode,decode}=await import('../src/profile.js')
  const o={...defaults,length:1300,opponents:4}
  const inputs=[]
  function simulate(drawEvery,record) {
    const world=new World(o), field=new Field(world,o), sim=new Sim(world,o,field.query)
    roll(sim,160,(s,i)=>{
      if (i%drawEvery===0) field.visible(s.player.s)
      if (record) inputs.push(encode({...steerCenter(s),boost:i%335===0,use:i%306===0,compact:i%100<8}))
      return decode(inputs[i])
    })
    assert.ok(sim.finished)
    return sim.stats
  }
  assert.deepEqual(simulate(3,true),simulate(9,false))
})

test('sandbox respects giant starts and an explicitly disabled growth rate',()=>{
  const giant=course({mode:'sandbox',start:90,max:110,opponents:12,depth:2,growth:2,weather:'blizzard'})
  assert.equal(giant.stats.diameter,90)
  roll(giant,6)
  for (const b of giant.balls) {
    physical(b)
    assert.ok(b.r<=55)
  }
  const small=course({mode:'sandbox',growth:0,obstacles:0,trees:0,powers:0,opponents:0})
  roll(small,6)
  assert.equal(small.stats.diameter,.08)
  assert.equal(small.stats.accumulated,0)
})
