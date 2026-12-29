// Fixed-step downhill / arena dynamics. Positions are metres, s increases downhill,
// time is in seconds, mass in kg. This module deliberately has no render clock.
import { defaults } from './config.js'

export const powers = [
  'Powder Magnet', 'Deep Freeze', 'Avalanche King', 'Rocket Roll', 'Super Adhesion',
  'Featherweight', 'Ice Armor', 'Snow Vacuum', 'Snow Storm', 'Mega Bounce',
  'Traction Control', 'Frost Trail', 'Snow Cannon', 'Mass Multiplier', 'Impact Shield',
  'Avalanche Wave', 'Emergency Brake', 'Thermal Barrier', 'Rival Swap', 'Second Chance'
]
export const effects = [
  'Pull in loose snow and clumps', 'Rebuild and harden your shell', 'Surf a slide safely', 'Accelerate downhill',
  'Stick more snow to each turn', 'Steer sharply', 'Smash through impacts', 'Gather snow from both sides',
  'Lay down fresh powder', 'Leap over the next obstacle', 'Grip the ice', 'Leave black ice for rivals',
  'Fire at the closest rival', 'Triple your snow harvest', 'Absorb one heavy impact', 'Start a powder wave',
  'Cut your speed immediately', 'Prevent thawing and wear', 'Trade places with the closest rival', 'Recover from a severe crash'
]
// Adhesion, rolling resistance (m/s²), quadratic drag, grip, radial wear per m, deposited snow density.
const terrain = {
  powder:  [1.48, .65, .00225, .96, 0, 170],
  packed:  [ .88, .17, .00120, 1.08, 0, 295],
  wet:     [1.28, .71, .00265, .92, 0, 460],
  ice:     [ .06, .04, .00036, .25, 0, 550],
  slush:   [ .55, 1.2, .00390, .69, .00055, 490],
  dirt:    [ .03, .77, .00220, .96, .00023, 420],
  gravel:  [   0, 1.1, .00270, .83, .00080, 450],
  asphalt: [   0, .21, .00088, 1.03, .00043, 500],
  shallow: [   0, 1.8, .00500, .62, .00180, 520],
  deep:    [   0, 2.3, .01800, .44, .00400, 530],
  lake:    [ .08, .02, .00022, .17, 0, 610]
}
const names = ['Rime','Flurry','Jet','Switch','Boulder','Drift','Slate','Aspen','Dash','Needle','Fjord','Gust']
const clamp = (x, a, b) => Math.max(a, Math.min(x, b))
const dist2 = (a,b) => (a.x-b.x)**2 + (a.s-b.s)**2
const volume = r => 4.1887902047863905*r*r*r
const mod = (n,d) => (n%d+d)%d
const protectedBy = b => b.active === 6 || b.active === 14
const canPass = obj => obj.type === 'bridge' || obj.type === 'tunnel'
const tall = new Set(['tree','pine','fir','spruce','lodge','lift','mine','cabin','ice','waterfall','tunnel'])
const isTree = type => ['tree','pine','fir','spruce'].includes(type)
const clampInput = v => clamp(v,-1,1)

export class Sim {
  constructor(world, options, query = () => [], emit = () => {}) {
    this.world = world
    this.o = { ...defaults, ...options }
    this.query = query
    this.emit = emit
    this.time = 0
    this.finished = false
    this.result = ''
    this.rank = 1
    this.seed = this.o.seed|0
    this.king = this.o.mode === 'king'
    this.golf = this.o.mode === 'golf'
    this.escape = this.o.mode === 'escape'
    this.arcade = this.o.physics !== 'sim'
    this.limit = 75
    this.charge = 0
    this.buried = 0
    this.balls = []
    this.trails = []
    this.shots = []
    this.avalanches = []
    this.drift = []
    this.tick = 0
    this.highestThreshold = 0
    this.top = world.height(0,0)
    this.stats = {
      diameter:0,mass:0,accumulated:0,maxSpeed:0,averageSpeed:0,distance:0,
      descent:0,longestJump:0,largest:'—',destruction:0,trees:0,collisions:0,
      defeated:0,rank:1,time:0,score:0,strokes:0,damagePoints:0
    }
    const n = this.golf ? 0 : clamp(this.o.opponents|0, this.king ? 1 : 0,12)
    for (let i=0; i<=n; i++) this.balls.push(this.makeBall(i,n))
    this.player = this.balls[0]
    this.nextSlide = (380 + this.rand()*300)/Math.max(.01,this.o.avalanche)
    if (this.escape) this.slide(this.player, 'escape')
    if (this.golf || this.king) {
      const s = this.king ? 0 : this.o.length, x = this.king ? 0 : world.center(s)
      this.target = {x,s,y:world.height(x,s),r:this.king ? 24 : 12}
    }
    this.measure()
  }

  rand() {
    this.seed = (Math.imul(this.seed,1664525)+1013904223)>>>0
    return this.seed / 4294967296
  }

