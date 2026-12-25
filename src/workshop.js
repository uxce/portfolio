import {s14ToBay} from './parking.js';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const V=(x,y,z)=>new T.Vector3(x,y,z),pi=Math.PI;
const steel=(color,metalness=.4,roughness=.43)=>new T.MeshStandardMaterial({color,metalness,roughness});
const ink=color=>new T.MeshBasicMaterial({color,toneMapped:false});
const iron=steel(0x323941),black=steel(0x13171b,.14),red=steel(0x782626,.42,.59),silver=steel(0xb8b8ac,.63);
function put(parent,obj,x,y,z,ry=0){parent.add(obj);obj.position.set(x,y,z);obj.rotation.y=ry;return obj;}
const group=(p,...a)=>put(p,new T.Group(),...a);
const mesh=(p,g,m,...a)=>put(p,new T.Mesh(g,m),...a);
const box=(p,w,h,d,m,...a)=>mesh(p,new T.BoxGeometry(w,h,d),m,...a);
const face=(p,w,h,m,...a)=>mesh(p,new T.PlaneGeometry(w,h),m,...a);
const disc=(p,r,d,m,...a)=>{const o=mesh(p,new T.CylinderGeometry(r,r,d,32),m,...a);o.rotation.x=pi/2;return o};
function art(w,h,draw){
  const c=document.createElement('canvas');c.width=w;c.height=h;
  const g=c.getContext('2d');
  const rect=(color,...args)=>{g.fillStyle=color;g.fillRect(...args)};
  const label=(text,x,y,size,color='#e8e6db',style='bold',font='monospace')=>{
    g.fillStyle=color;g.font=style+' '+size+'px '+font;g.fillText(text,x,y);
  };
  draw(g,rect,label);
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  return new T.MeshBasicMaterial({map,toneMapped:false,side:T.DoubleSide});
}
function shadow(p,x,z,w,d){
  const m=art(128,128,(g,rect)=>{const grad=g.createRadialGradient(64,64,0,64,64,64);
    grad.addColorStop(0,'#000e');grad.addColorStop(.54,'#0009');grad.addColorStop(1,'#0000');rect(grad,0,0,128,128)});
  m.transparent=true;m.depthWrite=false;
  face(p,w,d,m,x,.004,z).rotation.x=-pi/2;
}
// Snapshot the original meshes in vehicle space so the stand never follows the hood.
function copy(car,name,parent,offset){
  const src=car.getObjectByName(name);if(!src)return;
  const o=new T.Mesh(src.geometry,src.material);
  o.matrixAutoUpdate=false;
  o.matrix.makeTranslation(...offset).multiply(car.matrixWorld.clone().invert()).multiply(src.matrixWorld);
  parent.add(o);
}
function parts(p,car){
  const stand=group(p,-4.48,0,3.61,2.09);
  shadow(stand,0,0,1.5,1.6);
  for(const x of [-.29,.29]){
    box(stand,.065,.075,.89,red,x,.118,0);
    for(const z of [-.35,.35])disc(stand,.048,.042,black,x,.052,z);
  }
  box(stand,.64,.08,.09,red,0,.14,-.32);
  box(stand,.09,.88,.085,red,0,.61,-.32);
  disc(stand,.087,.24,iron,0,.95,-.31);
  box(stand,.50,.026,.025,silver,.12,1,-.46);
  const engine=group(stand,0,.93,.08);engine.rotation.z=-.12;
  for(const id of ['sr20base','black1','grey','logo','brushed_metal','black2','SR20_TOP','turbine','turboisolation'])
    copy(car,'SR20_'+id,engine,[-.025,-.435,-1.27]);
  disc(engine,.069,.043,black,.01,-.113,.314);disc(engine,.031,.049,silver,.01,-.113,.314);
  // Stand the four wheels on the original top rack, clear of the cartons.
  const tires=group(p,-3.82,1.622,4.654);
  for(let i=0;i<4;i++){
    const wheel=group(tires,(i-1.5)*.352,.32,0);
    for(const name of ['Object_428','Rim','Rim_polished'])copy(car,name,wheel,[-.78,-.32,-1.322]);
  }
  for(const z of [-.17,.17])box(tires,1.49,.042,.04,iron,0,.022,z);
}
function cabinetLaptop(p,room){
  // Locate the original left-wall countertop in the garage asset.
  room.updateMatrixWorld(true);
  const probe=new T.Raycaster(V(-5.422,1.49,1.015),V(0,-1,0),0,.78);
  const contact=probe.intersectObject(room,true)[0];
  const height=contact?contact.point.y-room.position.y:.9314;
  const base=group(p,-5.422,height+.0006,1.015,pi/2+.145);
  base.name='Cabinet laptop';
  shadow(base,0,0,.64,.435);
  const laptop=group(base,0,.012,0);
  const casework=steel(0x282929,.18,.64);
  const bevel=(p,w,h,d,r,m,...xyz)=>mesh(p,new RoundedBoxGeometry(w,h,d,2,r),m,...xyz);
  bevel(laptop,.411,.022,.279,.006,casework,0,0,0);
  for(const x of [-.151,.151]){
    const hinge=mesh(laptop,new T.CylinderGeometry(.009,.009,.067,14),iron,x,.014,-.128);
    hinge.rotation.z=pi/2;
  }
  const lid=group(laptop,0,.015,-.128);lid.rotation.x=-.245;
  bevel(lid,.41,.253,.013,.005,black,0,.126,0);
  disc(lid,.0023,.001,iron,0,.245,.007);
  const terminal=art(900,522,(g,r,l)=>{
    r('#0c1114',0,0,900,522);r('#262a2b',0,0,900,35);
    l('alex@uxce  —  ~',375,24,19,'#acb5b5');
    const rows=['alex@uxce:~$ systemctl status ufw','● ufw.service   •   firewall','  Loaded: loaded    enabled','  Active: active (exited)','','alex@uxce:~$ journalctl -f','  systemd   session opened for alex','  audit     integrity check complete','  kernel    monitoring events','','alex@uxce:~$ ▌'];
    rows.forEach((line,i)=>l(line,25,85+i*39,27,line.startsWith('alex')?'#8cbecb':i===3?'#97be94':'#adb6b2','normal'));
    for(let j=0;j<522;j+=4)r('#00000022',0,j,900,1);
  });
  terminal.color.setScalar(.64);
  face(lid,.384,.224,terminal,0,.129,.0069);
  const keys=art(820,518,(g,r,l)=>{
    r('#303132',0,0,820,518);
    for(let i=0;i<6;i++)for(let j=0;j<15;j++){
      const x=26+51*j,y=38+48*i;
      r('#0c0c0d',x,y,48,45);r('#1a1a1b',x+2,y+2,43,39);
      l(('1234567890QWERTYUIOPASDFGHJKLZXCVBNM')[(j+i*15)%36],x+10,y+17,13,'#97998e');
    }
    r('#161717',216,277,284,42);r('#202123',283,346,258,152);r('#3d3e40',286,349,252,146);
    r('#8dac8b',754,14,18,5);
  });
  keys.color.setScalar(.48);
  face(laptop,.397,.254,keys,0,.0113,.004).rotation.x=-pi/2;
  put(laptop,new T.PointLight(0x9cbaba,.004,.32,1.8),0,.089,-.045);
}
function wallCredentials(p,frames){
  const b=group(p,6.438,1.985,-.27,-pi/2);
  for(let i=0;i<2;i++){
    const x=i ? .307 : -.307;
    box(b,.54,.411,.034,iron,x,0,0);
    const card=art(760,570,(g,r,l)=>{
      r('#dfd9c7',0,0,760,570);r('#1c2b34',35,32,690,506);r('#e4dfd0',39,36,682,498);
      g.textAlign='center';l('A L E X   H I L A',380,127,31,'#263340');
      l(i?'Microsoft':'CompTIA',380,255,75,i?'#214770':'#912c2d','bold','sans-serif');
      l(i?'Specialist 2019':'Tech+',380,335,49,'#132732');r('#918264',275,400,210,4);
      l('CREDENTIAL   /   0'+(i+1),380,475,22,'#534c3e');
    });
    card.color.setScalar(.24);
    const f=face(b,.499,.376,card,x,0,.0175);f.userData.credential=i;frames.push(f);
  }

}
function street(p,room){
  const shell=room.getObjectByName('g_4');
  if(!shell)return;
  shell.material=shell.material.clone();
  shell.material.onBeforeCompile=shader=>{
    shader.uniforms.toGarage={value:s14ToBay};
    shader.vertexShader='uniform mat4 toGarage; varying vec3 bay;\n'+shader.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\nbay=(toGarage*modelMatrix*vec4(position,1.)).xyz;');
    shader.fragmentShader='varying vec3 bay;\n'+shader.fragmentShader.replace('void main() {','void main() { if(bay.z>5.12 && bay.x>-.73 && bay.x<3.34 && bay.y>.007 && bay.y<.248) discard;');
  };
  box(p,4.12,.067,.107,iron,1.305,.248,5.167);
  for(const x of [-.755,3.37])box(p,.084,3.03,.127,iron,x,1.51,5.12);
  let seed=88;
  const rnd=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  // A narrow view of wet asphalt behind the shutter, with no skyline.
  box(p,15,1.2,.04,ink(0x090e16),1.31,.57,7.8);
  const wet=art(1024,768,(g,r)=>{
    r('#1a2633',0,0,1024,768);
    for(let i=0;i<18000;i++){
      const x=rnd()*1024,y=rnd()*768;
      const gleam=Math.pow(Math.abs(Math.cos(x*.041+.36)),12);
      g.globalAlpha=(.05+.35*gleam)*rnd();r(x%170<64?'#b2c1cb':'#698fa9',x,y,3+rnd()*22,1+rnd()*2);
    }
  });
  box(p,29,.025,11,wet,1.3,-.016,10.58);
  put(p,new T.PointLight(0x87bbdf,.31,1.9,1.7),1.2,.18,4.96);
  const a=[];for(let i=0;i<245;i++){let x=rnd()*4.8-1.1,y=rnd()*.65,z=5.25+rnd()*1.6;a.push(x,y,z,x+.009,y+.075,z)}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(a,3));
  const rain=new T.LineSegments(g,new T.LineBasicMaterial({color:0xb0dcff,transparent:true,opacity:.20,depthWrite:false}));
  rain.frustumCulled=false;p.add(rain);
  return g.attributes.position;
}
function originalPlate(car){
  const plate=car.getObjectByName('Object_356');
  if(!plate?.material?.map)return;
  // Retain the original Japanese plate, UVs, normal map and embossed details.
  const m=plate.material=plate.material.clone();
  m.emissiveMap=m.map;
  m.emissive.set(0x91ffb0);
  m.emissiveIntensity=.46;
  m.needsUpdate=true;
}
function batch(root){
  // Batch indexed hardware by finish. Keep rounded, non-indexed parts separate.
  root.updateMatrixWorld(true);
  const inv=root.matrixWorld.clone().invert();
  for(const mat of [iron,red,black,silver]){
    const items=[];root.traverse(o=>{if(o.material===mat&&o.geometry.index)items.push(o)});
    if(items.length<2)continue;
    const parts=items.map(o=>o.geometry.clone().applyMatrix4(inv.clone().multiply(o.matrixWorld)));
    const geo=mergeGeometries(parts);
    if(geo){items.forEach(o=>o.removeFromParent());mesh(root,geo,mat,0,0,0)}
    parts.forEach(o=>o.dispose());
  }
}
export function createWorkshop(scene,room,car,floor){
  const root=group(scene,0,floor,0);
  root.name='UXCE Workshop';car.updateMatrixWorld(true);
  const frames=[];
  parts(root,car);cabinetLaptop(root,room);wallCredentials(root,frames);originalPlate(car);
  const rain=street(root,room);
  batch(root);
  const points=[];
  for(let i=0;i<310;i++){
    const [x,z]=[[-2,3],[2.5,3],[-2,0],[2.5,0],[-2,-5],[2,-5]][i%6];
    points.push(x+Math.random()*2-1,.6+Math.random()*2.5,z+Math.random()*2-1);
  }
  const dustGeo=new T.BufferGeometry();dustGeo.setAttribute('position',new T.Float32BufferAttribute(points,3));
  const dust=new T.Points(dustGeo,new T.PointsMaterial({color:0xffe5bd,transparent:true,opacity:.2,size:.008,depthWrite:false}));
  root.add(dust);
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let last=0;
  function update(now){
    const dt=Math.min(.07,(now-last)/1000);last=now;
    if(reduced.matches)return;
    dust.position.set(.11*Math.sin(now*.00059),.08*Math.cos(now*.00074),.05*Math.sin(now*.0004));
    if(rain){
      const a=rain.array;
      for(let j=1;j<a.length;j+=6){a[j]-=dt*(1.9+j%5*.17);if(a[j]<-.08)a[j]+=.65;a[j+3]=a[j]+.075}
      rain.needsUpdate=true;
    }
  }
  return {root,update,frames};
}
