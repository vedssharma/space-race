import idleUrl from './assets/idle.wav'
import engineUrl from './assets/engine.wav'

import {clamp,mix} from './mix.js'
import {MusicEngine} from './music.js'
const lastTargets=new WeakMap()
const smooth=(param,value,t,time=.045)=>{
  if(param&&Number.isFinite(value)&&Number.isFinite(t)&&Number.isFinite(time)){
    const prev=lastTargets.get(param)
    if(prev!==undefined&&Math.abs(value-prev)<1e-4)return
    lastTargets.set(param,value)
    param.setTargetAtTime(value,t,time)
  }
}

export class AudioBus{
  constructor(){
    this.enabled=true
    this.musicEnabled=true
    this.sfxVolume=1
    this.musicVolume=1
    this.music=new MusicEngine()
    this.banks=[]
    this.layers={}
    this._layerList=[]
    this._levels={road:0,skid:0,grit:0,grind:0,jet:0}
    this.fx={}
    this.ctx=null
    this.meter=null
    this._meterBuf=null
  }
  resume(){return this.start()}
  start(){
    const AudioCtx=typeof window!=='undefined'&&(window.AudioContext||window.webkitAudioContext)
    if(!AudioCtx)return
    if(this.ctx){
      if(this.ctx.state!=='running'){
        this.ctx.resume?.().then(()=>this.music.setEnabled(this.enabled&&this.musicEnabled)).catch(()=>{})
      }
      this.music.setEnabled(this.enabled&&this.musicEnabled)
      return
    }
    const c=this.ctx=new AudioCtx()
    c.onstatechange=()=>{
      if(c.state==='running'&&this.enabled&&this.musicEnabled)this.music.setEnabled(true)
    }
    if(c.state!=='running'){
      c.resume?.().then(()=>this.music.setEnabled(this.enabled&&this.musicEnabled)).catch(()=>{})
    }
    this.level=c.createGain();this.level.gain.value=0
    const limiter=c.createDynamicsCompressor()
    limiter.threshold.value=-13;limiter.knee.value=12;limiter.ratio.value=5;limiter.attack.value=.004
    const ceiling=c.createWaveShaper()
    ceiling.curve=Float32Array.from({length:2049},(_,i)=>.91*Math.tanh((i/1024-1)*1.09))
    this.meter=c.createAnalyser?c.createAnalyser():null
    if(this.meter){
      this.meter.fftSize=256
      this.level.connect(limiter).connect(ceiling).connect(this.meter).connect(c.destination)
    }else{
      this.level.connect(limiter).connect(ceiling).connect(c.destination)
    }
    const musicLimiter=c.createDynamicsCompressor()
    musicLimiter.threshold.value=-10;musicLimiter.knee.value=10;musicLimiter.ratio.value=3;musicLimiter.attack.value=.006
    musicLimiter.connect(ceiling)
    this.music.attach(c,musicLimiter)
    this.music.setVolume(this.musicVolume)
    this.music.setEnabled(this.enabled&&this.musicEnabled)
    this.motor=c.createBiquadFilter()
    this.motor.type='lowpass';this.motor.Q.value=.25;this.motor.connect(this.level)
    const make=(length,sample)=>{
      const b=c.createBuffer(1,Math.floor(c.sampleRate*length),c.sampleRate),data=b.getChannelData(0)
      for(let i=0;i<data.length;i++)data[i]=sample(i/c.sampleRate,i,data.length)
      return b
    }
    const loop=(buffer,out)=>{
      const source=c.createBufferSource(),amp=c.createGain()
      amp.gain.value=0;source.buffer=buffer;source.loop=true
      source.connect(amp).connect(out);source.start()
      return {source,amp}
    }
    this.banks=[]
    if(typeof fetch==='function'){
      for(const [url,name] of [[idleUrl,'low'],[engineUrl,'high']]){
        fetch(url)
          .then(res=>{if(!res.ok)throw new Error('HTTP '+res.status);return res.arrayBuffer()})
          .then(bytes=>c.decodeAudioData(bytes))
          .then(buffer=>this.banks.push({...loop(buffer,this.motor),name}))
          .catch(err=>console.warn('Engine sample unavailable',name,err))
      }
    }
    // Uneven exhaust pulses in one bank of a cross-plane V8. The short
    // decaying pressure waves add a lower register under the two recordings.
    const growl=make(2,(t,i,n)=>{
      const phase=(i/n*43)%1
      let v=0
      for(const p of [0,.25,.375,.625]){
        const s=((phase-p+1)%1)*.04651
        v+=Math.exp(-s*215)*(Math.sin(660*s)+.51*Math.sin(1360*s)+.22*Math.sin(2910*s))
      }
      return Math.tanh(v*1.65)
    })
    this.banks.push({...loop(growl,this.motor),name:'intake'})
    const random=()=>Math.random()*2-1
    const noise=make(1,random)
    this.layers={}
    this._layerList=[]
    for(const [name,hz,q] of [['road',106,.64],['skid',760,.65],['grit',2230,1.3],['grind',380,2.5],['jet',520,.45]]){
      const filter=c.createBiquadFilter();filter.type='bandpass';filter.frequency.value=hz
      filter.Q.value=q;filter.connect(this.level)
      const layer=loop(noise,filter)
      this.layers[name]=layer
      this._layerList.push([name,layer])
    }
    // Short cabin transients. Each has an initial impulse, a panel resonance
    // and a different decay. Create these once so a pile-up doesn't allocate PCM.
    let low=0
    this.fx={}
    for(const [name,hz,decay,crunch] of [['car',73,7,.72],['rail',138,8,.52],['rock',56,6,.88],['land',49,10,.23],['gear',93,33,.19],['jetIgnite',82,5,.58]]){
      this.fx[name]=make(.82,t=>{
        low=.83*low+.17*random()
        const thump=Math.sin(6.283*hz*t*(1.35-.45*Math.min(1,t*5)))
        const clang=Math.sin(6.283*(hz*3.8)*t)+.48*Math.sin(6.283*(hz*8.2)*t)
        const crush=(low*2.25+random()*.37)*(.65+.35*Math.sin(t*154))
        return Math.tanh((.91*thump+.13*clang+crush*crunch*2.8)*Math.exp(-decay*t)*1.8)
      })
    }
  }
  setMusic(state){
    this.music.setState(state)
  }
  setMusicEnabled(flag){
    this.musicEnabled=Boolean(flag)
    this.music.setEnabled(this.enabled&&this.musicEnabled)
  }
  setSfxVolume(v){
    const n=Number(v)
    this.sfxVolume=Math.max(0,Math.min(1,Number.isFinite(n)?n:1))
    if(this.ctx&&this.level){
      smooth(this.level.gain,this.enabled&&this.driver?.85*this.sfxVolume:0,this.ctx.currentTime,.03)
    }
  }
  setMusicVolume(v){
    const n=Number(v)
    this.musicVolume=Math.max(0,Math.min(1,Number.isFinite(n)?n:1))
    this.music.setVolume(this.musicVolume)
  }
  syncEnabled(enabled=this.enabled){
    this.enabled=Boolean(enabled)
    if(!this.enabled&&this.ctx&&this.level){
      smooth(this.level.gain,0,this.ctx.currentTime,.018)
    }
    this.music.setEnabled(this.enabled&&this.musicEnabled)
  }
  stop(){
    this.music.stop()
  }
  beep(hz,duration=.12){
    if(!this.enabled||this.sfxVolume<=0)return
    if(!this.ctx)this.start()
    const c=this.ctx
    if(!c)return
    const playTone=()=>{
      const t=c.currentTime
      const tone=c.createOscillator(),gain=c.createGain()
      tone.frequency.value=hz;gain.gain.setValueAtTime(.09*this.sfxVolume,t)
      gain.gain.exponentialRampToValueAtTime(.0001,t+duration)
      tone.connect(gain).connect(this.meter||c.destination);tone.start();tone.stop(t+duration)
    }
    if(c.state!=='running'&&c.resume){
      c.resume().then(playTone).catch(()=>{})
    }else{
      playTone()
    }
  }
  oneShot(name,volume,pan=0){
    const c=this.ctx
    if(!c||!this.fx[name]&&!this.fx.rail)return
    const s=c.createBufferSource(),g=c.createGain(),p=c.createStereoPanner()
    s.buffer=this.fx[name]||this.fx.rail
    s.playbackRate.value=.87+Math.random()*.24
    g.gain.value=Number.isFinite(volume)?volume:.25
    p.pan.value=Number.isFinite(pan)?clamp(pan,-1,1):0
    s.connect(g).connect(p).connect(this.level);s.start()
  }
  drive(d){
    const c=this.ctx
    if(!c)return
    const t=c.currentTime
    if(!d||!this.enabled){smooth(this.level.gain,0,t,.018);return}
    if(c.state!=='running')c.resume?.().catch(()=>{})
    if(d!==this.driver){this.driver=d;this.hit=null;this.pickup=d.boostPickup||null;this.gear=d.gear;this.landing=0;this.boosting=false}
    smooth(this.level.gain,.85*this.sfxVolume,t)
    const m=mix(d)
    smooth(this.motor.frequency,m.filter,t,.072)
    for(const {amp,source,name} of this.banks){
      smooth(amp.gain,m[name],t,.027)
      smooth(source.playbackRate,m[name+'Rate']??m.growl,t,.025)
    }
    const levels=this._levels
    levels.road=m.road*.42
    levels.skid=m.skid*.28
    levels.grit=m.grit*.24
    levels.grind=m.grit*.58
    levels.jet=m.boost*.52
    for(let i=0;i<this._layerList.length;i++){
      const entry=this._layerList[i],k=entry[0],layer=entry[1]
      smooth(layer.amp.gain,levels[k],t,.028)
      smooth(layer.source.playbackRate,k==='jet'?.95+m.boost*.65:.6+m.road*.74,t)
    }
    if(d.boosting&&!this.boosting)this.oneShot('jetIgnite',.36)
    this.boosting=!!d.boosting
    if(d.boostPickup&&this.pickup!==d.boostPickup){this.pickup=d.boostPickup;this.beep(940,.11)}
    if(this.gear!==d.gear){this.oneShot('gear',.17);this.gear=d.gear}
    if(d.landing>this.landing+.11)this.oneShot('land',.62*d.landing)
    this.landing=d.landing
    if(d.lastHit&&this.hit!==d.lastHit){
      this.hit=d.lastHit
      const h=this.hit
      this.oneShot(h.kind,.18+.68*h.severity,(h.nx*Math.cos(d.yaw)+h.nz*Math.sin(d.yaw))*.7)
    }
  }
  status(){
    let rms=0
    if(this.meter){
      const n=this.meter.fftSize
      if(!this._meterBuf||this._meterBuf.length!==n)this._meterBuf=new Float32Array(n)
      if(this.meter.getFloatTimeDomainData){
        this.meter.getFloatTimeDomainData(this._meterBuf)
        let sum=0
        for(let i=0;i<n;i++)sum+=this._meterBuf[i]*this._meterBuf[i]
        rms=Math.sqrt(sum/n)
      }else if(this.meter.getByteTimeDomainData){
        const bytes=new Uint8Array(n)
        this.meter.getByteTimeDomainData(bytes)
        let sum=0
        for(let i=0;i<n;i++){const v=(bytes[i]-128)/128;sum+=v*v}
        rms=Math.sqrt(sum/n)
      }
    }
    const ms=this.music?.status?.()
    return {
      enabled:!!this.enabled,
      state:this.ctx?.state??'uninitialized',
      currentTime:this.ctx?.currentTime??0,
      banks:this.banks.length,
      gain:this.level?.gain.value??0,
      sfxVolume:this.sfxVolume,
      musicVolume:this.musicVolume,
      rms,
      musicEnabled:!!this.musicEnabled,
      musicPlaying:!!this.music?.playing,
      musicMode:this.music?.state?.mode??'menu',
      musicPlanet:this.music?.state?.planet??'moon',
      musicTrack:this.music?.state?.track??0,
      musicSong:ms?.songId??'moon-0',
      musicBpm:ms?.bpm??124
    }
  }
}
