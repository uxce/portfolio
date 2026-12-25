import * as THREE from 'three';
import { playerState } from './musicPlayer.js';
import { film } from './film.js';

const W=160,H=80,S=4;
const colors=['#021017','#032a36','#065567','#07859a','#06afc4','#0fd3e0','#52eef2','#dcffff'];
const font={
 A:'0e11111f111111',B:'1e11111e11111e',C:'0f10101010100f',D:'1e11111111111e',E:'1f10101e10101f',F:'1f10101e101010',
 G:'0f10101311110f',H:'1111111f111111',I:'0e04040404040e',J:'0702020212120c',K:'11121418141211',L:'1010101010101f',
 M:'111b1515111111',N:'11191513111111',O:'0e11111111110e',P:'1e11111e101010',Q:'0e11111115120d',R:'1e11111e141211',
 S:'0f10100e01011e',T:'1f040404040404',U:'1111111111110e',V:'11111111110a04',W:'1111111515150a',X:'11110a040a1111',
 Y:'11110a04040404',Z:'1f01020408101f',0:'0e11131519110e',1:'040c040404040e',2:'0e11010204081f',3:'1e01010e01011e',
 4:'02060a121f0202',5:'1f10101e01011e',6:'0e10101e11110e',7:'1f010204080808',8:'0e11110e11110e',9:'0e11110f01010e',
 '-':'0000001f000000','.':'00000000000606','/':'01010204081010','>':'10080402040810',':':'00040000000400'
};
const round=Math.round;
export function createScreenTexture(){
  const canvas=document.createElement('canvas');
  canvas.width=W*S;canvas.height=H*S;
  const ctx=canvas.getContext('2d',{alpha:false});
  const texture=new THREE.CanvasTexture(canvas);
  texture.flipY=false;texture.anisotropy=8;
  const pixels=new Uint8Array(W*H),peak=new Float32Array(28);
  const frame=ctx.createImageData(W*S,H*S);
  const dotRGB=colors.map(hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)));
  const stamp=dotRGB.map(rgb=>[.74,1,1,.15,1,1,1,.22,1,1,.85,.15,.15,.22,.15,.05].map(weight=>
    (255<<24)|(round(rgb[2]*weight+4*(1-weight))<<16)|(round(rgb[1]*weight)<<8)|round(rgb[0]*weight)));
  const output=new Uint32Array(frame.data.buffer);
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
  let boot=null,last=-Infinity,lastPlay=false;
  function dot(x,y,v){
    x=round(x);y=round(y);
    if(x>=0&&x<W&&y>=0&&y<H)pixels[x+y*W]=v;
  }
  function line(x,y,u,v,c){
    const n=Math.ceil(Math.max(1,Math.abs(u-x),Math.abs(v-y)));
    for(let i=0;i<=n;i++)dot(x+(u-x)*i/n,y+(v-y)*i/n,c);
  }
  function rect(x,y,w,h,c){
    for(let i=0;i<h;i++)for(let j=0;j<w;j++)dot(x+j,y+i,c);
  }
  function poly(path,c){
    const ys=path.map(p=>p[1]);
    for(let y=Math.ceil(Math.min(...ys));y<=Math.max(...ys);y++){
      const xs=[];
      for(let i=0;i<path.length;i++){
        const [x1,y1]=path[i],[x2,y2]=path[(i+1)%path.length];
        if((y1>y)!==(y2>y))xs.push(x1+(x2-x1)*(y-y1)/(y2-y1));
      }
      xs.sort((a,b)=>a-b);
      for(let j=0;j<xs.length;j+=2)for(let x=Math.ceil(xs[j]);x<=xs[j+1];x++)dot(x,y,c);
    }
  }
  const d={dot,line,rect,poly};
  function label(str,x,y,col=7,z=1){
    for(const ch of str.toUpperCase()){
      const glyph=font[ch];
      if(glyph)for(let row=0;row<7;row++){
        const mask=parseInt(glyph.slice(row*2,row*2+2),16);
        for(let b=0;b<5;b++)if(mask&(16>>b))rect(x+b*z,y+row*z,z,z,col);
      }
      x+=z*6;
    }
  }
  function paint(){
    for(let i=0;i<pixels.length;i++){
      const tile=stamp[pixels[i]],base=((i/W|0)*W*4+i%W)*4;
      for(let r=0;r<4;r++){
        const j=base+r*W*4,k=r*4;
        output[j]=tile[k];output[j+1]=tile[k+1];output[j+2]=tile[k+2];output[j+3]=tile[k+3];
      }
    }
    ctx.putImageData(frame,0,0);
    texture.needsUpdate=true;
  }
  function spectrum(t,big,playing,dt){
    const floor=playing?74:67,rows=big?16:4;
    if(big){
      for(let i=0;i<160;i+=4)for(let j=18;j<70;j+=9)dot(i,j,2);
      if(!playing){
        label('SPECTRUM',4,4);label('28 BAND',114,4,5);line(4,14,155,14,4);
        for(const [s,x] of [['63',10],['250',39],['1K',76],['4K',109],['16K',134]])label(s,x,72,5);
      }
    }else rect(0,62,160,18,0);
    for(let i=0;i<28;i++){
      const demo=.08+.81*Math.abs(Math.sin(i*.24+t*1.75)*Math.cos(i*.18-t*1.13))+.10*Math.sin(i*7+t*5)**2;
      const val=playing?playerState.levels[i]:demo;
      peak[i]=Math.max(val,peak[i]-dt*.65);
      const x=10+i*5,n=round(rows*val);
      for(let j=0;j<=n;j++)rect(x,floor-j*3,4,2,j>rows*.73?6:j>rows*.37?5:4);
      rect(x,floor-round(peak[i]*rows)*3-2,4,1,7);
    }
  }
  function setPower(on,now=performance.now()){
    boot=on?now:null;last=-Infinity;peak.fill(0);pixels.fill(0);paint();
  }
  function draw(now=performance.now()){
    if(boot===null)return;
    const still=reduced.matches,playing=playerState.playing;
    if(lastPlay===playing && now-last<(still?250:50)-.5)return;
    const t=still?2:Math.max(0,(now-boot)/1000),dt=Math.min(.2,(now-last)/1000);
    last=now;lastPlay=playing;pixels.fill(0);
    if(t<1.6){
      const w=Math.min(76,Math.max(0,round((t-.12)*155)));
      if(w)line(80-w,44,80+w,44,6);
      if(t>.52){label('S14',54,17,7,3);label('STEREO',62,52,5);}
    }else{
      const elapsed=t-1.6;
      film(d,still?7.8:elapsed);
      if(playing)spectrum(t,false,playing,dt);
      else{                       // soft key bar along the bottom
        rect(0,71,W,9,6);
        for(const [word,at] of [['FUNC',3],['AUDIO',33],['EEQ',69],['ENT',116],['ATT',139]])label(word,at,72,0);
      }
      if(playing){
        rect(0,0,W,18,0);
        label('>',3,1,5);label(playerState.title.slice(0,24),12,1);
        label(playerState.artist.slice(0,24),12,10,5);
        line(3,78,156,78,2);line(3,78,3+153*playerState.progress,78,6);
      }
    }
    paint();
  }
  setPower(false);
  return {texture,draw,setPower};
}
