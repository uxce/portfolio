// One continuous flight between towers, drawn to the deck's 160 x 80 dot grid.
const {sin,cos,round}=Math;
const mod=(x,n)=>x-n*Math.floor(x/n);
const rand=n=>mod(sin(n*78.9+71.2)*846.3,1);

// Shaded leaping dolphins: smooth tone, ordered dither, spine that follows the leap.
const bayer=[0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5].map(v=>(v+.5)/16);
const clamp=(v,a,b)=>v<a?a:v>b?b:v;
// half thickness from tail stock (0) to beak tip (1), as a fraction of length
const shape=[[0,.014],[.12,.028],[.3,.07],[.48,.108],[.62,.115],[.76,.095],[.85,.07],[.89,.036],[.94,.022],[1,.008]];
function thick(u){
  for(let i=1;i<shape.length;i++)if(u<=shape[i][0]){
    const [a,x]=shape[i-1],[b,y]=shape[i];return x+(y-x)*(u-a)/(b-a);
  }
  return 0;
}
const smooth=(x,a,b)=>{const u=clamp((x-a)/(b-a),0,1);return u*u*(3-2*u);};
const LOOP=24;

export function film(d,time){
  const {dot}=d, t=time%LOOP, clip=79;
  const tone=(x,y,v)=>{x=round(x);y=round(y);dot(x,y,clamp(Math.floor(v+bayer[(x&3)+(y&3)*4]),0,7));};
  const wet=smooth(t,10,11.2)-smooth(t,16.8,18);
  // the camera drifts and rolls the whole way through
  const roll=.55*sin(time*.52)+.35*sin(time*.23+1)+Math.PI*2*smooth(t,19,23);
  const vx=80+34*sin(time*.41), vy=34+17*sin(time*.67+2);
  const c=cos(roll), s=sin(roll), travel=time*5.2+2.4*sin(time*.6);
  for(let y=0;y<80;y++)for(let x=0;x<160;x++){
    let px=(x-vx)/80, py=(y-vy)/80;
    if(wet){px+=wet*.035*sin(py*19+time*5);py+=wet*.035*sin(px*15-time*4);}
    const rx=px*c-py*s, ry=px*s+py*c;
    const ax=Math.abs(rx)+1e-4, ay=Math.abs(ry)*1.7+1e-4;
    const side=ax>ay, depth=1/Math.max(ax,ay);           // which face of the canyon, how far
    const z=depth+travel, across=(side?ry:rx)*depth;
    const face=side?(rx>0?1:2):(ry>0?3:4);
    const block=Math.floor(z/2.6), id=rand(block*7+face*13);
    const zf=mod(z,2.6)/2.6, col=mod(across*3.1+id*5,1), flr=mod(z*2.3,1);
    let v;
    if(zf<.09||(id>.8&&zf<.55))v=.3;                      // gaps and solid slabs
    else if(col<.13||flr<.17)v=1.2+id;                    // mullions and floor plates
    else v=4.9+id*1.5-(rand(Math.floor(across*3.1+id*5)+Math.floor(z*2.3)*31+face)>.72?2.6:0);
    const haze=smooth(depth,4,13);
    v+=(6.4-v)*haze;                                      // bright air at the far end
    if(wet)v-=wet*(1.1-Math.max(0,sin(px*11+py*5+time*3)+sin(px*5-py*13-time*2)-1)*2.4);
    tone(x,y,v);
  }
  function dolphin(at,q,len,roll=0){
    {
      // walk back along the path so the body curves with the jump
      const spine=[];let k=q,prev=at(k),run=0;
      const N=48;
      for(let i=0;i<=N;i++){
        const want=len*i/N;
        while(run<want){k-=.002;const p=at(k);run+=Math.hypot(p[0]-prev[0],p[1]-prev[1]);prev=p;}
        const a=at(k-.004),b=at(k+.004),m=Math.hypot(b[0]-a[0],b[1]-a[1]);
        spine[N-i]={x:prev[0],y:prev[1],tx:(b[0]-a[0])/m,ty:(b[1]-a[1])/m};
      }
      const point=(u,side)=>{const c=clamp(u,0,1),s=spine[round(c*N)],e=(u-c)*len;side*=Math.cos(roll);return [s.x+s.tx*e+s.ty*side*len,s.y+s.ty*e-s.tx*side*len];};
      // side > 0 is the back
      const fin=(pts,v)=>{
        const path=pts.map(p=>point(...p));
        const xs=path.map(p=>p[0]),ys=path.map(p=>p[1]);
        for(let y=Math.floor(Math.min(...ys));y<=Math.max(...ys);y++)for(let x=Math.floor(Math.min(...xs));x<=Math.max(...xs);x++){
          let inside=false;
          for(let i=0,j=path.length-1;i<path.length;j=i++){
            const [ax,ay]=path[i],[bx,by]=path[j];
            if((ay>y)!==(by>y)&&x<(bx-ax)*(y-ay)/(by-ay)+ax)inside=!inside;
          }
          if(inside&&y<=clip)tone(x,y,v);
        }
      };
      const flex=.035*sin(t*9+len);
      fin([[.04,0],[-.1,.12+flex],[-.07,.02],[-.09,-.1+flex],[.03,-.012]],.4);
      fin([[.48,.09],[.46,.2],[.41,.235],[.56,.17],[.66,.095]],.4);
      const xs=spine.map(s=>s.x),ys=spine.map(s=>s.y),r=len*.13;
      for(let y=Math.floor(Math.min(...ys)-r);y<=Math.min(clip,79,Math.max(...ys)+r);y++)
      for(let x=Math.floor(Math.min(...xs)-r);x<=Math.max(...xs)+r;x++){
        let best=1e9,n=0;
        for(let i=0;i<=N;i++){const e=(x-spine[i].x)**2+(y-spine[i].y)**2;if(e<best){best=e;n=i;}}
        const s=spine[n],u=n/N,h=thick(u)*len;
        const side=(x-s.x)*s.ty-(y-s.y)*s.tx;
        const gap=Math.sqrt(best)-h;
        if(gap>.35){if(gap<1.9&&len>16)tone(x,y,6.9);continue;} // glowing edge lifts it off the towers
        let v=clamp(side/h,-1,1);
        if(roll)v=Math.sin(Math.asin(v)+roll); // spinning: belly and back trade places
        let lit=v<-.72?6.2:v>.82?3:.25;
        if(Math.abs(v+.25)<.1&&u>.25&&u<.82)lit=3.6;
        tone(x,y,lit);
      }
      fin([[.67,-.05],[.57,-.2],[.51,-.225],[.62,-.08]],.4);
      const [ex,ey]=point(.83,.012);
      if(ey<=clip){dot(ex,ey,7);}
      for(let u=.86;u<.98;u+=.02){const [mx,my]=point(u,-.006);if(my<=clip)dot(mx,my,1);}
    }
  }
  // a dolphin flying a curve; it grows as it nears the lens
  function fly(from,to,p0,p1,l0,l1,bend=18,spin=0){
    if(t<from||t>to)return;
    const q=(t-from)/(to-from), len=(l0+(l1-l0)*q*q)*1.15;
    const at=k=>[p0[0]+(p1[0]-p0[0])*k,p0[1]+(p1[1]-p0[1])*k-bend*sin(Math.PI*k)+2*sin(k*14)];
    dolphin(at,q*1.25,len,spin*Math.PI*2*smooth(q,.2,.8));
  }
  fly(1,6,[88,36],[-30,62],9,52);
  fly(3.2,7.6,[80,30],[196,14],8,44,-14);
  fly(6.2,9.4,[-55,58],[215,30],70,112,22);      // right past the lens
  fly(8.6,10.8,[30,-20],[104,100],30,52,-10,1);  // the dive
  fly(11,16,[-30,62],[190,20],26,44,10);
  fly(11.7,16.6,[-48,30],[180,54],20,30,-16);
  fly(13,17.6,[180,70],[-40,6],18,56,20,1);
  fly(17,20.4,[44,100],[124,-30],40,52,8);        // bursting out
  fly(19.6,23.8,[-30,48],[190,44],34,34,32,1);
  // water crossing the lens on the way in and out, with spray
  for(const [at,dir] of [[10,1],[16.8,-1]]){
    const age=(t-at)/1.2;
    if(age<0||age>1.3)continue;
    if(age<1){
      const front=dir>0?92-age*110:-12+age*110;
      for(let x=0;x<160;x++){
        const y=front+5*sin(x*.08+time*6)+2*sin(x*.23-time*9);
        for(let k=-2;k<3;k++)dot(x,y+k,Math.abs(k)<2?7:5);
      }
    }
    for(let i=0;i<90;i++){
      const x=80+(rand(i)-.5)*220*age,y=40+(rand(i+40)-.5)*110*age+dir*30*age*age;
      dot(x,y,i%3?7:0);if(i%4===0)dot(x+1,y,7);
    }
  }
  if(wet>.3)for(let i=0;i<30;i++)dot(rand(i)*160+2*sin(time*3+i),mod(rand(i+9)*90-time*(12+rand(i)*18),90)-5,i%3?5:7);
}
