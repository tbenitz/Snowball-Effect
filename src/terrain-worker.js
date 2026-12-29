// Only the strip being upgraded is sent back. Transfer mesh ownership rather
// than copying its large typed arrays between the render and terrain threads.
import { World } from './world.js'
let world
self.onmessage=event=>{
  const {options,columns,i,step}=event.data
  if(options) {
    world=new World(options)
    world.columns=columns
    return
  }
  const g=world.patch(i,step)
  const data={i,step,indices:g.index.array}
  for(const [name,attribute] of Object.entries(g.attributes)) data[name]=attribute.array
  self.postMessage(data,Object.values(data).filter(ArrayBuffer.isView).map(a=>a.buffer))
}
