// 增加客机、喷气机之前的逻辑段原样快照：testlogic.js 用它逐步比对，证明小飞机没有变化。不要改。
/*==LOGIC==*/
/* 以下到 END LOGIC 之间不碰 DOM / three.js，可以单独抽出来在 Node 里测 */
'use strict';
const TAU=Math.PI*2, D2R=Math.PI/180;
const clamp=(x,a,b)=>x<a?a:x>b?b:x, lerp=(a,b,t)=>a+(b-a)*t, sat=x=>clamp(x,0,1);
const smooth=(a,b,x)=>{ const t=sat((x-a)/(b-a)); return t*t*(3-2*t); };
const wrapA=a=>{ a=(a+Math.PI)%TAU; return (a<0?a+TAU:a)-Math.PI; };
const damp=(x,t,k,dt)=>t+(x-t)*Math.exp(-k*dt);
function mulberry(a){ return ()=>{ a|=0; a=a+0x6D2B79F5|0; let t=Math.imul(a^a>>>15,1|a); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }; }

/* ---------- 噪声 ---------- */
const PERM=new Uint8Array(512), GX=new Float32Array(256), GZ=new Float32Array(256);
{ const r=mulberry(20261), p=[...Array(256).keys()]; for(let i=255;i>0;i--){ const j=r()*(i+1)|0; [p[i],p[j]]=[p[j],p[i]]; }
  for(let i=0;i<512;i++) PERM[i]=p[i&255]; for(let i=0;i<256;i++){ const a=r()*TAU; GX[i]=Math.cos(a)*1.5; GZ[i]=Math.sin(a)*1.5; } }
function noise(x,z){ const xi=Math.floor(x), zi=Math.floor(z), u=x-xi, v=z-zi, X=xi&255, Z=zi&255, A=PERM[X]+Z, B=PERM[X+1]+Z;
  const a=PERM[A], b=PERM[B], c=PERM[A+1], d=PERM[B+1], fu=u*u*u*(u*(u*6-15)+10), fv=v*v*v*(v*(v*6-15)+10);
  const n0=GX[a]*u+GZ[a]*v, n1=GX[b]*(u-1)+GZ[b]*v, n2=GX[c]*u+GZ[c]*(v-1), n3=GX[d]*(u-1)+GZ[d]*(v-1);
  const p=n0+fu*(n1-n0), q=n2+fu*(n3-n2); return p+fv*(q-p); }
function fbm(x,z,o){ let s=0,a=.5; for(let i=0;i<o;i++){ s+=a*noise(x,z); const t=x*1.6-z*1.2; z=x*1.2+z*1.6+17.3; x=t+5.1; a*=.5; } return s; }
function ridged(x,z,o){ let s=0,a=.5,w=1; for(let i=0;i<o;i++){ let n=1-Math.abs(noise(x,z)); n*=n; n*=w; w=sat(n*1.9); s+=a*n; const t=x*1.6-z*1.2; z=x*1.2+z*1.6+9.7; x=t+3.3; a*=.5; } return s; }

/* ---------- 世界布局：x 向东，z 向南，单位米；海平面 y=0 ---------- */
const WORLD=16384, HN=2048, CELL=8, HALFW=8192;
const RWY={x:-2000,z:4350,len:1600,wid:45,y:16};           // 跑道东西向，西头是 09 号
const TOWN={x:1150,z:4960,r:640,y:11};
const RIDGE=[[-5200,-700],[-3900,-2100],[-2400,-3000],[-700,-3350],[900,-3300],[2100,-2500]];
function catmull(p,n,out=[]){ for(let i=0;i<p.length-1;i++){ const a=p[Math.max(0,i-1)],b=p[i],c=p[i+1],d=p[Math.min(p.length-1,i+2)];
    for(let k=0;k<n;k++){ const t=k/n,t2=t*t,t3=t2*t; out.push(b.map((_,j)=>.5*(2*b[j]+(c[j]-a[j])*t+(2*a[j]-5*b[j]+4*c[j]-d[j])*t2+(3*b[j]-a[j]-3*c[j]+d[j])*t3))); } } out.push(p[p.length-1].slice()); return out; }