  makeBall(i,n) {
    const o = this.o
    const start = Math.max(this.king ? 2.5 : .08,o.start)
    const r = Math.min(this.golf ? 6 : Infinity,o.max,start)/2
    // Wide balls stagger into additional rows on the starting grid.
    const gap = Math.max(2.5,2*r+1)
    const halfRow = Math.max(1,Math.floor(95/gap))
    const col = ((i+1)>>1)
    let x = i ? (i%2 ? -1:1) * (1+(col-1)%halfRow)*gap : 0
    let s = i ? -Math.floor((col-1)/halfRow)*gap-.4 : 0
    if (this.king) {
      const a = 2*Math.PI*i/(n+1)
      x = Math.sin(a)*35
      s = -Math.cos(a)*35
    }
    const density = 270
    return {
      index:i, name:i ? names[i-1] : 'You', style:mod(i-1,6),
      x,s,y:this.world.height(x,s)+r, r, vx:0,vs:0,vy:0,
      density,mass:volume(r)*density, surface:this.world.surface(x,s),
      speed:0,grounded:true, power:-1,active:-1,remaining:0,dirty:0,
      compression:0,integrity:1, spin:0,omega:0, lastImpact:0, cooldown:0,
      compact:0, aim:0, stopped:this.golf, finished:false, finishTime:0, points:0,
      checkpoint:0, stuck:0, evade:0, side:0, pivot:0, blocked:0, highWater:s, safe:0, ice:0, bury:0, deep:0,
      groundX:Infinity, gradeX:0, gradeS:0, airDist:0, lastTrail:-1, lastSquall:-1,
      near:[],cachedX:Infinity,cachedS:0,cacheR:0,
      ai:{ next:this.rand()*.1,keys:{},lane:0,pace:this.rand(),change:0 },
      upgrades:i ? defaults.upgrades : o.upgrades
    }
  }

  // Evaluate a fan of lines through the same terrain and object index as the player.
  // Each personality scores a different combination of growth, speed, risk and contact.
  driver(b) {
    const a = b.ai
    if (a.next > this.time) {
      a.keys.boost = a.keys.use = false
      return a.keys
    }
    const t = this.time
    const difficulty = clamp(this.o.difficulty,.3,2)
    a.next = t+(.105+this.rand()*.06)/difficulty
    const k = a.keys = {}
    const style = b.style, racer = style===2, collector = style===1 || style===4
    const aggressive = style===0, daring = style===5, shortcut = style===3
    k.use = b.power>=0 && b.active<0 && (b.power!==16 || b.speed>24)
    if (this.king) {
      // Rotate between lining up a charge and contesting the crown. Predict
      // an opponent's line rather than letting the entire pack park at centre.
      const angle=t*.75+b.index*2.4
      const approach=mod(t+4.6*b.index,6.8)<2.35
      let prey=null
      for (const c of this.balls) if (c!==b && dist2(c,this.target)<530) {
        if (!prey || c.points>prey.points) prey=c
      }
      const pressing = !approach && prey && (b.r>prey.r*.7 || aggressive)
      const dx = (pressing?prey.x+prey.vx*.27:Math.sin(angle)*15)-b.x
      const ds = (pressing?prey.s+prey.vs*.27:Math.cos(angle)*15)-b.s
      k.steer = clampInput((dx-b.vx*.27)/6)
      k.drive = clampInput((ds-b.vs*.27)/6)
      k.boost = pressing && dist2(prey,b)>45 && !b.cooldown
      return k
    }
    const look = clamp(8+b.vs*.70+b.r*.55,10,65)
    const future = b.s+look
    const middle = this.world.center(future)
    const span = 3.9+.34*look
    const objects = this.query(b.x,b.s+look*.48,look+16+b.r)
    if (t>a.change) {
      a.lane = (this.rand()-.5)*(daring ? 120 : racer ? 20 : 68)
      a.change = t+2+this.rand()*3
    }
    let best = -Infinity, turn = 0, obstructed = false
    for (let j=-2; j<=2; j++) {
      const x = b.x+b.vx*.32+j*span*.5
      const surf = this.world.surface(x,future)
      const drop = (b.y-b.r-this.world.height(x,future))/look
      const mat = terrain[surf] || terrain.packed
      const home = shortcut ? this.world.center(future+60) : middle+a.lane
      let score = -Math.abs(x-home)*.063 - Math.abs(j)*.15 + drop*(racer ? 4 : 2)
      score += collector ? mat[0]*2.4 : -mat[1]*1.65
      if (drop<-.1 || drop>1 || surf==='deep' || Math.abs(x-middle)>108) score -= daring ? 4 : 15
      let blocked = false
      for (const obj of objects) {
        if (obj.dead || obj.s<b.s || obj.s>future || canPass(obj)) continue
        const lateral = Math.abs(obj.x-b.x-(x-b.x)*(obj.s-b.s)/look)
        if (lateral>obj.r+b.r+1.5) continue
        if (obj.type==='power' || obj.type==='clump') score += b.power<0 ? 2.5 : .3
        else if (obj.threshold > b.r*2*(.8+b.speed/60)) {
          score -= daring ? 2.3 : 7
          blocked = true
        } else if (aggressive) score += .7
      }
      for (const other of this.balls) {
        if (other===b || other.finished || other.s<b.s-3 || other.s>future+b.r) continue
        if (Math.abs(other.x-x)>b.r+other.r+1.8) continue
        score += other.r>b.r*1.17 ? -5 : aggressive && b.r>other.r ? 3.5 : -1.3
      }
      if (score>best) {
        best=score
        turn = clampInput((x-b.x-b.vx*.29)/(span*.82))
        obstructed = blocked
      }
    }
    const urge = (racer ? .91 : collector ? .56 : .74) + a.pace*.13
    k.drive = Math.min(1,difficulty*urge)
    k.steer = b.stuck>.8 ? Math.sin(t*2.8) : turn
    k.compact = obstructed || (style===4 && b.speed>22)
    k.boost = !b.cooldown && (obstructed || b.stuck>1 || this.rand()<.023*difficulty*(racer||daring ? 2 : 1))
    return k
  }

