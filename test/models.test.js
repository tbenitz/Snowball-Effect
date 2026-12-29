import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from '../vendor/three.module.min.js'
import { defaults } from '../src/config.js'
import { World } from '../src/world.js'
import { Scenery } from '../src/models.js'

function setup(quality=1){
  const o={...defaults,quality},world=new World(o),scene=new T.Scene()
  const camera=new T.PerspectiveCamera(65,16/9,.04,1000)
  camera.position.set(0,4,6)
  camera.lookAt(0,-3,-12)
  const scenery=new Scenery(scene,world,o)
  const sync=(objects,dt=.016)=>scenery.sync(objects,0,0,dt,camera)
  const object=(type,id,r,x=0,s=10)=>({type,id,r,x,s,y:world.height(x,s),angle:.15,dead:false})
  return {scenery,scene,sync,object}
}

function checkBatches(scenery){
  for(const m of scenery.root.children){
    assert.ok(m.isInstancedMesh)
    assert.ok(m.instanceMatrix.array.every(Number.isFinite),'instance transforms')
    assert.ok(m.count<=m.instanceMatrix.count)
    for(const attr of Object.values(m.geometry.attributes)){
      assert.ok(attr.array.every(Number.isFinite),'finite model vertices')
    }
  }
}

test('mountain kit renders every prop in finite batches, ignoring power tokens',()=>{
  const {scenery,scene,sync,object}=setup()
  const sizes={tree:1,bush:.65,clump:.24,rock:1.5,ice:2,fence:1.9,barrier:1.7,sign:.45,
    cabin:4,lodge:7,car:1.8,plow:2.2,sled:1,bridge:4,tunnel:7,mine:3,
    waterfall:4,ski:.3,lift:.8}
  const objects=Object.entries(sizes).map(([type,r])=>object(type,type,r))
  objects.push(object('lift','second',.8,1,70),object('power','boost',1))
  sync(objects)
  const keys=[...scenery.batches.keys()]
  for(const type of [...Object.keys(sizes),'carriage','wire']){
    assert.ok(keys.some(k=>k.startsWith(type)),type)
  }
  assert.ok(!keys.some(k=>k.startsWith('power')))
  checkBatches(scenery)
  sync([])
  assert.ok(scenery.root.children.every(m=>!m.visible))
  scenery.dispose()
  assert.equal(scene.children.length,0)
})

test('fractured structures move, respect the debris budget, and leave wrecks after reset',()=>{
  const {scenery,scene,sync,object}=setup(0)
  const objects=Array.from({length:12},(_,i)=>object('cabin',String(i),4,i-6,8+i))
  sync(objects)
  for(const obj of objects){
    obj.dead=true
    scenery.breakObject(obj,23,.25,.96)
  }
  assert.ok(scenery.bodies.length>1&&scenery.bodies.length<=30)
  const body=scenery.bodies.at(-1),start=body.center.clone()
  for(let frame=0;frame<20;frame++)sync(objects,.04)
  assert.ok(body.center.distanceTo(start)>.25)
  checkBatches(scenery)
  scenery.reset()
  sync(objects)
  assert.equal(scenery.bodies.length,0)
  assert.equal(scenery.broken.size,0)
  assert.ok(scenery.root.children.some(m=>m.visible))
  for(const obj of objects)obj.dead=false
  sync(objects)
  checkBatches(scenery)
  scenery.dispose()
  assert.equal(scene.children.length,0)
})