const RIDGE_P=catmull(RIDGE,10);
const CANYON=catmull([[-900,-1500],[-250,-950],[650,-900],[1250,-350],[1100,450],[1800,950],[2700,650],[3300,-50],[4200,-250],[4850,450],[5500,900],[6900,1100]],16);
function distPath(P,x,z){ let b=1e18,bi=0; for(let i=0;i<P.length-1;i++){ const a=P[i],c=P[i+1],dx=c[0]-a[0],dz=c[1]-a[1],t=sat(((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz+1e-9)),ex=x-a[0]-dx*t,ez=z-a[1]-dz*t,d=ex*ex+ez*ez; if(d<b){ b=d; bi=i+t; } } return [Math.sqrt(b),bi/(P.length-1)]; }
const H=new Float32Array(HN*HN);          // 高度（米），渲染、碰撞、阴影全部取自这里
const FOREST=new Uint8Array(1024*1024), FLOW=new Float32Array(1024*1024);
const TOWNB=[], ROADS=[];

/* 单点基础地貌（侵蚀之前） */
function baseHeight(x,z){
  const wx=x+850*fbm(x/3100+3.1,z/3100,3)+190*fbm(x/700,z/700+7,2), wz=z+850*fbm(x/3100-8.4,z/3100+2,3)+190*fbm(x/700+31,z/700,2);
  let r=Math.sqrt((wx/7000)**2+(wz/6300)**2);
  r+=.16*Math.exp(-(((x-1250)/900)**2+((z-6100)/950)**2));            // 小镇前的海湾
  r+=.22*Math.exp(-(((x+6300)/1100)**2+((z-1500)/900)**2));            // 西侧海湾
  r+=.17*noise(x/4300+2.3,z/4300+8.1)+.10*Math.exp(-(((x-5600)/1300)**2+((z+3600)/1200)**2)); let land=1.02-r+.09*fbm(x/1500+11,z/1500,4);
  if(land<-.02&&land>-.5){ const isl=noise(x/1300+40,z/1300)+.35*noise(x/420,z/420); land=Math.max(land,(isl-.62)*.16); }  // 外海小岛
  if(land<0) return Math.max(-90,land*420-2);
  const cl=smooth(.02,.5,noise(x/1700+20,z/1700-6)+(x>3000?.35:-.12))*smooth(.004,.022,land)*70;    // 海崖
  let h=1.2+land*150*smooth(0,.16,land)+cl;
  const [dr]=distPath(RIDGE_P,wx*.8+x*.2,wz*.8+z*.2), M=Math.exp(-((dr/1500)**2));
  const hill=fbm(x/1500,z/1500+50,5);
  h+=smooth(.03,.3,land)*(hill*230+95*Math.max(0,noise(x/2300-7,z/2300+3)+.2));
  const foot=Math.exp(-((dr/2500)**2)); h+=foot*smooth(.02,.2,land)*210;
  if(M>.004){ const rd=ridged(wx/1750+1.7,wz/1750+4.2,6), rd2=ridged(wx/640,wz/640+13,4), crest=Math.exp(-dr/720)*(.8+.35*noise(x/1500+5,z/1500)); h+=smooth(.0,.22,land)*M*(180+760*Math.pow(rd,1.1)+820*crest+260*(rd2-.35));  }
  return h;
}
/* 峡谷：沿 CANYON 的高原 + 下切，d 为到河道中线的距离 */
function canyonRim(x,z,d,t){ return Math.exp(-((d/1050)**2))*smooth(-.05,.2,t)*(1-smooth(.9,.99,t)); }
function canyonProfile(d,t,x,z){ const n=fbm(x/260,z/260+5,3), w=lerp(38,74,smooth(0,.9,t))+30*noise(t*23,3.3);
  const q=d+n*62-w; const fl=lerp(95,-9,smooth(.0,.2,t)); if(q<0) return fl-3*sat(-q/30);
  const rise=q*1.95, k=74, f=rise/k, fi=Math.floor(f), fr=f-fi; return fl+k*(fi+lerp(fr,smooth(.08,.62,fr),.75)); }

/* 水滴侵蚀：g 为以格为单位的高度 */
function* erode(g,N,count,seed,flow,cell){
  const R=3, br=[],bw=[]; let sum=0; for(let y=-R;y<=R;y++) for(let x=-R;x<=R;x++){ const w=R-Math.sqrt(x*x+y*y); if(w>0){ br.push(y*N+x); bw.push(w); sum+=w; } } for(let i=0;i<bw.length;i++) bw[i]/=sum;
  const rnd=mulberry(seed), nb=br.length; const CAP=3.2, MINS=.004;
  for(let k=0;k<count;k++){
    if((k&8191)===0) yield k/count;
    let px=8+rnd()*(N-17), py=8+rnd()*(N-17), dx=0,dy=0,sp=1,wa=1,sed=0;
    if(g[(py|0)*N+(px|0)]<=1/cell) continue;
    for(let s=0;s<56;s++){
      const xi=px|0, yi=py|0, u=px-xi, v=py-yi, i=yi*N+xi, a=g[i],b=g[i+1],c=g[i+N],d=g[i+N+1];
      const gx=(b-a)*(1-v)+(d-c)*v, gy=(c-a)*(1-u)+(d-b)*u, h=a*(1-u)*(1-v)+b*u*(1-v)+c*(1-u)*v+d*u*v;
      dx=dx*.08-gx*.92; dy=dy*.08-gy*.92; const l=Math.sqrt(dx*dx+dy*dy); if(l<1e-7) break; dx/=l; dy/=l;
      px+=dx; py+=dy; if(px<6||py<6||px>=N-7||py>=N-7) break;
      const X=px|0,Y=py|0,U=px-X,V=py-Y,j=Y*N+X, nh=g[j]*(1-U)*(1-V)+g[j+1]*U*(1-V)+g[j+N]*(1-U)*V+g[j+N+1]*U*V, dh=nh-h;
      if(flow) flow[i]+=wa;
      const cap=Math.max(-dh,MINS)*sp*wa*CAP;
      if(sed>cap||dh>0){ const dep=dh>0?Math.min(dh,sed):(sed-cap)*.3; sed-=dep; g[i]+=dep*(1-u)*(1-v); g[i+1]+=dep*u*(1-v); g[i+N]+=dep*(1-u)*v; g[i+N+1]+=dep*u*v; }
      else { const er=Math.min((cap-sed)*.3,-dh); for(let q=0;q<nb;q++) g[i+br[q]]-=er*bw[q]; sed+=er; }
      if(nh<=0) break;
      sp=Math.sqrt(Math.max(0,sp*sp-dh*4)); if(sp>6) sp=6; wa*=.978;
    }
  }
}
/* 2 倍上采样（Catmull-Rom，格点对齐） */
function upsample2(a,N){ const M=N*2, t=new Float32Array(M*N), o=new Float32Array(M*M);
  for(let y=0;y<N;y++) for(let x=0;x<N;x++){ const r=y*N,p0=a[r+(x?x-1:0)],p1=a[r+x],p2=a[r+(x<N-1?x+1:x)],p3=a[r+(x<N-2?x+2:N-1)]; t[y*M+2*x]=p1; t[y*M+2*x+1]=(9*(p1+p2)-p0-p3)/16; }
  for(let y=0;y<N;y++){ const r0=(y?y-1:0)*M,r1=y*M,r2=(y<N-1?y+1:y)*M,r3=(y<N-2?y+2:N-1)*M; for(let x=0;x<M;x++){ o[2*y*M+x]=t[r1+x]; o[(2*y+1)*M+x]=(9*(t[r1+x]+t[r2+x])-t[r0+x]-t[r3+x])/16; } }
  return o; }
/* 机场、进近走廊、小镇的整地 */
function civil(x,z,h){
  const tx=(x-TOWN.x)/(TOWN.r*1.35), tz=(z-TOWN.z)/TOWN.r, tr=Math.sqrt(tx*tx+tz*tz), q=1-smooth(.78,1.35,tr);
  if(q>0&&h>-4){ const tgt=TOWN.y+Math.max(-9.5,(TOWN.z-z)*.018)+fbm(x/600,z/600,2)*5; h=lerp(h,Math.min(h<3?h:1e9,tgt),q*(h<3?.35:1)); }
  // 机场到小镇之间的平原
  if(z>2900&&z<5700&&x>-3600&&x<1900){ const zw=z+190*fbm(x/500,z/500+60,3), p=smooth(3300,3900,zw)*(1-smooth(4650,5150,zw))*smooth(-3600,-3100,x)*(1-smooth(1500,1900,x)); if(h>14) h=lerp(h,14+(h-14)*.22,p); }
  let dx=Math.max(0,Math.abs(x-RWY.x)-1080), dz=Math.max(0,Math.abs(z-RWY.z-40)-210), d=Math.sqrt(dx*dx+dz*dz), k=1-smooth(0,520,d);
  if(k>0) h=lerp(h,RWY.y,k);
  const ax=Math.abs(x-RWY.x)-900, az=Math.max(0,Math.abs(z-RWY.z)-160); if(ax>0&&ax<5200){ const lim=RWY.y+ax*.022+az*.5; if(h>lim) h=lerp(lim,h,smooth(4000,5200,ax)*.8); }
  return h;
}
/* 生成整座岛，逐段 yield 进度 [0,1] */
function* genTerrain(){
  let N=512, C=32; let g=new Float32Array(N*N);
  const cd=new Float32Array(N*N).fill(1e6), ct=new Float32Array(N*N);
  { const P=CANYON, R=1900; for(let i=0;i<P.length-1;i++){ const a=P[i],b=P[i+1], x0=Math.max(0,Math.floor((Math.min(a[0],b[0])-R+HALFW)/C)),x1=Math.min(N-1,Math.ceil((Math.max(a[0],b[0])+R+HALFW)/C)),z0=Math.max(0,Math.floor((Math.min(a[1],b[1])-R+HALFW)/C)),z1=Math.min(N-1,Math.ceil((Math.max(a[1],b[1])+R+HALFW)/C)), dx=b[0]-a[0],dz=b[1]-a[1],L=dx*dx+dz*dz;
      for(let zi=z0;zi<=z1;zi++) for(let xi=x0;xi<=x1;xi++){ const x=xi*C-HALFW-a[0],z=zi*C-HALFW-a[1],t=sat((x*dx+z*dz)/L),ex=x-dx*t,ez=z-dz*t,d=Math.sqrt(ex*ex+ez*ez),j=zi*N+xi; if(d<cd[j]){ cd[j]=d; ct[j]=(i+t)/(P.length-1); } } } }
  for(let zi=0;zi<N;zi++){ for(let xi=0;xi<N;xi++){ const x=xi*C-HALFW,z=zi*C-HALFW,i=zi*N+xi; let h=baseHeight(x,z); const d=cd[i];
      if(d<1900&&h>-60){ const k=canyonRim(x,z,d,ct[i]); const rim=330+120*noise(x/900+3,z/900)+60*fbm(x/300,z/300,3); if(h>-6) h=lerp(h,Math.max(h,rim),k*smooth(-6,25,h)); if(d<600) h=Math.min(h,canyonProfile(d,ct[i],x,z)); }
      g[i]=civil(x,z,h)/C; } if((zi&15)===0) yield .22*zi/N; }
  for(const p of erode(g,N,170000,11,null,C)) yield .22+.18*p;
  for(let i=0;i<g.length;i++) g[i]*=2;
  g=upsample2(g,N); N=1024; C=16; yield .42;
  for(let zi=0;zi<N;zi++) for(let xi=0;xi<N;xi++){ const i=zi*N+xi; if(g[i]*C>4){ const x=xi*C-HALFW,z=zi*C-HALFW, s=Math.hypot(g[i]-g[i+1],g[i]-g[i+N]); g[i]+=(ridged(x/300,z/300+3,3)-.42)*smooth(.06,.5,s)*46/C; } }
  yield .46;
  for(const p of erode(g,N,330000,29,FLOW,C)) yield .46+.27*p;
  for(let i=0;i<g.length;i++) g[i]*=C;
  // 河道再切一次，保证谷壁陡、谷底有水
  const cd2=upsample2(cd.map(v=>Math.min(v,3000)),512), ct2=upsample2(ct,512);
  for(let i=0;i<g.length;i++) if(cd2[i]<560){ const x=(i%N)*C-HALFW,z=(i/N|0)*C-HALFW; g[i]=Math.min(g[i],canyonProfile(cd2[i],ct2[i],x,z)); }
  yield .76;
  const f=upsample2(g,N); yield .8;
  for(let zi=0;zi<HN;zi++){ const z=zi*CELL-HALFW; for(let xi=0;xi<HN;xi++){ const i=zi*HN+xi; let h=f[i]; const x=xi*CELL-HALFW;
      if(h>-3&&xi<HN-1&&zi<HN-1){ const s=Math.hypot(h-f[i+1],h-f[i+HN])/CELL, a=smooth(.42,1.15,s); if(a>.01) h+=a*((1-Math.abs(noise(x/62,z/62+9)))*10-6+noise(x/27,z/27)*3+(1-Math.abs(noise(x/170+40,z/170)))*22*a-13*a+(h>420?(ridged(x/330,z/330+2,3)-.40)*95*smooth(420,900,h)*a:0)); else h+=noise(x/90,z/90)*.8*smooth(2,20,h); }
      if(z>2700&&h>-8&&x<3000) h=civil(x,z,h);
      if(h>-1.2&&h<.35) h=h<-.4?-1.2+(h+1.2)*.9:h;  
      H[i]=h; } if((zi&63)===0) yield .8+.14*zi/HN; }
  buildForest(); yield .97; buildTown(); townTrees(); buildCourse(); yield 1;
}
/* 高度查询：与最细一级网格的三角面完全一致（对角线从 (1,0) 到 (0,1)） */
function heightAt(x,z){ let u=(x+HALFW)/CELL, v=(z+HALFW)/CELL; if(!(u>0&&v>0&&u<HN-1.001&&v<HN-1.001)) return -90;
  const xi=u|0, zi=v|0, i=zi*HN+xi; u-=xi; v-=zi; const b=H[i+1],c=H[i+HN]; if(u+v<=1){ const a=H[i]; return a+(b-a)*u+(c-a)*v; } const d=H[i+HN+1]; return d+(c-d)*(1-u)+(b-d)*(1-v); }
const surfAt=(x,z)=>Math.max(0,heightAt(x,z));
function slopeAt(x,z){ const e=8,a=(heightAt(x+e,z)-heightAt(x-e,z))/(2*e),b=(heightAt(x,z+e)-heightAt(x,z-e))/(2*e); return Math.hypot(a,b); }
function inTown(x,z){ const tx=(x-TOWN.x)/(TOWN.r*1.32),tz=(z-TOWN.z)/TOWN.r; return tx*tx+tz*tz; }
function fieldMask(x,z){ const a=noise(x/430,z/430)*190; x+=a; z+=noise(x/390+7,z/390)*170; return smooth(3250,3500,z)*(1-smooth(4900,5000,z))*smooth(-3700,-3400,x)*(1-smooth(1750,2050,x)); }
function buildForest(){ const N=1024; for(let zi=0;zi<N;zi++) for(let xi=0;xi<N;xi++){ const i=(zi*2)*HN+xi*2, h=H[i], x=xi*16-HALFW, z=zi*16-HALFW; let d=0;
    if(h>4&&h<1150&&xi>0&&zi>0&&xi<N-1&&zi<N-1){ const s=Math.hypot(H[i+2]-H[i-2],H[i+2*HN]-H[i-2*HN])/32;
      const n=noise(x/900+4,z/900)*.65+noise(x/230,z/230+6)*.4+noise(x/70,z/70)*.18; d=smooth(-.16,.22,n+.12*smooth(60,300,h))*(1-smooth(.62,.95,s))*smooth(4,11,h)*(1-smooth(760,1040,h+n*150));
      d*=smooth(1.02,1.35,inTown(x,z)); const rx=Math.max(0,Math.abs(x-RWY.x)-1150), rz=Math.max(0,Math.abs(z-RWY.z-40)-260); d*=smooth(10,120,Math.hypot(rx,rz));
      const ax=Math.abs(x-RWY.x)-800; if(ax>0&&ax<2600&&Math.abs(z-RWY.z)<130) d*=smooth(50,130,Math.abs(z-RWY.z));
      const f=fieldMask(x,z); if(f>0) d*=1-f*(noise(x/260+9,z/260)>.28?.15:.96); }
    FOREST[zi*N+xi]=sat(d)*255; } }
/* 镇里院子之间的树：离房子和路都够远才种 */
function townTrees(){ for(let zi=0;zi<1024;zi++) for(let xi=0;xi<1024;xi++){ const x=xi*16-HALFW,z=zi*16-HALFW; if(Math.abs(x-TOWN.x)>950||Math.abs(z-TOWN.z)>720||inTown(x,z)>1.15||heightAt(x,z)<3.5) continue; let ok=noise(x/40,z/40)>-.35; for(const b of TOWNB) if(Math.abs(b.x-x)<30&&Math.abs(b.z-z)<30&&Math.max(Math.abs((x-b.x)*b.c-(z-b.z)*b.sn)-b.w/2,Math.abs((x-b.x)*b.sn+(z-b.z)*b.c)-b.d/2)<5.5) ok=false; if(ok) for(const q of ROADS) for(const p of q.pts) if(Math.abs(p[0]-x)<16&&Math.abs(p[1]-z)<16&&Math.hypot(p[0]-x,p[1]-z)<13) ok=false; if(ok) FOREST[zi*1024+xi]=150; } }
const forestAt=(x,z)=>{ const xi=Math.round((x+HALFW)/16), zi=Math.round((z+HALFW)/16); return xi<0||zi<0||xi>1023||zi>1023?0:FOREST[zi*1024+xi]/255; };

/* ---------- 小镇：街道与房屋（位置同时用于绘图与碰撞） ---------- */
const TROT=-.12, TC=Math.cos(TROT), TS=Math.sin(TROT);
const T2W=(u,v)=>[TOWN.x+u*TC-v*TS, TOWN.z+u*TS+v*TC];
function buildTown(){ TOWNB.length=0; ROADS.length=0; const r=mulberry(77), US=[-660,-540,-425,-310,-200,-95,10,115,225,340,455,570,690], VS=[-430,-335,-245,-155,-70,20,110,200,285,370,455];
  const ok=(u,v,m=6)=>{ const [x,z]=T2W(u,v); return inTown(x,z)<1&&heightAt(x,z)>m; };
  const road=(a,b,w)=>{ let seg=[]; const n=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/12); for(let i=0;i<=n;i++){ const u=lerp(a[0],b[0],i/n),v=lerp(a[1],b[1],i/n); if(ok(u,v,3.2)) seg.push(T2W(u,v)); else { if(seg.length>2) ROADS.push({w,pts:seg}); seg=[]; } } if(seg.length>2) ROADS.push({w,pts:seg}); };
  US.forEach((u,i)=>road([u,-620],[u,620],i%3===1?9:6)); VS.forEach((v,i)=>road([-900,v],[900,v],i%3===2?10:6.5));
  ROADS.push({w:9,main:1,pts:catmull([[-2060,4180],[-1700,4090],[-1150,4110],[-600,4260],[-100,4520],T2W(-800,-245)],10)});
  ROADS.push({w:6,pts:catmull([[-2060,4180],[-2500,4050],[-2950,3800],[-3300,3650]],8)}); ROADS.push({w:6,pts:catmull([[-600,4210],[-560,3900],[-420,3600],[-500,3300]],8)});
  ROADS.push({w:7,pts:catmull([T2W(690,-245),[2350,4620],[2900,4200]],8)});
  const church=[0+62,-25]; 
  for(let i=0;i<US.length-1;i++) for(let j=0;j<VS.length-1;j++){ const u0=US[i]+8,u1=US[i+1]-8,v0=VS[j]+8,v1=VS[j+1]-8, cu=(u0+u1)/2, cv=(v0+v1)/2, dc=Math.hypot(cu,cv);
    if(i===6&&j===4){ TOWNB.push({k:'church',u:church[0],v:cv,w:15,d:32,h:12}); continue; } if(i===5&&j===4) continue;  // 广场
    if(r()<.07&&dc>200) continue;
    if(dc<300&&r()<.6){ const nx=dc<170?3:2; for(let a=0;a<nx;a++) for(let b=0;b<2;b++){ const w=(u1-u0)/nx-2,d=(v1-v0)/2-6; TOWNB.push({k:'blk',u:u0+(a+.5)*(u1-u0)/nx,v:v0+(b+.5)*(v1-v0)/2+(b?3:-3),w:w*(.86+r()*.12),d:d*(.8+r()*.15),h:3.2*(3+(r()*3|0))+(dc<120?3.2:0)}); } }
    else { const nx=Math.max(3,Math.round((u1-u0)/21)); for(let a=0;a<nx;a++) for(let b=0;b<2;b++){ if(r()<.1) continue; const w=9+r()*5,d=8+r()*3.5; TOWNB.push({k:'house',u:u0+(a+.5)*(u1-u0)/nx+(r()-.5)*4,v:b?v1-d/2-4-r()*4:v0+d/2+4+r()*4,w,d,h:3.1*(1+(r()*2.3|0))+.6,flip:r()<.3}); } } }
  const out=[]; for(const b of TOWNB){ const [x,z]=T2W(b.u,b.v); b.x=x; b.z=z; b.rot=-TROT; if(inTown(x,z)>1.02) continue; let lo=1e9,hi=-1e9; for(const [p,q] of [[-1,-1],[1,-1],[-1,1],[1,1]]){ const [X,Z]=T2W(b.u+p*b.w/2,b.v+q*b.d/2),h=heightAt(X,Z); lo=Math.min(lo,h); hi=Math.max(hi,h); } if(lo<3.2||hi-lo>6) continue; b.y=lo-1; b.base=hi; b.h+=hi-b.y; b.s=r(); out.push(b); }
  // 平原上的农舍
  for(let i=0;i<46;i++){ const x=-3300+r()*4600,z=3420+r()*760; if(Math.abs(z-RWY.z)<330&&Math.abs(x-RWY.x)<1300||fieldMask(x,z)<.9||inTown(x,z)<1.1||slopeAt(x,z)>.12) continue; const h=heightAt(x,z); if(ROADS.some(q=>q.pts.some(p=>Math.hypot(p[0]-x,p[1]-z)<20))) continue; out.push({k:r()<.4?'barn':'house',x,z,rot:r()*3,w:10+r()*6,d:8+r()*3,h:5+r()*2.5,y:h-1,base:h,s:r()}); }
  const A=(k,x,z,w,d,h)=>out.push({k,x,z,rot:0,w,d,h:h+1,y:RWY.y-1,base:RWY.y,s:r()});
  A('term',-2060,4215,90,24,9); A('hangar',-2260,4212,44,34,11); A('hangar',-2320,4212,44,34,11); A('hangar',-1880,4212,38,32,10); A('tower',-1975,4208,9,9,24);
  TOWNB.length=0; for(const b of out){ b.c=Math.cos(b.rot); b.sn=Math.sin(b.rot); b.top=b.y+b.h+(b.k==='church'?21:b.k==='blk'?Math.max(.9,Math.min(b.w,b.d)*.21):b.k==='house'||b.k==='barn'?2:0); TOWNB.push(b); }
  BGRID.clear(); for(const b of TOWNB){ const R=Math.hypot(b.w,b.d)/2+4; for(let X=Math.floor((b.x-R)/64);X<=Math.floor((b.x+R)/64);X++) for(let Z=Math.floor((b.z-R)/64);Z<=Math.floor((b.z+R)/64);Z++){ const k=X*4096+Z; if(!BGRID.has(k)) BGRID.set(k,[]); BGRID.get(k).push(b); } }
}
const BGRID=new Map();
/* 屋顶在局部坐标 (u,v) 处的高度，和 buildHouses 的造型一致：街区楼是四坡顶或平顶，教堂是中殿坡顶 + 前端钟楼 */
function roofAt(b,u,v,m){ const w=b.w/2,d=b.d/2,t=b.y+b.h; if(b.k==='blk') return b.s*13%1<.72?t+.42*clamp(Math.min(w-Math.abs(u),d-Math.abs(v)),0,Math.min(w,d)):t+.9;
  if(b.k==='church'){ const c=v+d-2.6; if(Math.abs(u)<3.4+m&&Math.abs(c)<3.4+m) return t+11+10*clamp(1-Math.max(Math.abs(u),Math.abs(c))/3.9,0,1); return v>-d+6-m?t+7*clamp(1-Math.abs(u)/w,0,1):-1e9; } return b.top; }