  nearest(b) {
    let near = null
    for (const c of this.balls) {
      if (b===c || c.finished) continue
      if (!near || dist2(b,c)<dist2(b,near)) near=c
    }
    return near
  }

  takePower(b,id) {
    if (this.o.powers<=0) return
    if ((id===12 || id===18) && this.balls.length===1 || (id===18 && !this.arcade)) id=4
    b.power=id
    this.emit('collect',{ball:b,power:id})
  }

  use(b) {
    const id=b.power
    if (id<0) return
    const foe=this.nearest(b)
    if ((id===12 || id===18) && (!foe || dist2(b,foe)>160*160)) {
      if (!b.index) this.emit('notice',{ball:b,text:'No rival in range'})
      return
    }
    b.active=id
    b.power=-1
    const duration=[10,12,18,5,10,8,8,10,10,1,12,10,1,8,25,2,1,16,1,30]
    b.remaining=duration[id]*(1+.12*b.upgrades[7])
    switch (id) {
      case 1: b.integrity=1; break
      case 9: this.launch(b,10+Math.sqrt(b.r),4); break
      case 12: this.shots.push({x:b.x,s:b.s,y:b.y,r:clamp(b.r*.45,.4,3),target:foe,owner:b,life:3}); break
      case 15: this.slide(b,'wave'); break
      case 16: b.vx*=.08; b.vs*=.08; break
      case 18: {
        const {x,s}=foe
        foe.x=b.x; foe.s=b.s; b.x=x; b.s=s
        for (const c of [foe,b]) {
          c.y=this.world.height(c.x,c.s)+c.r
          c.vy=0; c.grounded=true; c.safe=.35
        }
        break
      }
    }
    this.emit('use',{ball:b,power:id})
  }

  launch(b,up,push,steer=0,drive=1) {
    const norm = Math.hypot(steer,drive)||1
    b.vx += push*steer/norm
    b.vs += push*drive/norm
    b.vy = b.vx*b.gradeX+b.vs*b.gradeS+up
    b.grounded=false
    b.airDist=0
    b.cooldown=this.king ? 1.7 : 3.5
    this.emit('jump',{ball:b,speed:up})
  }

  recover(b) {
    // Recovery uses a safe point already reached by the player. AI gets unstuck by steering.
    b.s=this.king ? -35 : b.checkpoint
    b.x=this.king ? 0 : this.world.center(b.s)
    if (this.golf) {
      b.x=b.teeX||0; b.s=b.teeS||0
      b.aim=Math.atan2(this.target.x-b.x,this.target.s-b.s)
    }
    b.y=this.world.height(b.x,b.s)+b.r
    b.vx=b.vs=b.vy=b.omega=b.speed=b.airDist=b.stuck=b.evade=b.deep=0
    b.integrity=Math.min(1,.7+.1*b.upgrades[8])
    b.safe=1.2+.6*b.upgrades[8]
    b.highWater=b.s; b.blocked=b.pivot=0
    b.grounded=true
    b.stopped=this.golf
    b.cooldown=0
    this.emit('recover',{ball:b})
  }

  // A finite powder layer is swept into a sphere. For the arcade rule the
  // available ribbon widens as clumps bind to the surface. Simulation instead
  // conserves the snow collected from a strip of measured width and depth.
  snow(b,dt,ds,mat) {
    const o=this.o, u=b.upgrades
    const warm=o.weather==='sunny', storm=b.active===8 || b.powder>0
    const cold=b.active===1 || b.active===17
    const compression=b.compact*(1+.17*u[1])
    const old=volume(b.r)
    let layer=mat[0]
    if (storm) layer=Math.max(layer,1.55)
    if (b.active===0) layer+=.85
    if (b.active===7) {
      const spread=5+b.r
      const side1=terrain[this.world.surface(b.x-spread,b.s)]||terrain.packed
      const side2=terrain[this.world.surface(b.x+spread,b.s)]||terrain.packed
      layer+=.78*(side1[0]+side2[0])
    }
    if (this.king) layer=Math.max(layer,.8)
    const depth=o.depth*(o.mount===3 ? 1.32 : 1)*({heavy:1.28,light:1.11,blizzard:1.20}[o.weather]||1)
    const adhesion=o.growth*(1+.075*u[0])*(b.active===4?2:b.active===13?3:1)
    const gather=ds*adhesion*layer*depth*(1-.18*b.compact)*(.67+.33*b.integrity)
    let added
    if (this.arcade) {
      const radius=b.r+gather*(.00171+.0017*Math.sqrt(2*b.r))
      added=volume(radius)-old
    } else {
      // Finite strip, with an efficiency factor for snow pushed to either side.
      added=gather*(2*b.r)*Math.min(.22,.42*b.r)*.43
    }
    const limit=this.golf?Math.min(3,o.max/2):o.max/2
    added=Math.max(0,Math.min(added,volume(limit)-old))
    const rho=mat[5]+(warm && !storm?37:0)
    const newMass=added*rho
    if (!b.index) this.stats.accumulated+=newMass
    // As snow is compressed, the same mass occupies less space.
    b.density=(b.mass+newMass)/(old+added)
    const target=clamp(255+Math.sqrt(2*b.r)*13+compression*170+(cold?60:0),220,595)
    b.density+=Math.max(0,target-b.density)*dt*(.035+compression*.3)
    const heat=cold ? 0 : (1-.18*u[6])*(warm?1.15:.85)
    const wear=mat[4]*heat*(1+Math.sqrt(b.r)*.32)
    const shedding=Math.max(0,b.speed-48)*.000022*(1-.65*b.compact)
    b.r=clamp(Math.cbrt((b.mass+newMass)/(b.density*4.1887902047863905))-ds*(wear+shedding),.04,limit)
    b.mass=volume(b.r)*b.density
    if (b.surface==='gravel') b.integrity=Math.max(.18,b.integrity-ds*.004*heat)
    if (b.surface==='dirt' || b.surface==='gravel' || b.surface==='slush') b.dirty=Math.min(1,b.dirty+.028*ds)
    else b.dirty*=Math.exp(-.005*gather)
    // Mixing a stationary powder layer costs momentum, even when rolling downhill.
    const loss=Math.min(.03,newMass/b.mass*(this.arcade?.025:.15))
    b.vx*=1-loss; b.vs*=1-loss
    b.omega*=1-loss*1.6667
  }

