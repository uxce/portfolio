import {s14ToBay,bayToS14,parkedAt,inS14} from './parking.js';
import * as T from 'three';

// Sample solid surfaces at body height once. A padded floor map lets the
// visitor slide along walls without doing a scene raycast on every step.
export function walkMap(roots,level=0,transform=null){
  const scale=20,w=276,h=300;
  const at=(x,z)=>Math.round((x+6.8)*scale)+w*Math.round((z+9)*scale);
  const grid=new Uint8Array(w*h);
  const a=new T.Vector3(),b=a.clone(),c=a.clone();
  function line(p,q){
    const n=Math.max(1,Math.ceil(Math.max(Math.abs(p.x-q.x),Math.abs(p.z-q.z))*scale));
    for(let i=0;i<=n;i++){
      const t=i/n,y=p.y+(q.y-p.y)*t;
      if(y>(level ? .18 : .10)&&y<1.79)grid[at(p.x+(q.x-p.x)*t,p.z+(q.z-p.z)*t)]=1;
    }
  }
  for(const root of roots){
    root.updateMatrixWorld(true);
    root.traverse(o=>{
      if(!o.isMesh)return;
      const {attributes:{position:v},index}=o.geometry;
      const local=transform?new T.Matrix4().multiplyMatrices(transform,o.matrixWorld):o.matrixWorld;
      const read=(i,p)=>p.fromBufferAttribute(v,index?index.getX(i):i).applyMatrix4(local).setY(p.y-level);
      for(let i=0;i<(index||v).count;i+=3){
        read(i,a);read(i+1,b);read(i+2,c);
        if(Math.max(a.y,b.y,c.y)<.1||Math.min(a.y,b.y,c.y)>1.79)continue;
        if(Math.min(a.z,b.z,c.z)>5.1||Math.max(a.z,b.z,c.z)<-8.6)continue;
        line(a,b);line(b,c);line(c,a);
      }
    });
  }
  const padded=grid.slice();
  for(let k=0;k<grid.length;k++)if(grid[k]){
    for(let i=-4;i<=4;i++)for(let j=-4;j<=4;j++)if(i*i+j*j<=17)padded[k+i+j*w]=1;
  }
  return (x,z)=>x> -5.68&&x<6.01&&z> -8.15&&z<4.87&&!padded[at(x,z)]
    && (level>0 || (transform ? !inS14(x,z) : !(Math.abs(x)<1.14 && z> -2.48 && z<2.56)));
}

// The twelve treads run toward negative Z along the right wall.
// Follow their incline continuously, with a separate map for the mezzanine.
export function garageFloor(roots,transform=null,hasCoupe=false){
  const coupePresent = typeof hasCoupe === "function" ? hasCoupe : () => hasCoupe;
  const lower=walkMap(roots,0,transform),upper=walkMap(roots,2.23,transform);
  return (x,z,height)=>{
    let y;
    // Include flat aprons beyond the padded tread and railing geometry.
    if(x>=4.83 && x<=6.01 && z<=-.55 && z>=-5.65){
      y=2.23*T.MathUtils.clamp((-.87-z)/4.18,0,1);
    }else if(height>1.1){
      if(x< -4.95||z> -3.22||(x>4.25&&z> -5.30)||!upper(x,z))return null;
      y=2.23;
    }else{
      if((coupePresent()&&parkedAt(x,z))||!lower(x,z))return null;
      y=0;
    }
    return Math.abs(y-height)<.065?y:null;
  };
}