function hitBuilding(p,m=2){ const l=BGRID.get(Math.floor(p[0]/64)*4096+Math.floor(p[2]/64)); if(!l) return null; for(const b of l){ if(p[1]>b.top+m*.3||p[1]<b.y) continue; const dx=p[0]-b.x,dz=p[2]-b.z,u=dx*b.c-dz*b.sn,v=dx*b.sn+dz*b.c; if(Math.abs(u)<b.w/2+m&&Math.abs(v)<b.d/2+m&&p[1]<=roofAt(b,u,v,m)+m*.3) return b; } return null; }

/* ---------- 竞速航线 ---------- */
const RINGS=[];
function buildCourse(){ RINGS.length=0; const C=CANYON, at=t=>{ const f=t*(C.length-1),i=Math.min(C.length-2,f|0),u=f-i; return [lerp(C[i][0],C[i+1][0],u),lerp(C[i][1],C[i+1][1],u)]; };
  const W=[]; for(let i=0;i<11;i++) W.push([...at(.115+.815*i/10),i<2?70:52+(i%3)*14]);   // 峡谷段
  W.push([6720,1130,55],[6780,2000,50],[6050,3300,45],[5620,4250,60],[4700,5100,55],[3700,5700,40],[2850,6200,45],[1850,5900,35],[950,5720,35]);
  for(const w of W){ let m=0; for(let a=0;a<12;a++) for(const r of [0,24,46]) m=Math.max(m,surfAt(w[0]+Math.cos(a/12*TAU)*r,w[1]+Math.sin(a/12*TAU)*r)); RINGS.push({x:w[0],z:w[1],y:Math.max(m+48,w[2]+20),r:30}); }
  for(let k=0;k<4;k++) for(let i=0;i<RINGS.length;i++){ const a=RINGS[i]; for(const j of [i-1,i+1]){ const b=RINGS[j]; if(b){ const d=Math.hypot(a.x-b.x,a.z-b.z); a.y=Math.max(a.y,b.y-d*.2); } } }
  RINGS.forEach((a,i)=>{ const p=RINGS[Math.max(0,i-1)],n=RINGS[Math.min(RINGS.length-1,i+1)]; const v=[n.x-p.x,(n.y-p.y)*.6,n.z-p.z],l=Math.hypot(...v); a.n=v.map(q=>q/l); });
}

