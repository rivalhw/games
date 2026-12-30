/* 《云上》全程管制指令模块 atc.js —— 经典脚本，浏览器（window.ATC）与 Node（module.exports）共用。
 * 不碰 DOM，不用计时器；所有计时用 atcStep 的 dt 累加；随机数由种子决定；状态是纯 JSON。
 * 坐标：x 东、z 南（米）；航向：真航向以正北为 0 顺时针；对话里一律磁航向。
 * 用语来源标注：
 *   [教] = 与 ref_raw/rt.txt（《空中交通管制员无线电陆空通话》第 1 章）的例句 / 读法一致
 *   [惯] = 惯例，未核到原文
 */
(function(root){
'use strict';
const VER=1, D2R=Math.PI/180, FT=0.3048, KT=0.514444, HPA_M=8.32, GS_TAN=Math.tan(3*D2R);
const clamp=(v,a,b)=>v<a?a:v>b?b:v, n360=a=>((a%360)+360)%360, n180=a=>{ a=n360(a); return a>180?a-360:a; };
const hyp=Math.hypot, fin=Number.isFinite;

/* ---------- 机场数据：频率 / 跑道取自 OurAirports csv（geo_raw），珠海金湾频率缺，绝不编造 ---------- */
const R=(id,la,lo,la2,lo2,len,wid,e1,e2)=>({id,la,lo,la2,lo2,lenFt:len,widFt:wid,e1Ft:e1,e2Ft:e2});
const AIRPORTS={
  ZGGG:{icao:'ZGGG',city:'广州',name:'广州白云',lat:23.392401,lon:113.299004,elevFt:50,pref:['02R','20L'],
    units:{atis:{n:'广州白云通播',f:128.6},del:{n:'广州放行',f:121.95},gnd:{n:'广州地面',f:121.75},twr:{n:'广州塔台',f:118.1},app:{n:'广州进近',f:120.4}},
    rwys:[R('01L/19R',23.380692,113.275291,23.41048,113.283333,11155,148,43,43),R('01R/19L',23.376801,113.283997,23.408413,113.291954,11811,148,41,43),
      R('02L/20R',23.3757,113.305,23.4089073,113.314003,12467,197,45,45),R('02R/20L',23.3694992,113.3079987,23.4027996,113.3170013,12467,197,45,48),
      R('03/21',23.354778,113.319145,23.386316,113.327667,11811,148,48,48)]},
  ZGSZ:{icao:'ZGSZ',city:'深圳',name:'深圳宝安',lat:22.639474,lon:113.803262,elevFt:13,pref:['16L','34R'],side:'W',
    units:{atis:{n:'深圳宝安通播',f:127.45},del:{n:'深圳放行',f:127.95},gnd:{n:'深圳地面',f:121.65},twr:{n:'深圳塔台',f:118.45},app:{n:'珠海进近',f:120.35}},
    rwys:[R('15/33',22.653,113.8030014,22.6256008,113.8180008,11155,148,13,13),R('16L/34R',22.654461,113.784851,22.62388,113.80162,12467,197,4,4),
      R('16R/34L',22.659056,113.776337,22.630083,113.792221,11811,148,13,13)]},
  ZGSD:{icao:'ZGSD',city:'珠海',name:'珠海金湾',lat:22.006399,lon:113.375999,elevFt:23,pref:['05','23'],side:'W',
    /* csv 里没有金湾任何频率：f 为 null，字幕只说“联系金湾塔台”。珠海进近 120.35 的出处是 csv 中 ZGSZ 条目 "ZHUHAI APP"。
       是否另设地面席位未知，故 gnd 为 null，地面滑行由塔台指挥。 */
    units:{atis:null,del:null,gnd:null,twr:{n:'金湾塔台',f:null},app:{n:'珠海进近',f:120.35}},
    rwys:[R('05/23',21.9955,113.36467,22.02117,113.392,13517,148,null,null)]}
};
const ROUTES={'ZGGG-ZGSZ':{dep:'ZGGG',arr:'ZGSZ',cruiseM:2700},'ZGGG-ZGSD':{dep:'ZGGG',arr:'ZGSD',cruiseM:3900}};

/* ---------- 读法 ---------- */
const DG={0:'洞',1:'幺',2:'两',3:'三',4:'四',5:'五',6:'六',7:'拐',8:'八',9:'九','.':'点'}; // [教] 表 1-9
const dig=s=>String(s).split('').map(c=>DG[c]||c).join('');
const HAN=['','一','两','三','四','五','六','七','八','九'];
const ALT_T={1200:'幺两',1500:'幺五',1800:'幺八',2100:'两幺',2400:'两千四',2700:'两拐',3000:'三千',3300:'三千三',3600:'三千六',3900:'三千九',4200:'四两',4500:'四千五',4800:'四千八',
  5100:'五幺',5400:'五千四',5700:'五拐',6000:'六千',6300:'六千三',6600:'六千六',6900:'六千九',7200:'拐两',7500:'拐五',7800:'拐八',8100:'八幺',8400:'八千四',8900:'八千九',9200:'九千二',
  9500:'九千五',9800:'九千八',10100:'幺洞幺',10400:'幺洞四',10700:'幺洞拐',11000:'幺幺洞',11300:'幺幺三',11600:'幺幺六',11900:'幺幺九',12200:'幺两两',12500:'幺两五'}; // [教] 表 1-11
function sayAlt(m){ m=Math.round(m/50)*50; if(ALT_T[m]) return ALT_T[m];
  if(m<1000){ const h=Math.floor(m/100); return m%100?(h?HAN[h]+'百五':'五十'):HAN[h]+'百'; } // 450 读“四百五” [教]
  const k=Math.floor(m/1000),h=Math.floor(m%1000/100); if(m%100||k>9) return dig(m); return HAN[k]+'千'+(h?HAN[h]:''); }
const altFt=m=>Math.round(m/FT/10)*10; // 取整到 10 英尺，和游戏的面板、仪表同一算法
const LET={A:'Alpha',B:'Bravo',C:'Charlie',D:'Delta',E:'Echo',F:'Foxtrot',G:'Golf',H:'Hotel',I:'India',J:'Juliett',K:'Kilo',L:'Lima',M:'Mike',N:'November',O:'Oscar',P:'Papa',Q:'Quebec',R:'Romeo',S:'Sierra',T:'Tango',U:'Uniform',V:'Victor',W:'Whiskey',X:'X-ray',Y:'Yankee',Z:'Zulu'};
const spell=s=>String(s).split('').map(c=>LET[c]?' '+LET[c]+' ':DG[c]||c).join('').replace(/ +/g,' ').trim();
const sayFreq=f=>dig(String(+(+f).toFixed(3)));
const RSUF={L:'左',R:'右',C:'中'};
const rwCap=id=>'跑道'+id.replace(/[LRC]$/,c=>RSUF[c]), rwSay=id=>'跑道'+id.replace(/[LRC]$/,'').split('').map(c=>DG[c]).join('')+(RSUF[id.slice(-1)]||''); // “跑道洞八左” [教] 表 1-21
const h3=h=>{ let v=Math.round(n360(h)); if(v===0) v=360; return String(v).padStart(3,'0'); };
/* 文本对 [字幕, 读音] */
function J(){ let t='',s=''; for(const p of arguments){ if(p==null) continue; if(Array.isArray(p)){ t+=p[0]; s+=p[1]; } else { t+=p; s+=p; } } return [t,s]; }
const D=(n)=>[String(n),dig(n)];
const HDG=h=>['航向'+h3(h),'航向'+dig(h3(h))];
const RW=id=>[rwCap(id),rwSay(id)];
const SP=v=>[' '+v+' 节',dig(v)]; // 读音不带单位 [教] 表 1-17
const FQ=u=>u.f==null?['','']:[' '+(+u.f).toFixed(3).replace(/0{1,2}$/,''),sayFreq(u.f)];
const QNHv=q=>['修正海压'+Math.round(q),'修正海压'+dig(Math.round(q))];
const ALT=(m,ref)=>{ const b=(ref==='std'?'标准气压':ref==='qnh'?'修正海压':'')+sayAlt(m); return [b+`（${m} 米 / ${altFt(m)} 英尺）`,b]; };
const sayLen=s=>{ const w=(s.match(/[A-Za-z][A-Za-z-]*/g)||[]).length, c=s.replace(/[A-Za-z-]+/g,'').replace(/[，。；、\s]/g,'').length, p=(s.match(/[，。；]/g)||[]).length; return .5+c/4.6+w*.45+p*.16; };

/* ---------- 几何 ---------- */
const proj=(o,la,lo)=>({x:(lo-o.lon)*111320*Math.cos(o.lat*D2R),z:-(la-o.lat)*110860});
function mkEnd(a,id,o){ for(const r of a.rwys){ const p=r.id.split('/'), k=p.indexOf(id); if(k<0) continue;
    const A=r.x!==undefined?{x:r.x,z:r.z}:proj(o,r.la,r.lo), B=r.x2!==undefined?{x:r.x2,z:r.z2}:proj(o,r.la2,r.lo2), s=k?B:A, e=k?A:B;
    const ef=k?r.e2Ft:r.e1Ft; return {id,pair:r.id,x:s.x,z:s.z,len:hyp(e.x-s.x,e.z-s.z),wid:(r.widFt||148)*FT,crs:n360(Math.atan2(e.x-s.x,-(e.z-s.z))/D2R),elev:(ef==null?a.elevFt||0:ef)*FT}; }
  return null; }
function fr(r,x,z){ const c=r.crs*D2R,ux=Math.sin(c),uz=-Math.cos(c),dx=x-r.x,dz=z-r.z; return {al:dx*ux+dz*uz,cr:-dx*uz+dz*ux}; } // al 沿跑道方向，cr 右为正
function un(r,a,cr){ const c=r.crs*D2R,ux=Math.sin(c),uz=-Math.cos(c); return {x:r.x-a*ux-cr*uz,z:r.z-a*uz+cr*ux}; }          // a = 入口外距离
const brg=(a,b)=>n360(Math.atan2(b.x-a.x,-(b.z-a.z))/D2R), dist=(a,b)=>hyp(a.x-b.x,a.z-b.z);
const occPair=(rws,P)=>{ for(const r of rws){ const f=fr(r,P.x,P.z); if(f.al>-60&&f.al<r.len+60&&Math.abs(f.cr)<r.wid/2+8) return r.pair; } return null; };
const has=(pair,id)=>!!pair&&!!id&&String(pair).split('/').includes(id);

/* ---------- 建立状态 ---------- */
function rnd(st){ st.rng=(st.rng+0x6D2B79F5)|0; let t=Math.imul(st.rng^st.rng>>>15,1|st.rng); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }
function pickRwy(a,w,o){ let b=null,bs=-1e9; for(const id of a.pref||a.rwys[0].id.split('/')){ const r=mkEnd(a,id,o), s=w.mps*Math.cos((w.dirT-r.crs)*D2R); if(s>bs+.01){ bs=s; b=id; } } return b; }
function atcNew(o){ o=o||{};
  const rk=o.route||'ZGGG-ZGSZ', rt=ROUTES[rk]||{}, cp=v=>JSON.parse(JSON.stringify(v));
  const mk=(v,def)=>{ const b=typeof v==='string'?AIRPORTS[v]:v&&v.icao&&AIRPORTS[v.icao]?Object.assign({},AIRPORTS[v.icao],v,{units:Object.assign({},AIRPORTS[v.icao].units,v.units||{})}):v||AIRPORTS[def]; if(!b) throw new Error('atcNew: 缺少机场数据 '+def); return cp(b); };
  const dep=mk(o.dep,rt.dep), arr=mk(o.arr,rt.arr), org=o.origin||{lat:dep.lat,lon:dep.lon};
  const w=Object.assign({dirT:0,mps:0,gust:0},o.wind||{}); w.dirT=n360(+w.dirT||0); w.mps=Math.max(0,+w.mps||0);
  const wA=o.windArr?Object.assign({gust:0},o.windArr):w;
  const seed=(o.seed===undefined?1:o.seed)|0, pl=o.plan||{}, easy=o.mode==='easy';
  const st={v:VER,t:0,seq:0,rng:seed,ph:'GATE',phT:0,unit:'',tuneTo:null,called:false,tuneT:0,
    perm:{push:false,taxi:false,cross:null,enter:false,tkof:false,app:false,land:false},act:{hdg:null,alt:null,spd:null,loc:false},
    ch:{q:[],cur:null,free:0,hush:0,bgT:60},pend:null,mon:{},vio:[],vioN:{},score:100,fl:{},vec:null,ap:null,tx:null,opt:{id:'',t:0},P:null,remT:-99};
  const cs=o.callsign||'云上123', cap=typeof cs==='string'?cs:cs.text;
  const S1=st.cfg={route:rk,mode:easy?'easy':'real',autoReadback:o.autoReadback===undefined?easy:!!o.autoReadback,autoRequest:o.autoRequest===undefined?easy:!!o.autoRequest,autoTune:o.autoTune===undefined?true:!!o.autoTune||easy,
    traffic:o.traffic===undefined?.15:clamp(+o.traffic||0,0,1),cs:[cap,cs.say||dig(cap)],magVar:o.magVar===undefined?-3:+o.magVar, // 珠三角磁差约西 3°，估计值
    dep:{city:dep.city,name:dep.name,elev:(dep.elevFt||0)*FT,qnh:+(o.qnh||1013),wind:w,units:dep.units,stand:o.standDep||null,sid:o.sid||pl.sid||null},
    arr:{city:arr.city,name:arr.name,elev:(arr.elevFt||0)*FT,qnh:+(o.qnhArr||o.qnh||1013),wind:wA,units:arr.units,stand:o.standArr||null,exit:o.exit||null,side:o.arrSide||arr.side||null},
    wx:o.wx||null,initM:pl.initM||900,cruiseM:pl.cruiseM||rt.cruiseM||2700,altI:pl.interceptM||900,TL:pl.transLevelM||3300,TA:pl.transAltM||2700, // 过渡高度 / 高度层为估计值，待核
    msaMargin:pl.msaMarginM||300,unkM:pl.unknownTerrainM||900,handFrac:pl.handoffFrac||.42,via:null,squawk:o.squawk||null,taxiD:null,taxiA:null};
  S1.dep.rws=dep.rwys.map(r=>mkEnd(dep,r.id.split('/')[0],org)); S1.arr.rws=arr.rwys.map(r=>mkEnd(arr,r.id.split('/')[0],org));
  st.rwD=mkEnd(dep,o.runwayDep||pickRwy(dep,w,org),org); st.rwA=mkEnd(arr,o.runwayArr||pickRwy(arr,wA,org),org);
  if(!st.rwD||!st.rwA) throw new Error('atcNew: 跑道号不存在');
  const cD=proj(org,dep.lat,dep.lon); S1.dep.sideS=o.depSide==='L'?-1:o.depSide==='R'?1:(fr(st.rwD,cD.x,cD.z).cr<0?1:-1); // 向远离航站楼一侧转，避开平行跑道
  const tr=o.taxiRoute||{}, tn=v=>v?{names:v.names||null,hold:v.hold||null,cross:v.cross||[]}:{names:null,hold:null,cross:[]};
  S1.taxiD=tn(tr.dep); S1.taxiA=tn(tr.arr);
  if(pl.via) S1.via=pl.via.map(p=>p.x!==undefined?{x:p.x,z:p.z,n:p.n}:Object.assign(proj(org,p.lat,p.lon),{n:p.n}));
  if(!S1.squawk){ let q='2'; for(let i=0;i<3;i++) q+=Math.floor(rnd(st)*8); S1.squawk=q; } S1.squawk=String(S1.squawk);
  S1.info=o.info||'ABCDEFGHJK'[Math.floor(rnd(st)*10)]; S1.infoA=o.infoArr||'KLMNPQRSTU'[Math.floor(rnd(st)*10)];
  st.pl={wait:pl.holdShort===undefined?rnd(st)<.3:!!pl.holdShort,late:pl.lateLanding===undefined?rnd(st)<.4:!!pl.lateLanding};
  st.unit=dep.units.del?'dep.del':dep.units.gnd?'dep.gnd':'dep.twr';
  st.bgN=0; atcBind(st,{terrain:o.terrain}); return st; }
function atcBind(st,env){ Object.defineProperty(st,'_env',{value:env||{},enumerable:false,configurable:true,writable:true}); return st; }
const atcSave=st=>JSON.stringify(st);
function atcLoad(j,env){ const st=typeof j==='string'?JSON.parse(j):JSON.parse(JSON.stringify(j)); if(st.v!==VER) throw new Error('存档版本不符'); return atcBind(st,env); }

/* ---------- 小工具 ---------- */
const U=(st,k)=>{ const [a,b]=(k||st.unit).split('.'); return st.cfg[a]&&st.cfg[a].units[b]||{n:'',f:null}; };
const isArr=st=>st.unit.startsWith('arr'), qnhOf=st=>isArr(st)?st.cfg.arr.qnh:st.cfg.dep.qnh;
const refOf=(st,m)=>m>=st.cfg.TL?'std':'qnh';
const altOf=(st,P,ref)=>ref==='std'?P.pa:P.pa+(qnhOf(st)-1013.25)*HPA_M;
const mag=(st,h)=>n360(h-st.cfg.magVar);
const setPh=(st,ph)=>{ if(st.ph!==ph){ st.ph=ph; st.phT=st.t; st.optT=st.t; if(ph==='RTO') st.perm.taxi=st.perm.enter=false; } }; // 中断起飞：先前的滑行、进跑道许可用完作废，要重新请求并复诵
const idle=st=>!st.ch.cur&&!st.ch.q.length&&!st.pend&&st.t>=st.ch.hush;
function windTxt(w,st){ if(w.mps<.5) return ['静风','静风']; let d=Math.round(mag(st,w.dirT)/10)*10; if(d===0) d=360; const v=Math.round(w.mps);
  return J('地面风',D(String(d).padStart(3,'0')),'，',D(v),'米秒',w.gust>w.mps+2?J('，阵风',D(Math.round(w.gust)),'米秒'):null); } // [教] 表 1-18
function vio(st,ev,type,pts,sev,text){ const n=st.vioN[type]=(st.vioN[type]||0)+1; if(st.cfg.mode==='easy'&&sev==='轻微') pts=0; if(n>3&&type!=='noReadback') pts=0;
  const e={t:+st.t.toFixed(1),type,pts,sev,text}; if(st.vio.length<200) st.vio.push(e); st.score=Math.max(0,st.score-pts); ev.push(Object.assign({kind:'vio'},e)); }

/* ---------- 频道：一次只有一个人说话 ---------- */
const keep=(st,x)=>{ if(x&&x.after&&/^(tune|ok2):/.test(x.after)) st.fl.redo=x.after.split(':')[1]; }; // 移交被紧急指令打断：稍后重发
function tx(st,o){ if(o.urg){ keep(st,st.pend); st.ch.q.forEach(q=>keep(st,q)); st.ch.q=st.ch.q.filter(q=>q.urg); st.pend=null; } st.ch.q.push(o); }
/* 管制员对玩家。parts：指令正文；o.rb 复诵正文；o.cmd 生效的指令 */
function ctl(st,body,o){ o=o||{}; const c=st.cfg.cs; tx(st,Object.assign({k:'atc',m:J(c,'，',o.id?U(st).n+'，':null,body),body,delay:o.urg?0:.8+rnd(st)*.8},o)); }
function plt(st,m,act,o){ tx(st,Object.assign({k:'plt',m,act,delay:.3},o||{})); }
/* 这些许可没有复诵就不生效：放行、推出、滑行、穿越、进跑道、起飞、落地。任何时候补一次复诵都行 */
const GATED=new Set(['clr','push','taxi','cross','enter','tkof','land']);
function readBack(st,m,good){ const p=st.pend; if(good&&p&&p.gate){ p.gate=false; apply(st,p.cmd||{},p); } plt(st,J(m,'，',st.cfg.cs),good?'rb':'rbx'); }
const WHO={atc:'管制',plt:'机组',bg:'其他航班',bga:'管制',atis:'通播'};
function emit(st,ev,it){ const dur=Math.max(1.2,sayLen(it.m[1])), u=it.k==='atis'?it.u:U(st);
  st.ch.cur=it; st.ch.free=st.t+dur;
  ev.push({kind:'say',id:++st.seq,t:+st.t.toFixed(2),who:WHO[it.k],unit:it.k==='plt'?st.cfg.cs[0]:it.k==='bg'?it.who:u.n,text:it.m[0]+'。',say:it.m[1].replace(/ +/g,' ')+'。',freq:u.f==null?null:u.f,freqText:u.f==null?'缺':FQ(u)[0].trim(),
    readback:!!it.rb,target:it.k==='atc'?'你':it.k==='plt'?'管制':it.k==='atis'?'全体':'其他航班',tone:it.urg?'urgent':it.warn?'warn':it.k==='bg'||it.k==='bga'?'background':'normal',key:!!it.key,dur:+dur.toFixed(2)});
  if(it.urg&&it.cmd) apply(st,it.cmd,it); }
function apply(st,c,it){ const P=st.P;
  if(c.perm) Object.assign(st.perm,c.perm);
  if(c.hdg!==undefined) st.act.hdg=c.hdg===null?null:{v:c.hdg,t0:st.t,best:P?Math.abs(n180(P.hm-c.hdg)):180,bt:st.t,cap:false};
  if(c.alt!==undefined) st.act.alt=c.alt===null?null:{v:c.alt,ref:c.ref||'qnh',t0:st.t,best:P?Math.abs(altOf(st,P,c.ref||'qnh')-c.alt):1e4,bt:st.t,cap:false};
  if(c.spd!==undefined) st.act.spd=c.spd===null?null:{v:c.spd,t0:st.t,best:P?Math.abs(P.ias-c.spd):100,bt:st.t,cap:false};
  if(c.ph) setPh(st,c.ph); if(c.fl) Object.assign(st.fl,c.fl); it.done=true; }
function pump(st,P,ev){ const ch=st.ch;
  if(ch.cur&&st.t>=ch.free){ const it=ch.cur; ch.cur=null; ch.hush=st.t+1.2; spoken(st,P,ev,it); }
  if(ch.cur||!ch.q.length) return;
  let i=ch.q.findIndex(q=>q.urg); if(i<0) i=ch.q.findIndex(q=>q.k==='plt'); if(i<0){ if(st.pend) return; i=0; }
  const it=ch.q[i]; if(it.at===undefined) it.at=Math.max(st.t,ch.free)+(it.delay||0); if(st.t<it.at) return;
  ch.q.splice(i,1); emit(st,ev,it); }
function spoken(st,P,ev,it){
  if(it.k==='atc'){ const gate=!!it.rb&&GATED.has(it.tag)&&!it.done; if(it.cmd&&!it.done&&!gate) apply(st,it.cmd,it); // 要复诵的许可：复诵了才生效
    keep(st,st.pend); if(it.rb) st.pend={gate,body:it.body,rb:it.rb,vals:it.vals||{},tries:0,t:st.t,after:it.after||null,tag:it.tag||'',key:!!it.key,cmd:it.cmd||null};
    else if(it.after) after(st,it.after); }
  else if(it.k==='plt') onPlayer(st,P,ev,it); }
function after(st,a){ if(!a) return; const [k,v]=a.split(':');
  if(k==='tune'){ if(st.cfg.autoTune) doTune(st,v); else { st.tuneTo=v; st.tuneT=st.t; } }
  else if(k==='ok2') ctl(st,J('复诵正确，联系',U(st,v).n,FQ(U(st,v))),{rb:J(U(st,v).n,FQ(U(st,v))),after:'tune:'+v,tag:'hand'}); }
function doTune(st,k){ st.fl.redo=null; st.unit=k; st.tuneTo=null; st.called=false; st.tuneT=st.t; st.pend=null; st.ch.q=[]; st.fl.nag=0; st.ch.hush=st.t+1; }
function hand(st,k,pre,o){ const u=U(st,k); ctl(st,J(pre||null,'联系',u.n,FQ(u),(o&&o.bye)?'，再见':null),Object.assign({rb:J(u.n,FQ(u)),after:'tune:'+k,tag:'hand'},o||{})); }

/* ---------- 玩家操作 ---------- */
const twoTxt=(st,rest)=>J(U(st).n,'，',st.cfg.cs,rest?'，':null,rest||null);
function atcOptions(st,P){ P=P&&P.pa!==undefined?P:st.P; const o=[],q=(id,label)=>o.push({id,label}); if(!P||st.ph==='DONE') return o;
  const air=!P.gnd, ga=air&&(st.ph==='APP'||st.ph==='FIN');
  if(st.ch.q.some(x=>x.k==='plt')||(st.ch.cur&&st.ch.cur.k==='plt')) return ga?[{id:'ga',label:'复飞'}]:o;
  if(st.pend){ q('rb','复诵：'+st.pend.rb[0]); q('again','请重复'); if(st.pend.tag!=='hand') q('unable','无法执行'); if(ga) q('ga','复飞'); return o; }
  if(st.ch.cur&&st.ch.cur.k==='atc'||st.ch.q.some(x=>x.k==='atc')){ if(ga) q('ga','复飞'); return o; }
  if(st.tuneTo){ const u=U(st,st.tuneTo); q('tune','调到 '+u.n+(u.f==null?'（频率：缺）':FQ(u)[0])); if(ga) q('ga','复飞'); return o; }
  const c=(id,l)=>q(id,l), un=U(st).n;
  switch(st.ph){
    case 'GATE': c('req.clr','请求放行许可'); if(st.cfg.dep.units.atis) q('atis','收听通播'); break;
    case 'PUSH': if(!st.perm.push) c('req.push','请求推出开车'); break;
    case 'START': if(P.eng&&P.still) c('req.taxi','请求滑行'); break;
    case 'TAXI': if(!st.perm.taxi&&P.eng) c('req.taxi','请求滑行'); if(st.unit==='dep.twr'&&!st.called&&st.nearHold) c('call.twr','联系'+un+'，准备好起飞'); break;
    case 'HOLD': if(!st.called) c('call.twr','联系'+un+'，准备好起飞'); else if(!st.perm.enter&&!st.fl.ready) c('call.twr','报告准备好起飞'); break;
    case 'RTO': if(canAgain(st,P)) c('rto.again','请求重新起飞'); c('rto.back','请求滑回等待点'); break;
    case 'DEP': case 'VEC': case 'GA': if(!st.called) c('call.app','联系'+un); else if(st.ph==='VEC'&&isArr(st)&&st.cfg.arr.units.atis&&!st.perm.app) c('atis','收听'+st.cfg.arr.name+'通播'); break;
    case 'APP': if(st.ap&&st.ap.est&&!st.ap.rep) c('rep.est','报告建立盲降'); break;
    case 'FIN': if(!st.called) c('call.twr2','联系'+un); break;
    case 'ROLL': if(st.fl.vac&&st.fl.exit) c('req.in',st.called?'请求滑到停机位':'联系'+un+'，已脱离跑道'); break;
    case 'TXIN': if(!st.perm.taxi) c('req.in','请求滑到停机位'); else if(atStand(st,P)) c('rep.park','报告到位'); break;
    case 'LOST': if(!st.fl.lostSaid) c('rep.lost','报告情况'); }
  if(ga) q('ga','复飞'); return o; }
/* sel：选项 id 字符串，或 {type|id, values}；'ok' = 当前首选项（一键） */
function atcReply(st,sel){ const s=typeof sel==='string'?{id:sel}:Object.assign({},sel); let id=s.id||s.type; const P=st.P; if(!P) return {ok:false,why:'还没有开始'};
  if(id==='readback') id='rb'; if(id==='sayagain') id='again'; if(id==='goaround') id='ga';
  const ops=atcOptions(st,P); if(id==='ok'){ if(!ops.length) return {ok:false,why:'现在没有要回答的'}; id=ops[0].id; if(id==='ga'||id==='atis') return {ok:false,why:'现在没有要回答的'}; }
  if(!ops.some(o=>o.id===id)) return {ok:false,why:'现在不能这样回答'};
  const cs=st.cfg.cs;
  if(id==='rb'){ const p=st.pend; let good=true, m=p.rb;
    if(s.values) for(const k in p.vals) if(s.values[k]!==undefined&&String(s.values[k])!==String(p.vals[k])) good=false;
    if(!good){ const L={hdg:v=>HDG(v),alt:v=>['高度'+sayAlt(v)+`（${v} 米）`,'高度'+sayAlt(v)],spd:v=>J('速度',D(v)),qnh:v=>QNHv(v),rwy:v=>RW(String(v)),squawk:v=>J('应答机',D(v))}; let a=[]; for(const k in s.values) if(p.vals[k]!==undefined&&L[k]) a.push(L[k](s.values[k])); m=J(...a.flatMap((x,i)=>i?['，',x]:[x])); }
    readBack(st,m,good); return {ok:true,correct:good}; }
  if(id==='again'){ plt(st,J('请重复，',cs),'again'); return {ok:true}; } // “请重复” [教] 表 1-1 / 1-30
  if(id==='unable'){ plt(st,J('无法执行，',cs),'unable'); return {ok:true}; }
  if(id==='tune'){ doTune(st,st.tuneTo); return {ok:true}; }
  if(id==='atis'){ atis(st,isArr(st)?'arr':'dep'); return {ok:true}; }
  if(id==='ga'){ st.ch.q=[]; st.pend=null; if(st.ch.cur) Object.assign(st.ch.cur,{cmd:null,act:null,after:null,rb:null}); st.fl.gaPl=!!st.perm.land; st.fl.gaMe=true; gaState(st,P); plt(st,J(cs,'，复飞'),'ga'); return {ok:true}; }
  request(st,P,id); return {ok:true}; }
function request(st,P,id){ const c=st.cfg,cs=c.cs,me=(x)=>twoTxt(st,x), sD=c.dep.stand?J('停机位',[' '+c.dep.stand,spell(c.dep.stand)],'，'):null;
  const altNow=()=>{ const a=st.act.alt, ref=a?a.ref:refOf(st,altOf(st,P,'qnh')), v=altOf(st,P,ref); return a&&Math.abs(v-a.v)<=60?J(ALT(a.v,a.ref),'保持'):J(ALT(Math.max(100,Math.round(v/(v<1000?100:300))*(v<1000?100:300)),ref),a?(v<a.v?'上升':'下降'):'保持'); };
  const M={'req.clr':()=>me(J(sD,c.dep.units.atis?J('通播',[' '+c.info+' ',' '+LET[c.info]+' '],'已收到，'):null,'前往',c.arr.city,'，请求放行许可')),
    'req.push':()=>me(J(sD,'请求推出开车')), // [教]
    'req.taxi':()=>me(J('请求滑行')),
    'call.twr':()=>me(J(RW(st.rwD.id),'等待点，准备好起飞')),
    'call.app':()=>me(altNow()),'call.twr2':()=>me(J('盲降',RW(st.rwA.id),'已建立')),
    'rep.est':()=>J(cs,'，盲降',RW(st.rwA.id),'已建立'),
    'req.in':()=>me(J('已脱离',RW(st.landed?st.landed:st.rwA.id),'，请求滑行')),
    'rep.park':()=>J(cs,'，已到位，关车'),
    'rto.again':()=>J(cs,'，检查正常，请求重新起飞'),'rto.back':()=>J(cs,'，请求脱离跑道，滑回等待点'),
    'rep.lost':()=>J(cs,'，已着陆停下，原地等待') };
  plt(st,M[id](),id); }
function atis(st,side){ const c=st.cfg,a=c[side],u=a.units.atis,inf=side==='dep'?c.info:c.infoA,rw=side==='dep'?st.rwD:st.rwA,w=c.wx&&c.wx[side]; if(!u) return;
  tx(st,{k:'atis',u,m:J(a.name,'机场通播',[' '+inf,' '+LET[inf]],'，',side==='dep'?'起飞':'盲降进近，落地',RW(rw.id),'，',windTxt(a.wind,st),w&&w.visM?J('，能见度',[w.visM+'米',w.visM>=10000?'大于十公里':sayAlt(w.visM)+'米']):null,
    w&&w.tempC!=null?J('，温度',D(w.tempC)):null,'，',QNHv(a.qnh),'，首次联系时报告已收到通播',[' '+inf,' '+LET[inf]])}); }

/* ---------- 管制员听到玩家说话后的反应 ---------- */
function taxiTxt(tn){ if(!tn.names||!tn.names.length) return null; const a=tn.names.map(n=>[n,spell(n)]); let r=['沿滑行道 ','沿滑行道 ']; a.forEach((x,i)=>{ r=J(r,i?(i===a.length-1?' 和 ':'，'):null,x); }); return J(r,' '); } // “沿滑行道 A，A7，Y 和 Z1” [教]
function taxiClr(st,extra){ const T=st.tx, leg=T.legs[T.i], h=st.cfg.taxiD.hold, way=taxiTxt(st.cfg.taxiD);
  const to=leg.cross?J('滑到',RW(leg.cross),'外等待'):J('滑到',RW(leg.hold),'等待点',h?[' '+h,spell(h)]:null); const b=J(extra||null,way,to);
  ctl(st,b,{rb:b,cmd:{perm:{taxi:true,enter:false,tkof:false},ph:'TAXI'},vals:{rwy:leg.cross||leg.hold},key:true,tag:'taxi'}); }
function onPlayer(st,P,ev,it){ const c=st.cfg,a=it.act,p=st.pend; st.fl.norb=0;
  if(a==='rb'){ if(p){ st.pend=null; st.act.hdg&&(st.act.hdg.bt=st.t); after(st,p.after); } return; }
  if(a==='rbx'){ if(p){ p.tries++; st.pend=null; vioSoft(st,ev,'readback',1,'复诵错误，管制员已更正'); ctl(st,J('不对，',p.body),{rb:p.rb,vals:p.vals,after:p.after,tag:p.tag,key:p.key,warn:true,cmd:p.gate?p.cmd:null}); } return; } // “不对，下降到八千四” [教]
  if(a==='again'){ if(p){ st.pend=null; ctl(st,p.body,{rb:p.rb,vals:p.vals,after:p.after,tag:p.tag,key:p.key,cmd:p.gate?p.cmd:null}); } return; }
  if(a==='unable'){ if(p){ st.pend=null; unable(st,P,p); } return; }
  st.called=true; st.fl.nag=0;
  switch(a){
    case 'req.clr':{ const ref=refOf(st,c.cruiseM);
      const b=J('可以经飞行计划航路飞往',c.arr.city,'，起飞',RW(st.rwD.id),'，',c.dep.sid?J([c.dep.sid,spell(c.dep.sid)],'离场'):'雷达引导离场','，起始爬升高度',ALT(c.initM),'，',QNHv(c.dep.qnh),'，在航路上保持',ALT(c.cruiseM,ref),'巡航，应答机',[' '+c.squawk,dig(c.squawk)]); // 结构 [教] 1.6.1
      const nx=c.dep.units.gnd?'dep.gnd':'dep.twr'; ctl(st,b,{rb:b,vals:{rwy:st.rwD.id,alt:c.initM,qnh:c.dep.qnh,squawk:c.squawk},cmd:{ph:'PUSH'},after:'ok2:'+nx,key:true,tag:'clr'}); break; }
    case 'req.push': { const b=['同意推出开车','同意推出开车']; ctl(st,b,{rb:['推出开车','推出开车'],cmd:{perm:{push:true},ph:'START'},key:true,tag:'push'}); break; }
    case 'req.taxi': if(!st.tx) st.tx={i:0,legs:c.taxiD.cross.map(x=>({cross:x})).concat([{hold:st.rwD.id}])}; taxiClr(st); break;
    case 'call.twr': st.fl.ready=true; if(st.ph==='TAXI') setPh(st,'HOLD');
      if(st.pl.wait){ st.pl.wait=false; st.fl.holdTil=st.t+28; const b=J('在',RW(st.rwD.id),'外等待，五边有落地飞机'); ctl(st,b,{id:true,rb:J(RW(st.rwD.id),'外等待'),tag:'short',key:true}); } else { st.fl.holdTil=0; enterClr(st,true); } break;
    case 'call.app': firstApp(st,P); break;
    case 'rep.est': st.ap.rep=true; hand(st,'arr.twr',['速度自己掌握，','速度自己掌握，'],{bye:true,cmd:{spd:null}}); break; // [惯]
    case 'call.twr2': if(P.gnd||!st.ap) break; if(!st.pl.late||fr(st.rwA,P.x,P.z).al>-9000) landClr(st,true); else { ctl(st,J('继续进近，',RW(st.rwA.id),'，前机正在脱离'),{id:true,rb:J('继续进近，',RW(st.rwA.id)),tag:'cont'}); } break;
    case 'ga': goAround(st,P,false); break;
    case 'req.in': inClr(st); break;
    case 'rep.park': if(P.sd!=null&&P.sd>3){ const v=Math.round(P.sd); vio(st,ev,'offStand',Math.min(8,2+Math.floor(P.sd/4)),'一般',(P.sov>0?'越过停机线 ':'没到停机线，差 ')+v+' 米'); } ctl(st,['收到，再见','收到，再见'],{cmd:{ph:'DONE'},key:true}); break;
    case 'rto.again': st.fl.noTk=false; st.fl.holdTil=st.t+12; ctl(st,J('收到，',RW(st.rwD.id),'，原地等待'),{rb:['原地等待','原地等待'],cmd:{ph:'LINEUP',perm:{enter:true,tkof:false}},tag:'enter',key:true}); break;
    case 'rto.back': { st.tx={i:0,legs:c.taxiD.cross.map(x=>({cross:x})).concat([{hold:st.rwD.id}])}; st.fl.noTk=false; st.fl.vacD=true; st.fl.ready=false; const e=c.taxiD.exit, way=c.taxiD.live?taxiTxt(c.taxiD):null, L0=st.tx.legs[0]; const b=J(c.taxiD.uturn?'跑道上掉头，':null,e?J('从',[' '+e+' ',' '+spell(e)+' '],'脱离跑道，'):'从前方道口脱离跑道，',way,L0.cross?J('滑到',RW(L0.cross),'外等待'):J('滑回',RW(st.rwD.id),'等待点')); ctl(st,b,{rb:b,cmd:{perm:{taxi:true,enter:false,tkof:false},ph:'TAXI'},key:true,tag:'taxi'}); break; }
    case 'rep.lost': st.fl.lostSaid=true; ctl(st,['收到，原地等待，协助人员正在前往','收到，原地等待，协助人员正在前往'],{}); break; } }
const vioSoft=(st,ev,type,pts,text)=>vio(st,ev,type,pts,'轻微',text);
function unable(st,P,p){ const c=p.cmd||{}, w=c.perm||{}; // 教材：复诵“无法执行”后管制员另发指令
  if(p.tag==='clr'){ setPh(st,'GATE'); ctl(st,['收到，准备好后重新请求放行','收到，准备好后重新请求放行']); }
  else if(p.tag==='push'||p.tag==='taxi'){ const back=p.tag==='push'?'PUSH':st.ph; st.perm.push=st.perm.push&&p.tag!=='push'; if(p.tag==='taxi') st.perm.taxi=false; if(p.tag==='taxi'&&back==='TAXI'&&st.unit!=='dep.gnd'&&st.cfg.dep.units.gnd){ st.unit='dep.gnd'; } setPh(st,back); ctl(st,['收到，原地等待，准备好报告','收到，原地等待，准备好报告']); }
  else if(p.tag==='enter'||p.tag==='tkof'){ const on=has(occ(st,P),st.rwD.id); st.perm.tkof=false; st.fl.holdTil=st.t+40; if(on) ctl(st,['收到，取消起飞，原地等待','收到，取消起飞，原地等待'],{rb:['取消起飞，原地等待','取消起飞，原地等待'],cmd:{ph:'LINEUP'}}); else { st.perm.enter=false; st.fl.ready=false; ctl(st,J('收到，在',RW(st.rwD.id),'外等待，准备好报告'),{cmd:{ph:'HOLD'}}); } }
  else if(p.tag==='land'||p.tag==='cont'){ goAround(st,P,true); }
  else if(p.tag==='ils'){ st.ph='VEC'; st.perm.app=false; st.vec=null; ctl(st,['收到，取消进近，保持现在航向','收到，取消进近，保持现在航向'],{cmd:{hdg:Math.round(P.hm)}}); st.fl.vecWait=st.t+15; }
  else if(p.tag==='vec'){ st.fl.vecWait=st.t+45; const o={}; let b='收到，保持现在'; if(c.hdg!==undefined){ o.hdg=Math.round(P.hm); b+='航向'; } if(c.alt!==undefined){ const ref=c.ref||'qnh',lo=msaAhead(st,P,12000); let v=clamp(Math.round(altOf(st,P,ref)/300)*300,600,12000); if(v<lo) v=lo; o.alt=v; o.ref=refOf(st,v); b+=(c.hdg!==undefined?'和':'')+'高度'; } if(c.spd!==undefined&&c.hdg===undefined&&c.alt===undefined){ o.spd=null; b='收到，速度自己掌握'; }
    ctl(st,o.alt?J(b,'，',ALT(o.alt,o.ref)):[b,b],{cmd:o}); }
  else ctl(st,['收到','收到']); }
/* 游戏按真实位置排好（或改了）滑行路线后告诉管制：side 'dep' 滑回等待点、'arr' 到机位。滑错以后等着新路线的，这里就发新指令 */
function atcRoute(st,side,o){ const k=side==='dep'?'taxiD':'taxiA'; st.cfg[k]={names:o.names&&o.names.length?o.names:null,hold:side==='dep'?st.cfg[k].hold:null,cross:o.cross||[],exit:o.exit||null,uturn:!!o.uturn,live:true};
  if(st.fl.needRoute){ st.fl.needRoute=false; if(side==='dep'&&st.P&&has(occ(st,st.P),st.rwD.id)) st.fl.vacD=true; st.fl.wrT=st.t+12; const t='按新路线，'; if(side==='dep'){ st.tx={i:0,legs:st.cfg.taxiD.cross.map(x=>({cross:x})).concat([{hold:st.rwD.id}])}; taxiClr(st,[t,t]); } else inClr(st,[t,t]); } }
function inClr(st,extra){ const c=st.cfg,s=c.arr.stand,x=c.taxiA.cross,to=s?J('滑到停机位',[' '+s,spell(s)]):J('滑到停机位'); st.txA={i:0,legs:x.slice()}; const b=J(extra||null,taxiTxt(c.taxiA),x.length?J('滑到',RW(x[0]),'外等待'):to); ctl(st,b,{id:!extra&&!x.length&&U(st).n!==''&&!st.fl.gndHi,rb:b,cmd:{perm:{taxi:true},ph:'TXIN'},key:true,tag:'taxi'}); st.fl.gndHi=true; }
function enterClr(st,first){ const b=J(RW(st.rwD.id),'，进跑道等待'); ctl(st,b,{id:!!first,rb:b,vals:{rwy:st.rwD.id},cmd:{perm:{enter:true},ph:'LINEUP'},key:true,tag:'enter'}); st.fl.holdTil=0; }
function landClr(st,first){ const b=J(windTxt(st.cfg.arr.wind,st),'，',RW(st.rwA.id),'，可以落地'); ctl(st,b,{id:!!first,rb:J(RW(st.rwA.id),'，可以落地'),vals:{rwy:st.rwA.id},cmd:{perm:{land:true}},key:true,tag:'land'}); } // 语序同起飞例句 [教]；“可以落地” [惯]
const gaCmd=st=>({hdg:Math.round(mag(st,st.rwA.crs))||360,alt:Math.max(st.cfg.altI,msa(st,st.rwA,un(st.rwA,-15000,0))),ref:'qnh',spd:null,fl:{redo:null},ph:'GA',perm:{land:false,app:false}});
/* 复飞立即生效：先飞，再说话。飞行员自己决定的在按下时就调，管制命令的在那句话说出口时生效 */
function gaState(st,P){ st.ap=null; st.vec=null; st.tuneTo=null; st.fl.gaT=st.t; st.fl.ga=(st.fl.ga||0)+1; st.fl.gaOn=true; apply(st,gaCmd(st),{}); }
function goAround(st,P,byAtc,why){ const cmd=gaCmd(st), lv=cmd.alt, done=!byAtc&&st.fl.gaOn&&st.ph==='GA';
  if(!done){ st.perm.land=false; st.perm.app=false; st.ap=null; st.vec=null; st.fl.gaT=st.t; st.fl.ga=(st.fl.ga||0)+1; st.fl.gaPl=st.fl.gaMe=false; } st.fl.gaOn=false; const clb=J('保持一边，上升到',ALT(lv,'qnh'));
  if(byAtc) ctl(st,J('立即复飞，',why?why+'，':null,clb),{urg:true,rb:J('复飞，上升到',ALT(lv,'qnh')),cmd,key:true,tag:'ga'}); // “立即复飞，跑道上有飞机” [教]
  else ctl(st,J('收到，',clb),{rb:J('保持一边，上升到',ALT(lv,'qnh')),cmd:done?null:cmd,key:true,tag:'ga'}); }
function firstApp(st,P){ const c=st.cfg;
  if(!st.vec) st.vec=mkVec(st,P); const v=st.vec; v.hi=true;
  if(st.fl.a2&&!st.fl.info2){ st.fl.info2=true; v.qs='arr.app'; const at=c.arr.units.atis; ctl(st,J('雷达看到，预计雷达引导盲降进近，',RW(st.rwA.id),at?J('，通播',[' '+c.infoA,' '+LET[c.infoA]]):J('，',windTxt(c.arr.wind,st)),'，',QNHv(c.arr.qnh)),{id:true,rb:J('盲降',RW(st.rwA.id),'，',QNHv(c.arr.qnh)),vals:{rwy:st.rwA.id,qnh:c.arr.qnh},tag:'info'}); return; }
  if(st.fl.ga&&st.fl.gaT>-1){ st.fl.gaT=-9; ctl(st,['雷达看到，雷达引导重新进近','雷达看到，雷达引导重新进近'],{id:true}); return; }
  const lv=Math.max(c.cruiseM>2700?2100:c.cruiseM,msaAhead(st,P,15000)); ctl(st,J('雷达看到，继续上升到',ALT(lv,refOf(st,lv))),{id:true,rb:J('上升到',ALT(lv,refOf(st,lv))),vals:{alt:lv},cmd:{alt:lv,ref:refOf(st,lv)},tag:'vec'}); }

/* ---------- 地形与引导 ---------- */
function terr(st,x,z){ const f=st._env&&st._env.terrain; if(!f) return null; const h=f(x,z); return fin(h)?h:null; }
function msa(st,a,b,half){ const L=dist(a,b),n=Math.max(1,Math.ceil(L/500)),dx=(b.x-a.x)/(L||1),dz=(b.z-a.z)/(L||1); half=half||4000; let m=0;
  for(let i=0;i<=n;i++) for(let k=-8;k<=8;k++){ const o=k*half/8, /* 网格约 500 米，别漏掉小山头 */h=terr(st,a.x+dx*L*i/n-dz*o,a.z+dz*L*i/n+dx*o); m=Math.max(m,h==null?st.cfg.unkM-st.cfg.msaMargin:h); }
  return Math.ceil((m+st.cfg.msaMargin)/300)*300; }
const ahead=(P,d,h)=>{ const c=(h===undefined?P.tk:h)*D2R; return {x:P.x+Math.sin(c)*d,z:P.z-Math.cos(c)*d}; };
const msaAhead=(st,P,d,h)=>msa(st,P,ahead(P,d,h));
function mkVec(st,P,o){ o=o||{}; const c=st.cfg,r=st.rwA, seg=o.start||P;
  let altI=o.altI||c.altI, D0=0; for(let i=0;i<6;i++){ D0=(altI-r.elev)/GS_TAN+5000; D0+=clamp(34000-D0,0,o.ext||0); const m=msa(st,un(r,D0+8000,0),un(r,(altI-r.elev)/GS_TAN,0),3500); if(m<=altI||i===5) break; altI=m; }
  const via=[]; let s={x:P.x,z:P.z},dir=P.tk;
  if(o.dep){ if(c.via) for(const p of c.via) via.push({x:p.x,z:p.z,k:'via'}); 
    else { const tA=brg(s,un(r,D0,0)); if(Math.abs(n180(tA-st.rwD.crs))>100||Math.abs(n180(brg(s,r)-st.rwD.crs))>100){ const q=un(st.rwD,-(st.rwD.len+15000),c.dep.sideS*11000); via.push({x:q.x,z:q.z,k:'via'}); } } }
  if(via.length){ const e=via[via.length-1],b=via.length>1?via[via.length-2]:s; dir=brg(b,e); s=e; }
  const pr=c.arr.side==='W'?(Math.cos(r.crs*D2R)>0?-1:1):c.arr.side==='E'?(Math.cos(r.crs*D2R)>0?1:-1):0;
  const sf=fr(r,s.x,s.z); let best=null; for(const sd of [1,-1]){ const G=Object.assign(un(r,D0+7500,sd*3000),{k:'g'}),B=Object.assign(un(r,D0+9000,sd*12000),{k:'b'}),W=Object.assign(un(r,-1500,sd*12000),{k:'dw'}),E=Object.assign(un(r,D0*.4,sd*12000),{k:'dw'});
    for(const w of [[G],[B,G],[E,B,G],[W,B,G]]){ let q=s,d=dir,len=0,pen=(pr&&sd!==pr&&(sf.al>0||sf.al<-60000)?15000:0)+(w.length>1&&sf.cr*sd<-1500&&sf.al<0?12000:0),bad=0;
      w.forEach((p,i)=>{ const L=dist(q,p),h=brg(q,p),t=Math.abs(n180(h-d)); if(L<(i?4000:9000)) bad+=1e5; if(i&&t>125){ if(q===E||q===W) pen+=t*60; else bad+=1e5+t*100; } pen+=t>120?t*90:t*30; len+=L; q=p; d=h; });
      if(Math.abs(n180(d-(r.crs-sd*30)))>105) bad+=3e5; if(w.length===1&&o.noDirect) bad+=1e7; const cost=len+pen+bad; if(!best||cost<best.cost) best={cost,w,sd,len}; } }
  { const G=best.w[best.w.length-1], A=best.w.length>1?un(r,D0+7000,best.sd*9000):G, m=Math.max(msa(st,A,G),msa(st,G,un(r,D0,0))); if(m>altI&&(o.dp||0)<5) return mkVec(st,P,Object.assign({},o,{altI:m,dp:(o.dp||0)+1})); } // 四边和切入段的地形也要够高
  const wps=via.concat(best.w); let L=0,q=P; for(const p of wps){ L+=dist(q,p); q=p; }
  const over=altOf(st,P,'qnh')-altI, need=over>300?over/.055+4000:0;
  if(!o.dep&&need>L){ const a=P,b=wps[0],l=dist(a,b),x=need-L+l,h=Math.min(25000,Math.sqrt(Math.max(0,x*x-l*l))/2),m={x:(a.x+b.x)/2,z:(a.z+b.z)/2}; const c1=n360(brg(a,b)+(best.sd>0?90:-90)*(Math.abs(n180(brg(a,b)-r.crs))<90?1:-1))*D2R; wps.unshift({x:m.x+Math.sin(c1)*h,z:m.z-Math.cos(c1)*h,k:'ext'}); L=need; }
  return {wps:wps.map(p=>({x:Math.round(p.x),z:Math.round(p.z),k:p.k})),i:0,sd:best.sd,altI,D:D0,due:true,hT:-99,len0:L,desc:!!o.desc,dep:!!o.dep,t0:st.t,qs:null,hi:false}; }
const toGo=(v,P)=>{ let L=0,q=P; for(let i=v.i;i<v.wps.length;i++){ L+=dist(q,v.wps[i]); q=v.wps[i]; } return L; };
function hdgTo(st,P,crsT){ const w=(isArr(st)?st.cfg.arr:st.cfg.dep).wind,tas=Math.max(60,P.gs*KT),x=clamp(w.mps*Math.sin((w.dirT-crsT)*D2R)/tas,-.4,.4); return mag(st,crsT+Math.asin(x)/D2R); }
const rnd5=h=>{ let v=n360(Math.round(h/5)*5); return v===0?360:v; };
const turn=(P,h)=>{ const d=n180(h-P.hm); return Math.abs(d)<4?'保持':d<0?'左转':'右转'; }; // “turn left heading 330”对应“左转航向三三洞”
function lead(P,v,i){ const V=Math.max(70,P.gs*KT),R=V*V/(9.81*.42),a=v.wps[i],b=v.wps[i+1]; let o; if(b) o=brg(a,b); else return null; const d=Math.min(120,Math.abs(n180(o-P.tk))); return V*9+R*Math.tan(d*D2R/2); }
const roomOf=(st,P,v,f)=>-f.al-Math.max(0,Math.abs(f.cr)-(P.gs*KT*8+1500)*Math.abs(Math.sin((P.tk-st.rwA.crs)*D2R)))/Math.tan(19*D2R)-(v.altI-st.rwA.elev)/GS_TAN; // 按偏保守的 19° 实际切入算，并扣掉反应和转弯时间里走过的横距，截获点到下滑道截获点之间的余地
function vecTrack(st,P){ const v=st.vec,r=st.rwA,p=v.wps[v.i]; if(!p) return; const d=dist(P,p),V=Math.max(70,P.gs*KT); let L;
  if(p.k==='g'){ const ic=r.crs-v.sd*28, da=Math.min(120,Math.abs(n180(ic-P.tk))); L=V*9+V*V/(9.81*.42)*Math.tan(da*D2R/2); } else L=lead(P,v,v.i);
  const f=fr(r,P.x,P.z),off=Math.abs(n180(brg(P,p)-P.tk)); let pass=d<L||(off>95&&d<9000);
  if(p.k==='g'){ const te=Math.abs(n180(P.tk-r.crs)); // 顺向进近：按“还剩多少切入余地”决定；三边转四边过来：按离航向道的横距决定
    if(te<60) pass=pass||roomOf(st,P,v,f)-V*9<6500; else if(te<125) pass=pass||f.cr*v.sd<3000&&-f.al<v.D+9000&&-f.al>v.D-2000; else pass=false; }
  if(pass&&!v.ils){ if(p.k==='g') v.ils=true; else { v.i++; v.due=true; } } }
function vecCtl(st,P){ const v=st.vec,c=st.cfg,r=st.rwA; if(st.fl.vecWait>st.t||st.t<(v.nx||0)) return; v.nx=st.t+1; // 每秒决策一次，省算力
  const f=fr(r,P.x,P.z),dA=-f.al,altQ=altOf(st,P,'qnh'),A=st.act;
  let ils=v.ils; if(ils){ const gp=r.elev+v.D*GS_TAN; const room=roomOf(st,P,v,f);
    const tI=Math.abs(f.cr)/.47/Math.max(70,P.gs*KT), hi=altQ-Math.max(0,tI-15)*6>Math.min(gp,r.elev+(dA-Math.abs(f.cr)/Math.tan(28*D2R))*GS_TAN)-90; // 到达航向道时能否已在下滑道下方
    if(hi&&room>2500&&Math.abs(f.cr)>1500&&Math.abs(n180(P.tk-r.crs))<60) ils=false; // 还早：继续下降，过一会再给
    const cp=un(r,Math.max(v.altI/GS_TAN,dA),0), mv=ils?Math.max(msaAhead(st,P,6000),msa(st,P,cp,2500),msa(st,cp,un(r,(v.altI-r.elev)/GS_TAN,0),2500)):0; if(mv>v.altI&&room>2500) ils=false;
    if(Math.abs(f.cr)>9000&&room>2500||dA>Math.max(43000,v.D+8500)) ils=false; // 航向道覆盖按 25 海里算
    if(ils&&(hi||room<1500||mv>v.altI)){ const n=(v.n||0)+1; st.vec=mkVec(st,P,{ext:hi?Math.min(20000,Math.max(0,altQ-v.altI)/.048):0,noDirect:true,desc:true}); st.vec.n=n; st.vec.hi=true; st.vec.qs=v.qs; return; }
    if(ils){ const sd=f.cr>=0?1:-1, ch=mag(st,r.crs), wc=n180(hdgTo(st,P,r.crs-sd*28)-mag(st,r.crs-sd*28)); let h=Math.round((ch-sd*28+wc)/5)*5; while(Math.abs(n180(h-ch))>30) h+=sd*5; h=n360(h)||360; // 切入角 ≤30°
    const lo=A.alt&&A.alt.v===v.altI&&A.alt.ref==='qnh', w=turn(P,h);
    ctl(st,J(w||null,HDG(h),lo?null:J('，下降到',ALT(v.altI,'qnh')),'，可以盲降进近，',RW(r.id),'，建立报告'),{rb:J(w||null,HDG(h),lo?null:J('，下降到',ALT(v.altI,'qnh')),'，可以盲降进近，',RW(r.id)),vals:{hdg:h,rwy:r.id},cmd:Object.assign({hdg:h,perm:{app:true},ph:'APP'},lo?{}:{alt:v.altI,ref:'qnh'}),key:true,tag:'ils'});
    st.ap={sd,t0:st.t,est:0,rep:false,miss:0,bestC:Math.abs(f.cr),bt:st.t+35}; return; } }
  v.ils=false;
  const p=v.wps[v.i], go=toGo(v,P), parts=[],rb=[],cmd={},vals={};
  /* 航向 */
  const fwd=v.due&&P.gs>60?ahead(P,P.gs*KT*8):P, need=rnd5(hdgTo(st,P,brg(fwd,p))), cur=A.hdg?A.hdg.v:null, bad=st.mon.hdg&&st.mon.hdg.b>0;
  const depOk=!v.dep||(P.agl>550&&fr(st.rwD,P.x,P.z).al>st.rwD.len+2500);
  const raw=cur===null?0:Math.abs(n180(hdgTo(st,P,brg(P,p))-cur)); // 预计偏离够大才重新给航向，不来回微调
  if(depOk&&(v.due||cur===null||(raw>=4.2&&st.t-v.hT>(bad?120:raw<10?90:45)&&dist(P,p)>(p.k==='g'&&raw<10?11000:6000)))){ v.due=false; if(cur===null||Math.abs(n180(need-cur))>=4){ const w=turn(P,need); parts.push(J(w||null,HDG(need))); rb.push(J(w||null,HDG(need))); cmd.hdg=need; vals.hdg=need; v.hT=st.t; } }
  /* 高度：已指定高度永远不低于前方地形余量 */
  const a=A.alt; let tgt=null; const hNow=cmd.hdg!==undefined?n360(cmd.hdg+c.magVar):undefined, fl=Math.max(msaAhead(st,P,9000),hNow===undefined?0:msaAhead(st,P,9000,hNow)); // 马上要飞过的地方
  const flD=()=>Math.max(fl,msaPath(st,v,P),...[-60,-30,30,60].map(k=>msaAhead(st,P,8000,P.tk+k))); // 下降前看整条剩余航路和转弯范围，免得刚降又升
  if(!a) tgt=clamp(Math.round(altQ/300)*300,Math.max(fl,v.altI),Math.max(c.cruiseM,fl));
  else { const top=a.v; if(top<fl){ tgt=fl; v.up=st.t; }
    else if(!v.desc&&go>(c.cruiseM-v.altI)/.055+12000&&top<c.cruiseM){ if(altQ>top-700) tgt=c.cruiseM; }
    else if(top>v.altI&&st.t-(v.up||-1e9)>60&&st.t>=(v.dT||0)&&go<(top-v.altI)/.055+(altQ<top-250?-3000:7000)){ const S=[2700,1500,v.altI].filter(x=>x<top); let s=S[0]; if(go<(s-v.altI)/.055+7000&&S.length>1) s=S[1]; if(s<v.altI) s=v.altI; if(go<(s-v.altI)/.055+5000) s=v.altI; const n=Math.max(s,flD()); if(n<top){ tgt=n; v.desc=true; } else v.dT=st.t+8; } }
  const ref=tgt!=null?refOf(st,tgt):'qnh';
  if(tgt!=null&&(!a||a.v!==tgt||a.ref!==ref)){ const q=altOf(st,P,ref), w=q<tgt-60?'上升到':q>tgt+60?'下降到':'保持', sayQ=ref==='qnh'&&v.qs!==st.unit; if(sayQ) v.qs=st.unit;
    parts.push(J(w,ALT(tgt,ref),sayQ?J('，',QNHv(qnhOf(st))):null)); rb.push(J(w,ALT(tgt,ref),sayQ?J('，',QNHv(qnhOf(st))):null)); cmd.alt=tgt; cmd.ref=ref; vals.alt=tgt; if(sayQ) vals.qnh=qnhOf(st); }
  /* 调速 */
  if(parts.length<2){ const tot=go+v.D+6000, s0=A.spd?A.spd.v:999; let s=null; if(go<14000&&s0>180) s=180; else if(tot<65000&&s0>220&&P.ias>225) s=220;
    if(s){ const w=P.ias>s+8?'减速到':P.ias<s-8?'增速到':'保持速度'; parts.push(J(w,SP(s))); rb.push(J(w,SP(s))); cmd.spd=s; vals.spd=s; } }
  if(parts.length){ const jn=x=>J(...x.flatMap((y,i)=>i?['，',y]:[y])); ctl(st,jn(parts),{rb:jn(rb),cmd,vals,tag:'vec'}); return; }
  /* 移交到到达方进近 */
  if(!isArr(st)&&!st.tuneTo&&go<v.len0*(1-c.handFrac)&&P.agl>1000){ if(U(st,'arr.app').f===U(st).f){ st.unit='arr.app'; st.fl.a2=true; } else { st.fl.a2=true; hand(st,'arr.app',null,{bye:true}); } } }
function msaPath(st,v,P){ let m=0,q=P; for(let i=v.i;i<v.wps.length;i++){ m=Math.max(m,msa(st,q,v.wps[i])); q=v.wps[i]; } const r=st.rwA; return Math.max(m,msa(st,q,un(r,v.D,0),3000)); }

/* ---------- 监视：先提醒，给时间改，仍不改才扣分 ---------- */
function mon(st,ev,dt,key,bad,o){ let M=st.mon[key]; if(bad===null) return; // null = 正在执行新指令，暂不判断
  if(!bad){ if(M){ M.ok+=dt; if(M.ok>6) delete st.mon[key]; } return; }
  if(!M) M=st.mon[key]={b:0,ok:0,w:0,wt:0,sp:0}; M.ok=0; M.b+=dt; const k=st.cfg.mode==='easy'?1.5:1;
  if(!M.w){ if(M.b>=o.hold*k&&(o.urg?!(st.ch.cur&&st.ch.cur.urg)&&!st.ch.q.some(q=>q.urg):idle(st)&&st.t-st.remT>15)){ o.warn(); M.w=1; M.wt=st.t; M.e0=o.err; st.remT=st.t; } return; }
  if(M.w===1&&st.t-M.wt>o.grace*k){ if(o.err!==undefined&&o.err<M.e0*.65){ M.wt=st.t-o.grace*k*.5; M.e0=o.err; return; } M.n=(M.n||0)+1; if(o.vio) vio(st,ev,...o.vio); M.w=2; M.wt=st.t; }
  else if(M.w===2&&st.t-M.wt>(M.n>=3?180:50)){ if(o.urg||idle(st)){ M.w=0; M.b=o.hold*k; } } }
const occ=(st,P)=>P.occ!==undefined?P.occ:occPair(P.nearArr?st.cfg.arr.rws:st.cfg.dep.rws,P);
const remain=(st,P)=>st.rwD.len-fr(st.rwD,P.x,P.z).al;
const TKOF_MIN=2300; // 剩下的跑道不到这么长就不给重新起飞
const canAgain=(st,P)=>has(occ(st,P),st.rwD.id)&&remain(st,P)>TKOF_MIN&&Math.abs(n180(P.ht-st.rwD.crs))<60;
const atStand=(st,P)=>P.gs<1&&P.pb&&(P.sd==null||P.sd<30);
function holdD(st,P,id){ if(P.hd!=null) return P.hd; const r=st.cfg[P.nearArr?'arr':'dep'].rws.find(x=>has(x.pair,id)); if(!r) return 999; const f=fr(r,P.x,P.z),o=f.al<-300?-300-f.al:f.al>r.len+300?f.al-r.len-300:0; return Math.abs(f.cr)-90+o; }

/* ---------- 输入整理：缺项 / NaN 用上次好值 ---------- */
function norm(st,p){ const o=st.P||{}, g=(v,d)=>fin(v)?v:d, q={};
  p=p||{}; let x=p.x,z=p.z;
  q.x=g(x,o.x||0); q.z=g(z,o.z||0); q.gs=Math.max(0,g(p.gsKt,o.gs||0)); q.ias=Math.max(0,g(p.iasKt,o.ias||0)); q.pa=g(p.pressAltM,o.pa||0); q.agl=g(p.aglM,o.agl||0); q.vs=g(p.vsMps,0);
  q.ht=n360(g(p.hdgTrue,o.ht||0)); q.hm=fin(p.hdgMag)?n360(p.hdgMag):mag(st,q.ht); q.tk=q.gs>5?n360(g(p.trkTrue,q.ht)):q.ht; q.gnd=p.onGround===undefined?q.agl<1:!!p.onGround;
  q.hd=fin(p.holdDist)?p.holdDist:null; q.sd=fin(p.standDist)?p.standDist:null;  q.seg=p.taxiSeg||null; q.offR=fin(p.offRoute)?p.offRoute:null; q.ex=p.exit===undefined?undefined:String(p.exit||''); q.ut=!!p.uturn; q.vac=p.vacated===undefined?null:!!p.vacated; q.apt=p.apt===undefined?undefined:String(p.apt||''); q.pave=p.paved===undefined?null:!!p.paved; q.over=!!p.over; q.hk=p.holdKind||null; q.hid=p.holdId||null; q.hky=p.holdKey||null; q.live=p.holdKind!==undefined; q.sov=fin(p.standOver)?p.standOver:0; q.rem=fin(p.rwyLeft)?p.rwyLeft:null; q.pb=!!p.parkBrake; q.still=q.gs<1.5;
  q.eng=Array.isArray(p.engines)?p.engines.every(Boolean):p.engines===undefined?true:!!p.engines; q.gear=p.gear===undefined?null:+p.gear; q.sq=p.squawk===undefined?null:String(p.squawk);
  q.nearArr=hyp(q.x-st.rwA.x,q.z-st.rwA.z)<hyp(q.x-st.rwD.x,q.z-st.rwD.z); if(p.apt&&AIRPORTS[p.apt]) q.nearArr=AIRPORTS[p.apt].name===st.cfg.arr.name;
  if(p.rwyOcc!==undefined){ const id=p.rwyOcc&&String(p.rwyOcc), r=id&&st.cfg[q.nearArr?'arr':'dep'].rws.find(r=>r.pair===id||has(r.pair,id)); q.occ=r?r.pair:id||null; } // 给 '02R' 或 '02R/20L' 都行
  return q; }

/* 要穿哪条跑道以游戏里真正的路线为准：路线随时可能按实际位置重排 */
function syncLegs(st,P){ if(!P.live||!P.gnd) return; if(st.xDone&&(P.hk!=='cross'||P.hky!==st.xDone)) st.xDone=null; const x=P.hk==='cross'&&P.hky!==st.xDone?P.hid:null; if(st.ph==='HOLD'&&x&&!st.perm.enter&&!occ(st,P)){ st.perm.taxi=true; setPh(st,'TAXI'); } if(st.ph==='TAXI'&&st.tx){ const c=st.tx.legs[st.tx.i]; if((c.cross||null)!==x&&!(st.perm.cross&&st.perm.cross===c.cross&&st.tx.on)){ st.tx={i:0,legs:x?[{cross:x},{hold:st.rwD.id}]:[{hold:st.rwD.id}]}; if(st.perm.cross!==x) st.perm.cross=null; } }
  else if(st.ph==='TXIN'&&st.txA){ const c=st.txA.legs[st.txA.i]||null; if(c!==x&&!(st.perm.cross&&st.perm.cross===c&&st.txA.on)){ st.txA={i:0,legs:x?[x]:[]}; if(st.perm.cross!==x) st.perm.cross=null; } } }
/* ---------- 主步进 ---------- */
function atcStep(st,plane,dt){ const ev=[]; dt=fin(dt)?clamp(dt,0,5):0; const old=st.P, P=norm(st,plane); st.P=P; if(dt<=0) return ev; st.t+=dt;
  if(old&&st.vec&&hyp(P.x-old.x,P.z-old.z)>3000+dt*400){ st.vec=null; st.mon={}; }
  st.dcl=(st.dcl||0)*.8+.2*(old&&P.gnd?(old.gs-P.gs)*KT/dt:0); // 正在刹车的减速度：已经在正常减速就不催
  const ph0=st.phS||st.ph; pump(st,P,ev); // 复诵、按复飞会在两步之间换阶段：和上一步报过的比
  syncLegs(st,P); if(st.ph!=='DONE'){ watch(st,P,ev,dt); phase(st,P,ev,dt); pendTick(st,ev); autoTick(st,P); if(idle(st)) backgr(st,P); }
  pump(st,P,ev); if(st.ph!==ph0) ev.push({kind:'phase',from:ph0,to:st.ph,text:PHT[st.ph],t:+st.t.toFixed(1)}); 
  st.phS=st.ph; if(st.ph==='DONE'&&!st.fl.end){ st.fl.end=true; ev.push({kind:'done',t:+st.t.toFixed(1),result:atcScore(st)}); } return ev; }
function pendTick(st,ev){ const p=st.pend; if(!p||st.ch.cur||st.ch.q.some(q=>q.k==='plt')) return; const w=st.t-p.t;
  if(st.cfg.autoReadback){ if(w>.6) readBack(st,p.rb,true); return; }
  if(!p.gate&&st.fl.norb>=2&&w>6){ st.pend=null; after(st,p.after); return; } // 连续不答复：不再反复追问
  if(w>10){ if(p.tries<2){ p.tries++; p.t=st.t; const it={k:'atc',m:J(st.cfg.cs,p.tries===1?'，请复诵':J('，你听我几个？',p.body)),warn:true}; it.m=[it.m[0],it.m[1]]; st.ch.cur||emit(st,ev,it); p.t=st.ch.free; } // “复诵…”“你听我几个？” [教]
    else if(p.gate){ if(p.late&&w<40) return; p.late=true; vio(st,ev,'noReadback',3,'轻微','没有复诵许可，许可不生效'); p.t=st.t; if(!st.ch.cur){ emit(st,ev,{k:'atc',m:J(st.cfg.cs,'，没有收到你的复诵，许可无效，请复诵：',p.rb),warn:true}); p.t=st.ch.free; } }
    else { vio(st,ev,'noReadback',3,'轻微','没有复诵指令'); st.fl.norb=(st.fl.norb||0)+1; st.pend=null; after(st,p.after); } } }
function autoTick(st,P){ const o=atcOptions(st,P)[0], id=o?o.id:''; if(st.opt.id!==id) st.opt={id,t:st.t}; if(!id||id==='ga'||id==='rb'||id==='atis'||!st.cfg.autoRequest||!idle(st)) return;
  const w=id==='call.twr'?1.5:id==='req.push'||id==='req.clr'?4:2.5; if(st.t-st.opt.t>w){ if(id==='tune') doTune(st,st.tuneTo); else request(st,P,id); st.opt={id:'',t:st.t}; } }
/* 其他航班背景通话：公司名虚构；内容不含跑道与高度，不会和玩家的指令混淆 */
const FAKE=['星河','青岚','云帆','白塔'];
function backgr(st,P){ const c=st.ch, quiet=['TAXI','VEC','TXIN','START'].includes(st.ph)&&!(st.vec&&(st.vec.ils||st.vec.due)); if(st.t<c.bgT) return; c.bgT=st.t+90+rnd(st)*120; if(!quiet||rnd(st)>=st.cfg.traffic||!st.called&&st.ph!=='START') return;
  let n; do n=String(100+Math.floor(rnd(st)*899)); while(n.slice(-2)===st.cfg.cs[0].slice(-2)); const w=FAKE[Math.floor(rnd(st)*4)], a=[w+n,w+dig(n)], g=st.ph!=='VEC', T=g?[['稍等','稍等'],['原地等待，稍后推出','原地等待，稍后推出'],['证实通播已收到','是的']]:[['保持现在航向','保持现在航向'],['报告速度','速度两五洞'],['稍等','稍等']], q=T[Math.floor(rnd(st)*3)];
  tx(st,{k:'bga',m:J(a,'，',q[0])}); tx(st,{k:'bg',who:a[0],m:J(q[1]==='速度两五洞'?['速度250','速度两五洞']:q[1],'，',a),delay:.6}); }

function watch(st,P,ev,dt){ const c=st.cfg,ph=st.ph,ms=P.gs*KT, on=P.gnd?occ(st,P):null;
  /* —— 地面 —— */
  if(P.gnd){ const pre=['GATE','PUSH'].includes(ph), noTaxi=(ph==='TAXI'||ph==='TXIN')&&!st.perm.taxi&&!(st.ch.cur&&st.ch.cur.tag==='wrong')&&!(st.pend&&st.pend.tag==='wrong'&&st.t-st.pend.t<6);
    if(pre) mon(st,ev,dt,'move',ms>.6&&!st.perm.push,{hold:1.5,grace:8,urg:true,warn:()=>ctl(st,['原地等待，没有推出许可','原地等待，没有推出许可'],{urg:true,key:true}),vio:['noPush',8,'一般','未获许可推出或滑动']});
    if(ph==='START') mon(st,ev,dt,'taxi',ms>4.2,{hold:2,grace:8,urg:true,warn:()=>ctl(st,['原地等待，没有滑行许可','原地等待，没有滑行许可'],{urg:true,key:true}),vio:['noTaxi',8,'一般','未获许可滑行']});
    if(noTaxi) mon(st,ev,dt,'taxi',ms>2.5,{hold:2,grace:8,urg:true,warn:()=>ctl(st,['原地等待，没有滑行许可','原地等待，没有滑行许可'],{urg:true,key:true}),vio:['noTaxi',8,'一般','未获许可滑行']});
    if(ph==='ROLL'&&st.fl.vac) mon(st,ev,dt,'taxi',ms>9,{hold:12,grace:10,warn:()=>ctl(st,['脱离后原地等待，请求滑行','脱离后原地等待，请求滑行'],{}),vio:['noTaxi',5,'一般','脱离跑道后未获许可继续滑行']});
    const okRw=has(on,st.rwD.id)&&(st.perm.enter||st.perm.tkof||ph==='RTO'||st.fl.vacD)||has(on,st.perm.cross)||['ROLL','LOST','DIV','DEP','GA','FIN','APP','VEC'].includes(ph);
    if(st.fl.vacD&&!on&&holdD(st,P,st.rwD.id)>5) st.fl.vacD=false;
    if(on&&!okRw&&!(st.fl.incT>st.t)){ st.fl.incT=st.t+60; st.fl.ready=st.fl.ready||false; vio(st,ev,'incursion',20,'严重','未获许可进入跑道 '+on); if(ms<20) ctl(st,['立即停止滑行，你已进入跑道，没有进跑道许可','立即停止滑行，你已进入跑道，没有进跑道许可'],{urg:true,key:true,rb:['停止滑行','停止滑行']}); }
    /* 等待点 */
    const leg=ph==='TAXI'&&st.tx?st.tx.legs[st.tx.i]:null, nh=leg?(leg.cross||leg.hold):ph==='HOLD'?st.rwD.id:ph==='TXIN'&&st.txA&&st.txA.legs[st.txA.i]||null, nk=leg?(leg.cross?'cross':'hold'):ph==='HOLD'?'hold':'cross';
    if(nh&&!st.fl.vacD&&!(P.hk&&P.hk!==nk)){ const h=holdD(st,P,nh), ok=st.perm.cross===nh||(nh===st.rwD.id&&st.perm.enter); st.nearHold=h<150; if(!ok&&!on){
        if(h<-3&&!(st.fl.incT>st.t)){ st.fl.incT=st.t+60; vio(st,ev,'incursion',12,'严重',rwCap(nh)+'等待点：未获许可越过'); ctl(st,['立即停止滑行，你已越过等待点，没有进跑道许可','立即停止滑行，你已越过等待点，没有进跑道许可'],{urg:true,key:true,rb:['停止滑行','停止滑行']}); }
        else if(h>=-3&&h<ms*8&&ms>2&&(nd=>nd>2||nd>1.2&&st.dcl<nd*.6)(ms*ms/2/Math.max(.5,h+1.5))&&!(st.fl.incT>st.t)&&!(st.fl.hsT>st.t)){ st.fl.hsT=st.t+60; ctl(st,J('在',RW(nh),'外等待'),{urg:true,key:true,rb:J('在',RW(nh),'外等待')}); } } }
    /* 未获许可起飞 */
    if(on&&ms>20.5&&!st.perm.tkof&&['TAXI','HOLD','LINEUP','PUSH','START','GATE','RTO'].includes(ph)&&!(st.fl.stopT>st.t)){ st.fl.stopT=st.t+45; st.fl.noTk=true; vio(st,ev,'noTakeoff',25,'严重','未获许可起飞滑跑'); ctl(st,['停止起飞，停止起飞，没有起飞许可','停止起飞，停止起飞，没有起飞许可'],{urg:true,key:true,rb:['停止起飞','停止起飞']}); if(ph!=='LINEUP'&&has(on,st.rwD.id)){ st.perm.enter=true; setPh(st,'LINEUP'); } st.fl.holdTil=st.t+25; }
    /* 起飞滑跑的方向和道面不对：反方向、别的跑道、滑行道 */
    if(['TAXI','HOLD','LINEUP','TKOF'].includes(ph)&&!(st.fl.badT>st.t)&&!(st.fl.stopT>st.t)){ if(has(on,st.rwD.id)) st.fl.onT=st.t; const rev=has(on,st.rwD.id)&&ms>15&&Math.abs(n180(P.ht-st.rwD.crs))>90, oth=on&&!has(on,st.rwD.id)&&ms>20.5, tw=!on&&ms>25&&P.apt!==''&&P.pave!==false&&!(st.t-st.fl.onT<8);
      if(rev&&ph==='TKOF'||oth||tw){ st.fl.badT=st.fl.stopT=st.t+45; vio(st,ev,'badTakeoff',25,'严重',tw?'在滑行道上起飞滑跑':rev?'反方向起飞滑跑':'在别的跑道上起飞滑跑：'+on); const w=tw?'你在滑行道上，不是跑道':rev?'方向不对，使用的是'+rwCap(st.rwD.id):'你不在'+rwCap(st.rwD.id)+'上', w2=rev?'方向不对，使用的是'+rwSay(st.rwD.id):tw?w:'你不在'+rwSay(st.rwD.id)+'上'; st.perm.tkof=false; st.act.alt=st.act.hdg=null; ctl(st,['停止起飞，停止起飞，'+w,'停止起飞，停止起飞，'+w2],{urg:true,key:true,rb:['停止起飞','停止起飞'],cmd:{fl:{noTk:true}}}); setPh(st,'RTO'); st.called=true; return; } }
    /* 冲出跑道、偏出道面（离开铺装面 1.5 秒以上） */
    if(P.pave!==null&&!['LOST','DIV'].includes(ph)){ st.fl.grT=P.pave?0:(st.fl.grT||0)+dt; if(P.pave) st.fl.grOn=false; if(st.fl.grT>1.5&&!st.fl.grOn&&(ms>1||P.over)){ st.fl.grOn=true; const roll=['ROLL','TKOF','RTO','LINEUP','DEP'].includes(ph), ov=P.over&&roll; vio(st,ev,ov?'overrun':'excursion',ov?15:8,ov?'严重':'一般',ov?'冲出跑道头':'偏出道面，滑进草地'); const a=ov?'你已冲出跑道':'你已偏出道面', b=a+'，立即停住，能动的话慢慢滑回道面'; ctl(st,[b,b],{urg:true,key:true,rb:['停住，慢慢滑回道面','停住，慢慢滑回道面'],cmd:['TAXI','TXIN'].includes(ph)?{perm:{taxi:false},fl:{needRoute:true}}:null,tag:'wrong'}); } }
    /* 滑错滑行道 */
    const TR=ph==='TAXI'?c.taxiD:ph==='TXIN'?c.taxiA:null; if(TR&&st.perm.taxi&&P.offR!=null&&!st.fl.vacD&&!on&&P.pave!==false){ if(P.offR>30&&ms>1) st.fl.offT2=(st.fl.offT2||0)+dt; else st.fl.offT2=0; if(st.fl.offT2>3&&!(st.fl.wrT>st.t)){ st.fl.offT2=0; st.fl.wrT=st.t+1e9; vio(st,ev,'wrongTaxi',6,'一般','滑错滑行道，偏离指定路线 '+Math.round(P.offR)+' 米'); ctl(st,['停止滑行，你滑错了滑行道，原地等待，马上给你新路线','停止滑行，你滑错了滑行道，原地等待，马上给你新路线'],{urg:true,key:true,rb:['停止滑行，原地等待','停止滑行，原地等待'],cmd:{perm:{taxi:false},fl:{needRoute:true}},tag:'wrong'}); } }
    if(TR&&TR.names&&P.seg&&P.offR==null&&st.perm.taxi) mon(st,ev,dt,'way',!TR.names.includes(P.seg)&&P.seg!==TR.hold&&ms>1.5,{hold:8,grace:25,warn:()=>ctl(st,J('你滑错了，按指令',taxiTxt(TR),'滑行'),{warn:true,rb:taxiTxt(TR)}),vio:['wrongTaxi',4,'一般','没有按指定路线滑行']});
    if(ph==='ROLL') mon(st,ev,dt,'slow',!!on&&ms<5,{hold:40,grace:40,warn:()=>ctl(st,['尽快脱离跑道','尽快脱离跑道'],{warn:true,rb:['尽快脱离','尽快脱离']}),vio:['slowVacate',3,'轻微','长时间占用跑道']});
    st.fl.airT=0; if(st.act.hdg||st.act.alt||st.act.spd) if(['ROLL','LOST','DIV'].includes(ph)) st.act={hdg:null,alt:null,spd:null,loc:false}; return; }
  /* —— 空中 —— */
  st.fl.airT=(st.fl.airT||0)+dt;
  if(['GATE','PUSH','START','TAXI','HOLD','LINEUP','RTO','LOST','DIV','TXIN'].includes(ph)&&st.fl.airT>2&&P.agl>12){ if(!st.perm.tkof&&!st.fl.noTk&&ph!=='LOST'&&!(ph==='DIV'&&st.t-st.phT<20)) vio(st,ev,'noTakeoff',25,'严重','未获许可起飞'); st.fl.noTk=false; drop(st); airborne(st,P,ph==='LOST'||ph==='DIV'||P.nearArr); return; }
  if(!['DEP','VEC','GA','APP','FIN'].includes(ph)) return;
  const H=st.act.hdg,A=st.act.alt,S=st.act.spd, est=st.ap&&st.ap.est;
  if(H&&!est){ const e=Math.abs(n180(P.hm-H.v)); if(e<=10) H.cap=true; if(e<H.best-2){ H.best=e; H.bt=st.t; } const nogo=st.t-H.bt>16;
    const cap=ph==='APP'&&st.ap&&(()=>{ const r=st.rwA,f=fr(r,P.x,P.z); return Math.abs(f.cr)<2000&&Math.abs(n180(P.tk-r.crs))<32; })(); // 正在切入航向道，不再要求死守切入航向
    mon(st,ev,dt,'hdg',cap?false:H.cap?e>12:nogo?true:null,{hold:H.cap?9:1,grace:28,err:e,warn:()=>{ const w=turn(P,H.v); ctl(st,J('检查航向，',w||null,HDG(H.v)),{warn:true,rb:J(w||null,HDG(H.v))}); },vio:['heading',4,'一般','没有按指令航向飞行']}); }
  if(A&&!est){ const a=altOf(st,P,A.ref),e=Math.abs(a-A.v); if(e<=60) A.cap=true; if(e<A.best-50){ A.best=e; A.bt=st.t; } const nogo=st.t-A.bt>45;
    mon(st,ev,dt,'alt',A.cap?e>75:nogo?true:null,{hold:A.cap?8:1,grace:35,err:e,warn:()=>{ const w=a<A.v-60?'上升到':'下降到'; ctl(st,J('检查高度，',w,ALT(A.v,A.ref)),{warn:true,rb:J(w,ALT(A.v,A.ref))}); },vio:['altitude',e>200?8:5,'一般','没有按指令高度飞行，偏差 '+Math.round(e)+' 米']}); }
  if(S&&!est){ const e=Math.abs(P.ias-S.v); if(e<=10) S.cap=true; if(e<S.best-4){ S.best=e; S.bt=st.t; } mon(st,ev,dt,'spd',S.cap?e>14:st.t-S.bt>45?true:null,{hold:S.cap?15:1,grace:40,err:e,warn:()=>{ { const w=P.ias>S.v?'减速到':'增速到'; ctl(st,J('检查速度，',w,SP(S.v)),{warn:true,rb:J(w,SP(S.v))}); } },vio:['speed',3,'一般','没有按指令速度飞行']}); }
  mon(st,ev,dt,'s250',altOf(st,P,'qnh')<3000&&P.ias>268,{hold:15,grace:40,warn:()=>ctl(st,J('三千以下速度不要超过',SP(250)),{warn:true,rb:J('速度不超过',SP(250))}),vio:['speed',3,'一般','三千米以下速度过大']}); // 三千米（一万英尺）以下 250 节 [惯]
  if(st.called&&P.sq!=null&&(ph==='VEC')) mon(st,ev,dt,'sq',P.sq!==c.squawk,{hold:8,grace:60,warn:()=>ctl(st,J('检查应答机，应答机',D(c.squawk)),{warn:true,rb:J('应答机',D(c.squawk))}),vio:['squawk',2,'轻微','应答机编码不对']});
  /* 低高度告警：前方 40 秒内地形 */
  if(ph==='VEC'||ph==='GA'&&st.t-st.phT>40||ph==='APP'&&!est){ if(!(st.fl.tT>st.t)){ st.fl.tT=st.t+2; const q=altOf(st,P,'qnh'),d=Math.max(2500,ms*35); let m=0; for(let i=0;i<=6;i++){ const s=ahead(P,d*i/6),h=terr(st,s.x,s.z); if(h!=null) m=Math.max(m,h); } st.fl.low=q<m+130||P.agl<150; }
    mon(st,ev,dt,'terr',!!st.fl.low,{hold:1,grace:20,urg:true,warn:()=>{ const lv=Math.max(st.act.alt&&st.act.alt.ref==='qnh'?st.act.alt.v:0,msaAhead(st,P,15000),900); ctl(st,J('高度低，立即上升到',ALT(lv,refOf(st,lv))),{urg:true,key:true,rb:J('立即上升到',ALT(lv,refOf(st,lv))),cmd:{alt:lv,ref:refOf(st,lv)},tag:'low'}); },vio:['terrain',10,'严重','低于最低安全高度']}); } }
const drop=st=>{ st.fl.redo=null; st.pend=null; st.ch.q=[]; if(st.ch.cur) Object.assign(st.ch.cur,{cmd:null,act:null,after:null,rb:null}); }; // 情况突变：正在说的那句说完即作废
function airborne(st,P,arr){ st.perm.tkof=false; st.perm.enter=false; st.perm.taxi=false; st.fl.airP=false; if(arr){ st.unit='arr.app'; st.called=true; st.fl.a2=st.fl.info2=true; st.vec=null; setPh(st,'VEC'); } else { st.unit='dep.twr'; st.called=true; st.tuneTo=null; setPh(st,'DEP'); st.act.alt={v:st.cfg.initM,ref:'qnh',t0:st.t,best:1e4,bt:st.t,cap:false}; st.act.hdg={v:Math.round(mag(st,st.rwD.crs))||360,t0:st.t,best:180,bt:st.t,cap:true}; } }

function phase(st,P,ev,dt){ const c=st.cfg,ms=P.gs*KT,on=P.gnd?occ(st,P):null,id=idle(st);
  /* 该联系新单位却没有联系：先由原单位 / 新单位提醒，两次后视为用应急频率建立联系（简化），避免卡死 */
  if(id&&(st.tuneTo||!st.called)&&!P.gnd&&st.t-st.tuneT>40&&['DEP','VEC','GA','FIN'].includes(st.ph)){ st.fl.nag=(st.fl.nag||0)+1; const nag=st.fl.nag, t=st.tuneTo;
    if(nag<3){ if(t){ hand(st,t,null,{warn:true}); } else ctl(st,J(U(st).n,'呼叫，听到请回答'),{warn:true}); st.tuneT=st.t; return; }
    vio(st,ev,'noContact',4,'一般','没有按指令联系管制单位'); if(t) doTune(st,t); if(st.ph==='FIN'){ st.tuneT=st.t+1e4; return; } st.called=true; firstApp(st,P); return; } // 五边上没有建立联系：不给落地许可，到决断高度叫复飞
  if(['HOLD','LINEUP','TKOF','RTO'].includes(st.ph)&&st.unit!=='dep.twr'){ st.unit='dep.twr'; st.tuneTo=null; st.called=st.ph!=='HOLD'; } else if(st.ph==='TAXI'&&st.unit==='dep.del'){ st.unit=c.dep.units.gnd?'dep.gnd':'dep.twr'; st.tuneTo=null; st.called=true; }
  if(id&&st.fl.redo&&!st.tuneTo){ const k=st.fl.redo; st.fl.redo=null; if(k!==st.unit){ hand(st,k); return; } }
  switch(st.ph){
  case 'GATE': case 'PUSH': case 'START': break;
  case 'TAXI':{ const T=st.tx; if(!T||!st.perm.taxi) break; const L=T.legs[T.i],h=holdD(st,P,L.cross||L.hold); st.nearHold=h<150&&!st.fl.vacD;
    if(L.cross){ if(st.perm.cross===L.cross){ if(has(on,L.cross)) T.on=true; else if(T.on){ T.on=false; st.xDone=P.hky||L.cross; st.perm.cross=null; T.i++; } } else if(id&&h<80&&h>-3&&ms<6){ const n=T.legs[T.i+1],b=J('可以穿越',RW(L.cross),'，',n.cross?J('滑到',RW(n.cross),'外等待'):J('继续滑到',RW(n.hold),'等待点')); ctl(st,b,{rb:b,cmd:{perm:{cross:L.cross}},key:true,tag:'cross'}); } break; }
    if(id&&st.unit==='dep.gnd'&&!st.tuneTo&&!st.fl.vacD&&h<350) hand(st,'dep.twr');
    else if(st.unit==='dep.twr'&&!c.dep.units.gnd&&h<150) setPh(st,'HOLD'); else if(st.unit==='dep.twr'&&st.nearHold&&ms<1.5&&!st.fl.vacD) { setPh(st,'HOLD'); } break; }
  case 'HOLD': if(id&&st.called&&st.fl.ready&&!st.perm.enter&&st.t>(st.fl.holdTil||0)&&(!on||ms<2)) enterClr(st,false); break;
  case 'LINEUP':{ const f=fr(st.rwD,P.x,P.z), al=has(on,st.rwD.id)&&Math.abs(f.cr)<25&&Math.abs(n180(P.ht-st.rwD.crs))<20;
    if(!id) break; if(st.fl.noTk&&ms<3){ st.fl.noTk=false; st.fl.holdTil=st.t+15; ctl(st,J('在跑道上原地等待，没有许可不得起飞'),{key:true,rb:['原地等待','原地等待']}); break; }
    if(st.fl.noTk) break;
    if(al&&ms<3&&st.t>(st.fl.holdTil||0)&&st.t-st.phT>5&&st.perm.enter){ const b=J(windTxt(c.dep.wind,st),'，',RW(st.rwD.id),'，可以起飞'); ctl(st,b,{rb:J(RW(st.rwD.id),'，可以起飞'),vals:{rwy:st.rwD.id},cmd:{perm:{tkof:true},ph:'TKOF',alt:c.initM,ref:'qnh',hdg:Math.round(mag(st,st.rwD.crs))||360},key:true,tag:'tkof'}); st.fl.maxV=0; } // [教] “静风，跑道 18，可以起飞”
    else if(st.t-st.phT>90&&st.t-(st.fl.nudge||0)>90){ st.fl.nudge=st.t; if(on&&has(on,st.rwD.id)&&Math.abs(n180(P.ht-st.rwD.crs))>90) ctl(st,J('检查方向，使用',RW(st.rwD.id)),{warn:true,rb:RW(st.rwD.id)}); else if(!on) ctl(st,J(RW(st.rwD.id),'，可以进跑道等待'),{rb:J(RW(st.rwD.id),'，进跑道等待')}); } break; }
  case 'TKOF':{ st.fl.maxV=Math.max(st.fl.maxV||0,ms);
    if(!P.gnd&&P.agl>10){ airborne(st,P); break; }
    if(st.fl.maxV>15&&ms<4){ setPh(st,'RTO'); st.perm.tkof=false; st.act.alt=st.act.hdg=null; if(!st.pend) ctl(st,['看到你中断起飞，跑道上等待，需要协助请报告','看到你中断起飞，跑道上等待，需要协助请报告'],{key:true}); break; }
    if(id&&ms<4&&st.t-st.phT>75){ if(!st.fl.tkQ){ st.fl.tkQ=true; ctl(st,['能立即起飞吗？如果不行，通知我','能立即起飞吗？如果不行，通知我'],{key:true}); st.phT=st.t-30; } else { st.fl.tkQ=false; st.fl.holdTil=st.t+30; ctl(st,['原地等待，取消起飞，重复一遍，取消起飞','原地等待，取消起飞，重复一遍，取消起飞'],{key:true,rb:['原地等待，取消起飞','原地等待，取消起飞'],cmd:{perm:{tkof:false},ph:'LINEUP',alt:null,hdg:null}}); } } break; } // [教]
  case 'DIV': if(id&&ms<.5&&st.div&&!st.div.said){ st.div.said=true; ctl(st,['看到你停下了，原地等待，协助人员正在前往','看到你停下了，原地等待，协助人员正在前往'],{key:true}); } break;
  case 'DEP':{ if(P.gnd){ st.fl.gT=(st.fl.gT||0)+dt; if(st.fl.gT>1&&st.t-st.phT>70&&P.apt!==undefined){ st.fl.gT=0; if(P.nearArr&&on) touch(st,P,ev,on); else if(elsewhere(st,P)) divert(st,P,ev,on); else lost(st,ev); break; } if(st.fl.gT>3&&ms<4){ st.fl.gT=0; if(has(on,st.rwD.id)){ st.act.alt=st.act.hdg=null; setPh(st,'RTO'); ctl(st,['看到你落回跑道，需要协助请报告','看到你落回跑道，需要协助请报告'],{key:true}); } else lost(st,ev); } break; } st.fl.gT=0;
    if(st.unit==='dep.twr'){ if(id&&P.agl>130&&!st.tuneTo) hand(st,'dep.app',null,{bye:true}); } else if(st.called&&id){ if(!st.vec) st.vec=mkVec(st,P,{dep:true}); setPh(st,'VEC'); } break; }
  case 'VEC':{ if(grounded(st,P,ev,dt,on)) break; if(!st.vec){ st.vec=mkVec(st,P,{dep:!isArr(st)&&!st.fl.ga&&dist(P,st.rwD)<12000,desc:!!st.fl.ga||isArr(st)}); st.vec.hi=st.called; }
    if(st.called){ vecTrack(st,P); const v=st.vec,p=v.wps[v.i]; if(p&&dist(P,p)>(v.dm||1e9)+9000&&st.t-v.t0>90){ st.vec=mkVec(st,P,{desc:v.desc}); st.vec.qs=v.qs; } else if(p) v.dm=v.dmi===v.i?Math.min(v.dm,dist(P,p)):(v.dmi=v.i,dist(P,p)); if(id) vecCtl(st,P); } break; }
  case 'GA': if(grounded(st,P,ev,dt,on)) break; if(st.unit==='arr.twr'){ if(id&&P.agl>150&&!st.tuneTo) hand(st,'arr.app'); } else if(st.called&&id&&st.t-st.phT>12){ if(P.agl>400){ st.vec=mkVec(st,P,{desc:true,noDirect:true}); setPh(st,'VEC'); if(st.fl.gaT>0) firstApp(st,P); } } break;
  case 'APP': case 'FIN': final(st,P,ev,dt,on,id,ms); break;
  case 'ROLL':{ if(!P.gnd&&P.agl>25&&st.fl.airT>3){ st.landed=null; st.fl.vac=st.fl.exit=false; goAround(st,P,false); st.unit='arr.twr'; break; }
    const r=c.arr.rws.find(x=>has(x.pair,st.landed))||st.rwA,f=fr(r,P.x,P.z); if(P.vac!=null?P.vac&&!on:!on&&Math.abs(f.cr)>70) st.fl.vac=true;
    /* 真的脱离了才换到地面频率 */
    if(st.fl.vac&&st.fl.toGnd&&!st.ch.cur&&!st.ch.q.length){ if(st.pend&&st.pend.tag==='exit') st.pend=null; if(!st.pend){ st.fl.toGnd=false; after(st,'tune:arr.gnd'); break; } }
    if(st.fl.vac&&!st.fl.exit){ st.fl.exit=true; if(c.arr.units.gnd) st.fl.toGnd=true; }
    const live=P.ex!==undefined, moved=st.fl.exit&&live&&!st.fl.vac&&on&&P.ex!==st.fl.exN; if(moved&&st.pend&&st.pend.tag==='exit') st.pend=null;
    if(!st.fl.vac&&(moved&&!st.ch.cur&&!st.ch.q.length&&!st.pend||id&&!st.fl.exit&&ms<41)){ const g=c.arr.units.gnd, e=live?P.ex:has(r.pair,st.rwA.id)?c.arr.exit:null, wr=!st.fl.exit&&!has(r.pair,st.rwA.id); st.fl.exN=live?P.ex:e; const ut=live&&P.ut?'跑道上掉头，':moved?'继续滑跑，':null;
      const b=J(wr?J('你落在',RW(st.landed),'，指定的是',RW(st.rwA.id),'，'):null,ut,e?J('从',[' '+e+' ',' '+spell(e)+' '],'脱离'):P.ut?'从最近的道口脱离跑道':'从前方道口脱离跑道',g?J('，脱离后联系',g.n,FQ(g)):'，脱离后报告');
      ctl(st,b,{rb:J(e?J('从',[' '+e+' ',' '+spell(e)+' '],'脱离'):'从前方道口脱离',g?J('，',g.n,FQ(g)):'，脱离后报告'),cmd:{fl:{exit:true,toGnd:!!g}},key:true,tag:'exit'}); } break; }
  case 'TXIN':{ const T=st.txA; if(T&&T.i<T.legs.length){ const x=T.legs[T.i]; if(st.perm.cross===x){ if(has(on,x)) T.on=true; else if(T.on){ T.on=false; st.xDone=P.hky||x; st.perm.cross=null; T.i++; } } else if(id&&holdD(st,P,x)<80&&ms<6){ const n=T.legs[T.i+1],b=J('可以穿越',RW(x),'，',n?J('滑到',RW(n),'外等待'):J('继续滑到停机位',c.arr.stand?[' '+c.arr.stand,spell(c.arr.stand)]:null)); ctl(st,b,{rb:b,cmd:{perm:{cross:x}},key:true,tag:'cross'}); } }
    if(id&&P.pb&&P.gs<1&&!atStand(st,P)&&st.t-st.phT>90&&st.t-(st.fl.nudge||0)>90){ st.fl.nudge=st.t; ctl(st,J('继续滑到停机位',c.arr.stand?[' '+c.arr.stand,spell(c.arr.stand)]:null)); } break; } } }
function lost(st,ev){ vio(st,ev,'offRunway',30,'严重','没有落在跑道上'); st.fl.lostSaid=false; st.act={hdg:null,alt:null,spd:null,loc:false}; st.vec=st.ap=null; setPh(st,'LOST'); ctl(st,['报告你的情况，是否需要协助','报告你的情况，是否需要协助'],{urg:true,key:true}); }
/* 落在哪座机场哪条跑道，照实说。不是目的地就是备降（回起飞机场叫返航）：不给去目的地的路线，停住等待 */
function divert(st,P,ev,on){ const A=AIRPORTS[P.apt]||st.cfg.arr, back=A.name===st.cfg.dep.name, r=on?on.split('/').map(id=>({id,h:+id.slice(0,2)*10})).sort((a,b)=>Math.abs(n180(P.hm-a.h))-Math.abs(n180(P.hm-b.h)))[0].id:null; drop(st);
  if(!back) st.cfg.div={city:A.city,name:A.name,units:A.units,qnh:st.cfg.arr.qnh}; st.unit=(back?'dep':'div')+'.twr'; st.tuneTo=null; st.called=true; if(!st.perm.land||st.unit!=='arr.twr') vio(st,ev,'noLanding',25,'严重',on?'未获许可落地：落在'+A.name+'，跑道 '+r:'没有落在跑道上：'+A.name);
  st.div={icao:P.apt,name:A.name,rwy:r,back,said:false}; st.landed=r; st.perm={push:false,taxi:false,cross:null,enter:false,tkof:false,app:false,land:false}; st.act={hdg:null,alt:null,spd:null,loc:false}; st.ap=st.vec=null; st.fl.vac=st.fl.exit=st.fl.toGnd=st.fl.needRoute=false; st.mon={}; setPh(st,'DIV');
  const b=J('你落在',A.name,r?J('，',RW(r)):'，不在跑道上','，不是目的地',st.cfg.arr.name,'，',r?'从最近的道口脱离，脱离后原地等待':'原地停住等待'); ctl(st,b,{key:true,rb:r?['脱离后原地等待','脱离后原地等待']:['原地等待','原地等待']}); }
const elsewhere=(st,P)=>P.apt!==undefined&&!P.nearArr&&!!AIRPORTS[P.apt];
function grounded(st,P,ev,dt,on){ if(!P.gnd){ st.fl.gT=0; return false; } if(st.ph==='GA'&&st.fl.gaMe&&on&&P.gs>45&&st.t-st.fl.gaT<60) return true; st.fl.gT=(st.fl.gT||0)+dt; if(st.fl.gT<1) return true; st.fl.gT=0; if(elsewhere(st,P)){ divert(st,P,ev,on); return true; } if(on&&P.nearArr){ touch(st,P,ev,on); } else if(on&&has(on,st.rwD.id)){ st.act={hdg:null,alt:null,spd:null,loc:false}; st.unit='dep.twr'; st.called=true; st.vec=null; drop(st); vio(st,ev,'noLanding',25,'严重','未获许可落地'); setPh(st,'RTO'); } else lost(st,ev); return true; }
function touch(st,P,ev,on){ const r=st.cfg.arr.rws.find(x=>x.pair===on)||st.rwA, ends=r.pair.split('/'), dirId=has(r.pair,st.rwA.id)&&Math.abs(n180(P.ht-st.rwA.crs))<90?st.rwA.id:Math.abs(n180(P.ht-r.crs))<90?ends[0]:ends[1]||ends[0]; // rws 存的是第一端
  if(dirId!==st.rwA.id) vio(st,ev,'wrongRunway',25,'严重','落错跑道：落在 '+dirId+'，指定 '+st.rwA.id); if(!st.perm.land&&!(st.ph==='GA'&&st.fl.gaPl)) vio(st,ev,'noLanding',25,'严重','未获许可落地'); st.fl.gaPl=false;
  st.landed=dirId; st.perm.land=st.perm.app=false; drop(st); if(st.unit!=='arr.twr'){ st.unit='arr.twr'; } st.tuneTo=null; st.called=true; st.fl.vac=st.fl.exit=st.fl.toGnd=false; st.fl.exN=null; st.act={hdg:null,alt:null,spd:null,loc:false}; st.ap=null; st.vec=null; setPh(st,'ROLL'); }
function final(st,P,ev,dt,on,id,ms){ const r=st.rwA,f=fr(r,P.x,P.z),d=-f.al,a=st.ap,altQ=altOf(st,P,'qnh');
  if(P.gnd){ st.fl.gT=(st.fl.gT||0)+dt; if(st.fl.gT>.8){ st.fl.gT=0; if(elsewhere(st,P)) divert(st,P,ev,on); else if(on) touch(st,P,ev,on); else lost(st,ev); } return; } st.fl.gT=0; if(!a) return;
  const ang=Math.atan2(f.cr,d+r.len+300)/D2R, te=Math.abs(n180(P.tk-r.crs));
  if(!a.est){ if(Math.abs(ang)<1&&te<14&&d>1500&&d<46300){ a.est=st.t; st.act.hdg=st.act.alt=st.act.spd=null; st.act.loc=true; st.vec=null; delete st.mon.hdg; delete st.mon.alt; delete st.mon.spd; return; }
    const ac=Math.abs(f.cr); if(ac<a.bestC-150){ a.bestC=ac; a.bt=st.t; }
    const x=f.cr*a.sd<-700, stall=st.t-a.bt>45||ac>a.bestC+2500; if(id&&(x||stall||d<(st.cfg.altI-r.elev)/GS_TAN*.55)){ const sd=f.cr>=0?1:-1, gate=(st.cfg.altI-r.elev)/GS_TAN; a.miss++;
      if(a.miss<=2&&d-ac/Math.tan(25*D2R)>gate+2500&&ac<6000){ let h=rnd5(mag(st,r.crs-sd*25)); a.sd=sd; a.bestC=ac; a.bt=st.t; const w=turn(P,h); ctl(st,J(x?'你已穿过航向道，':'检查航向，',w||null,HDG(h),'，重新切入航向道，',RW(r.id)),{warn:true,rb:J(w||null,HDG(h),'，切入航向道'),cmd:{hdg:h},vals:{hdg:h},tag:'ils2'}); } // [惯]
      else { const lv=Math.max(st.cfg.altI,msaAhead(st,P,12000)); st.ap=null; st.perm.app=false; vio(st,ev,'missedLoc',4,'一般','错过航向道，重新引导进近'); st.vec=mkVec(st,P,{desc:true,noDirect:true}); st.vec.hi=true; ctl(st,J('取消进近，保持',ALT(lv,'qnh'),'，雷达引导重新进近'),{key:true,rb:J('取消进近，保持',ALT(lv,'qnh')),cmd:{alt:lv,ref:'qnh',perm:{app:false},ph:'VEC'},tag:'cancel'}); } } return; }
  /* 已建立 */
  if(st.ph==='APP'){ if(id&&!a.rep&&(st.t-a.est>15)&&!st.cfg.autoRequest){ a.rep=true; hand(st,'arr.twr',['速度自己掌握，','速度自己掌握，'],{bye:true}); } if(st.unit==='arr.twr'||st.tuneTo==='arr.twr'){ setPh(st,'FIN'); } }
  if(!(st.fl.gaDet>0)) st.fl.gaDet=0; st.fl.gaDet=P.vs>2.5&&P.agl>20&&d<(st.cfg.altI-r.elev)/GS_TAN-1500?st.fl.gaDet+dt:0;
  if(st.fl.gaDet>5||d<-r.len*.85){ st.fl.gaDet=0; st.ch.q=[]; st.pend=null; st.fl.gaPl=!!st.perm.land; st.fl.gaMe=false; gaState(st,P); plt(st,J(st.cfg.cs,'，复飞'),'ga'); return; }
  if(st.ch.q.some(q=>q.urg)||st.ch.cur&&st.ch.cur.urg||st.ch.cur&&st.ch.cur.act==='ga'||st.ch.q.some(q=>q.act==='ga')) return;
  const gp=r.elev+Math.max(0,d)*GS_TAN+15, low=d>1500&&altQ<Math.min(gp-Math.max(45,d*.014),st.cfg.altI-100), offc=d>900&&(Math.abs(ang)>2.6||Math.abs(f.cr)>1500);
  if(d<7000&&d>400&&Math.abs(f.cr)>Math.max(180,d*.075)){ st.fl.offT=(st.fl.offT||0)+dt; if(st.fl.offT>4){ st.fl.offT=0; vio(st,ev,'offFinal',8,'一般','五边严重偏离航向道'); goAround(st,P,true,'你偏离'+rwCap(r.id)+'航向道'); st.ch.q.forEach(q=>{ if(q.urg) q.m[1]=q.m[1].replace(rwCap(r.id),rwSay(r.id)); }); return; } } else st.fl.offT=0;
  /* 建立以后又飞走了（背着跑道飞，或离得太远）：取消进近，重新引导 */
  if(d>400&&(te>75||d>48000||Math.abs(f.cr)>6000)){ st.fl.awT=(st.fl.awT||0)+dt; if(st.fl.awT>10){ st.fl.awT=0; vio(st,ev,'offFinal',8,'一般','建立盲降后又飞离五边'); goAround(st,P,true,'你已偏离'+rwCap(r.id)+'五边'); st.ch.q.forEach(q=>{ if(q.urg) q.m[1]=q.m[1].replace(rwCap(r.id),rwSay(r.id)); }); return; } } else st.fl.awT=0;
  mon(st,ev,dt,'loc',offc,{hold:5,grace:30,warn:()=>ctl(st,J('检查航向道，你偏',ang>0?'右':'左','，',RW(r.id)),{warn:true,rb:['修正航向道','修正航向道']}),vio:['heading',4,'一般','偏离航向道']});
  mon(st,ev,dt,'low',low,{hold:3,grace:12,urg:true,warn:()=>ctl(st,['高度低，检查高度','高度低，检查高度'],{urg:true,key:true,rb:['检查高度','检查高度']}),vio:['terrain',10,'严重','低于下滑道过多']}); // [惯] 低高度告警
  mon(st,ev,dt,'gear',P.gear!=null&&P.gear<.5&&d<5500,{hold:3,grace:999,warn:()=>ctl(st,['检查起落架','检查起落架'],{warn:true,key:true,rb:['检查起落架','检查起落架']})}); // [惯]
  const wl=st.pend&&st.pend.tag==='land'&&st.pend.gate; if(st.unit==='arr.twr'&&st.called&&!st.perm.land&&id&&d<9500) landClr(st,false);
  if(!st.perm.land&&P.agl<(wl?65:130)&&d<2600&&d>-200&&!(st.ch.cur&&st.ch.cur.tag==='land')&&st.fl.gaT!==-2&&!(st.fl.gaW>st.t)){ st.fl.gaW=st.t+30; goAround(st,P,true,wl?'没有收到落地许可的复诵':'没有落地许可'); if(st.unit!=='arr.twr'){ st.unit='arr.twr'; st.called=true; st.tuneTo=null; } } }

/* ---------- 中途开局 ---------- */
function atcJump(st,where,plane){ if(plane) st.P=norm(st,plane); const P=st.P, z={hdg:null,alt:null,spd:null,loc:false}; if(!P) throw new Error('atcJump 需要飞机状态');
  st.ch.q=[]; st.ch.cur=null; st.pend=null; st.tuneTo=null; st.act=z; st.vec=st.ap=null; st.mon={}; const keep=st.fl.ga; st.fl={ga:0}; void keep; st.perm={push:false,taxi:false,cross:null,enter:false,tkof:false,app:false,land:false}; st.tuneT=st.t;
  if(where==='gate'){ st.unit=st.cfg.dep.units.del?'dep.del':'dep.gnd'; st.called=false; setPh(st,'GATE'); }
  else if(where==='hold'){ st.unit='dep.twr'; st.called=false; st.perm.taxi=true; st.tx={i:0,legs:[{hold:st.rwD.id}]}; setPh(st,'HOLD'); }
  else if(where==='air'){ st.unit='dep.app'; st.called=false; setPh(st,'DEP'); }
  else if(where==='descent'||where==='final'){ st.unit='arr.app'; st.called=false; st.fl.a2=true; const ref=refOf(st,altOf(st,P,'qnh')); st.act.alt={v:Math.max(Math.round(altOf(st,P,ref)/300)*300,msaAhead(st,P,9000)),ref,t0:st.t,best:1e4,bt:st.t,cap:false}; setPh(st,'VEC');
    if(where==='final'){ st.unit='arr.twr'; st.act.alt=null; st.act.loc=true; st.perm.app=true; st.ap={sd:1,t0:st.t,est:st.t,rep:true,miss:0,bestC:0,bt:st.t}; setPh(st,'FIN'); } }
  else throw new Error('atcJump: 未知位置 '+where); return st; }

/* ---------- 给界面 ---------- */
const PHT={GATE:'机位，等放行',PUSH:'等推出开车',START:'推出开车',TAXI:'滑行',HOLD:'跑道外等待',LINEUP:'进跑道等待',TKOF:'起飞',RTO:'中断起飞',DEP:'离场',VEC:'雷达引导',GA:'复飞',DIV:'备降停下',APP:'切入盲降',FIN:'五边进近',ROLL:'着陆滑跑',TXIN:'滑向机位',LOST:'已着陆停下',DONE:'航班结束'};
function atcTip(st){ const P=st.P,q=st.pend; if(!P) return '等待开始'; if(q) return '复诵管制指令';
  if(st.tuneTo) return '调到'+U(st,st.tuneTo).n; const o=atcOptions(st,P).find(q=>q.id!=='atis'), A=st.act; const bits=[]; if(A.hdg) bits.push('航向 '+h3(A.hdg.v)); if(A.alt) bits.push((altOf(st,P,A.alt.ref)<A.alt.v-60?'上升到 ':altOf(st,P,A.alt.ref)>A.alt.v+60?'下降到 ':'保持 ')+A.alt.v+' 米'); if(A.spd) bits.push('速度 '+A.spd.v+' 节');
  switch(st.ph){ case 'GATE': case 'PUSH': return o?o.label:'等管制员答复'; case 'START': return o?o.label:P.eng?'停稳后请求滑行':'推出，启动两台发动机'; case 'TAXI': return !st.perm.taxi?'原地等待，请求滑行':st.tx&&st.tx.legs[st.tx.i].cross&&st.perm.cross!==st.tx.legs[st.tx.i].cross?'滑到'+rwCap(st.tx.legs[st.tx.i].cross)+'外停住':'滑到'+rwCap(st.rwD.id)+'等待点停住';
    case 'HOLD': return o?o.label:'在等待点外停住，等进跑道许可'; case 'LINEUP': return st.fl.noTk?'收油门，刹停':'进跑道对正停住，等起飞许可'; case 'TKOF': return '可以起飞，加油门'; case 'RTO': return o?o.label:'停在跑道上，等指令';
    case 'DEP': case 'VEC': case 'GA': return o?o.label:bits.join('，')||'保持现在航向和高度'; case 'APP': return st.ap&&st.ap.est?'已建立，沿盲降下降':bits.join('，')+'，切入航向道'; case 'FIN': return o&&o.id!=='ga'?o.label:st.perm.land?'可以落地，沿盲降下降':'继续进近，等落地许可';
    case 'ROLL': return st.fl.vac?(o?o.label:'停住，等滑行指令'):'减速，从前方道口脱离'; case 'TXIN': { const x=st.txA&&st.txA.legs[st.txA.i]; return o?o.label:x&&st.perm.cross!==x?'滑到'+rwCap(x)+'外停住，等穿越许可':'滑到停机位，停稳设停机刹车'; } case 'LOST': return '等待协助，或重新开始'; case 'DIV': return P.gs>2?'减速，从最近的道口脱离，停住等待':'已停下，原地等待'; default: return '航班结束'; } }
function atcView(st){ const P=st.P||norm(st,{}),A=st.act,L=[],u=U(st), chk=(e,t)=>e<=t; const p=(k,label,val,ok)=>L.push({k,label,val,ok});
  if(A.hdg) p('hdg','航向',h3(A.hdg.v)+'°',chk(Math.abs(n180(P.hm-A.hdg.v)),10)); if(A.alt) p('alt','高度',(A.alt.ref==='std'?'标准气压 ':'修正海压 ')+A.alt.v+' 米 / '+altFt(A.alt.v)+' 英尺',chk(Math.abs(altOf(st,P,A.alt.ref)-A.alt.v),60)); if(A.spd) p('spd','速度',A.spd.v+' 节',chk(Math.abs(P.ias-A.spd.v),10));
  if(A.loc&&st.ap) p('ils','盲降',rwCap(st.rwA.id),true); if(['TAXI','HOLD'].includes(st.ph)&&!st.perm.enter){ const l=st.ph==='TAXI'&&st.tx?st.tx.legs[st.tx.i]:null, r=l&&l.cross||st.rwD.id; if(st.perm.cross!==r) p('hold','等待点',rwCap(r)+'外',true); }
  if(st.ph==='TXIN'){ const x=st.txA&&st.txA.legs[st.txA.i]; if(x&&st.perm.cross!==x) p('hold','等待点',rwCap(x)+'外',true); }
  const per=st.perm; if(st.ph==='LINEUP') p('perm','许可','只许进跑道等待，不许起飞',true); if(per.tkof) p('perm','许可','可以起飞',true); if(per.cross) p('perm','许可','可以穿越'+rwCap(per.cross),true); if(st.ph==='FIN'||st.ph==='APP') p('perm','许可',per.land?'可以落地':'还没有落地许可',per.land);
  return {ph:st.ph,phText:PHT[st.ph],unit:u.n,freq:u.f==null?null:u.f,freqText:u.f==null?'缺':FQ(u)[0].trim(),squawk:st.cfg.squawk,active:L,perm:Object.assign({},per),next:atcTip(st),options:atcOptions(st,P),pending:st.pend?{text:st.pend.rb[0],say:st.pend.rb[1],values:Object.assign({},st.pend.vals)}:null,score:st.score,violations:st.vio.length,maxRate:atcMaxRate(st)}; }
/* 建议的时间倍速上限：说话 / 待复诵 / 关键阶段 1 倍；空中平稳 16 倍；地面滑行 4 倍 */
function atcMaxRate(st){ if(st.ch.cur||st.pend||st.ch.q.length||['TKOF','LINEUP','HOLD','FIN','APP','ROLL','RTO','DEP','GA'].includes(st.ph)) return 1; if(st.ph==='VEC'){ const v=st.vec; if(!v||v.ils||v.due||!st.P) return 1; const p=v.wps[v.i]; return p&&dist(st.P,p)>14000?16:4; } return 4; }
const CAT={noPush:'许可',noTaxi:'许可',incursion:'许可',noTakeoff:'许可',noLanding:'许可',wrongRunway:'许可',wrongTaxi:'滑行',slowVacate:'滑行',heading:'航向',missedLoc:'航向',offFinal:'航向',altitude:'高度',terrain:'高度',speed:'速度',readback:'通话',noReadback:'通话',noContact:'通话',squawk:'通话',offRunway:'着陆',overrun:'着陆',excursion:'滑行',badTakeoff:'许可',offStand:'滑行'};
function atcScore(st){ const by={}; for(const v of st.vio){ const k=CAT[v.type]||'其他'; (by[k]=by[k]||{n:0,pts:0}).n++; by[k].pts+=v.pts; } return {score:st.score,count:st.vio.length,severe:st.vio.filter(v=>v.sev==='严重').length,by,list:st.vio.slice(),goArounds:st.fl.ga||0}; }

const API={atcRoute,VER,AIRPORTS,ROUTES,atcNew,atcStep,atcReply,atcOptions,atcView,atcTip,atcScore,atcMaxRate,atcJump,atcSave,atcLoad,atcBind,
  pressAltFromMsl:(m,qnh)=>m-(qnh-1013.25)*HPA_M,proj,read:{dig,sayAlt,sayFreq,rwSay,rwCap,h3,spell,altFt},geo:{fr,un,mkEnd,n180,n360,dist,brg}};
root.ATC=API; if(typeof module!=='undefined'&&module.exports) module.exports=API;
})(typeof window!=='undefined'?window:globalThis);
