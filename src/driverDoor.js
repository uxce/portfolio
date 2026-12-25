import * as THREE from 'three';

// Original triangle runs in the shared R2 S14, inclusive, before roof lamp
// extraction. Keep the other door and the body on their original transforms.
const pieces = [
  [257,11837, [6286,6942,9092,10371,10560,10975,11077,11147,11315,11439,11739,11752,11781,11794,11823,11836]],
  [56,1376,[615,617,809,876,958,990,1136,1172]], // weather seal
  [195,484,[72,309,480,483]], // lock
  [338,1348,[1104,1203]], [335,1394,[1127,1226]], // frameless glass
  [389,220,[0,109]], [392,484,[0,241]], [395,1736,[0,867]], [398,1432,[0,715]], // mirror
  [138,3836,[2833,2861,2862,2875,2879,2990,2999,3001,3265,3268,3282,3288,3297,3300,3361,3372,3377,3382,3393,3399,3425,3427,3530,3535,3637,3652,3654,3682,3780,3787]],
  [141,16155,[0,2028,5512,5519,10572,10595,10686,10703,10710,10715,10792,10803,10858,10887]],
  [314,64,[0,7]], [147,185,[44,51]], [110,388,[0,116,240,245]],
  [162,2646,[906,1385]], [126,1200,[600,1199]], // speaker and grille
];

export function createDriverDoor(car, reduced) {
  const pivot=new THREE.Group();
  pivot.name='driver-hinge';
  pivot.position.set(-.795,.52,.70);
  car.add(pivot);
  car.updateMatrixWorld(true);
  const glass=[];
  let travel=0,goal=0,initial=0,began=0;
  const inverse=pivot.matrixWorld.clone().invert();
  for (const [id,count,runs] of pieces) {
    const source=car.getObjectByName('Object_'+id);
    if (source?.geometry.index?.count!==count*3) continue;
    const selection=new Uint8Array(count);
    for(let j=0;j<runs.length;j+=2) selection.fill(1,runs[j],runs[j+1]+1);
    const original=source.geometry, idx=original.index.array;
    const fixed=[],moving=[];
    for (let j=0; j<idx.length; j+=3) {
      (selection[j/3]?moving:fixed).push(idx[j],idx[j+1],idx[j+2]);
    }
    function part(indices) {
      const geo=new THREE.BufferGeometry();
      for(const [k,attr] of Object.entries(original.attributes)) geo.setAttribute(k,attr);
      geo.setIndex(indices);
      return geo;
    }
    source.geometry=part(fixed);
    const panel=new THREE.Mesh(part(moving), source.material);
    panel.name='driver-panel-'+id;
    panel.matrixAutoUpdate=false;
    panel.matrix.multiplyMatrices(inverse,source.matrixWorld);
    if(id===335||id===338){
      // Bake only the moving pane into hinge space. The beltline hides the
      // descending edge, including when the driver opens the frameless door.
      panel.geometry=panel.geometry.toNonIndexed().applyMatrix4(panel.matrix);
      panel.matrix.identity();
      panel.material=panel.material.clone();
      panel.material.onBeforeCompile=shader=>{
        shader.vertexShader='varying float glassY;\n'+shader.vertexShader.replace('#include <begin_vertex>',
          '#include <begin_vertex>\nglassY=(modelMatrix*vec4(position,1.)).y;');
        shader.fragmentShader='varying float glassY;\n'+shader.fragmentShader.replace('void main() {','void main() { if(glassY<.810) discard;');
      };
      panel.raycast=function(ray,hits){
        if(!this.visible)return;
        const contacts=[];
        THREE.Mesh.prototype.raycast.call(this,ray,contacts);
        for(const hit of contacts)if(hit.point.y>=.810)hits.push(hit);
      };
      glass.push(panel);
    }
    pivot.add(panel);
  }
  // Give the formerly sealed door a recessed inner edge behind the trim.
  if (pivot.getObjectByName('driver-panel-257')) {
    const outline=new THREE.Shape([[-.405,.782],[-.487,.71],[-.403,.283],[-.336,.242],
      [.68,.242],[.716,.344],[.69,.694],[.635,.78]].map(([z,y])=>new THREE.Vector2(-z,y)));
    const core=new THREE.Mesh(new THREE.ExtrudeGeometry(outline,{depth:.056,bevelThickness:.004,
      bevelSize:.004,bevelSegments:2}),new THREE.MeshStandardMaterial({color:0x202832,roughness:.58}));
    core.name='driver-door-edge';
    core.rotation.y=Math.PI/2;
    core.position.set(-.805,0,0).sub(pivot.position);
    pivot.add(core);
  }
  let level=0, to=0, from=0, start=0, span=1;
  function update(now){
    if(travel!==goal){
      const p=reduced?1:THREE.MathUtils.smoothstep(now,began,began+1550*Math.abs(goal-initial));
      travel=THREE.MathUtils.lerp(initial,goal,p);
      for(const pane of glass){
        pane.matrix.makeTranslation(-.145*travel,-.342*travel,0);
        pane.visible=travel<.999;
        pane.matrixWorldNeedsUpdate=true;
        pane.updateMatrixWorld(true);
      }
    }
    if (level===to) return;
    const t=reduced?1:THREE.MathUtils.smoothstep(now,start,start+span);
    level=THREE.MathUtils.lerp(from,to,t);
    pivot.rotation.y=level*1.10;
    pivot.updateMatrixWorld(true);
  }
  function move(open,now,delay=0){
    update(now);
    from=level;to=Number(open);start=now+delay;span=open?960:595;
    if(reduced)update(now);
  }
  return {move,update,toggleWindow(now){
    update(now);initial=travel;goal=1-goal;began=now;update(now);return goal;
  },get level(){return level;}};
}