/* ---------- 飞行模型：街机式，飞机自己保持平稳 ---------- */
const GEAR=1.32, VMIN=36, VMAX=128, G9=9.81;
const FM={ yawK:1.5, yawT:.17, pitK:2.0, pitT:.12, turn:.70, pitchMax:.95, keyPitch:.80 };
const fwdOf=(yaw,pit)=>{ const c=Math.cos(pit); return [-Math.sin(yaw)*c,Math.sin(pit),-Math.cos(yaw)*c]; };
function newPlane(o){ const P={p:[0,600,0],yaw:0,pit:0,bank:0,bw:0,wy:0,wp:0,v:80,thr:.55,d:[0,0,-1],ground:false,roll:null,rollA:0,aimYaw:0,aimPit:0,rpm:.6,air:0,vy:0,...o}; P.p=P.p.slice(); P.d=fwdOf(P.yaw,P.pit); if(o.aimYaw===undefined) P.aimYaw=P.yaw; if(o.aimPit===undefined) P.aimPit=P.pit; return P; }
const newInput=()=>({x:0,y:0,thr:0,mouse:false});
function startRoll(P,dir){ if(P.ground||P.roll) return false; P.roll={t:0,dir}; return true; }
/* 一小步。返回事件：null | {t:'touch',...} | {t:'crash',why} */
function flyStep(P,I,h,env){
  let ev=null; const v0=P.v;
  P.thr=sat(P.thr+I.thr*h*.55);
  // 期望角速度
  let wyT, wpT; const maxT=FM.turn*(P.v>80?80/P.v*.35+.65:1);
  if(I.mouse){ const ey=wrapA(P.aimYaw-P.yaw), ep=clamp(P.aimPit,-FM.pitchMax,FM.pitchMax)-P.pit; wyT=clamp(ey*FM.yawK,-maxT,maxT); wpT=clamp(ep*FM.pitK,-.85,.85); }
  else { wyT=-I.x*maxT; const t=I.y*FM.keyPitch; wpT=clamp((t-P.pit)*FM.pitK*(I.y?1:.8),-.8,.8); }
  // 地图边界：越往外越强地带回岛上
  const r=Math.hypot(P.p[0],P.p[2]); P.edge=smooth(8900,10600,r);
  if(P.edge>0){ const home=Math.atan2(P.p[0],P.p[2]), e=wrapA(home-P.yaw), out=smooth(.5,1.4,Math.abs(e)); const k=P.edge*out; wyT=lerp(wyT,clamp(e*FM.yawK,-maxT,maxT),k); if(I.mouse) P.aimYaw+=clamp(wrapA(home-P.aimYaw),-1,1)*k*h*1.6; }
  const top=smooth(2700,3300,P.p[1]); if(top>0){ wpT=lerp(wpT,Math.min(wpT,(-.06-P.pit)*2),top); if(I.mouse) P.aimPit=Math.min(P.aimPit,lerp(1.2,-.02,top)); }
  if(P.ground){
    const s=smooth(2,14,P.v); wyT*=s*.62; const can=smooth(24,34,P.v); const want=I.mouse?P.aimPit*2.2:I.y*.5; const t=clamp(want,0,.17)*can; wpT=clamp((t-P.pit)*3,-.5,.5);
  }
  P.wy+=(wyT-P.wy)*(1-Math.exp(-h/FM.yawT)); P.wp+=(wpT-P.wp)*(1-Math.exp(-h/FM.pitT));
  P.yaw=wrapA(P.yaw+P.wy*h); P.pit=clamp(P.pit+P.wp*h,-1.25,1.25);
  if(I.mouse&&!P.ground){ const e=wrapA(P.aimYaw-P.yaw); if(Math.abs(e)>1.9) P.aimYaw=wrapA(P.yaw+Math.sign(e)*1.9); }
  // 坡度：跟着期望转弯率走，略有提前量，临界阻尼
  const wl=lerp(P.wy,wyT,.45), bT=P.ground?0:clamp(1.12*Math.atan(wl*Math.max(P.v,45)/G9*.62),-1.32,1.32), wn=P.ground?9:6.4;
  P.bw+=((bT-P.bank)*wn*wn-2*wn*P.bw)*h; P.bank+=P.bw*h;
  if(P.roll){ P.roll.t+=h/.95; const t=P.roll.t; if(t>=1){ P.roll=null; P.rollA=0; } else P.rollA=-P.roll.dir*TAU*(t*t*t*(t*(t*6-15)+10)); }
  // 速度
  const f=fwdOf(P.yaw,P.pit);
  if(P.ground){ const off=!env.runway(P.p[0],P.p[2]); let a=P.thr*7.2*(1-(P.v/135)**2)-.35-(off?1.6:0); if(P.thr<.06) a-=5.2; P.v=Math.max(0,P.v+a*h); if(P.v<.35&&a<0) P.v=0; }
  else { const tgt=lerp(40,122,P.thr); let a=(tgt-P.v)*(tgt>P.v?.42:.30)-G9*Math.sin(P.pit)*.62-Math.abs(P.wy)*P.v*.028; P.v=clamp(P.v+a*h,VMIN*.9,VMAX+22); }
  P.acc=(P.v-v0)/h;
  // 航迹比机头慢半拍：有重量，但不飘
  if(P.ground){ P.d=[-Math.sin(P.yaw),0,-Math.cos(P.yaw)]; }
  else { const k=1-Math.exp(-h*5.2); let l=0; for(let i=0;i<3;i++){ P.d[i]+=(f[i]-P.d[i])*k; l+=P.d[i]**2; } l=Math.sqrt(l)||1; for(let i=0;i<3;i++) P.d[i]/=l; }
  let vy=P.d[1]*P.v;
  if(!P.ground){ P.air+=h; const lack=Math.max(0,50-P.v); vy-=lack*.17; const agl=P.p[1]-GEAR-surfAt(P.p[0],P.p[2]); P.agl=agl; if(agl<11&&vy<0&&agl>=0) vy*=lerp(.62,1,sat(agl/11)); }
  P.p[0]+=P.d[0]*P.v*h; P.p[2]+=P.d[2]*P.v*h; if(!P.ground) P.p[1]+=vy*h; P.vy=vy;
  // 接触
  const gh=heightAt(P.p[0],P.p[2]), wet=gh<=0, s=Math.max(gh,0);
  if(P.ground){
    P.p[1]=s+GEAR; P.vy=0; P.agl=0;
    if(wet) return {t:'crash',why:'冲进了海里'};
    if(slopeAt(P.p[0],P.p[2])>.34&&P.v>8) return {t:'crash',why:'冲上了陡坡'};
    if(P.v>38&&P.pit>.045){ P.ground=false; P.air=0; P.d=fwdOf(P.yaw,Math.max(.03,P.pit*.5)); P.p[1]+=.05; ev={t:'lift'}; }
  } else if(P.p[1]-GEAR<=s){
    if(wet) return {t:'crash',why:'撞上了海面'};
    const e=6,gx=(heightAt(P.p[0]+e,P.p[2])-heightAt(P.p[0]-e,P.p[2]))/(2*e),gz=(heightAt(P.p[0],P.p[2]+e)-heightAt(P.p[0],P.p[2]-e))/(2*e);
    const sink=(gx*P.d[0]+gz*P.d[2])*P.v-vy, bankA=Math.abs(wrapA(P.bank+P.rollA)), sl=Math.hypot(gx,gz);
    if(sl>.2) return {t:'crash',why:'撞上了山坡'}; if(sink>8.2) return {t:'crash',why:'下沉太快，砸在了地上'}; if(bankA>.52) return {t:'crash',why:'侧倾太大，翼尖擦地'}; if(P.pit<-.26) return {t:'crash',why:'机头扎进了地里'};
    if(forestAt(P.p[0],P.p[2])>.45) return {t:'crash',why:'落进了树林'};
    P.p[1]=s+GEAR; ev={t:'touch',sink,x:P.p[0],z:P.p[2],bank:bankA,pit:P.pit,yaw:P.yaw,air:P.air,v:P.v};
    if(sink>2.6){ P.d=[P.d[0],.02+(sink-2.6)*.0045,P.d[2]]; P.p[1]+=.06; P.pit=Math.max(P.pit,.03); P.air=0; P.v*=.985; }   // 弹跳
    else { P.ground=true; P.wp=0; P.roll=null; P.rollA=0; }
  }
  const nose=[P.p[0]+f[0]*3.2,P.p[1]+f[1]*3.2,P.p[2]+f[2]*3.2]; if(!P.ground&&nose[1]<heightAt(nose[0],nose[2])-.4) return {t:'crash',why:'撞上了山坡'};
  if(P.p[1]<90&&hitBuilding(P.p)) return {t:'crash',why:'撞上了建筑'};
  P.rpm=damp(P.rpm,.28+.72*P.thr,3,h);
  return ev;
}
const onRunway=(x,z)=>Math.abs(x-RWY.x)<=RWY.len/2+5&&Math.abs(z-RWY.z)<=RWY.wid/2+1;
const ENV={runway:(x,z)=>onRunway(x,z)||(Math.abs(x-RWY.x)<700&&z>4222&&z<4300)};

