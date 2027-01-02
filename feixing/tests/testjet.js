// 喷气机手感与失事的行为测试：node testjet.js [index.html]
// 客机 / 小飞机逐步不变的对照数据在 jet_liner_ref.json：用改前版本生成 node testjet.js <改前 index.html> --gen
const fs=require('fs'),path=require('path'),crypto=require('crypto');
const file=process.argv[2]&&!process.argv[2].startsWith('--')?process.argv[2]:path.join(__dirname,'..','index.html');
const raw=fs.readFileSync(file,'utf8');const a=raw.indexOf('/*==LOGIC==*/'),b=raw.indexOf('/*==END LOGIC==*/');
const SRC=raw.slice(a,b);
let CACHE=null;
function load(){ const names=['H','FOREST','genTerrain','buildTown','buildCourse','heightAt','surfAt','RINGS','RWY','newPlane','newInput','flyStep','ENV','newGame','tick','startRoll','instr','alerts','crewTip','setFlap','setGear','setSB','AC','aTrim','casOf','sigma','ringSpawn']
    .concat(['setLang','whyText','Lg','JET','jetLevel','jetStats','jetReport','machOf'].filter(k=>new RegExp('(const|function) '+k+'\\b|\\b'+k+'=').test(SRC)));
  const m=new Function(SRC+';return {'+names.join(',')+'}')();
  if(!CACHE){ for(const _ of m.genTerrain()); CACHE={H:m.H.slice(),F:m.FOREST.slice()}; } else { m.H.set(CACHE.H); m.FOREST.set(CACHE.F); m.buildTown(); m.buildCourse(); } return m; }