  gradient(b) {
    const h=this.world
    const w=clamp(.25+b.r*.62,.27,14)
    const spacing=.45+w*.19
    if ((b.x-b.groundX)**2+(b.s-b.groundS)**2 < spacing*spacing) return
    b.groundX=b.x; b.groundS=b.s
    b.gradeX=clamp((h.height(b.x+w,b.s)-h.height(b.x-w,b.s))/(2*w),-1.6,1.6)
    b.gradeS=clamp((h.height(b.x,b.s+w)-h.height(b.x,b.s-w))/(2*w),-1.6,1.6)
    b.surface=h.surface(b.x,b.s)
  }

  // Ground acceleration from gravity projected into the tangent plane.
  // A solid sphere's rotational inertia gives a factor 1 / (1 + 2/5).
  roll(b,k,steer,drive,dt,mat) {
    const o=this.o, u=b.upgrades, arcade=this.arcade
    const v=Math.hypot(b.vx,b.vs), g=o.gravity
    const invNorm=1/(1+b.gradeX*b.gradeX+b.gradeS*b.gradeS)
    const incline=(5/7)*g*invNorm
    let grip=b.ice>0?.16:mat[3]
    if (grip<.4) grip=b.active===10?1.04:grip+.082*u[5]
    if (b.surface==='slush') steer+=.22*Math.sin(2.2*b.s)
    const agility=(1+.09*u[3])*(b.active===5?1.9:1)/(1+Math.sqrt(b.r)*.14)
    const boost=b.active===3?11:0
    const assist=arcade ? .72 : 0
    const slide=mat[1]*o.resistance*g/9.81
    const drag=(mat[2]*o.resistance+.00042+Math.min(.005,.17*Math.PI*b.r*b.r/b.mass))*v
    const resistance=Math.min(1/dt,slide/Math.max(v,1)+drag)
    let ax=-b.gradeX*incline, as=-b.gradeS*incline
    if (this.king) {
      const denom=Math.max(1,Math.hypot(steer,drive))
      const force=(21+boost)*agility*Math.max(.5,grip)
      ax+=steer*force/denom-b.vx*.67
      as+=drive*force/denom-b.vs*.67
    } else if (this.golf) {
      // Golf friction is high enough for a shot to come to rest on a grade.
      const friction=Math.min(1/dt,4.25/Math.max(.1,v)+.014)
      ax+=steer*4.1-b.vx*friction
      as+=drive*2.8-b.vs*friction
    } else {
      const tracking=(arcade?2.25:1.62)*grip*agility
      const steering=steer*(Math.min(26,5.6+v*.62))*(1+.055*u[3])
      ax+=clamp((steering-b.vx)*tracking,-28*agility,28*agility)
      if (b.evade>0) ax+=b.side*19
      as+=assist+Math.max(0,drive)*(arcade?4.15:1.38)*(1+.07*u[4])+boost
      as-=Math.abs(steer)*Math.min(1,v*.05)*.88
      if (b.stuck>1 && (b.index || o.assist)) as+=5.4
    }
    if (b.surface==='deep') {
      // Current pulls towards the nearest bank, preventing indefinite submersion.
      const bank=this.world.river?.(b.s)??this.world.center(b.s)-70
      ax+=Math.sign(b.x-bank || 1)*8
      b.deep+=dt
      if (b.deep>1.1 && !b.index && o.assist && !this.golf) {
        this.recover(b)
        return
      }
    } else b.deep=0
    if (!this.king && k.down) {
      const brake=Math.max(0,1-dt*(1.1+Math.max(.34,grip)*14/Math.max(v,1))*(1+.1*u[4]))
      b.vx*=brake; b.vs*=brake
      if (v<.65) b.vs=b.vx=ax=as=0
    }
    b.vx+=(ax-b.vx*resistance)*dt
    b.vs+=(as-b.vs*resistance)*dt
    if (!this.king && !this.golf) {
      if (b.pivot>0) {
        b.vs+=(-5.8-b.vs)*12*dt
        b.vx+=(b.side*11-b.vx)*7.5*dt
      } else b.vs=Math.max(0,b.vs)
    }
    const omega=v/b.r
    b.omega+=(omega-b.omega)*Math.min(1,dt*grip*28)
    b.vy=b.vx*b.gradeX+b.vs*b.gradeS
  }