/* 找一条安全的空中恢复航线 */
function safeSpawn(x,z,yaw){ const r=Math.hypot(x,z); if(r>8200){ x*=8200/r; z*=8200/r; } let best=null;
  for(let i=0;i<16;i++){ const o=(i+1>>1)*(i&1?1:-1)*TAU/16, y=wrapA(yaw+o), dx=-Math.sin(y),dz=-Math.cos(y); let near=0,far=0; for(let s=-200;s<=2600;s+=60) for(const w of [-90,0,90]){ const q=surfAt(x+dx*s-dz*w,z+dz*s+dx*w); if(s<900) near=Math.max(near,q); far=Math.max(far,q-Math.max(0,s-900)*.12); }
    const alt=Math.max(near+130,far+110,220), cost=alt+Math.abs(o)*70; if(!best||cost<best.cost) best={cost,p:[x,alt,z],yaw:y}; } return best; }

/* ---------- 一局 ---------- */
const MODES={free:'自由飞行',race:'穿环竞速',land:'降落挑战'};
let S=null;   // null = 主菜单
function newGame(o){ // o:{mode,start:'air'|'runway'|'climb',tod}
  const s={mode:o.mode,start:o.start||'air',tod:o.tod||'noon',phase:'play',t:0,time:0,ev:[],crash:0,crashes:0,hist:[],histT:0,maxAlt:0,maxV:0,dist:0,ring:0,passed:[],missed:-1,race:null,land:null,result:null,msg:'',I:newInput(),wait:0};
  if(o.mode==='race'){ s.P=newPlane({...ringSpawn(s),v:72,thr:.45}); s.race={t:0,on:false}; }
  else if(o.mode==='land'){ s.P=newPlane(approachSpawn()); s.land={tries:0,first:null,hard:0,roll:0}; }
  else if(o.start==='runway'){ s.P=newPlane({p:[RWY.x-RWY.len/2+60,RWY.y+GEAR,RWY.z],yaw:-Math.PI/2,v:0,thr:0,ground:true}); }
  else { const x=-3450,z=5250,g=safeSpawn(x,z,-.75); s.P=newPlane({p:[x,Math.max(520,g.p[1]),z],yaw:-.62,v:82,thr:.55}); }
  return s; }