const D=180/Math.PI, H=1/120;
const A=(c,msg)=>{ if(!c) throw Error(msg); };
const dot=(u,v)=>u[0]*v[0]+u[1]*v[1]+u[2]*v[2], cross=(u,v)=>[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
/* 和画面同一套次序（YXZ）由姿态角求机体的“头顶”“前方”“右方” —— 不依赖游戏里的任何姿态函数 */
function axes(P){ const cy=Math.cos(P.yaw),sy=Math.sin(P.yaw),cx=Math.cos(P.pit),sx=Math.sin(P.pit),bk=P.bank+P.rollA,cb=Math.cos(bk),sb=Math.sin(bk);
  const rot=q=>{ const x=q[0]*cb-q[1]*sb,y=q[0]*sb+q[1]*cb,z=q[2], y2=y*cx-z*sx,z2=y*sx+z*cx; return [x*cy+z2*sy,y2,-x*sy+z2*cy]; }; return {u:rot([0,1,0]),f:rot([0,0,-1]),r:rot([1,0,0])}; }
/* 绕机头方向累计滚过的角度（向右为正，度） */
function rollMeter(){ let prev=null,sum=0; return P=>{ const a=axes(P); if(prev) sum+=Math.atan2(dot(cross(prev.u,a.u),a.f),Math.max(-1,Math.min(1,dot(prev.u,a.u))))*D; prev=a; return sum; }; }
const jet=(m,o={})=>m.newPlane({T:m.AC.jet,p:[-3000,1500,6500],yaw:.4,v:160,thr:.6,flapI:0,gearDn:false,autoG:true,autoF:true,...o});
function run(m,P,I,secs,f){ const n=Math.round(secs/H); for(let i=0;i<n;i++){ if(f&&f(i*H,P,I)===false) return; const e=m.flyStep(P,I,H,m.ENV); if(e&&e.t==='crash') return e; } }
const calm=P=>Math.abs(P.bank)*D<5&&Math.abs(P.gam)*D<5;
const T=[];const test=(n,f)=>T.push([n,f]);

test('横杆打死：3 秒内滚满一圈，一直按着就一直滚',m=>{ const out=[];
  for(const v of [120,180,280]) for(const dir of [1,-1]){ const P=jet(m,{v}),I=m.newInput(),r=rollMeter(); r(P); I.x=dir; let a3=0,a6=0,t1=0;
    const e=run(m,P,I,6,t=>{ const a=r(P)*dir; if(!t1&&a>=360) t1=t; if(Math.abs(t-3)<H/2) a3=a; a6=a; });
    A(!e,'滚转中坠毁 '+(e&&e.why)); A(a3>=360,`v${v} 方向${dir}: 3 秒只滚了 ${a3.toFixed(0)}°`); A(a6>=760,`v${v}: 6 秒只滚了 ${a6.toFixed(0)}°`); out.push(`v${v}${dir>0?'右':'左'} 一圈 ${t1.toFixed(2)}s、3s 内 ${(a3/360).toFixed(2)} 圈`); }
  return out.join('；'); });

test('压杆 + 带杆：桶滚（航迹绕出螺旋，不是原地打转）',m=>{ const P=jet(m,{v:200,p:[-3000,2000,6500]}),I=m.newInput(),r=rollMeter(); r(P); I.x=1; I.y=.45; const d0=P.d.slice(),p0=P.p.slice(); let off=0,roll=0;
  const e=run(m,P,I,4,()=>{ roll=r(P); const q=[P.p[0]-p0[0],P.p[1]-p0[1],P.p[2]-p0[2]], k=dot(q,d0); off=Math.max(off,Math.hypot(q[0]-d0[0]*k,q[1]-d0[1]*k,q[2]-d0[2]*k)); });
  A(!e,'坠毁'); A(roll>340,'只滚了 '+roll.toFixed(0)); A(off>40,'螺旋半径太小 '+off.toFixed(0)); return `4 秒滚 ${roll.toFixed(0)}°，偏离原航线最多 ${off.toFixed(0)} 米`; });

test('一键桶滚：按一下，自己滚满一圈后改平',m=>{ const out=[];
  for(const [v,dir] of [[110,1],[160,-1],[250,1],[360,1]]){ const P=jet(m,{v}),I=m.newInput(),r=rollMeter(); r(P); const d0=P.d.slice(),p0=P.p.slice(); let off=0,roll=0,done=0,minAlt=P.p[1];
    A(m.startRoll(P,dir),'没能开始'); A(!m.startRoll(P,dir),'滚到一半又能再开一个');
    const e=run(m,P,I,9,t=>{ roll=r(P)*dir; const q=[P.p[0]-p0[0],P.p[1]-p0[1],P.p[2]-p0[2]], k=dot(q,d0); off=Math.max(off,Math.hypot(q[0]-d0[0]*k,q[1]-d0[1]*k,q[2]-d0[2]*k)); minAlt=Math.min(minAlt,P.p[1]); if(!done&&t>1&&!P.man) done=t; });
    A(!e,'坠毁'); A(roll>330&&roll<400,`v${v}: 净滚转 ${roll.toFixed(0)}°`); A(done>0,'一直没做完'); A(calm(P),`v${v}: 结束时没改平 bank ${(P.bank*D).toFixed(1)} gam ${(P.gam*D).toFixed(1)}`); A(off>30,'没有绕出螺旋 '+off.toFixed(0)); A(minAlt>1500-60,'掉高太多 '+minAlt.toFixed(0));
    out.push(`v${v}: ${done.toFixed(1)}s 做完，螺旋 ${off.toFixed(0)} 米，最低 ${(minAlt-1500).toFixed(0)} 米`); }
  const P=jet(m,{v:70}); A(!m.startRoll(P,1),'速度太低也能桶滚');
  return out.join('；'); });

test('一键改平：从倒扣俯冲、垂直、侧飞都能回到平飞',m=>{ A(m.jetLevel,'没有一键改平'); const out=[];
  for(const [name,o,bank,pit] of [['倒飞',{v:170},Math.PI,0],['倒扣俯冲',{v:150,p:[-3000,3000,6500]},Math.PI,-.6],['垂直向上',{v:200},0,1.5],['垂直向下',{v:120,p:[-3000,3500,6500]},0,-1.45],['侧飞 90°',{v:150},1.57,0],['大坡度低头',{v:220,p:[-3000,2500,6500]},-2.3,-.3]]){
    const P=jet(m,o),I=m.newInput(); P.bank=bank; P.pit=pit; P.gam=pit; A(m.jetLevel(P),'不接受'); let done=0,min=P.p[1]; const y0=P.p[1];
    const e=run(m,P,I,14,t=>{ min=Math.min(min,P.p[1]); if(!done&&t>.3&&!P.man) done=t; });
    A(!e,name+' 坠毁'); A(calm(P),`${name}: bank ${(P.bank*D).toFixed(1)} gam ${(P.gam*D).toFixed(1)}`); out.push(`${name} ${done.toFixed(1)}s（最多掉 ${(y0-min).toFixed(0)} 米）`); }
  { const P=jet(m),I=m.newInput(); P.bank=2; m.jetLevel(P); run(m,P,I,.3); I.x=-1; run(m,P,I,.2); A(!P.man,'松过杆以后推杆没有接管'); }
  return out.join('；'); });

test('过载限制在 +8 / −3 以内，拉得动也推得动',m=>{ const G=9.81; let max=0,min=1; const out=[];
  for(const v of [130,200,280,360]) for(const y of [1,-1]){ const P=jet(m,{v,thr:1,p:[-3000,2000,6500]}),I=m.newInput(); I.y=y; let pv=P.d.map(a=>a*P.v),hi=1,lo=1,n=0;
    run(m,P,I,3,()=>{ const vv=P.d.map(a=>a*P.v); if(n++>2){ const acc=vv.map((a,i)=>(a-pv[i])/H); acc[1]+=G; const g=dot(acc,axes(P).u)/G; if(Math.abs(g)<20){ hi=Math.max(hi,g); lo=Math.min(lo,g); } } pv=vv; });   // 独立算：由航迹加速度反推机体“头顶”方向的过载
    max=Math.max(max,hi); min=Math.min(min,lo); if(y>0) out.push(`v${v} 拉到 ${hi.toFixed(2)}g`); else out.push(`推到 ${lo.toFixed(2)}g`); }
  A(max<=8.1,'正过载超限 '+max.toFixed(2)); A(min>=-3.1,'负过载超限 '+min.toFixed(2)); A(max>7.3,'拉不到接近 8g: '+max.toFixed(2)); A(min<-2.3,'推不到接近 -3g: '+min.toFixed(2)); return `峰值 +${max.toFixed(2)} / ${min.toFixed(2)}；`+out.join('，'); });

test('失速：收油拉杆到底，告警响、机头往下掉、高度明显掉下去；松杆能改出',m=>{ const P=jet(m,{v:110,thr:0,p:[-3000,3000,6500]}),I=m.newInput(); I.y=1; let top=P.p[1],warn=0,sink=0,low=P.p[1],minPit=9,vmin=999;
  const e=run(m,P,I,30,t=>{ top=Math.max(top,P.p[1]); low=P.p[1]; sink=Math.max(sink,-P.vy); vmin=Math.min(vmin,P.ias); if(t>3) minPit=Math.min(minPit,P.pit*D); if(!warn&&m.alerts(P,null).some(a=>a.k==='stall')) warn=t||H; });
  A(!e,'3000 米上 30 秒内不该撞地 '+(e&&e.why)); A(warn>0,'没有失速告警'); A(top-low>400,`只掉了 ${(top-low).toFixed(0)} 米`); A(sink>30,`最大下沉率只有 ${sink.toFixed(0)} m/s`);
  I.y=0; I.x=0; P.thr=.8; const y1=P.p[1]; let low2=y1; const e2=run(m,P,I,20,()=>{ low2=Math.min(low2,P.p[1]); }); A(!e2,'松杆后撞地'); A(P.ias>90&&Math.abs(P.gam*D)<8,`没改出 ias ${P.ias.toFixed(0)} gam ${(P.gam*D).toFixed(0)}`);
  return `告警于 ${warn.toFixed(1)}s，从最高点掉 ${(top-low).toFixed(0)} 米，最大下沉 ${sink.toFixed(0)} m/s，最低指示空速 ${vmin.toFixed(0)} m/s，机头最低 ${minPit.toFixed(0)}°；松杆加油门后改出，又掉 ${(y1-low2).toFixed(0)} 米`; });

test('翻跟头、滚转时姿态连续（给画面和仪表的姿态角不跳变）',m=>{ const P=jet(m,{v:260,thr:1,p:[-3000,2000,6500]}),I=m.newInput(); let prev=axes(P),worst=0,inv=false,vert=false;
  const e=run(m,P,I,26,t=>{ I.y=t<12?.8:t<18?0:.5; I.x=t>=18?1:0; const q=axes(P); for(const k of ['u','f']) worst=Math.max(worst,Math.acos(Math.max(-1,Math.min(1,dot(prev[k],q[k]))))*D); prev=q; if(q.u[1]<-.8) inv=true; if(Math.abs(q.f[1])>.98) vert=true; });
  A(!e,'坠毁 '+(e&&e.why)); A(inv&&vert,'没经过倒飞和垂直'); A(worst<3,`一步里机体轴转了 ${worst.toFixed(1)}°`); return `经过了垂直和倒飞；每 1/120 秒机体轴最多转 ${worst.toFixed(2)}°`; });

test('松手回正；设置里改成“保持姿态”就不回正',m=>{ const bankAfter=keep=>{ const P=jet(m),I=m.newInput(); I.keep=keep; I.x=1; run(m,P,I,.45); I.x=0; run(m,P,I,4); return Math.abs(P.bank)*D; };
  const auto=bankAfter(false), kept=bankAfter(true); A(auto<3,'自动改平没改平 '+auto.toFixed(0)); A(kept>30,'保持姿态时坡度没保住 '+kept.toFixed(0)); return `滚一下松手 4 秒后坡度：自动改平 ${auto.toFixed(1)}°，保持姿态 ${kept.toFixed(0)}°`; });

test('极速：高空约 M1.8，海平面约 M1.1；军用推力低于音速',m=>{ const top=(y,thr,secs)=>{ const P=jet(m,{v:280,thr,p:[-3000,y,6500]}),I=m.newInput(); run(m,P,I,secs,()=>{ P.fuel=2000; }); return {M:m.machOf?m.machOf(P.v,P.p[1]):P.v/340,alt:P.p[1],kmh:P.v*3.6,ias:P.ias}; };
  const hi=top(11000,1,240), lo=top(300,1,90), mil=top(300,.8,90);
  A(hi.M>1.7&&hi.M<1.86,'高空极速 M'+hi.M.toFixed(2)); A(lo.M>1.0&&lo.M<1.25,'海平面极速 M'+lo.M.toFixed(2)); A(mil.M<1,'军用推力超音速 M'+mil.M.toFixed(2)); A(Math.abs(hi.alt-11000)<600,'高度没保持 '+hi.alt.toFixed(0));
  return `11000 米加力 M${hi.M.toFixed(2)}（${hi.kmh.toFixed(0)} 公里/时），海平面加力 M${lo.M.toFixed(2)}（${lo.kmh.toFixed(0)} 公里/时），军用推力 M${mil.M.toFixed(2)}`; });

test('油门卡点、一键收油、加力档耗油',m=>{ const P=jet(m,{thr:.6}),I=m.newInput(); I.thr=1; let at=0,held=0; run(m,P,I,1.2,()=>{ if(Math.abs(P.thr-.8)<1e-9){ held+=H; at=1; } }); A(at,'过卡点没有顿'); A(held>.25,'卡点停留太短 '+held); A(P.thr>.8,'卡点过不去');
  A(P.T.marks.includes(.8),'卡点不在军用推力'); I.thr=0;
  const burn=thr=>{ const P=jet(m,{thr,v:180}),I=m.newInput(); run(m,P,I,8); const f=P.fuel; run(m,P,I,10); return (f-P.fuel)*360; };
  const idle=burn(0),mil=burn(.8),ab=burn(1); A(ab>mil*2.2&&mil>idle*3,`耗油 ${idle.toFixed(0)}/${mil.toFixed(0)}/${ab.toFixed(0)}`); return `耗油（公斤/时）慢车 ${idle.toFixed(0)}、军用 ${mil.toFixed(0)}、加力 ${ab.toFixed(0)}`; });

test('襟翼超速会损坏，没超太多不坏',m=>{ const at=(v,secs)=>{ const P=jet(m,{v,flap:0}),I=m.newInput(); P.autoF=false; P.flapI=1; P.fp=1; let ev=false; for(let i=0;i<secs/H;i++){ P.v=v; const e=m.flyStep(P,I,H,m.ENV); if(e&&e.t==='dmg') ev=true; } return {P,ev}; };
  const ok=at(138,6), slow=at(160,3), now=at(220,.2); A(!ok.P.dmgF,'刚超一点就坏了'); A(slow.P.dmgF&&slow.ev,'超速 10% 以上持续没坏'); A(now.P.dmgF&&now.ev,'大幅超速没立刻坏');
  A(!m.setFlap(now.P,-1)&&!m.setFlap(now.P,1),'坏了的襟翼还能收放'); A(m.alerts(now.P,null).some(a=>a.k==='flapx'),'没有损坏提示'); return `襟翼 20° 限速 135 m/s：138 不坏，指示 ${slow.P.ias.toFixed(0)} 持续 1.2 秒以上损坏，${now.P.ias.toFixed(0)} 立即损坏`; });

test('出界不再拉回，40 公里记“脱离空域”结束',m=>{ const s=m.newGame({mode:'free',type:'jet'}); s.P.p=[15000,2500,0]; s.P.yaw=-Math.PI/2; s.P.d=[1,0,0]; s.P.v=250; let warn=0,drift=0;
  for(let i=0;i<60*260&&s.phase==='play';i++){ m.tick(s,1/60); drift=Math.max(drift,Math.abs(s.P.yaw+Math.PI/2)); const r=Math.hypot(s.P.p[0],s.P.p[2]); if(!warn&&m.alerts(s.P,s).some(a=>a.k==='zone')) warn=r; }
  const r=Math.hypot(s.P.p[0],s.P.p[2]); A(s.phase==='over','没有结束，离中心 '+(r/1000).toFixed(1)+' 公里'); A(s.result.kind==='out','结束类型 '+s.result.kind); A(r>39900&&r<40200,'结束位置 '+r); A(drift<.02,'被拉回了，航向偏了 '+(drift*D).toFixed(1)+'°'); A(warn>33500&&warn<35000,'提醒位置 '+warn); return `${(warn/1000).toFixed(1)} 公里提醒，${(r/1000).toFixed(1)} 公里结束，航向最大偏 ${(drift*D).toFixed(2)}°`; });

test('撞海、撞山：本局结束并出事故报告（自由飞行 / 竞速 / 降落挑战）',m=>{ const out=[];
  let peak=[0,0,0]; for(let x=-7000;x<=7000;x+=200) for(let z=-7000;z<=7000;z+=200){ const h=m.heightAt(x,z); if(h>peak[1]) peak=[x,h,z]; }
  for(const mode of ['free','race','land']) for(const what of ['sea','ground']){ const s=m.newGame({mode,type:'jet'}); A(s,'没有开局');
    if(what==='sea'){ s.P.p=[-12000,300,12000]; s.P.pit=s.P.gam=-.9; } else { s.P.p=[peak[0]-600,peak[1]-60,peak[2]]; s.P.yaw=-Math.PI/2; s.P.pit=s.P.gam=0; } s.P.d=[-Math.sin(s.P.yaw)*Math.cos(s.P.gam),Math.sin(s.P.gam),-Math.cos(s.P.yaw)*Math.cos(s.P.gam)]; s.P.v=180; s.P.ground=false;
    let crash=false,over=false; for(let i=0;i<60*12&&s.phase==='play';i++){ m.tick(s,1/60); for(const e of s.ev){ if(e.t==='crash') crash=true; if(e.t==='over') over=true; } s.ev.length=0; }
    for(let i=0;i<300;i++) m.tick(s,1/60);
    A(crash,mode+what+' 没撞上'); A(s.phase==='over'&&over,mode+' 撞了之后没有结束（phase '+s.phase+'）'); const r=s.result; A(r&&r.kind==='crash'&&r.cat===what&&r.mode===mode,mode+' 报告 '+JSON.stringify(r)); A(r.why&&r.v>300&&r.time>0,'报告内容 '+JSON.stringify(r)); out.push(`${mode}/${r.why}/${r.v.toFixed(0)}km/h`); }
  return out.join('，'); });

test('低空做机动时不自动放轮；机翼放平慢慢下降才放',m=>{ const gear=bank=>{ const s=m.newGame({mode:'free',type:'jet'}); s.P=s.mk({p:[-9000,136,6500],yaw:.4,v:80,flap:0,gear:0}); s.P.gam=s.P.pit=-.08; s.P.d=[Math.sin(-.4)*Math.cos(.08),-Math.sin(.08),-Math.cos(.4)*Math.cos(.08)]; s.P.bank=bank; for(let i=0;i<6;i++) m.tick(s,H); return s.P.gearDn; };
  A(!gear(1.2),'大坡度时自己把轮子放下来了'); A(gear(0),'平稳下降时没自动放轮'); return '坡度 69° 不放，坡度 0° 放'; });

test('事故累计统计',m=>{ A(m.jetStats,'没有统计'); let a=m.jetStats(null,{kind:'crash',cat:'sea'}); a=m.jetStats(a,{kind:'crash',cat:'ground'}); a=m.jetStats(a,{kind:'out',cat:'out'}); a=m.jetStats(a,{kind:'crash',cat:'land'}); A(a.n===3&&a.sea===1&&a.ground===1&&a.land===1&&a.out===1,JSON.stringify(a)); return JSON.stringify(a); });

test('任意乱推杆不出 NaN，过载始终在限内',m=>{ let seed=7; const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647; let n=0,crashes=0,gmax=0,gmin=0;
  for(let k=0;k<60;k++){ const P=jet(m,{v:40+rnd()*300,p:[-3000,200+rnd()*6000,6500],thr:rnd()}),I=m.newInput(); P.yaw=rnd()*6.28-3.14; P.pit=rnd()*3-1.5; P.gam=P.pit; P.bank=rnd()*6.28-3.14; let t=0;
    const e=run(m,P,I,20,()=>{ if((t+=H)>.7){ t=0; I.x=rnd()*2-1; I.y=rnd()*2-1; I.thr=Math.floor(rnd()*3)-1; I.mouse=rnd()<.25; P.aimYaw=rnd()*6-3; P.aimPit=rnd()*2-1; if(rnd()<.06) m.startRoll(P,rnd()<.5?-1:1); if(rnd()<.05) m.jetLevel(P); if(rnd()<.08) m.setFlap(P,rnd()<.5?-1:1); if(rnd()<.05) m.setSB(P); }
      const bad=[P.v,P.p[0],P.p[1],P.p[2],P.yaw,P.pit,P.bank,P.nz??P.nzv,P.ias,P.fuel].some(x=>!Number.isFinite(x)); if(bad) throw Error('NaN 第 '+k+' 局'); gmax=Math.max(gmax,P.nz??P.nzv); gmin=Math.min(gmin,P.nz??P.nzv); n++; }); if(e) crashes++; }
  A(gmax<=8.001&&gmin>=-3.001,`过载 ${gmin} ${gmax}`); return `60 局 ${n} 步，撞毁 ${crashes} 局，过载 ${gmin.toFixed(2)}～${gmax.toFixed(2)}`; });

/* —— 客机、小飞机逐步不变 —— */
function lockstep(m){ const out={}; const rec=(h,o)=>h.update(JSON.stringify(o));
  for(const type of ['liner','prop']) for(const mode of ['free','race','land']) for(const start of ['air','runway']){ const s=m.newGame({mode,type,start,simple:false}); if(!s) continue; const h=crypto.createHash('sha1'); let seed=11; const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647; let n=0;
    for(let i=0;i<60*90&&s.phase==='play';i++){ if(i%45===0){ const I=s.I; I.x=rnd()<.4?0:rnd()*2-1; I.y=rnd()<.4?0:rnd()*1.4-.6; I.thr=Math.floor(rnd()*3)-1; I.mouse=rnd()<.2; s.P.aimYaw=s.P.yaw+rnd()-.5; s.P.aimPit=rnd()*.4-.15; if(i>600&&rnd()<.05) m.setFlap(s.P,rnd()<.5?-1:1); if(rnd()<.03) m.setGear(s.P); if(rnd()<.04) m.setSB(s.P); if(rnd()<.03) m.startRoll(s.P,1); }
      if(start==='runway'&&i<60*14){ s.I.x=0; s.I.y=s.P.v>70?.35:0; s.I.thr=1; s.I.mouse=false; }
      m.tick(s,1/60); n++; rec(h,s.P); if(i%40===0){ rec(h,m.instr(s.P,s)); rec(h,m.crewTip(s,false)); rec(h,m.alerts(s.P,s)); } rec(h,s.ev.map(e=>e.t)); s.ev.length=0; }
    out[type+'-'+mode+'-'+start]={n,crashes:s.crashes,sha:h.digest('hex')}; }
  return out; }

const REF=path.join(__dirname,'jet_liner_ref.json');
if(process.argv.includes('--gen')){ const m=load(); fs.writeFileSync(REF,JSON.stringify(lockstep(m),null,1)); console.log('已生成',REF); process.exit(0); }
test('三语：喷气机的告警、机长提示、结束原因，英文没有汉字、繁体没有简体字',m=>{ A(m.setLang&&m.whyText,'页面没有三语'); const SIMP=new Set(require('./i18n_simp.js')), body=SRC.slice(SRC.indexOf('function flyJet')), why=[...new Set([...body.slice(0,body.search(/\n\}/)).matchAll(/why:([^,}]*)/g)].flatMap(q=>[...q[1].matchAll(/'([^']+)'/g)].map(x=>x[1])))];
  A(why.length>=8,'没从 flyJet 里取到出事原因 '+why.length); const seen=[];
  for(const lang of ['en','zht']){ m.setLang(lang); const bad=x=>lang==='en'?/[\u3000-\u303f\u4e00-\u9fff\uff00-\uffef]/.test(x):[...x].some(c=>SIMP.has(c)); const out=why.map(w=>m.whyText(w));
    const s=m.newGame({mode:'free',type:'jet',start:'air'}); Object.assign(s.P,{dmgF:1,dmgT:3,p:[36000,1500,0],ground:false}); const al=m.alerts(s.P,s); A(al.some(q=>q.k==='flapx')&&al.some(q=>q.k==='zone'),lang+' 没出襟翼损坏 / 空域告警'); for(const q of al) out.push(q.t,q.say||'');
    for(const touch of [false,true]) for(const inv of [false,true]){ const l=m.newGame({mode:'land',type:'jet'}); l.inv=inv; Object.assign(l.P,{bank:2,gam:-.7,ground:false}); const tip=m.crewTip(l,touch); A(tip,lang+' 大姿态没给改平提示'); out.push(tip);
      for(const k of [{v:45,pit:.4,thr:0},{ground:true,v:90,thr:1},{fuel:0}]){ const g=m.newGame({mode:'free',type:'jet',start:'runway'}); g.inv=inv; Object.assign(g.P,k); out.push(m.crewTip(g,touch)||''); } }
    const wrong=out.filter(x=>bad(String(x))); A(!wrong.length,lang+' 漏翻：'+[...new Set(wrong)].slice(0,8).join(' | ')); seen.push(lang+' '+out.filter(Boolean).length+' 条'); }
  m.setLang('zh'); return seen.join('，'); });
test('客机、小飞机和改前逐步一致（状态、仪表、提示、告警）',m=>{ const ref=JSON.parse(fs.readFileSync(REF,'utf8')), now=lockstep(m); for(const k in ref){ A(now[k],'缺 '+k); A(now[k].n===ref[k].n&&now[k].sha===ref[k].sha,k+' 不一致 '+JSON.stringify(now[k])+' 应为 '+JSON.stringify(ref[k])); } return Object.keys(ref).length+' 组场景，共 '+Object.values(ref).reduce((a,b)=>a+b.n,0)+' 帧逐帧哈希一致'; });

let fail=0; const only=process.argv.find(a=>a.startsWith('--only='));
for(const [n,f] of T){ if(only&&!n.includes(only.slice(7))) continue; try{ const info=f(load()); console.log('  通过  '+n+(info?'\n        '+info:'')); }catch(e){ fail++; console.log('  失败  '+n+'\n        '+e.message); } }
console.log(fail?`\n失败 ${fail} 项（共 ${T.length} 项）`:`\n全部通过 ${T.length} 项`); process.exit(fail?1:0);