  move(b,k,dt) {
    const o=this.o, u=b.upgrades
    b.cooldown=Math.max(0,b.cooldown-dt)
    b.compression=Math.max(0,b.compression-dt*3.5)
    b.lastImpact=Math.max(0,b.lastImpact-dt*2)
    b.compact+=((k.compact ? 1:0)-b.compact)*dt*6
    b.evade-=dt; b.safe-=dt; b.blocked-=dt; b.pivot-=dt; b.ice-=dt; b.powder=(b.powder||0)-dt
    b.integrity=Math.min(1,b.integrity+dt*(.021+.039*b.compact+.008*u[2]))
    if (b.active>=0 && (b.remaining=Math.max(0,b.remaining-dt))===0) b.active=-1
    if (k.recover && !b.index) this.recover(b)
    if (k.use) this.use(b)
    const steer=k.steer??(Number(!!k.right)-Number(!!k.left))
    const drive=k.drive??(Number(!!k.up)-Number(!!k.down))
    this.gradient(b)
    const mat=terrain[b.surface]||terrain.packed
    if (this.golf && b.stopped) {
      b.aim+=steer*dt*1.42
      this.charge=.5-.5*Math.cos(this.time*2.52)
      if (!k.boost) return
      b.stopped=false
      this.stats.strokes++
      b.teeX=b.x; b.teeS=b.s; b.launchedAt=this.time
      const push=6+this.charge*54
      this.launch(b,2.5+this.charge*4.4,push,Math.sin(b.aim),Math.cos(b.aim))
    } else if (k.boost && !this.golf && b.grounded && b.cooldown===0) {
      const up=this.arcade ? 3.35+Math.sqrt(b.r)*.35 : 1.75
      const power=this.arcade ? (this.king ? 9 : 6.2) : 0
      this.launch(b,up,power,steer*.66,this.king && steer!==0?drive:drive||1)
    }
    const wasGround=b.grounded
    if (b.grounded) this.roll(b,k,steer,drive,dt,mat)
    else {
      b.vy-=o.gravity*dt
      b.vx+=steer*(this.arcade?4.2:.32)*dt
      b.omega*=1-.012*dt
    }

    // A gust is an acceleration on the exposed area, damped by mass.
    const wind=o.wind*(o.weather==='blizzard'?4.4:o.weather==='heavy'?1.75:.48)
    if (!this.king) b.vx+=wind*Math.sin(this.time*.71+o.seed)*dt/(1+.2*b.r)
    if (!this.king && !this.golf && !b.index && o.assist && !steer && b.evade<=0 && b.s<230) {
      // Guide a hands-off start into the first open chute while the ball is tiny.
      const follow=this.world.center(b.s+.55*b.vs)-b.x
      b.vx+=dt*clamp(follow*1.7,-6,6)*Math.min(1,(230-b.s)/80)
    }
    const margin=this.king ? 78 : 105
    const offset=this.king ? Math.hypot(b.x,b.s) : b.x-this.world.center(b.s)
    if (Math.abs(offset)>margin) {
      const correction=(Math.abs(offset)-margin)*dt*5.5
      b.vx-=correction*(this.king ? b.x/offset : Math.sign(offset))
      if (this.king) b.vs-=correction*b.s/offset
    }
    const vmax=this.king?36:90
    const cap=Math.min(1,vmax/Math.max(.01,Math.hypot(b.vx,b.vs)))
    b.vx*=cap; b.vs*=cap
    b.speed=Math.hypot(b.vx,b.vs,b.vy)
    const ds=b.speed*dt, horizontal=Math.hypot(b.vx,b.vs)*dt
    b.x+=b.vx*dt; b.s+=b.vs*dt; b.y+=b.vy*dt
    b.spin+=b.omega*dt
    const ground=this.world.height(b.x,b.s)
    const floor=ground+b.r*Math.sqrt(1+Math.min(.36,b.gradeX**2+b.gradeS**2))
    if (!b.grounded) b.airDist+=horizontal
    if (b.y<=floor || (b.grounded && b.y-floor<.08+.018*b.r)) {
      if (!wasGround) {
        const impact=Math.max(0,b.vx*b.gradeX+b.vs*b.gradeS-b.vy)
        b.compression=Math.min(1,impact/14)
        if (!b.index) this.stats.longestJump=Math.max(b.airDist,this.stats.longestJump)
        if (impact>1.7) this.emit('land',{ball:b,speed:impact})
        if (impact>12) this.hurt(b,Math.min(.6,(impact-12)*.016))
        b.airDist=0
      }
      b.grounded=true
      const r=b.r
      this.snow(b,dt,ds,mat)
      b.y=floor+b.r-r
      // Ledges and takeoff lips. Require separation on the scale of a wheelbase
      // rather than launching on every high-frequency undulation in the field.
      if (wasGround && b.vs>10 && b.gradeS>-.3 && b.r<10) {
        const ahead=.115
        const lip=ground+b.vy*ahead-this.world.height(b.x+b.vx*ahead,b.s+b.vs*ahead)
        if (lip>.31+.07*b.r) {
          b.grounded=false
          this.emit('jump',{ball:b,speed:b.speed})
        }
      }
    } else b.grounded=false
    if (this.golf && b.grounded && (b.speed<.7 || k.down && b.speed<2 || this.time-b.launchedAt>18)) {
      b.vx=b.vs=b.vy=b.speed=b.omega=0
      b.stopped=true
      b.aim=Math.atan2(this.target.x-b.x,this.target.s-b.s)
    }
    if (!b.index) this.stats.distance+=ds
    this.objects(b)
    if (!this.king && !this.golf) {
      if (b.s>b.highWater+.8 || k.down || b.pivot>0) {
        b.highWater=b.s
        b.stuck=0
      } else b.stuck+=dt
      // Wedged between two solids: roll briefly back up the bank, then steer
      // around them. This manoeuvre costs real time and preserves collisions.
      if ((b.index || o.assist) && b.stuck>1.06 && b.blocked>0 && b.grounded) {
        b.side=Math.sign(this.world.center(b.s+8)-b.x)||1
        b.pivot=.62
        b.evade=1.15
        b.stuck=0
      }
      if (!b.index && (Math.abs(offset)>138 || (o.assist && b.stuck>4))) this.recover(b)
    }
    if (!this.king && !this.golf && b.s>=b.checkpoint+200 && b.grounded) {
      b.checkpoint=Math.floor(b.s/200)*200
      if (!b.index) this.emit('checkpoint',{ball:b})
    }
  }