function approachSpawn(){ return {p:[RWY.x-RWY.len/2-3300,RWY.y+222,RWY.z+150],yaw:-Math.PI/2+.02,v:60,thr:.2}; }
function scoreLanding(a){ // a:{sink,off,along,bank,pit,hdg,rwy}
  const part=(x,good,bad)=>1-sat((x-good)/(bad-good)); const it=[]; const add=(n,max,k,txt)=>it.push({n,max,s:Math.round(max*k),txt});
  add('下沉率',40,Math.pow(part(a.sink,.9,6),1.15),`${a.sink.toFixed(1)} 米/秒，${a.sink<1.2?'轻柔得像羽毛':a.sink<2.2?'很平稳':a.sink<3.6?'偏重，拉平可以再早一点':'太重了，离地约 15 米就该慢慢抬头'}`);
  add('中线偏差',25,a.rwy?part(a.off,1.5,22):0,a.rwy?`偏离 ${a.off.toFixed(1)} 米，${a.off<3?'正压中线':a.off<9?'还不错':'进近时早点对正跑道'}`:'没有落在跑道上');
  const d=Math.abs(a.along-300); add('接地点',20,a.rwy?part(d,70,620):0,a.rwy?`跑道入口后 ${Math.round(a.along)} 米，${d<90?'就在接地区':a.along<300?'偏早':'偏远，可以早些收油门'}`:'没有落在跑道上');
  const att=(part(a.bank/D2R,2,16)+part(a.hdg/D2R,2,14)+(a.pit<-.01?part(-a.pit/D2R,.5,8):part(a.pit/D2R,9,16)))/3; add('姿态',15,att,`侧倾 ${(a.bank/D2R).toFixed(0)}°，机头${a.pit<-.01?'偏低':'微抬'} ${Math.abs(a.pit/D2R).toFixed(0)}°，航向偏 ${(a.hdg/D2R).toFixed(0)}°`);
  let tot=it.reduce((q,b)=>q+b.s,0); if(a.sink>5) tot=Math.min(tot,45); if(!a.rwy) tot=Math.min(tot,40);
  return {items:it,total:tot,grade:!a.rwy?'偏离跑道':tot>=90?'完美着陆':tot>=75?'漂亮的着陆':tot>=60?'平安落地':'重着陆'}; }
