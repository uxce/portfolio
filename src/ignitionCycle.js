// Accessory power and engine motion are independent. A click after a hold
// must never reach the switch again and turn the engine straight back off.
export const HOLD_MS=1350;
export function ignitionCycle(change){
  let state='off', since=0;
  function set(next,now){
    const previous=state;
    state=next;since=now;
    change(next,previous,now);
  }
  function update(now){
    if(state==='cranking'&&now-since>=HOLD_MS)set('running',now);
  }
  return {
    get state(){return state;},
    get powered(){return state!=='off';},
    click(now){
      if(state==='off')set('accessory',now);
      else if(state==='running')set('off',now);
    },
    begin(now){if(state==='accessory')set('cranking',now);},
    release(now){update(now);if(state==='cranking')set('accessory',now);},
    cancel(now){if(state==='cranking')set('accessory',now);},
    off(now){if(state!=='off')set('off',now);},
    update
  };
}