export function createWalk({camera,cameraRig,canvas,roots,shot,blocked,hasCoupe=false}){
  const button=document.createElement('button'),pad=document.createElement('div');
  button.type='button';
  button.className='walkToggle';
  pad.className='walkPad';
  pad.append(document.createElement('span'));
  button.hidden=pad.hidden=true;
  document.body.append(button,pad);
  const keys=new Set(),stick=new T.Vector2(),velocity=new T.Vector2(),input=new T.Vector2();
  const localEye=new T.Vector3(),delta=new T.Vector3();
  const rot=new T.Euler(0,0,0,'YXZ');
  const state=cameraRig.getState;
  let free,active=false,last=0,drag=null,touch=null;
  function reset(){
    keys.clear();
    drag=touch=null;
    velocity.set(0,0);
    stick.set(0,0);
    pad.firstChild.style.transform='';
  }
  window.addEventListener('blur',reset);
  cameraRig.onTransitionStart(()=>{reset();active=false;});
  function toggle(){
    if(blocked())return;
    if(state()==='walk'){
      cameraRig.beginTransition(shot.startPos,shot.startTarget,'exterior',{duration:1});
      return;
    }
    if(!['exterior','freelook'].includes(state()))return;
    free??=garageFloor(roots,s14ToBay,hasCoupe);
    const a=Math.atan2(camera.position.x,camera.position.z);
    for(let i=0;i<66;i++){
      const angle=a+Math.ceil(i/2)*.1*(i%2?-1:1);
      const pos=new T.Vector3(3.32*Math.sin(angle),1.62,3.32*Math.cos(angle));
      localEye.copy(pos).applyMatrix4(s14ToBay);
      if(free(localEye.x,localEye.z,0)===null)continue;
      cameraRig.beginTransition(pos,new T.Vector3(0,.72,0),'walk',{duration:920});
      return;
    }
  }
  button.onclick=toggle;
  window.addEventListener('keydown',e=>{
    if(e.ctrlKey||e.metaKey||e.altKey||e.shiftKey||blocked()||e.target.closest?.('textarea,input,select,[contenteditable]'))return;
    if(e.code==='KeyG'||(e.key==='Escape'&&state()==='walk')){
      if(!e.repeat)toggle();
    }else if(state()==='walk'&&/^(Key[WASD]|Arrow(Up|Down|Left|Right))$/.test(e.code)){
      keys.add(e.code);
      e.preventDefault();
    }
  },true);
  window.addEventListener('keyup',e=>keys.delete(e.code));
  canvas.addEventListener('pointerdown',e=>{
    if(!active||blocked()||drag||e.button!==0)return;
    drag={id:e.pointerId,x:e.clientX,y:e.clientY};
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove',e=>{
    if(drag?.id!==e.pointerId||blocked())return;
    const speed=2.6/Math.max(320,canvas.clientHeight);
    rot.y-=(e.clientX-drag.x)*speed;
    rot.x=T.MathUtils.clamp(rot.x-(e.clientY-drag.y)*speed,-1.47,1.47);
    drag.x=e.clientX;drag.y=e.clientY;
  });
  canvas.addEventListener('lostpointercapture',e=>{if(drag?.id===e.pointerId)drag=null;});
  function steer(e){
    if(touch!==e.pointerId)return;
    const r=pad.getBoundingClientRect();
    stick.set(e.clientX-r.left-r.width/2,e.clientY-r.top-r.height/2).divideScalar(32).clampLength(0,1);
    pad.firstChild.style.transform='translate('+stick.x*32+'px,'+stick.y*32+'px)';
  }
  pad.onpointerdown=e=>{
    if(touch!==null)return;
    touch=e.pointerId;pad.setPointerCapture(touch);steer(e);
  };
  pad.onpointermove=steer;
  pad.onlostpointercapture=e=>{
    if(touch!==e.pointerId)return;
    touch=null;stick.set(0,0);pad.firstChild.style.transform='';
  };
  const held=(a,b)=>Number(keys.has(a)||keys.has(b));
  function update(now){
    const dt=Math.min(.05,(now-last)/1000);
    last=now;
    const walking=state()==='walk';
    button.hidden=!['walk','exterior','freelook'].includes(state())||blocked();
    pad.hidden=button.hidden||!walking;
    const label=walking?'Exit walk [Esc]':'Walk garage [G]';
    if(button.textContent!==label)button.textContent=label;
    if(!walking)return;
    if(button.hidden){reset();return;}
    if(!active){rot.setFromQuaternion(camera.quaternion,'YXZ');rot.z=0;active=true;}
    camera.rotation.copy(rot);
    input.set(held('KeyD','ArrowRight')-held('KeyA','ArrowLeft'),
              held('KeyS','ArrowDown')-held('KeyW','ArrowUp')).add(stick).clampLength(0,1);
    const s=Math.sin(rot.y),c=Math.cos(rot.y),p=camera.position;
    input.set(c*input.x+s*input.y,c*input.y-s*input.x).multiplyScalar(1.65);
    velocity.lerp(input,1-Math.exp(-15*dt));
    localEye.copy(p).applyMatrix4(s14ToBay);
    delta.set(velocity.x*dt,0,velocity.y*dt).applyMatrix4(s14ToBay);
    const m=s14ToBay.elements;
    walkStep(free,localEye,delta.x-m[12],delta.z-m[14]);
    p.copy(localEye).applyMatrix4(bayToS14);
  }
  return {update};
}

// Slide down the rails even when walking diagonally into them. Guide the
// last few centimeters at either entrance without snapping the camera.
export function walkStep(free,p,dx,dz){
  const n=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.035));
  for(let i=0;i<n;i++){
    const z=p.z+dz/n;
    let x=p.x+dx/n;
    if(p.x>=4.83 && p.x<=6.01 && p.z< -.55 && p.z> -5.66 && Math.abs(dx)<=Math.abs(dz)){
      const lateral=dx/n;
      x=p.x+Math.max(Math.min(0,5.06-p.x),Math.min(Math.max(0,5.78-p.x),lateral));
    }
    const entering=(dz<0 && p.z> -1.1 && p.z< -.25 && p.y<1.75)||
      (dz>0 && p.z< -4.85 && p.z> -5.95 && p.y>3.7);
    if(entering && p.x>=4.67 && p.x<5.04 && dx>=-Math.abs(dz)){
      x=p.x+Math.min(5.04-p.x,Math.max(dx,Math.abs(dz)*.8)/n);
    }
    const hx=free(x,p.z,p.y-1.62);
    if(hx!==null){p.x=x;p.y=1.62+hx;}
    const hz=free(p.x,z,p.y-1.62);
    if(hz!==null){p.z=z;p.y=1.62+hz;}
  }
}
