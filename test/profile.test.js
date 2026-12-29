import test from 'node:test'
import assert from 'node:assert/strict'
import {Profile,ghostAt} from '../src/profile.js'
import {options} from '../src/ui.js'
import {defaults} from '../src/config.js'

test('a player upgrade never changes the default AI or daily challenge',()=>{
 const p=new Profile()
 p.data.settings.upgrades[3]=3
 p.data.settings.mode='daily'
 let daily=options(p.data.settings)
 assert.equal(daily.upgrades[3],0)
 daily.upgrades[1]=2
 assert.deepEqual(defaults.upgrades,[0,0,0,0,0,0,0,0,0])
})
test('ghost compatibility includes weather and steering, independent of renderer',()=>{
 const p=new Profile(),r=p.data.settings
 assert.equal(p.id(r),p.id({...r,quality:3,volume:.5,skin:5}))
 assert.notEqual(p.id(r),p.id({...r,weather:'blizzard'}))
 assert.notEqual(p.id(r),p.id({...r,upgrades:[0,0,0,1,0,0,0,0,0]}))
 const trace=[[0,0,.04,0,.04,0,0],[1,4,-1,8,.08,10,2]]
 assert.equal(ghostAt(trace,.5).x,2)
 assert.equal(ghostAt(trace,1).r,.08)
 assert.equal(ghostAt(trace,1.2),undefined)
})
test('sandbox records are viewable without awarding competition points',()=>{
 const p=new Profile()
 const run={o:{...defaults,mode:'sandbox'},stats:{score:800,diameter:46},when:10}
 assert.equal(p.add(run),0)
 assert.equal(p.data.history[0],run)
 assert.deepEqual(p.data.best,{})
 assert.equal(p.data.xp,0)
})