function doCrash(s,why){ s.crash=2; s.crashes++; s.why=why; s.ev.push({t:'crash',why,wet:heightAt(s.P.p[0],s.P.p[2])<=0,p:s.P.p.slice()}); if(s.land){ s.land.first=null; s.land.tries++; } }
function respawn(s){ const P=s.P; let q;
  if(s.mode==='land') q=approachSpawn();
  else if(s.mode==='race'){ raceBack(s); s.crash=0; s.hist.length=0; s.I.x=s.I.y=0; s.ev.push({t:'respawn'}); return; }
  else { const b=s.hist.length?s.hist[0]:P.p; const g=safeSpawn(b[0],b[2],P.yaw); q={p:g.p,yaw:g.yaw,v:80,thr:.55}; }
  s.P=newPlane(q); s.crash=0; s.hist.length=0; s.I.x=s.I.y=0; s.ev.push({t:'respawn'}); }
/* 竞速回到环前（坠机或按 B）：比原来的位置更靠近环时，按 60 米/秒补上这段路的时间，抄不了近路 */
function raceBack(s){ const a=RINGS[Math.min(s.ring,RINGS.length-1)],q=ringSpawn(s),D=p=>Math.hypot(p[0]-a.x,p[1]-a.y,p[2]-a.z),k=Math.max(0,D(s.P.p)-D(q.p))/60; s.P=newPlane(q); s.missed=-1; if(s.race.on&&k>.5){ s.race.t+=k; s.ev.push({t:'pen',k}); } return k; }
function ringSpawn(s){ const a=RINGS[Math.min(s.ring,RINGS.length-1)]; let best=null;
  // 从环前方退回去找一段没有遮挡的直线
  for(let back=560;back>=200;back-=60) for(let up=0;up<=360;up+=30) for(const o of [0,.25,-.25,.5,-.5]){ const y=Math.atan2(-a.n[0],-a.n[2])+o, x=a.x+Math.sin(y)*back, z=a.z+Math.cos(y)*back, yy=a.y+up; let clr=1e9; for(let i=0;i<=20;i++){ const t=i/20; for(const w of [-42,0,42]){ const k=w*(1-t*.6); clr=Math.min(clr,lerp(yy,a.y,t)-surfAt(lerp(x,a.x,t)+Math.cos(y)*k,lerp(z,a.z,t)-Math.sin(y)*k)); } } if(clr<26) continue; const cost=up*1.6+(560-back)*.8+Math.abs(o)*150; if(!best||cost<best.cost) best={cost,p:[x,yy,z],yaw:y}; }
  if(!best){ best={p:[a.x-a.n[0]*300,a.y+400,a.z-a.n[2]*300],yaw:Math.atan2(-a.n[0],-a.n[2])}; }
  const dx=Math.hypot(a.x-best.p[0],a.z-best.p[2]), pit=Math.atan2(a.y-best.p[1],dx); return {p:best.p,yaw:Math.atan2(-(a.x-best.p[0]),-(a.z-best.p[2])),pit,v:66,thr:.4}; }
