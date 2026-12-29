import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from '../vendor/three.module.min.js'
import { World } from '../src/world.js'
import { mountains } from '../src/config.js'

test('course surfaces are reproducible and every surface occurs on playable terrain',()=>{
  const surfaces=new Set()
  for(let mount=0;mount<mountains.length;mount++){
    const world=new World({mount}), other=new World({mount})
    assert.equal(world.height(0,0),0)
    for(let s=0;s<2300;s+=23) for(let x=-100;x<=100;x+=5) {
      assert.equal(world.surface(x,s),other.surface(x,s))
      assert.equal(world.height(x,s),other.height(x,s))
      surfaces.add(world.surface(x,s))
    }
    for(let s=350;s<2300;s+=500) {
      const h=world.height(world.river(s),s)
      assert.equal(world.surface(world.river(s),s),'lake')
      assert.ok(Math.abs(h-world.height(world.river(s+5),s+5))<1e-6)
    }
  }
  assert.deepEqual(surfaces,new Set('powder packed wet ice slush dirt gravel asphalt shallow deep lake'.split(' ')))
})

test('mixed-detail terrain edges match and packed tracks survive streaming',()=>{
  const world=new World({quality:1}), scene=new T.Scene()
  const camera=new T.PerspectiveCamera(52,16/9,.02,4500)
  const update=s=>{
    camera.position.set(0,world.height(0,s)+4,-s+6)
    world.update(0,s,0,camera)
  }
  world.mount(scene)
  update(0)
  const nx=world.columns.length
  const g1=world.chunks.get(1).geometry, g2=world.chunks.get(2).geometry
  const edge1=g1.attributes.position.array,edge2=g2.attributes.position.array
  assert.deepEqual(edge1.slice(-nx*6,-nx*3),edge2.slice(nx*3,nx*6))
  const initial=world.height(0,64)
  world.track(0,64,5)
  const pressed=world.deformedHeight(0,64)
  assert.ok(pressed<initial-.1)
  assert.ok(world.deformedHeight(6,64)>world.height(6,64))
  const k=world.columns.indexOf(0)
  const rut=world.chunks.get(1).geometry.attributes.rut.array[nx+k]
  assert.ok(rut>0)
  assert.equal(rut,world.chunks.get(0).geometry.attributes.rut.array[nx*65+k])
  update(2048)
  assert.equal(world.chunks.has(1),false)
  update(0)
  assert.equal(world.chunks.get(1).geometry.attributes.rut.array[nx+k],rut)
  assert.equal(world.deformedHeight(0,64),pressed)
  world.dispose()
  assert.equal(scene.children.length,0)
  assert.equal(scene.environment,null)
  assert.equal(scene.fog,null)
})