  hurt(b,damage) {
    if (b.safe>0 || b.active===6) return
    if (b.active===14) {
      b.active=-1
      b.remaining=0
      b.safe=.8
      return
    }
    const loss=damage*.82*(1-.5*b.compact)*(1-.105*b.upgrades[2])*(b.active===1?.12:1)
    b.integrity-=loss
    if (b.integrity<=0 && b.active===19) {
      b.active=-1; b.remaining=0; b.integrity=1; b.safe=3
      this.emit('recover',{ball:b})
      return
    }
    if (b.integrity<=0) {
      b.r=Math.max(.04,b.r*.78)
      b.integrity=.72
      b.vx*=.55; b.vs*=.48
      b.safe=1.6
      this.emit('crash',{ball:b})
    } else b.r=Math.max(.04,b.r*(1-loss*.07))
    b.mass=volume(b.r)*b.density
  }

  destroy(obj,b,slide=null) {
    obj.dead=true
    const speed=slide ? slide.vs : b.speed
    const norm=slide ? 1 : Math.hypot(b.vx,b.vs)||1
    if (!slide) {
      const relative=Math.min(1,obj.threshold/(2*b.r))
      const slow=1-Math.min(.18,.058*relative**2)*(b.active===6?.1:1)
      b.vs*=slow
      b.vx*=slow
      b.compression=Math.max(b.compression,relative*.42)
      b.dirty=Math.min(1,b.dirty+.05*relative)
      if (!b.index) {
        this.stats.destruction++
        this.stats.damagePoints+=Math.round(15+obj.threshold*13+speed*.4)
        if (isTree(obj.type)) this.stats.trees++
        if (obj.threshold>this.highestThreshold) {
          this.highestThreshold=obj.threshold
          this.stats.largest=obj.type
        }
      }
    }
    this.emit('break',{ball:b,obj,speed,dirX:slide?0:b.vx/norm,dirS:slide?1:b.vs/norm,slide:!!slide})
  }

  objects(b) {
    const magnet=b.active===0?11:b.active===7?7:0
    const broad=b.r+Math.max(magnet+1,10)
    if (Math.hypot(b.x-b.cachedX,b.s-b.cachedS)+broad>b.cacheR) {
      b.cachedX=b.x; b.cachedS=b.s; b.cacheR=broad+4
      b.near=this.query(b.x,b.s,b.cacheR)
    }
    for (const obj of b.near) {
      if (obj.dead) continue
      const pile=obj.type==='clump', pickup=obj.type==='power'
      const dx=obj.x-b.x, ds=obj.s-b.s
      const contact=b.r+obj.r+(pile?magnet:pickup?.48:0)
      if (Math.abs(ds)>contact || Math.abs(dx)>contact || dx*dx+ds*ds>=contact*contact) continue
      const top=tall.has(obj.type) ? obj.r*(isTree(obj.type)?12:obj.type==='lift'?17:2.8) : obj.r*1.8
      if (b.y-b.r>obj.y+Math.max(top,pickup?2.5:0)) continue
      if (pickup) {
        if (b.power<0 && this.o.powers>0) {
          obj.dead=true
          this.takePower(b,obj.power)
        }
        continue
      }
      if (pile) {
        if (b.r*2>=obj.threshold || magnet) {
          const old=b.mass
          b.r=Math.min(this.golf?3:Infinity,this.o.max/2,Math.cbrt(b.r**3+Math.min(b.r**3*.45,obj.r**3)*this.o.growth))
          b.mass=volume(b.r)*b.density
          if (!b.index) this.stats.accumulated+=Math.max(0,b.mass-old)
          obj.dead=true
          this.emit('collect',{ball:b,obj,power:-1})
        }
        continue
      }
      const d=Math.sqrt(dx*dx+ds*ds)||.001
      const nx=dx/d, ns=ds/d
      const impact=Math.max(0,nx*b.vx+ns*b.vs)
      // Material threshold is a diameter at a reference impact speed. Compare
      // effective impact energy with fracture energy (both scale as r³).
      const energy=2*b.r*Math.cbrt((b.density/280)*(.36+.64*(impact/24)**2))
      const strength=energy*this.o.destruction*(1+.34*b.compact)*(b.active===6?2:1)
      if (strength>=obj.threshold) {
        this.destroy(obj,b)
        continue
      }
      if (canPass(obj) || b.safe>0 || protectedBy(b)) {
        if (!canPass(obj) && b.active===14 && b.safe<=0) this.hurt(b,1)
        continue
      }
      // Project out of the obstacle and keep tangential momentum. A glancing
      // collision is cheaper than a head-on stop. Side impulse frees dead centres.
      const overlap=contact-d+.006
      b.x-=nx*overlap
      b.s-=ns*overlap
      if (impact<=0) continue
      b.vx-=nx*impact*1.06; b.vs-=ns*impact*1.06
      b.blocked=.65
      if (!this.king && !this.golf && ns>.6 && b.pivot<=0) {
        b.side=dx>0?-1:1
        b.evade=.44
        b.vx+=b.side*Math.min(4,impact*.2+1)
      }
      if (b.lastImpact<=0 && impact>1) {
        b.lastImpact=1
        b.compression=clamp(.25+impact*.04,.25,1)
        this.hurt(b,Math.min(.8,.035+impact*.014))
        if (!b.index) this.stats.collisions++
        this.emit('hit',{ball:b,obj,speed:impact,dirX:nx,dirS:ns})
      }
    }
  }