/* 推进一帧（dt 任意，内部切成小步） */
function tick(s,dt){ if(s.phase!=='play') return; dt=Math.min(dt,.25); s.t+=dt;
  if(s.race&&s.race.on) s.race.t+=dt;
  if(s.crash>0){ s.crash-=dt; if(s.crash<=0) respawn(s); return; }
  s.time+=dt; const P=s.P, n=Math.max(1,Math.ceil(dt/(1/120)-1e-6)), h=dt/n;
  for(let i=0;i<n;i++){ const a=P.p.slice(); const e=flyStep(P,s.I,h,ENV); s.dist+=Math.hypot(P.p[0]-a[0],P.p[1]-a[1],P.p[2]-a[2]);
    if(e){ if(e.t==='crash'){ doCrash(s,e.why); return; } s.ev.push(e); if(e.t==='touch') onTouch(s,e); if(e.t==='lift'&&s.land) s.land.roll=0; }
    if(s.race&&ringStep(s,a,P.p)) return; }
  s.maxAlt=Math.max(s.maxAlt,P.p[1]); s.maxV=Math.max(s.maxV,P.v);
  s.histT-=dt; if(s.histT<=0){ s.histT=.5; if(!P.ground){ s.hist.push(P.p.slice()); if(s.hist.length>12) s.hist.shift(); } }
  if(s.land&&s.land.first&&P.ground){ s.land.roll+=dt; if(P.v<14||s.land.roll>12&&(P.v<40||P.thr<.4)){ const L=s.land.first; s.result={kind:'land',...scoreLanding(L),tries:s.land.tries}; s.phase='over'; s.ev.push({t:'over'}); } }
}
function onTouch(s,e){ if(!s.land) return; const L=s.land, a={sink:e.sink,off:Math.abs(e.z-RWY.z),along:e.x-(RWY.x-RWY.len/2),bank:e.bank,pit:e.pit,hdg:Math.abs(wrapA(e.yaw+Math.PI/2)),rwy:onRunway(e.x,e.z)};
  if(Math.abs(wrapA(e.yaw-Math.PI/2))<Math.PI/2){ a.hdg=Math.abs(wrapA(e.yaw-Math.PI/2)); a.along=RWY.len-a.along; }   // 从东头反向降落也算
  if(L.first&&e.air<4) L.first.sink=Math.max(L.first.sink,e.sink); else { L.first=a; L.roll=0; } }
function ringStep(s,a,b){ const R=RINGS[s.ring]; if(!R) return false; const n=R.n, da=(a[0]-R.x)*n[0]+(a[1]-R.y)*n[1]+(a[2]-R.z)*n[2], db=(b[0]-R.x)*n[0]+(b[1]-R.y)*n[1]+(b[2]-R.z)*n[2];
  if(da<0&&db>=0){ const t=da/(da-db), x=lerp(a[0],b[0],t)-R.x,y=lerp(a[1],b[1],t)-R.y,z=lerp(a[2],b[2],t)-R.z, d=Math.hypot(x,y,z);
    if(d<=R.r+3){ s.passed.push(s.race.t); if(!s.race.on) s.race.on=true; s.ring++; s.missed=-1; s.ev.push({t:'ring',i:s.ring-1,c:d/R.r}); if(s.ring>=RINGS.length){ s.result={kind:'race',time:s.race.t,crashes:s.crashes}; s.phase='over'; s.ev.push({t:'over'}); return true; } }
    else if(d<420&&s.missed!==s.ring){ s.missed=s.ring; s.ev.push({t:'miss',i:s.ring}); } }
  return false; }
