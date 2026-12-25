import * as T from 'three';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {revRPM} from './engine.js';

// Compact column bracket. Local positive Z points toward the driver.
export function createProfec(car){
  const unit=new T.Group();
  unit.name='GReddy-Profec';
  unit.position.set(-.356,.737,.373);
  unit.rotation.set(.255,Math.PI,0);
  car.add(unit);
  const finish=(color,metalness=.23)=>new T.MeshStandardMaterial({color,metalness,roughness:.36});
  const black=finish(0x15171d),edge=finish(0x41434b),alloy=finish(0xd0cbc4,.45),blue=finish(0x343679);
  function add(geo,mat,x,y,z){
    const mesh=new T.Mesh(geo,mat);
    mesh.position.set(x,y,z);mesh.name='profec-part';unit.add(mesh);return mesh;
  }
  const box=(w,h,d,r,...args)=>add(new RoundedBoxGeometry(w,h,d,2,r),...args);
  const disc=(radius,h,...args)=>{
    const m=add(new T.CylinderGeometry(radius,radius,h,40),...args);m.rotation.x=Math.PI/2;return m;
  };
  box(.043,.024,.014,.002,black,.008,0,0);
  box(.022,.017,.012,.003,edge,-.018,0,0);
  box(.030,.003,.020,.001,black,0,-.014,-.004);
  box(.011,.008,.009,.001,edge,0,-.012,-.002);
  disc(.0106,.009,black,-.021,0,.004);
  disc(.0098,.004,blue,-.021,0,.009);
  disc(.0085,.004,alloy,-.021,0,.011);
  const dial=new T.ShaderMaterial({
    vertexShader:'varying vec2 v; void main(){v=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec2 v; void main(){
      float a=atan(v.y,v.x),r=length(v);
      float silver=.57+.23*cos(2.*a+1.2)+.10*cos(4.*a+2.4)+.035*sin(r*116.);
      silver+=.17*smoothstep(.88,.96,r);
      gl_FragColor=vec4(vec3(1.,.962,.89)*silver,1.);
      #include <colorspace_fragment>
    }`
  });
  add(new T.CircleGeometry(.00845,48),dial,-.021,0,.0131);
  for(let j=0;j<2;j++)disc(.0025,.002,blue,-.008,j?.0033:-.0033,.007);
  for(const x of [-.003,.027])for(const y of [-.010,.010])disc(.00078,.0005,alloy,x,y,.0072);
  const canvas=globalThis.document?.createElement?.('canvas');
  if(canvas){canvas.width=640;canvas.height=400;}
  const ctx=canvas?.getContext('2d');
  const tex=ctx?new T.CanvasTexture(canvas):null;
  if(tex){tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=8;}
  const face=new T.MeshBasicMaterial({map:tex,color:tex?0xffffff:0x14161a,toneMapped:false});
  add(new T.PlaneGeometry(.031,.0194),face,.012,0,.0073);
  const glow=new T.PointLight(0x62dfff,0,.42,1.6);
  glow.name='profec-glow';glow.position.set(0,.016,.042);unit.add(glow);
  let psi=false,last='',peak=0;
  function update(power,running,t,now){
    glow.intensity=power ? .013 : 0;
    const spool=T.MathUtils.smoothstep(t,.55,7.3)*(1-T.MathUtils.smoothstep(t,7.32,8.1));
    // Simulated gauge pressure in bar, including overrun vacuum.
    const bar=running?-.56+.015*Math.sin(now*.003)+1.96*spool-(t>8.1 ? .12*(revRPM(t)-850)/6500:0):0;
    if(!power)peak=0;
    peak=Math.max(peak,bar);
    const format=v=>psi?(v*14.504).toFixed(1):v.toFixed(2);
    const key=[power,psi,format(bar),format(peak)].join('/');
    if(!ctx||key===last)return;
    last=key;
    ctx.fillStyle='#090c10';ctx.fillRect(0,0,640,400);
    ctx.textAlign='center';ctx.fillStyle='#b3bbc2';ctx.font='italic bold 49px Arial';ctx.fillText('Profec',330,47);
    ctx.save();ctx.translate(622,199);ctx.rotate(Math.PI/2);ctx.font='italic bold 48px Arial';ctx.fillText('GReddy',0,0);ctx.restore();
    ctx.fillStyle=power?'#48dcf6':'#17232a';ctx.fillRect(8,69,558,311);
    if(power){
      ctx.fillStyle='#05202d';ctx.font='bold 50px monospace';ctx.fillText('BOOST   HI',272,125);
      ctx.font='bold 191px monospace';ctx.fillText(format(bar),286,286,530);
      ctx.font='bold 39px monospace';ctx.fillText('PK '+format(peak)+'   '+(psi?'PSI':'x100kPa'),285,362,524);
      ctx.fillRect(18,303,Math.max(0,535*bar/1.5),10);
    }
    tex.needsUpdate=true;
  }
  return {update,toggle(){psi=!psi;return psi?'PSI':'×100 kPa';}};
}
