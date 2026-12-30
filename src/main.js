import {circuits,getCircuits,cars,newRace,tick,step,recover,clamp,roadSpeed,gearLabel,hazardLane} from './race.js'
import {recordKey} from './guidance.js'
import {planets,getPlanet,planetTrackName,normalizeWorldUnlocks,top2TracksForPlanet,isTrackUnlocked,recordTop2Finish} from './planets.js'
import {View} from './view'
import {paintColors} from './vehicle'
import {AudioBus} from './audio'
import {categories,cosmetics,normalizeProgress,isUnlocked,awardRacePayout,purchaseCosmetic,equipCosmetic,resolvedCosmetics,getCosmetic,carIndexById,setCustomColor,clearCustomColors,normalizeHex} from './economy.js'
import {normalizeChallenges,recordRunForChallenges,listChallenges,claimableCount,claimChallenge,nextDailyReset,nextWeeklyReset} from './challenges.js'
import {boostHudState} from './boost.js'
import {createSplitTracker,createGhostRecorder,sampleGhostPose,trimGhostStorage} from './timeTrial.js'

const $=id=>document.getElementById(id)
const domCache=Object.create(null)
const el=id=>domCache[id]||(domCache[id]=$(id))
const ZONES=['front','left','right','rear']
const PREFS_KEY='selene.race.v1'
const GHOSTS_KEY='selene.ghosts.v1'
const pad=n=>String(n).padStart(2,'0')
const clock=t=>pad(Math.floor(t/60))+':'+pad(Math.floor(t%60))+'.'+pad(Math.floor(t*100)%100)
const keys=new Set()
const audio=new AudioBus()
if(typeof window!=='undefined')window.__seleneAudio=audio
const prefs={course:0,planet:'moon',car:0,paint:0,quality:'High',assist:true,sound:true,music:true,sfxVolume:1,musicVolume:1,camera:0,gameMode:'race',best:{},splits:{},top2ByPlanet:{},money:0,customColors:{primary:null,secondary:null},unlocked:{car:['apex','vega','atlas'],body:['pearl'],decal:['stock'],tires:['regolith'],boost:['ion']},equipped:{car:'apex',body:'pearl',decal:'stock',tires:'regolith',boost:'ion'}}
let prefsRaw=null,lastPrefsRaw=null,legacyGhosts=null,ghostStore=null
try{prefsRaw=localStorage.getItem(PREFS_KEY);const parsed=JSON.parse(prefsRaw);if(parsed&&typeof parsed==='object')Object.assign(prefs,parsed)}catch{}
if(prefs.ghosts&&typeof prefs.ghosts==='object'&&Object.keys(prefs.ghosts).length)legacyGhosts=prefs.ghosts
delete prefs.ghosts
prefs.sound=prefs.sound!==false
prefs.music=prefs.music!==false
prefs.sfxVolume=Number.isFinite(Number(prefs.sfxVolume))?clamp(Number(prefs.sfxVolume),0,1):1
prefs.musicVolume=Number.isFinite(Number(prefs.musicVolume))?clamp(Number(prefs.musicVolume),0,1):1
if(!prefs.splits||typeof prefs.splits!=='object')prefs.splits={}
prefs.course=clamp(prefs.course||0,0,circuits.length-1)
prefs.car=clamp(prefs.car||0,0,cars.length-1)
prefs.paint=clamp(prefs.paint||0,0,paintColors.length-1)
prefs.camera=clamp(prefs.camera||0,0,2)
prefs.gameMode=prefs.gameMode==='trial'?'trial':'race'
normalizeProgress(prefs)
normalizeWorldUnlocks(prefs)
normalizeChallenges(prefs)
if(!isTrackUnlocked(prefs,prefs.course,prefs.planet))prefs.course=0
prefs.car=carIndexById(prefs.equipped.car)
function save(){try{lastPrefsRaw=JSON.stringify(prefs);localStorage.setItem(PREFS_KEY,lastPrefsRaw)}catch{}}
function saveGhosts(){try{localStorage.setItem(GHOSTS_KEY,JSON.stringify(ghostStore||{}))}catch{}}
function loadGhosts(){
  if(ghostStore)return ghostStore
  ghostStore={}
  try{
    const raw=localStorage.getItem(GHOSTS_KEY)
    if(raw&&raw!==prefsRaw&&raw!==lastPrefsRaw){
      const parsed=JSON.parse(raw)
      if(parsed&&typeof parsed==='object'&&!('course' in parsed&&'planet' in parsed))ghostStore=parsed
    }
  }catch{}
  if(legacyGhosts){
    Object.assign(ghostStore,legacyGhosts)
    legacyGhosts=null
    saveGhosts()
  }
  return ghostStore
}
function syncWallet(){
  if($('balance'))$('balance').textContent='$'+prefs.money
  if($('garage-balance'))$('garage-balance').textContent='$'+prefs.money
}
function syncChallengesBadge(){
  const n=claimableCount(prefs)
  if($('challenge-badge')){
    $('challenge-badge').hidden=n===0
    $('challenge-badge').textContent=n>0?String(n):''
  }
}
function syncMode(){
  const trial=prefs.gameMode==='trial',planet=getPlanet(prefs.planet)
  $('play').classList.toggle('active',!trial)
  $('trials').classList.toggle('active',trial)
  $('menu').classList.toggle('trial-mode',trial)
  $('mode-eyebrow').textContent=trial?'Solo time attack · Beat your best':'Planetary motorsport'
  $('hero-title').innerHTML=trial?'Time<br><em>Trials</em>':'Solar<br><em>Rush</em>'
  $('start-label').textContent=menuStep==='planet'?'Choose circuits':(trial?'Start time trial':'Start race')
  $('panel-heading').textContent=trial?'Select circuit · '+planet.name+' · Time Trials':'Select circuit · '+planet.name
}
function syncMenuStep(){
  const isPlanet=menuStep==='planet',planet=getPlanet(prefs.planet)
  $('planet-panel').hidden=!isPlanet
  $('circuit-panel').hidden=isPlanet
  if($('planet-pill'))$('planet-pill').textContent=planet.name+' · '+planet.gravity.toFixed(2)+' m/s²'
  syncMode()
}
function renderPlanets(){
  const idx=Math.max(0,planets.findIndex(p=>p.id===prefs.planet))
  $('planet-selection').innerHTML='<b>'+pad(idx+1)+'</b> / '+pad(planets.length)
  $('planets').innerHTML=planets.map(p=>{
    const top2=top2TracksForPlanet(prefs,p.id)
    const allOpen=top2.length>=6
    return `<button class="planet-card ${prefs.planet===p.id?'selected':''}" data-planet="${p.id}" style="--planet-accent:${p.accent}" aria-pressed="${prefs.planet===p.id}">
      <div class="planet-top"><span class="planet-orb" style="background:${p.orb}" aria-hidden="true"></span><span class="planet-grav">${p.gravity.toFixed(2)} m/s²</span></div>
      <h3>${p.name}</h3>
      <p class="planet-tag">${p.tag}</p>
      <div class="planet-status ${allOpen?'open':''}">${allOpen?'ALL 9 CIRCUITS OPEN':'ELITE LOCK · TOP 2: '+top2.length+' / 6'}</div>
    </button>`
  }).join('')
  document.querySelectorAll('[data-planet]').forEach(el=>el.onclick=()=>{
    prefs.planet=el.dataset.planet
    if(!isTrackUnlocked(prefs,prefs.course,prefs.planet))prefs.course=0
    save();menuStep='track';syncMenuStep();renderPlanets();cards();syncMusic();audio.beep(480,.07)
    document.querySelector('.course.selected')?.focus?.({preventScroll:true})
  })
}
let view,race,mode='menu',menuStep='planet',last=0,acc=0,toastTimer,priorFocus,boostHeld=false,trialRun=0,trialCourse=-1,settingsReturnTo=null,garageDrag=null,hudCache={},trialBestText='--:--.--',trialBestNum=0,lastAudioSync=0
const map=$('minimap').getContext('2d')
const trackMapCache=new Map()
function getTrackMaps(planetId='moon'){
  const key=planetId||'moon'
  if(!trackMapCache.has(key)){
    trackMapCache.set(key,getCircuits(key).map(t=>{
      const pts=t.pts
      let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity
      for(let i=0;i<pts.length;i++){
        const p=pts[i]
        if(p.x<minX)minX=p.x
        if(p.x>maxX)maxX=p.x
        if(p.z<minZ)minZ=p.z
        if(p.z>maxZ)maxZ=p.z
      }
      const w=maxX-minX,h=maxZ-minZ,scale=Math.min(114/w,88/h)
      const ox=(128-w*scale)/2,oz=(100-h*scale)/2
      const project=p=>[(p.x-minX)*scale+ox,(p.z-minZ)*scale+oz]
      let path=''
      for(let i=0;i<pts.length;i+=7){
        const p=pts[i]
        path+=(i?'L':'M')+((p.x-minX)*scale+ox).toFixed(1)+','+((p.z-minZ)*scale+oz).toFixed(1)
      }
      const [x,y]=project(pts[0])
      return {path:path+'Z',x,y,minX,minZ,scale,ox,oz,project,path2d:null,bgCanvas:null}
    }))
  }
  return trackMapCache.get(key)
}
function cards(){
  const planet=getPlanet(prefs.planet)
  const list=getCircuits(planet.id)
  const maps=getTrackMaps(planet.id)
  const top2=top2TracksForPlanet(prefs,planet.id)
  if(!isTrackUnlocked(prefs,prefs.course,planet.id))prefs.course=0
  $('selection').innerHTML='<b>'+pad(prefs.course+1)+'</b> / '+pad(list.length)
  const trial=prefs.gameMode==='trial'
  $('courses').innerHTML=list.map((t,i)=>{
    const {path,x,y}=maps[i]
    const unlocked=isTrackUnlocked(prefs,i,planet.id)
    const clearedTop2=i<6&&top2.includes(i)
    const best=prefs.best[recordKey(t,prefs.assist,prefs.gameMode,planet.id)]
    const info=!unlocked?`Place 2nd+ on 1–6 (${top2.length}/6)`:trial?(best?'<b class="tt-best">BEST '+clock(best)+'</b>':'No record yet'):(best?'PB '+clock(best):t.ramps.length+' jumps')
    const badge=unlocked?(clearedTop2?'<span class="top2-tag">TOP 2 ✓</span>':''):'<span class="lock-tag">LOCKED</span>'
    const cls=['course',prefs.course===i&&unlocked?'selected':'',!unlocked?'locked':''].filter(Boolean).join(' ')
    return `<button class="${cls}" aria-pressed="${prefs.course===i&&unlocked}" aria-disabled="${!unlocked}" data-id="${i}">
      <div class="level">${list.map((_,j)=>'<i class="'+(j>i?'off':'')+'"></i>').join('')}&nbsp; ${t.difficulty}${badge}</div>
      <h3>${planetTrackName(planet.id,i)}</h3>
      <div class="meta">${((t.length-15)/1000).toFixed(2)} km <span></span> ${info}</div>
      <svg class="map" viewBox="0 0 128 100" aria-hidden="true"><path d="${path}"/><circle cx="${x}" cy="${y}" r="5"/></svg>
    </button>`
  }).join('')
  document.querySelectorAll('.course').forEach(el=>el.onclick=()=>{
    const id=+el.dataset.id
    if(!isTrackUnlocked(prefs,id,prefs.planet)){
      const count=top2TracksForPlanet(prefs,prefs.planet).length
      audio.beep(210,.09)
      toast(`Place 2nd or higher on all 6 opening circuits (${count}/6) to unlock!`)
      return
    }
    prefs.course=id;save();cards();syncMusic();audio.beep(410)
    document.querySelector('.course.selected')?.focus?.({preventScroll:true})
  })
}
function toast(text){
  clearTimeout(toastTimer);$('toast').textContent=text;$('toast').classList.add('show')
  toastTimer=setTimeout(()=>$('toast').classList.remove('show'),1800)
}
function dialog(title,body,kicker='Selene  /  Solar Rush'){
  if($('modal').hidden)priorFocus=document.activeElement
  $('modal').hidden=false
  $('modal-content').innerHTML=`<div class="kicker">${kicker}</div><h2>${title}</h2>`+body
  document.querySelector('.close').focus()
}
function close(){
  if(settingsReturnTo==='pause'){
    settingsReturnTo=null
    pause(true)
    return
  }
  settingsReturnTo=null
  $('modal').hidden=true;$('modal').classList.remove('showroom')
  $('world').classList.remove('garage-drag','dragging');garageDrag=null
  document.querySelector('.modal-card')?.classList.remove('challenges-modal')
  if(mode==='paused'){mode='race';last=performance.now();keys.clear();unlockAudio();syncMusic()}
  else if(mode==='results'||mode==='garage')home()
  else priorFocus?.focus()
}
function home(step=menuStep||'planet'){
  keys.clear();boostHeld=false;settingsReturnTo=null;audio.drive(null);mode='menu';menuStep=step
  trialRun=0;trialCourse=-1;hudCache={}
  if(!isTrackUnlocked(prefs,prefs.course,prefs.planet))prefs.course=0
  $('modal').hidden=$('hud').hidden=true;$('menu').hidden=false
  $('split-delta').hidden=true
  $('modal').classList.remove('showroom')
  document.querySelector('.modal-card')?.classList.remove('challenges-modal')
  $('world').classList.remove('garage-drag','dragging');garageDrag=null
  $('world').hidden=true
  view?.clear()
  syncMenuStep()
  syncWallet()
  syncChallengesBadge()
  renderPlanets()
  if(menuStep!=='planet')cards()
  syncMusic()
  syncAudioAttr()
}
function help(){
  const p=getPlanet(prefs.planet)
  dialog('Controls',`<p><strong>Destinations:</strong> Race across the Moon (1.62 m/s²), Mercury (3.70 m/s²), Venus (8.87 m/s²), Earth (9.81 m/s²), and Mars (3.72 m/s²) with real-life surface gravity. <strong>Unlock Elite Tracks:</strong> Place 2nd or higher on each of the first 6 circuits to unlock circuits 7–9 on that world.</p>
    <div class="row"><b>Accelerate / reverse</b>W / S or ↑ / ↓</div>
    <div class="row"><b>Steer / rotate in air</b>A / D or ← / →</div>
    <div class="row"><b>Drift while steering</b>Hold Shift</div>
    <div class="row"><b>Brake</b>Space</div>
    <div class="row"><b>Jet boost (10s recharge)</b>Hold left click</div>
    <div class="row"><b>Recover</b>R</div>
    <div class="row"><b>Camera / pause</b>C / Esc</div>
    <div class="row"><b>Reverse camera (look back)</b>Hold B</div>
    <div class="row"><b>Sound / fullscreen</b>M / F</div>
    <p style="margin-top:18px">Brake before sharp turns. Above 25 km/h, hold Shift and steer to slide the rear out. Release Shift to regain grip. Hold left click to fire jet boost. Boost automatically recharges up to 100% (10s from empty) and can be fired again at any time while charging. Drive over glowing cyan boost markers on the track to refill boost to 100% instantly. Hold B to look behind you. In flight, W and S pitch the nose. Hold A or D for about 2 seconds for a 360° spin, then release to line up your landing. Current destination gravity (${p.name}): ${p.gravity.toFixed(2)} m/s².</p>
    <button class="primary" id="ok">Got it</button>`,'Selene  /  Solar Rush')
  $('ok').onclick=close
}
function syncMusic(){
  const musicMode=mode==='race'?((race&&race.time<0)?'countdown':'race'):mode==='loading'?'countdown':mode
  const planet=((mode==='race'||mode==='paused'||mode==='results')&&race?.planet?.id)?race.planet.id:prefs.planet
  const track=((mode==='race'||mode==='paused'||mode==='results')&&race?.track)?race.track.id:prefs.course
  const p=mode==='race'?race?.drivers?.[0]:null
  audio.setMusic?.({
    mode:musicMode,
    planet,
    track,
    trial:prefs.gameMode==='trial',
    speed:p?clamp(roadSpeed(p)/90,0,1):0,
    boosting:Boolean(p?.boosting),
    air:Boolean(p&&p.air>.12),
    hidden:Boolean(typeof document!=='undefined'&&document.hidden),
    victory:mode==='results'&&(race?.place===1||race?.mode==='trial')
  })
}
function unlockAudio(){
  if(prefs.sound)audio.start()
  audio.syncEnabled?.(prefs.sound)
  syncMusic()
  syncAudioAttr()
}
function syncAudioAttr(){
  const hud=el('hud')
  if(!hud||hud.hidden||typeof audio.status!=='function')return
  const st=audio.status()
  hud.dataset.audio=`${st.enabled?1:0}:${st.state}:${st.banks}:${st.gain.toFixed(2)}:${st.rms.toFixed(4)}:${st.currentTime.toFixed(2)}`
}
function syncAudio(){
  audio.enabled=prefs.sound
  audio.setSfxVolume?.(prefs.sfxVolume)
  audio.setMusicVolume?.(prefs.musicVolume)
  audio.setMusicEnabled?.(prefs.music)
  audio.syncEnabled?.(prefs.sound)
  syncMusic()
  $('sound').classList.toggle('muted',!prefs.sound)
  $('sound').setAttribute('aria-pressed',String(prefs.sound))
  if(!prefs.sound)audio.drive(null)
  syncAudioAttr()
}
function sound(){
  prefs.sound=!prefs.sound;syncAudio();save()
  if(prefs.sound){audio.start();syncMusic();audio.beep(610)}
  toast('Audio '+(prefs.sound?'on':'off'))
}
function settings(returnTo=null){
  settingsReturnTo=returnTo==='pause'?'pause':null
  const sfxPct=Math.round(prefs.sfxVolume*100),musPct=Math.round(prefs.musicVolume*100)
  dialog('Settings',`<label class="row">Graphics<select id="quality">${['High','Medium','Low'].map(q=>`<option ${q===prefs.quality?'selected':''}>${q}</option>`).join('')}</select></label>
  <label class="row">Handling<select id="assist"><option>Assisted</option><option>Natural grip</option></select></label>
  <label class="row">Camera<select id="cam"><option>Chase</option><option>Wide</option><option>Hood</option></select></label>
  <label class="row">Cabin audio<select id="audio"><option>On</option><option>Off</option></select></label>
  <label class="row">Engine volume<span class="vol-wrap"><input id="sfx-vol" type="range" min="0" max="100" value="${sfxPct}"><span id="sfx-vol-val" class="vol-val">${sfxPct}%</span></span></label>
  <label class="row">Music<select id="music"><option>On</option><option>Off</option></select></label>
  <label class="row">Music volume<span class="vol-wrap"><input id="music-vol" type="range" min="0" max="100" value="${musPct}"><span id="music-vol-val" class="vol-val">${musPct}%</span></span></label>
  <p style="margin-top:20px">Assisted handling adds grip and helps follow bends. Natural grip uses planetary traction scaled by local gravity and manual steering. Both modes use real planetary gravity in flight.${settingsReturnTo==='pause'?' Handling changes apply on your next run.':''}</p>
  <button class="primary" id="apply">${settingsReturnTo==='pause'?'Save & back':'Save settings'}</button>
  <details class="credits"><summary>Sound &amp; material credits</summary><p>Engine loop by qubodup (<a href="https://opengameart.org/content/car-engine-loop-96khz-4s" target="_blank" rel="noopener">source</a>, <a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noopener">CC BY 3.0</a>), mixed to mono, filtered and looped. Idle by domasx2, CC0. Moon 02 by Poly Haven, CC0.</p></details>`)
  $('cam').selectedIndex=prefs.camera;$('assist').selectedIndex=+!prefs.assist;$('audio').selectedIndex=+!prefs.sound;$('music').selectedIndex=+!prefs.music
  const origSfx=prefs.sfxVolume,origMus=prefs.musicVolume
  $('sfx-vol').oninput=()=>{
    const v=clamp(+$('sfx-vol').value/100,0,1)
    $('sfx-vol-val').textContent=Math.round(v*100)+'%'
    audio.setSfxVolume?.(v)
  }
  $('music-vol').oninput=()=>{
    const v=clamp(+$('music-vol').value/100,0,1)
    $('music-vol-val').textContent=Math.round(v*100)+'%'
    audio.setMusicVolume?.(v)
  }
  document.querySelector('.close').onclick=()=>{
    prefs.sfxVolume=origSfx;prefs.musicVolume=origMus
    audio.setSfxVolume?.(origSfx);audio.setMusicVolume?.(origMus)
    document.querySelector('.close').onclick=close
    close()
  }
  $('apply').onclick=()=>{
    prefs.quality=$('quality').value;prefs.assist=!$('assist').selectedIndex
    prefs.camera=$('cam').selectedIndex;prefs.sound=!$('audio').selectedIndex;prefs.music=!$('music').selectedIndex
    prefs.sfxVolume=clamp(+$('sfx-vol').value/100,0,1);prefs.musicVolume=clamp(+$('music-vol').value/100,0,1)
    document.querySelector('.close').onclick=close
    view?.resize(prefs.quality)
    syncAudio();save();cards();close()
    if(prefs.sound){unlockAudio();audio.beep(520,.08)}
  }
}
function init(){
  try{
    if(!view)view=new View($('world'))
    view.resize(prefs.quality)
    $('world').hidden=false
    return true
  }catch(err){
    console.error(err)
    dialog('3D unavailable','<p>Enable hardware acceleration and open the game in a browser with WebGL 2 support.</p>')
    return false
  }
}
function challengesModal(activeTab='daily'){
  const scopes=[['daily','Daily'],['weekly','Weekly'],['career','Career']]
  const now=new Date()
  const lists=Object.fromEntries(scopes.map(([id])=>[id,listChallenges(prefs,id,now)]))
  const items=lists[activeTab]||lists.daily
  const doneCareer=lists.career.filter(c=>c.completed).length
  const resetText=activeTab==='daily'?'Resets in '+nextDailyReset(now):activeTab==='weekly'?'Resets in '+nextWeeklyReset(now):doneCareer+' / '+lists.career.length+' completed'
  $('modal').classList.remove('showroom')
  document.querySelector('.modal-card')?.classList.add('challenges-modal')
  dialog('Challenges',`
    <div class="ch-header"><span class="ch-reset">${resetText}</span><span class="ch-wallet-pill">CR <b>$${prefs.money}</b></span></div>
    <div class="ch-tabs" role="tablist">${scopes.map(([id,label])=>{
      const ready=lists[id].filter(c=>c.claimable).length
      return `<button class="ch-tab ${id===activeTab?'active':''}" role="tab" aria-selected="${id===activeTab}" data-ch-tab="${id}">${label}${ready?`<span class="ch-pill">${ready}</span>`:''}</button>`
    }).join('')}</div>
    <div class="ch-list">${items.map(c=>{
      const pct=Math.round((c.progress/c.target)*100)
      const cls=['ch-card',c.claimable?'claimable':'',c.claimed?'claimed':''].filter(Boolean).join(' ')
      const act=c.claimed?'<span class="ch-done">Done</span>':c.claimable?`<button class="ch-claim" data-claim="${c.id}">Claim</button>`:'<span class="ch-locked">In progress</span>'
      return `<div class="${cls}" data-challenge="${c.id}">
        <div class="ch-main">
          <div class="ch-top"><span class="ch-title">${c.title}</span><span class="ch-reward">${c.rewardLabel}</span></div>
          <div class="ch-desc">${c.desc}</div>
          <div class="ch-prog-row"><div class="ch-bar"><i style="width:${pct}%"></i></div><span class="ch-frac">${c.progress} / ${c.target}</span></div>
        </div>
        <div class="ch-action">${act}</div>
      </div>`
    }).join('')}</div>
    <button class="secondary" id="ch-close">Back</button>`,'Progression  /  Rewards')
  document.querySelectorAll('[data-ch-tab]').forEach(el=>el.onclick=()=>{
    audio.beep(460,.06);challengesModal(el.dataset.chTab)
  })
  document.querySelectorAll('[data-claim]').forEach(el=>el.onclick=()=>{
    const res=claimChallenge(prefs,activeTab,el.dataset.claim)
    if(res.ok){
      if(res.unlockedItem)prefs.unlocked[res.unlockedItem.category]=[...new Set(prefs.unlocked[res.unlockedItem.category])]
      save();syncWallet();syncChallengesBadge();audio.beep(880,.25)
      toast('Claimed: '+res.rewardText)
      challengesModal(activeTab)
    }
  })
  $('ch-close').onclick=close
}
function garage(activeTab='car',preview={}){
  if(!init())return
  document.querySelector('.modal-card')?.classList.remove('challenges-modal')
  mode='garage';$('menu').hidden=true;$('hud').hidden=true;$('modal').classList.add('showroom')
  $('world').classList.add('garage-drag')
  syncMusic()
  const activeCarId=preview.car||prefs.equipped.car
  const car=cars[carIndexById(activeCarId)]
  const look=resolvedCosmetics(prefs,preview)
  view.garage(car,look,activeTab==='boost')
  const items=cosmetics[activeTab]||[]
  const previewId=preview[activeTab]
  const activeId=previewId||prefs.equipped[activeTab]
  const previewLocked=previewId&&!isUnlocked(prefs,activeTab,previewId)?getCosmetic(activeTab,previewId):null
  const hasLockedPreview=Object.entries(preview).some(([cat,id])=>id&&!isUnlocked(prefs,cat,id))
  const equippedCarName=cars[carIndexById(prefs.equipped.car)].name
  const canAfford=previewLocked&&prefs.money>=previewLocked.price
  const hasCustomColors=Boolean(prefs.customColors?.primary||prefs.customColors?.secondary)
  const activePrimary=normalizeHex(look.body.color)||'#f2eee6'
  const activeSecondary=normalizeHex(look.decal.color)||normalizeHex(look.body.accent)||'#ff4b0a'
  const customPaintHtml=activeTab==='body'?`<div class="custom-paint-box">
      <div class="custom-paint-head"><span>Custom Paint</span><button type="button" id="reset-custom-colors" class="custom-paint-reset" ${hasCustomColors?'':'disabled'}>Reset</button></div>
      <div class="custom-paint-row">
        <label class="color-pick-card" for="custom-primary">
          <span class="color-input-wrap"><input id="custom-primary" type="color" value="${activePrimary}" aria-label="Primary body color"></span>
          <span class="color-pick-info"><span class="color-pick-label">Primary</span><span id="custom-primary-hex" class="color-hex">${activePrimary.toUpperCase()}</span></span>
        </label>
        <label class="color-pick-card" for="custom-secondary">
          <span class="color-input-wrap"><input id="custom-secondary" type="color" value="${activeSecondary}" aria-label="Secondary accent color"></span>
          <span class="color-pick-info"><span class="color-pick-label">Secondary · Accents</span><span id="custom-secondary-hex" class="color-hex">${activeSecondary.toUpperCase()}</span></span>
        </label>
      </div>
    </div>`:''
  dialog(car.name,`<p>${car.detail}</p>
    <div class="garage-wallet"><span>Credits</span><b id="garage-balance">$${prefs.money}</b></div>
    <div class="row">Top speed<b>${Math.round(car.speed*3.6)} km/h</b></div>
    <div class="row">Peak acceleration<b>${car.power} m/s²</b></div>
    <div class="row">Base grip<b>${car.grip}</b></div>
    <div class="cosmetic-tabs" role="tablist">${categories.map(cat=>`<button class="cosmetic-tab ${cat.id===activeTab?'active':''}" role="tab" aria-selected="${cat.id===activeTab}" data-tab="${cat.id}">${cat.label}</button>`).join('')}</div>
    ${customPaintHtml}
    <div class="cosmetic-grid">${items.map(item=>{
      const owned=isUnlocked(prefs,activeTab,item.id)
      const equipped=prefs.equipped[activeTab]===item.id&&!previewLocked
      const previewing=activeId===item.id&&!owned
      const affordable=!owned&&prefs.money>=item.price
      const cls=['cosmetic-item',equipped?'equipped':'',previewing?'previewing':'',!owned?'locked':'',affordable?'affordable':''].filter(Boolean).join(' ')
      const status=equipped?'Equipped':owned?'Owned':'$'+item.price
      const icon=activeTab==='car'?`<span class="car-badge">${item.number}</span>`:`<span class="swatch" style="background:${item.swatchBg||item.color||item.swatch||'#ff4b0a'}"></span>`
      return `<button class="${cls}" data-cosmetic="${item.id}" aria-pressed="${activeId===item.id}">${icon}<span class="item-info"><span class="item-name">${item.name}</span><span class="item-meta">${status}</span></span></button>`
    }).join('')}</div>
    ${previewLocked?`<button id="unlock-item" class="primary unlock-btn ${canAfford?'':'insufficient'}">${canAfford?`Unlock ${previewLocked.name} · $${previewLocked.price}`:`Need $${previewLocked.price-prefs.money} more ($${previewLocked.price})`}</button>`:''}
    <button id="equip" class="${hasLockedPreview?'secondary':'primary'}">${hasLockedPreview?`Use equipped · ${equippedCarName}`:'Use this car'}</button>
    <button id="garage-exit" class="secondary">Back to menu</button>`,'Garage  /  '+car.number)
  syncWallet()
  document.querySelectorAll('.cosmetic-tab').forEach(el=>el.onclick=()=>{
    audio.beep(440,.06);garage(el.dataset.tab,preview)
  })
  if(activeTab==='body'){
    const bindPicker=(id,slot,hexId)=>{
      const input=$(id),hexEl=$(hexId),resetBtn=$('reset-custom-colors')
      if(!input)return
      let clearedPreview=false
      input.oninput=()=>{
        if(preview.body){delete preview.body;clearedPreview=true}
        const res=setCustomColor(prefs,slot,input.value)
        if(!res.ok)return
        if(hexEl)hexEl.textContent=res.color.toUpperCase()
        if(resetBtn)resetBtn.disabled=false
        view.setGarageLook?.(car,resolvedCosmetics(prefs,preview))
      }
      input.onchange=()=>{
        save();audio.beep(520,.06)
        if(clearedPreview){clearedPreview=false;garage('body',preview)}
      }
    }
    bindPicker('custom-primary','primary','custom-primary-hex')
    bindPicker('custom-secondary','secondary','custom-secondary-hex')
    if($('reset-custom-colors'))$('reset-custom-colors').onclick=()=>{
      clearCustomColors(prefs);delete preview.body;save();audio.beep(420,.06);garage('body',preview)
    }
  }
  document.querySelectorAll('[data-cosmetic]').forEach(el=>el.onclick=()=>{
    const id=el.dataset.cosmetic
    if(isUnlocked(prefs,activeTab,id)){
      equipCosmetic(prefs,activeTab,id)
      if(activeTab==='car')prefs.car=carIndexById(id)
      delete preview[activeTab];save();audio.beep(520,.08)
    }else{
      preview[activeTab]=id;audio.beep(360,.06)
    }
    garage(activeTab,preview)
  })
  if(previewLocked){
    $('unlock-item').onclick=()=>{
      const res=purchaseCosmetic(prefs,activeTab,previewLocked.id)
      if(res.ok){
        if(activeTab==='car')prefs.car=carIndexById(previewLocked.id)
        delete preview[activeTab];save();syncWallet()
        audio.beep(780,.22);toast('Unlocked '+previewLocked.name+'!')
        garage(activeTab,preview)
      }else{
        audio.beep(210,.1)
        toast('Need $'+(res.needed??previewLocked.price)+' more — race to earn credits')
      }
    }
  }
  $('equip').onclick=()=>{
    prefs.car=carIndexById(prefs.equipped.car)
    save();audio.beep(620,.08)
    toast(cars[prefs.car].name+' equipped')
    garage(activeTab,{})
  }
  $('garage-exit').onclick=close
}
function start(){
  if(mode==='loading')return
  if(!isTrackUnlocked(prefs,prefs.course,prefs.planet)){
    const count=top2TracksForPlanet(prefs,prefs.planet).length
    toast(`Place 2nd or higher on all 6 opening circuits (${count}/6) to unlock!`)
    return
  }
  if(prefs.sound)audio.start()
  keys.clear();boostHeld=false;$('modal').hidden=true
  if(!init())return
  mode='loading';$('loading').hidden=false;syncMusic()
  const planet=getPlanet(prefs.planet),track=getCircuits(planet.id)[prefs.course]
  const trackName=planetTrackName(planet.id,track.id)
  requestAnimationFrame(()=>requestAnimationFrame(()=>{
    try{
      race=newRace(track,prefs.car,prefs.assist,prefs.gameMode,planet.id)
      hudCache={}
      const tm=getTrackMaps(planet.id)[track.id]
      const staticPads=(race.boostPads||[]).map((pad,idx)=>{
        const pt=track.at(pad.s,pad.lane)
        return {idx,s:pad.s,x:(pt.x-tm.minX)*tm.scale+tm.ox,y:(pt.z-tm.minZ)*tm.scale+tm.oz}
      })
      const staticHazards=[]
      for(let i=0;i<track.hazards.length;i++){
        const h=track.hazards[i]
        if(h.type==='slider'){
          staticHazards.push({slider:true,h})
        }else{
          const pt=track.at(h.s,hazardLane(h,0))
          staticHazards.push({slider:false,s:h.s,x:(pt.x-tm.minX)*tm.scale+tm.ox,y:(pt.z-tm.minZ)*tm.scale+tm.oz,color:'#ffbc50'})
        }
      }
      const gatePts=[]
      for(let g=0;g<=track.gates;g++){
        const pt=track.at(Math.min(track.length-15,(g+1)*track.length/track.gates))
        gatePts.push([(pt.x-tm.minX)*tm.scale+tm.ox,(pt.z-tm.minZ)*tm.scale+tm.oz])
      }
      race.staticMinimap={pads:staticPads,hazards:staticHazards,gates:gatePts}
      if(race.mode==='trial'){
        trialRun=trialCourse===planet.id+'-'+track.id?trialRun+1:1;trialCourse=planet.id+'-'+track.id
        const ttKey=recordKey(track,race.assist,'trial',planet.id)
        trialBestNum=prefs.best[ttKey]||0
        trialBestText=trialBestNum?clock(trialBestNum):'--:--.--'
        race.splitTracker=createSplitTracker(track.gates,prefs.splits[ttKey])
        race.ghostRecorder=createGhostRecorder()
        const ghosts=loadGhosts()
        race.pbGhost=ghosts[ttKey]||null
        race.ghostPose=null
        race.splitUntil=0;race.splitLabel='';race.splitAhead=null
      }else{
        trialBestNum=0;trialBestText='--:--.--'
      }
      el('split-delta').hidden=true
      const look=resolvedCosmetics(prefs)
      view.load(race,look)
      $('world').classList.remove('garage-drag','dragging');garageDrag=null
      const hudCol=look.boost?.hud||'#38d9ff'
      el('boost-bar').style.setProperty?.('--boost-color',hudCol)
      el('boost-bar').classList.toggle('rainbow',look.boost?.style==='rainbow')
      el('boost-label').style.setProperty?.('--boost-label-color',hudCol)
      el('race-title').textContent=planet.name+' · '+(race.mode==='trial'?trackName+' · Time Trial':trackName)
      el('stat-label').textContent=race.mode==='trial'?'Best time':'Position'
      el('position-of').hidden=race.mode==='trial'
      $('menu').hidden=true;el('hud').hidden=false
      document.activeElement?.blur?.()
      render(1/60)
      mode='race';last=performance.now();lastAudioSync=last;acc=0;syncMusic();syncAudioAttr();audio.beep(420)
    }catch(err){
      console.error(err)
      home('track')
      dialog('Unable to start','<p id="start-error"></p><button class="primary" id="retry">Try again</button>')
      $('start-error').textContent=(trackName||'This circuit')+' could not start. '+(err?.message||String(err))
      $('retry').onclick=start
    }finally{$('loading').hidden=true}
  }))
}
function pause(fromSettings=false){
  if(!fromSettings&&mode!=='race')return
  mode='paused';settingsReturnTo=null;keys.clear();boostHeld=false;audio.drive(null);syncMusic();syncAudioAttr()
  const planet=race.planet||getPlanet(prefs.planet),trackName=planetTrackName(planet.id,race.track.id)
  if(race.mode==='trial'){
    const best=prefs.best[recordKey(race.track,race.assist,'trial',planet.id)]
    dialog('Paused',`<p>${planet.name} · ${trackName} &nbsp; / &nbsp; ${clock(Math.max(0,race.time))}</p>
      <div class="row">Best time<b>${best?clock(best):'No record yet'}</b></div>
      <div class="row">Damage<b>${Math.round(race.drivers[0].damage*100)}%</b></div>
      <p style="margin-top:12px">Front hits reduce power, side hits reduce grip and rear hits lower top speed. Recovery keeps damage. Restart to repair.</p>
      <button class="primary" id="resume">Resume run</button>
      <button class="secondary" id="recover">Recover car</button>
      <button class="secondary" id="pause-settings">Settings</button>
      <button class="secondary" id="retry">Restart run</button>
      <button class="secondary" id="exit">Circuit select</button>`,'Time Trials  /  Run #'+trialRun)
  }else{
    dialog('Paused',`<p>${planet.name} · ${trackName} &nbsp; / &nbsp; ${clock(Math.max(0,race.time))}</p>
      <div class="row">Damage<b>${Math.round(race.drivers[0].damage*100)}%</b></div>
      <p style="margin-top:12px">Front hits reduce power, side hits reduce grip and rear hits lower top speed. Recovery keeps damage. Restart to repair.</p>
      <button class="primary" id="resume">Resume race</button>
      <button class="secondary" id="recover">Recover car</button>
      <button class="secondary" id="pause-settings">Settings</button>
      <button class="secondary" id="retry">Restart race</button>
      <button class="secondary" id="exit">Circuit select</button>`,planet.name+'  /  Solar Rush')
  }
  $('resume').onclick=close;$('pause-settings').onclick=()=>settings('pause');$('retry').onclick=start;$('exit').onclick=()=>home('track')
  $('recover').onclick=()=>{if(race.time>0)recover(race);close()}
}
function finish(){
  boostHeld=false;mode='results';audio.drive(null);syncMusic();audio.beep(830,.55)
  const t=race.track,time=race.drivers[0].finish,planet=race.planet||getPlanet(prefs.planet)
  const trackName=planetTrackName(planet.id,t.id)
  if(!race.recorded){
    race.recorded=true
    const ttPrev=race.mode==='trial'?prefs.best[recordKey(t,race.assist,'trial',planet.id)]:null
    race.newlyCompleted=recordRunForChallenges(prefs,{
      planetId:planet.id,trackId:t.id,mode:race.mode,assist:race.assist,place:race.place,finishTime:time,
      beatRecord:Boolean(ttPrev&&time<ttPrev),damage:race.drivers[0].damage,hits:race.hits,
      bestAir:race.bestAir,bestDrift:race.bestDrift,rotations:race.rotations,
      boosts:race.boosts||0,topSpeedKmh:Math.round((race.topSpeed||0)*3.6)
    })
    if(race.mode!=='trial'){
      const unlockRes=recordTop2Finish(prefs,planet.id,t.id,race.place,race.mode)
      race.unlockRes=unlockRes
      if(unlockRes.unlockedEliteNow)toast(`All 9 circuits unlocked on ${planet.name}!`)
    }
    save()
    syncChallengesBadge()
  }
  const list=getCircuits(planet.id)
  let next=list[(t.id+1)%list.length]
  if(!isTrackUnlocked(prefs,next.id,planet.id)){
    const top2=top2TracksForPlanet(prefs,planet.id)
    const remaining=[0,1,2,3,4,5].find(id=>id!==t.id&&!top2.includes(id))
    next=list[remaining??0]
  }
  const nextName=planetTrackName(planet.id,next.id)
  const chReady=claimableCount(prefs)
  const chBanner=race.newlyCompleted?.length?`<div class="challenge-banner"><div class="challenge-banner-title">Challenge Complete (${race.newlyCompleted.length})</div>${race.newlyCompleted.map(c=>`<div class="challenge-banner-item"><span>${c.title}</span><b>${c.rewardLabel}</b></div>`).join('')}</div>`:''
  const unlockBanner=race.unlockRes?.unlockedEliteNow?`<div class="unlock-banner"><strong>Elite Circuits Unlocked!</strong><span>Tracks 7–9 are now open on ${planet.name}.</span></div>`:''
  const chBtnLabel=chReady?`Challenges · ${chReady} ready`:'Challenges'
  if(race.mode==='trial'){
    const key=recordKey(t,race.assist,'trial',planet.id)
    const prevBest=prefs.best[key]
    const record=!prevBest||time<prevBest
    if(record){
      prefs.best[key]=time
      const splits=race.splitTracker?.getSplits?.()
      if(splits?.length)prefs.splits[key]=splits
      const ghost=race.ghostRecorder?.exportFrames?.()
      if(ghost?.frames?.length){
        const ghosts=loadGhosts()
        ghosts[key]=ghost
        trimGhostStorage(ghosts,key,12)
        saveGhosts()
      }
      trialBestNum=time
      trialBestText=clock(time)
      save()
    }
    const diff=prevBest?time-prevBest:0
    const title=!prevBest?'Record Set':record?'New Record!':'Run Complete'
    const deltaRow=prevBest?`<div class="row ${record?'record-beat':'record-miss'}">${record?'Improvement':'Off best'}<b>${diff<=0?'−':'+'}${Math.abs(diff).toFixed(2)} s</b></div>`:''
    dialog(title,`
      <p>${planet.name} · ${trackName} · ${cars[prefs.car].name} · ${race.assist?"Assisted":"Natural grip"}</p>
      ${chBanner}
      <div class="row">Run time<b>${clock(time)}</b></div>
      <div class="row ${record?'record-beat':''}">${record?'New best time':'Best time'}<b>${clock(prefs.best[key])}</b></div>
      ${deltaRow}
      <div class="row">Longest jump<b>${race.bestAir.toFixed(2)} s</b></div>
      <div class="row">Longest drift<b>${race.bestDrift.toFixed(1)} m</b></div>
      <div class="row">Clean 360° spins<b>${race.rotations}</b></div>
      <div class="row">Damage<b>${Math.round(race.drivers[0].damage*100)}%</b></div>
      <div class="row">Impacts<b>${race.hits}</b></div>
      <button id="retry" class="primary">Run again · Beat ${clock(prefs.best[key])}</button>
      <button class="secondary" id="results-challenges">${chBtnLabel}</button>
      <button class="secondary" id="next">Next · ${nextName}</button>
      <button class="secondary" id="results-garage">Garage</button>
      <button class="secondary" id="exit">Circuit select</button>`,'Time Trials  /  Run #'+trialRun)
    $('next').onclick=()=>{prefs.course=next.id;trialRun=0;save();start()}
    $('results-challenges').onclick=()=>challengesModal(race.newlyCompleted?.[0]?.scope||'daily')
    $('results-garage').onclick=()=>garage()
    $('retry').onclick=start;$('exit').onclick=()=>home('track')
    return
  }
  const key=recordKey(t,race.assist,'race',planet.id)
  const record=!prefs.best[key]||time<prefs.best[key]
  if(record)prefs.best[key]=time
  if(!race.paid){
    race.paid=true
    const payout=awardRacePayout(prefs,race.place)
    race.earned=payout.earned
    save()
    syncWallet()
  }else if(record){save()}
  const rankLabel=['','1st','2nd','3rd','4th','5th','6th'][race.place]||(race.place+'th')
  dialog(['','Victory','Second place','Third place','Fourth place','Fifth place','Sixth place'][race.place]||(rankLabel+' place'),`
    <p>${planet.name} · ${trackName} · ${cars[prefs.car].name} · ${race.assist?"Assisted":"Natural grip"}</p>
    ${unlockBanner}
    ${chBanner}
    <div class="row reward">Race payout (${rankLabel})<b>+$${race.earned}</b></div>
    <div class="row">Balance<b>$${prefs.money}</b></div>
    <div class="row">Finish time<b>${clock(time)}</b></div>
    <div class="row">${record?'New personal best':'Personal best'}<b>${clock(prefs.best[key])}</b></div>
    <div class="row">Longest jump<b>${race.bestAir.toFixed(2)} s</b></div>
    <div class="row">Longest drift<b>${race.bestDrift.toFixed(1)} m</b></div>
    <div class="row">Clean 360° spins<b>${race.rotations}</b></div>
    <div class="row">Damage<b>${Math.round(race.drivers[0].damage*100)}%</b></div>
    <div class="row">Impacts<b>${race.hits}</b></div>
    <button id="next" class="primary">Next · ${nextName}</button>
    <button class="secondary" id="results-challenges">${chBtnLabel}</button>
    <button class="secondary" id="results-garage">Garage · $${prefs.money}</button>
    <button class="secondary" id="retry">Race again</button>
    <button class="secondary" id="exit">Circuit select</button>`,planet.name+'  /  '+race.place+' of '+race.drivers.length)
  $('next').onclick=()=>{prefs.course=next.id;save();start()}
  $('results-challenges').onclick=()=>challengesModal(race.newlyCompleted?.[0]?.scope||'daily')
  $('results-garage').onclick=()=>garage()
  $('retry').onclick=start;$('exit').onclick=()=>home('track')
}
function setHudText(id,key,val){
  if(hudCache[key]!==val){hudCache[key]=val;el(id).textContent=val}
}
function setHudHidden(id,key,val){
  if(hudCache[key]!==val){hudCache[key]=val;el(id).hidden=val}
}
function setHudToggle(id,cls,key,val){
  if(hudCache[key]!==val){hudCache[key]=val;el(id).classList.toggle(cls,val)}
}
function setHudBar(node,key,ratio){
  const q=Math.round(clamp(ratio,0,1)*500)/500
  if(hudCache[key]!==q){hudCache[key]=q;node.style.transform='scaleX('+q+')'}
}
function minimap(){
  const t=getTrackMaps(race.planet?.id||prefs.planet)[race.track.id]
  map.clearRect(0,0,320,256)
  const canCacheBg=typeof document.createElement==='function'&&typeof map.drawImage==='function'
  if(canCacheBg){
    if(!t.bgCanvas){
      const c=document.createElement('canvas')
      c.width=320;c.height=256
      const bg=c.getContext?.('2d')
      if(bg){
        if(!t.path2d)t.path2d=new Path2D(t.path)
        bg.save();bg.scale(2.4,2.4);bg.translate(3,3)
        bg.lineJoin='round'
        bg.shadowColor='#000';bg.shadowBlur=5;bg.shadowOffsetY=2
        bg.lineWidth=6;bg.strokeStyle='#10151ac9';bg.stroke(t.path2d)
        bg.shadowColor='transparent';bg.shadowBlur=0;bg.shadowOffsetY=0
        bg.lineWidth=2.4;bg.strokeStyle='#cacdd1';bg.stroke(t.path2d)
        bg.restore()
        t.bgCanvas=c
      }
    }
    if(t.bgCanvas)map.drawImage(t.bgCanvas,0,0)
  }
  map.save();map.scale(2.4,2.4);map.translate(3,3)
  if(!t.bgCanvas){
    if(!t.path2d)t.path2d=new Path2D(t.path)
    map.lineJoin='round';map.lineWidth=6;map.strokeStyle='#10151ac9'
    map.stroke(t.path2d);map.lineWidth=2.4;map.strokeStyle='#cacdd1';map.stroke(t.path2d)
  }
  const track=race.track,p=race.drivers[0],ps=p.s,pEnd=ps+220
  const minX=t.minX,minZ=t.minZ,scale=t.scale,ox=t.ox,oz=t.oz
  const sm=race.staticMinimap
  const pads=race.boostPads||[]
  if(sm){
    const smPads=sm.pads
    for(let i=0;i<smPads.length;i++){
      const sp=smPads[i]
      if(sp.s<ps||sp.s>pEnd||pads[sp.idx]?.cooldown>0)continue
      const x=sp.x,y=sp.y
      map.fillStyle='#38d9ff'
      map.beginPath();map.moveTo(x,y-2.8);map.lineTo(x+2.8,y);map.lineTo(x,y+2.8);map.lineTo(x-2.8,y);map.closePath();map.fill()
    }
    const smHaz=sm.hazards
    for(let i=0;i<smHaz.length;i++){
      const sh=smHaz[i]
      if(sh.slider){
        const h=sh.h
        if(h.s<ps||h.s>pEnd)continue
        const pt=track.at(h.s,hazardLane(h,race.time))
        map.fillStyle='#ff4b3d'
        map.fillRect((pt.x-minX)*scale+ox-2,(pt.z-minZ)*scale+oz-2,4,4)
      }else{
        if(sh.s<ps||sh.s>pEnd)continue
        map.fillStyle=sh.color
        map.fillRect(sh.x-2,sh.y-2,4,4)
      }
    }
    const gp=sm.gates[Math.min(p.gate,sm.gates.length-1)]
    map.strokeStyle='#ff6828';map.lineWidth=1.6
    map.beginPath();map.arc(gp[0],gp[1],4.4,0,Math.PI*2);map.stroke()
  }else{
    for(let i=0;i<pads.length;i++){
      const pad=pads[i]
      if(pad.cooldown>0||pad.s<ps||pad.s>pEnd)continue
      const pt=track.at(pad.s,pad.lane)
      const x=(pt.x-minX)*scale+ox,y=(pt.z-minZ)*scale+oz
      map.fillStyle='#38d9ff'
      map.beginPath();map.moveTo(x,y-2.8);map.lineTo(x+2.8,y);map.lineTo(x,y+2.8);map.lineTo(x-2.8,y);map.closePath();map.fill()
    }
    for(let i=0;i<track.hazards.length;i++){
      const h=track.hazards[i]
      if(h.s<ps||h.s>pEnd)continue
      const pt=track.at(h.s,hazardLane(h,race.time))
      map.fillStyle=h.type==='slider'?'#ff4b3d':'#ffbc50'
      map.fillRect((pt.x-minX)*scale+ox-2,(pt.z-minZ)*scale+oz-2,4,4)
    }
    const gpt=track.at(Math.min(track.length-15,(p.gate+1)*track.length/track.gates))
    map.strokeStyle='#ff6828';map.lineWidth=1.6
    map.beginPath();map.arc((gpt.x-minX)*scale+ox,(gpt.z-minZ)*scale+oz,4.4,0,Math.PI*2);map.stroke()
  }
  const drivers=race.drivers
  for(let i=drivers.length-1;i>=0;i--){
    const d=drivers[i]
    if(d.finish||d.missed)continue
    const x=(d.x-minX)*scale+ox,y=(d.z-minZ)*scale+oz
    map.save();map.translate(x,y)
    map.fillStyle=d.i?(d.boosting?'#38d9ff':'white'):'#ff531a';map.strokeStyle='#111';map.lineWidth=1
    map.beginPath()
    if(d.i)map.arc(0,0,2.75,0,Math.PI*2)
    else{map.rotate(d.yaw);map.moveTo(0,-7);map.lineTo(5,5);map.lineTo(0,3);map.lineTo(-5,5);map.closePath()}
    map.fill();map.stroke();map.restore()
  }
  map.restore()
}
function render(dt){
  const p=race.drivers[0],t=race.track,time=race.time
  view.draw(race,dt,prefs.camera,keys.has('KeyB'))
  if(race.mode==='trial'){
    setHudText('position','pos',trialBestText)
    setHudToggle('timer','over-pb','overPb',Boolean(trialBestNum&&time>trialBestNum))
  }else{
    setHudText('position','pos',race.place)
    setHudToggle('timer','over-pb','overPb',false)
  }
  setHudText('checkpoint','cp',pad(p.gate)+' / '+t.gates)
  setHudText('timer','timer',clock(Math.max(0,time)))
  setHudText('speed','speed',Math.round(roadSpeed(p)*3.6))
  setHudBar(el('speed-bar'),'speedScale',(p.rpm-850)/(7580-850))
  setHudToggle('speed-bar','redline','redline',p.rpm>6550)
  setHudText('gear','gear',gearLabel(p))
  setHudText('loss','loss',Math.round(100*p.damage)+'%')
  setHudToggle('condition','hit','hit',p.impact>.06)
  setHudToggle('condition','critical','critical',p.damage>.64)
  for(let i=0;i<ZONES.length;i++){
    const zone=ZONES[i],loss=p.zones[zone]
    const fill=loss>.6?'#ff3728':loss>.18?'#ff8c32':loss>0?'#ffda80':'#c7cec9'
    const k='z_'+zone
    if(hudCache[k]!==fill){hudCache[k]=fill;el(zone).style.fill=fill}
  }
  setHudText('grounded','grounded',p.air?'Airborne':p.damage>=.9?'Power limited':p.wheelSlip>.25&&p.throttle?'Wheelspin':p.normalLoad<.72?'Low load':prefs.assist?'Grip assist':'Natural grip')
  const bh=boostHudState(p)
  setHudBar(el('boost-bar'),'boostScale',bh.pct/100)
  setHudToggle('boost-bar','active','boostAct',bh.active)
  setHudToggle('boost-bar','charging','boostChg',bh.charging)
  setHudText('boost-label','boostLbl',bh.label)
  setHudHidden('drift','driftHidden',!p.drifting)
  if(p.drifting)setHudText('drift','driftText','Drift  /  '+Math.round(Math.abs(p.slip)*180/Math.PI)+'°  ·  '+Math.floor(p.driftDistance)+' m')
  setHudBar(el('progress').firstElementChild,'progScale',p.s/(t.length-15))
  const count=time<0?String(Math.ceil(-time)):time<.8?'GO!':''
  if(hudCache.count!==count){
    hudCache.count=count
    if(count)audio.beep(time<0?440:880,.22)
    el('countdown').textContent=count
  }
  setHudToggle('recovery','fade','recFade',p.missed>0&&p.missed<.68)
  const wrong=Math.cos(p.yaw-t.at(p.s).yaw)*p.v<-1
  $('stunt').textContent=p.air?'AIR  /  '+p.air.toFixed(2)+' S'+(Math.abs(p.rotation)>.2?'  /  '+Math.round(Math.abs(p.rotation)*180/Math.PI)+'°':''):wrong?'WRONG WAY':time<race.until?race.notice:''
  const showSplit=race.mode==='trial'&&race.splitLabel&&time<race.splitUntil
  setHudHidden('split-delta','splitHidden',!showSplit)
  if(showSplit){
    setHudText('split-delta','splitText',race.splitLabel)
    setHudToggle('split-delta','ahead','splitAhead',race.splitAhead===true)
    setHudToggle('split-delta','behind','splitBehind',race.splitAhead===false)
  }
  minimap()
}
function loop(now){
  requestAnimationFrame(loop)
  const dt=clamp((now-last)/1000,0,.15);last=now
  if(mode==='garage')view.displayGarage(now/1000)
  if(mode!=='race')return
  const input={gas:+keys.has('KeyW'),reverse:+keys.has('KeyS'),steer:+keys.has('KeyD')-keys.has('KeyA'),brake:keys.has('Space'),drift:keys.has('ShiftLeft')||keys.has('ShiftRight'),boost:boostHeld||keys.has('BoostTouch')}
  acc+=dt
  while(acc>=step&&!race.drivers[0].finish){tick(race,input);acc-=step}
  if(race.mode==='trial'){
    const p=race.drivers[0]
    race.ghostRecorder?.sample(race.time,p)
    race.ghostPose=sampleGhostPose(race.pbGhost,race.time)
    const split=race.splitTracker?.recordGate(p.gate,race.time)
    if(split?.label){
      race.splitLabel=split.label
      race.splitAhead=split.ahead
      race.splitUntil=race.time+1.8
    }
  }
  render(dt)
  audio.drive(race.drivers[0])
  syncMusic()
  if(now-lastAudioSync>=250){lastAudioSync=now;syncAudioAttr()}
  if(race.drivers[0].finish)finish()
}
async function fullscreen(){
  try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}
  catch{toast('Fullscreen is unavailable in this browser')}
}
const remap={ArrowUp:'KeyW',ArrowDown:'KeyS',ArrowLeft:'KeyA',ArrowRight:'KeyD'}
addEventListener('keydown',e=>{
  if(e.metaKey||e.ctrlKey||e.altKey)return
  if(prefs.sound&&(!audio.ctx||audio.ctx.state!=='running'))unlockAudio()
  const code=remap[e.code]||e.code
  if(mode==='race'&&['KeyW','KeyA','KeyS','KeyD','Space','ShiftLeft','ShiftRight','KeyB'].includes(code)){
    e.preventDefault();keys.add(code)
  }
  if(e.repeat)return
  if(code==='Escape'){
    if(!$('modal').hidden)close()
    else if(mode==='race')pause()
    else if(mode==='menu'&&menuStep==='track'){menuStep='planet';syncMenuStep();renderPlanets();audio.beep(360,.06)}
    return
  }
  if(code==='KeyM')sound()
  if(code==='KeyF')fullscreen()
  if(mode==='race'){
    if(code==='KeyR'&&race.time>0)recover(race)
    if(code==='KeyC'){prefs.camera=(prefs.camera+1)%3;save()}
    if(code==='KeyP')pause()
  }else if(mode==='menu'&&$('modal').hidden){
    if(menuStep==='planet'){
      if(code==='Enter'&&document.activeElement===document.body){menuStep='track';syncMenuStep();cards();audio.beep(480,.07)}
      if(code==='KeyA'||code==='KeyD'){
        const idx=Math.max(0,planets.findIndex(p=>p.id===prefs.planet))
        prefs.planet=planets[(idx+(code==='KeyA'?planets.length-1:1))%planets.length].id
        if(!isTrackUnlocked(prefs,prefs.course,prefs.planet))prefs.course=0
        renderPlanets();save();syncMusic()
      }
    }else{
      if(code==='Enter'&&document.activeElement===document.body)start()
      const stepBy=code==='KeyA'?-1:code==='KeyD'?1:code==='KeyW'?-3:code==='KeyS'?3:0
      if(stepBy){
        let next=(prefs.course+stepBy+circuits.length)%circuits.length
        for(let tries=0;tries<circuits.length&&!isTrackUnlocked(prefs,next,prefs.planet);tries++){
          next=(next+Math.sign(stepBy)+circuits.length)%circuits.length
        }
        if(isTrackUnlocked(prefs,next,prefs.planet)){prefs.course=next;cards();save();syncMusic()}
      }
    }
  }
})
addEventListener('keyup',e=>keys.delete(remap[e.code]||e.code))
addEventListener('pointerdown',e=>{
  if(prefs.sound&&(!audio.ctx||audio.ctx.state!=='running'))unlockAudio()
  if(e.button===0&&mode==='race'&&$('modal').hidden&&!e.target?.closest?.('button'))boostHeld=true
})
addEventListener('click',()=>{
  if(prefs.sound&&(!audio.ctx||audio.ctx.state!=='running'))unlockAudio()
})
addEventListener('touchstart',()=>{
  if(prefs.sound&&(!audio.ctx||audio.ctx.state!=='running'))unlockAudio()
},{passive:true})
addEventListener('pointerup',e=>{if(e.button===0)boostHeld=false})
addEventListener('pointercancel',()=>{boostHeld=false})
addEventListener('blur',()=>{keys.clear();boostHeld=false;pause()})
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();syncMusic()})
addEventListener('resize',()=>view?.resize())
for(const b of document.querySelectorAll('[data-key]')){
  b.onpointerdown=e=>{e.preventDefault();unlockAudio();b.setPointerCapture(e.pointerId);keys.add(b.dataset.key)}
  b.onlostpointercapture=b.onpointercancel=b.onpointerup=()=>keys.delete(b.dataset.key)
  b.oncontextmenu=e=>e.preventDefault()
}
$('modal').onclick=e=>{if(e.target===$('modal')&&mode!=='garage')close()}
document.querySelector('.close').onclick=close
$('world').onpointerdown=e=>{
  if(mode!=='garage')return
  garageDrag={id:e.pointerId,x:e.clientX,y:e.clientY}
  $('world').classList.add('dragging')
  $('world').setPointerCapture?.(e.pointerId)
}
$('world').onpointermove=e=>{
  if(mode!=='garage'||!garageDrag||e.pointerId!==garageDrag.id)return
  view?.dragGarage?.(e.clientX-garageDrag.x,e.clientY-garageDrag.y)
  garageDrag.x=e.clientX;garageDrag.y=e.clientY
}
$('world').onpointerup=$('world').onpointercancel=$('world').onlostpointercapture=()=>{
  garageDrag=null;$('world').classList.remove('dragging')
}
$('touch-cam').onclick=()=>{prefs.camera=(prefs.camera+1)%3;save();toast('Camera: '+['Chase','Wide','Hood'][prefs.camera]);audio.beep(460,.06)}
$('touch-recover').onclick=()=>{if(mode==='race'&&race.time>0){recover(race);audio.beep(340,.08)}}
$('play').onclick=()=>{if(prefs.gameMode!=='race'){prefs.gameMode='race';save();syncMode();cards();syncMusic();audio.beep(480,.07)}(menuStep==='planet'?document.querySelector('.planet-card.selected'):document.querySelector('.course.selected'))?.focus?.()}
$('trials').onclick=()=>{if(prefs.gameMode!=='trial'){prefs.gameMode='trial';save();syncMode();cards();syncMusic();audio.beep(540,.07)}(menuStep==='planet'?document.querySelector('.planet-card.selected'):document.querySelector('.course.selected'))?.focus?.()}
$('back-planets').onclick=()=>{menuStep='planet';syncMenuStep();renderPlanets();audio.beep(360,.06)}
$('start').onclick=()=>{if(menuStep==='planet'){menuStep='track';syncMenuStep();renderPlanets();cards();audio.beep(480,.07)}else start()};$('pause').onclick=()=>pause();$('challenges').onclick=()=>challengesModal();$('garage').onclick=()=>garage();$('wallet').onclick=()=>garage()
$('settings').onclick=settings;$('how').onclick=help;$('sound').onclick=sound;$('fullscreen').onclick=fullscreen
syncAudio();home('planet');requestAnimationFrame(loop)
