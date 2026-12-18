export const clamp=(x,l=0,h=1)=>Math.min(h,Math.max(x,l))
// Loop pitch follows the crank, not road speed. Detuning and loading are
// independent, so lifting the throttle opens up the sound of the drivetrain.
export function mix(d){
  const rpm=d.rpm, rev=clamp((rpm-850)/6700)
  const load=d.braking?.02:d.throttle
  const cut=d.shift>.055?.38:1
  const cross=clamp((rpm-1550)/1350)
  const ratio=d.model.pitchRatio||1
  const road=d.air?0:clamp(Math.hypot(d.v,d.side)/41)
  return {
    lowRate:ratio*clamp(rpm/1290,.68,2.25),
    highRate:ratio*clamp(rpm/3380,.48,2.32),
    low:Math.sqrt(1-cross)*(.15+load*.13)*cut,
    high:Math.sqrt(cross)*(.16+load*.21+rev*.075)*cut,
    growl:ratio*(.52+rpm/5300),
    intake:(.05+.19*load)*(.33+rev)*cut,
    filter:650+rev*900+load*2300,
    road, skid:road*clamp(Math.abs(d.side)*.24+(d.braking?.55:0)+(d.wheelSlip||0)*.45),
    grit:d.scrape, boost:d.boostFlame||0
  }
}