  rivals(a,b) {
    if (a.finished || b.finished || a.safe>0 || b.safe>0) return
    const dx=b.x-a.x, ds=b.s-a.s, dy=a.y-b.y
    const sum=a.r+b.r
    if (Math.abs(dx)>sum || Math.abs(ds)>sum || dx*dx+ds*ds+dy*dy>sum*sum) return
    const d=Math.hypot(dx,ds)
    const nx=d?dx/d:1, ns=d?ds/d:0
    const share=a.mass/(a.mass+b.mass)
    const overlap=Math.max(0,Math.sqrt(Math.max(0,sum*sum-dy*dy))-d)
    a.x-=nx*overlap*(1-share); a.s-=ns*overlap*(1-share)
    b.x+=nx*overlap*share; b.s+=ns*overlap*share
    const relative=(a.vx-b.vx)*nx+(a.vs-b.vs)*ns
    if (relative<=0) return
    const initiator=a.vx*nx+a.vs*ns>-(b.vx*nx+b.vs*ns)?a:b
    const impulse=relative*(this.king?1.94:1.32)
    if (!protectedBy(a)) {
      a.vx-=nx*impulse*(1-share); a.vs-=ns*impulse*(1-share)
    }
    if (!protectedBy(b)) {
      b.vx+=nx*impulse*share; b.vs+=ns*impulse*share
    }
    if (relative<2 || (a.lastImpact>0 && b.lastImpact>0)) return
    a.compression=b.compression=Math.min(1,relative*.07)
    a.lastImpact=b.lastImpact=.8
    if (!a.index) this.stats.collisions++
    this.hurt(a,Math.min(.55,relative*.014)*(1-share))
    this.hurt(b,Math.min(.55,relative*.014)*share)
    if (this.king) {
      const victim=initiator===a?b:a
      if (dist2(victim,this.target)<this.target.r**2) victim.pushed={by:initiator,until:this.time+2}
    }
    this.emit('hit',{ball:a,other:b,speed:relative,dirX:nx,dirS:ns})
  }

  slide(b,kind) {
    const s=b.s-(kind==='escape'?83:kind==='wave'?3:37)
    const x=b.x
    const front={x,s,y:this.world.height(x,s),r:kind==='escape'?28:12,kind,
      vs:kind==='escape'?7:Math.max(17,b.vs+4),owner:b,age:0,next:0}
    this.avalanches.push(front)
    if (kind!=='escape') this.emit('avalanche',{ball:b,slide:front})
  }

  snowFlow(dt) {
    const p=this.player
    if (!this.king && !this.golf && !this.escape && this.o.avalanche>0 && p.s>this.nextSlide) {
      const steep=-p.gradeS>.19
      if ((steep || p.r>=7) && this.avalanches.length<3) {
        this.slide(p,'natural')
        this.nextSlide=p.s+(640+this.rand()*570)/this.o.avalanche
      } else this.nextSlide=p.s+78
    }
    let engulfed=false
    for (let i=this.avalanches.length-1;i>=0;i--) {
      const a=this.avalanches[i], escape=a.kind==='escape'
      a.age+=dt
      if (!escape && (a.age>15 || a.s>p.s+550)) {
        this.avalanches.splice(i,1)
        continue
      }
      const center=this.world.center(a.s)
      a.x+=(center-a.x)*dt*.25
      const grade=(a.y-this.world.height(a.x,a.s+8))/8
      const cap=escape?(this.arcade?34:22)*Math.sqrt(this.o.difficulty):this.arcade?49:33
      a.vs=clamp(a.vs+((escape?.58:.93)+grade*(escape?3:4))*dt,8,cap)
      a.s+=a.vs*dt
      a.y=this.world.height(a.x,a.s)
      a.r=Math.min(escape?72:37,a.r+dt*(escape?2.4:2.2))
      if (a.age>a.next) {
        a.next=a.age+.22
        for (const obj of this.query(a.x,a.s,a.r)) {
          if (obj.dead || obj.type==='clump' || obj.type==='power') continue
          if (obj.s<a.s+4 && obj.s>a.s-10 && obj.threshold*2.7<a.r*this.o.destruction && dist2(obj,a)<a.r*a.r*.62) this.destroy(obj,a.owner,a)
        }
        if (!escape) {
          this.drift.push({x:a.x,s:a.s,r:a.r*.72,life:24})
          if (this.drift.length>140) this.drift.shift()
        }
      }
      for (const b of this.balls) {
        if (b.finished || Math.abs(b.x-a.x)>a.r+b.r) continue
        const delta=b.s-a.s
        if (!escape && Math.abs(delta)>a.r*.63+b.r || escape && delta>11+b.r) continue
        const riding=b.active===2 || (a.kind==='wave' && b===a.owner)
        if (riding || delta>1) {
          b.vs+=dt*Math.max(1,(a.vs+7-b.vs)*(riding?1.3:.32))
          b.powder=.9
        } else {
          b.vs*=1-.43*dt
          b.bury=.4
          if (escape && !b.index) engulfed=true
        }
      }
    }
    this.buried=clamp(this.buried+(engulfed?dt:-2*dt),0,3)
    if (this.buried>=3) this.end('Buried in the slide')
  }

  powerFields(dt) {
    for (let i=this.shots.length-1;i>=0;i--) {
      const shot=this.shots[i], t=shot.target
      const d=Math.sqrt(dist2(shot,t))
      const u=Math.min(1,dt*83/Math.max(.01,d))
      shot.x+=(t.x-shot.x)*u
      shot.s+=(t.s-shot.s)*u
      shot.y+=(t.y-shot.y)*Math.min(1,dt*12)
      if (d<=shot.r+t.r && !protectedBy(t)) {
        t.vs*=.35
        t.vx+=Math.sign(t.x-shot.owner.x||1)*5
        t.compression=1
        this.hurt(t,.24)
        this.emit('hit',{ball:t,other:shot.owner,speed:16})
      }
      if (d<=shot.r+t.r || (shot.life-=dt)<=0) this.shots.splice(i,1)
    }
    for (const b of this.balls) {
      b.bury=Math.max(0,b.bury-dt)
      if (b.active===11 && b.lastTrail<this.time) {
        this.trails.push({x:b.x,s:b.s,y:b.y-b.r,r:Math.max(2,b.r),owner:b,life:9})
        b.lastTrail=this.time+.14
      }
      if (b.active===8 && b.lastSquall<this.time) {
        this.drift.push({x:b.x,s:b.s,r:14+b.r,life:10})
        b.lastSquall=this.time+.24
      }
    }
    for (const list of [this.trails,this.drift]) {
      for (let i=list.length-1;i>=0;i--) {
        const patch=list[i]
        if ((patch.life-=dt)<=0) {
          list.splice(i,1)
          continue
        }
        if (this.tick%6) continue
        for (const b of this.balls) {
          if (patch.owner===b || dist2(patch,b)>(b.r+patch.r)**2) continue
          if (patch.owner) b.ice=1.2
          else b.powder=.43
        }
      }
    }
  }

  arena(dt) {
    for (const b of this.balls) {
      const inside=dist2(b,this.target)<this.target.r**2
      if (inside) b.points+=dt
      else if (b.pushed) {
        if (b.pushed.until>=this.time) b.pushed.by.points+=5
        b.pushed=null
      }
    }
    if (this.time>=this.limit) this.end()
  }

  measure() {
    const p=this.player, s=this.stats, mode=this.o.mode
    let rank=1
    for (const b of this.balls) {
      if (b===p) continue
      if (this.king ? b.points>p.points : b.finished && !p.finished ||
        (b.finished && p.finished ? b.finishTime<p.finishTime : b.s>p.s)) rank++
    }
    this.rank=s.rank=rank
    s.time=this.time
    s.diameter=2*p.r
    s.mass=p.mass
    s.maxSpeed=Math.max(s.maxSpeed,p.speed)
    s.averageSpeed=this.time>0?s.distance/this.time:0
    s.descent=Math.max(0,this.top-this.world.height(p.x,p.s))
    s.defeated=(this.finished && (this.king || p.s>=this.o.length))?this.balls.length-rank:0
    const base=.55*s.distance+16*s.maxSpeed+85*s.diameter+s.damagePoints+3*s.longestJump
    const bonus=mode==='race' || this.escape ? (this.finished && p.s>=this.o.length ?
      600*s.defeated+1000+Math.max(0,3*this.o.length-52*s.time):0):0
    switch (mode) {
      case 'golf': s.score=this.finished?Math.round(100000/Math.max(1,s.strokes)):0; break
      case 'king': s.score=Math.round(100*p.points); break
      case 'mass': s.score=Math.round(1000*s.diameter); break
      case 'speed': s.score=Math.round(360*s.maxSpeed); break
      case 'derby': s.score=s.damagePoints; break
      default: s.score=Math.round(base+bonus)
    }
  }

  end(reason='') {
    if (this.finished) return
    this.finished=true
    this.player.finished=true
    this.player.finishTime=this.time
    this.measure()
    const s=this.stats
    const labels={
      race:'Finish · '+this.rank+' / '+this.balls.length,
      mass:s.diameter.toFixed(2)+' m across',
      speed:(s.maxSpeed*3.6).toFixed(1)+' km/h peak',
      derby:s.destruction+' obstacles smashed',
      king:this.rank===1?'King of the mountain':'Arena · '+this.rank+' / '+this.balls.length,
      golf:'Target reached in '+s.strokes+(s.strokes===1?' shot':' shots'),
      escape:'Avalanche outrun',
      endless:'Descent complete',sandbox:'Sandbox complete'
    }
    this.result=reason || labels[this.o.mode] || 'Run complete'
    this.emit('finish',{ball:this.player,text:this.result})
  }

  step(dt,keys={}) {
    if (this.finished) return
    this.tick++
    if (this.escape && this.tick===1) this.emit('avalanche',{ball:this.player,slide:this.avalanches[0]})
    this.time+=dt
    for (const b of this.balls) {
      if (!b.finished) this.move(b,b.index?this.driver(b):keys,dt)
    }
    for (let i=0;i<this.balls.length;i++)
      for (let j=i+1;j<this.balls.length;j++) this.rivals(this.balls[i],this.balls[j])
    this.powerFields(dt)
    this.snowFlow(dt)
    if (this.finished) return
    if (this.king) this.arena(dt)
    else if (this.golf) {
      if (dist2(this.player,this.target)<(this.target.r+this.player.r)**2 && this.player.grounded) this.end()
    } else if (!['endless','sandbox'].includes(this.o.mode)) {
      for (const b of this.balls) {
        if (!b.finished && b.s>=this.o.length) {
          b.finished=true
          b.finishTime=this.time
        }
      }
      if (this.player.finished) this.end()
    }
    if (!this.finished) this.measure()
  }
}
