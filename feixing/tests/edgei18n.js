// 三语页面测试（无界面 Edge）：node edgei18n.js [index.html] [TSJLBCRZ]
// J 喷气机：新按钮、读数、提示、操作说明、事故报告跟着语言即时换（英文没有汉字，繁体没有简体字）
// T 走遍界面和两条航线，抓 DOM 可见文字和画布上画的字：en 不许有汉字，zht 不许有简体专用字
// S 语言按钮立即生效、刷新后记住、飞行中切换不丢进度   L 多种屏幕三种语言不重叠、不出屏、菜单不滚动
// B 加载画面（素材没读完、读素材中、显卡重置、缺 vendor、启动失败）三种语言   C 切换语言后画在画布上的字（仪表、面板、涂装）都重画
// Z 简体和改前版本逐字比较（要设环境变量 BASE=改前版本的目录）   SH=目录 时存截图
const http=require('http'),fs=require('fs'),path=require('path'),{spawn,spawnSync}=require('child_process');
const HTML=path.resolve(process.argv[2]||path.join(__dirname,'..','index.html')), ROOT=path.dirname(HTML), PARTS=(process.argv[3]||'STLBCRJ'+(process.env.BASE?'Z':'')).toUpperCase();
const BASE=process.env.BASE, SH=process.env.SH, PT=+process.env.PT||9770, prof=path.join(require('os').tmpdir(),'fx_i18n_'+process.pid);
const SIMP=new Set(require('./i18n_simp.js'));
const PILOT=eval(fs.readFileSync(path.join(__dirname,'edgeroute.js'),'utf8').match(/const PILOT=(`[^\n]*`);/)[1]);
/* 测加载画面用：HOLD 是数组时先扣住 vendor 不发；NOV 时当文件不存在 */
let HOLD=null, NOV=false;
const srv=http.createServer((q,r)=>{ let u=decodeURIComponent(q.url.split('?')[0]),root=ROOT,main=HTML; if(BASE&&u.startsWith('/base/')){ root=path.resolve(BASE); main=path.join(root,'index.html'); u=u.slice(5); }
  const f=u==='/'?main:path.join(root,u); if(!path.resolve(f).startsWith(root)||!fs.existsSync(f)){ r.statusCode=404; return r.end(); }
  if(u.includes('/vendor/')){ if(NOV){ r.statusCode=404; return r.end(); } if(HOLD){ HOLD.push(()=>fs.createReadStream(f).pipe(r)); return; } }
  r.setHeader('content-type',{'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8'}[path.extname(f)]||'application/octet-stream'); fs.createReadStream(f).pipe(r); }).listen(PT,'127.0.0.1');
const zz=ms=>new Promise(r=>setTimeout(r,ms));

/* 页内：收集画到画布上的字、DOM 里出现过的字 */
const HOOK=`(()=>{ const T=window.__T=new Set();
  for(const C of [window.CanvasRenderingContext2D,window.OffscreenCanvasRenderingContext2D]) if(C) for(const k of ['fillText','strokeText']){ const f=C.prototype[k]; C.prototype[k]=function(s,...a){ T.add('画布 '+s); return f.call(this,s,...a); }; }
  /* 每张画布最后一次动笔的时刻，和写过汉字的画布：换语言后还没再动过笔的，就是没重画的 */
  let seq=0; const han=window.__han=new Map(); window.__mark=()=>++seq;
  for(const k of ['fillText','strokeText','fillRect','clearRect','drawImage','fill','stroke']){ const C=window.CanvasRenderingContext2D, f=C.prototype[k]; C.prototype[k]=function(...a){ const c=this.canvas; c.__t=++seq; if(/Text$/.test(k)&&/[\\u4e00-\\u9fff]/.test(a[0])){ if(!han.has(c)) han.set(c,new Set()); han.get(c).add(String(a[0])); c.__z=seq; } return f.apply(this,a); }; }
  const load=window.__load=new Set(); new MutationObserver(()=>{ if(!window.G) return; const d=document.getElementById('loadT'); if(d) load.add(d.textContent); }).observe(document,{subtree:true,childList:true,characterData:true});
  const skip=e=>!e||!!e.closest('.langs,script,style');
  const vis=e=>e.getClientRects().length>0&&getComputedStyle(e).visibility!=='hidden';
  window.__scan=()=>{ const w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT); let n; while((n=w.nextNode())){ const e=n.parentElement, s=n.nodeValue.trim(); if(s&&!skip(e)&&vis(e)) T.add('界面 '+s); }
    for(const e of document.querySelectorAll('[aria-label],[title],[placeholder]')) if(!skip(e)&&vis(e)) for(const a of ['aria-label','title','placeholder']){ const s=e.getAttribute(a); if(s) T.add('属性 '+s); } T.add('标题 '+document.title); };
  window.__watch=()=>{ const add=n=>{ if(n.nodeType===3){ const s=n.nodeValue.trim(); if(s&&!skip(n.parentElement)) T.add('出现 '+s); } else if(n.nodeType===1&&!skip(n)) for(const c of n.childNodes) add(c); };
    new MutationObserver(L=>{ for(const m of L){ if(m.type==='characterData') add(m.target); else for(const n of m.addedNodes) add(n); } }).observe(document.body,{subtree:true,childList:true,characterData:true}); };
})()`;

/* 页内：版面检查。返回问题清单 */
const LAY=`(()=>{ const out=[], shown=e=>{ const s=getComputedStyle(e),b=e.getBoundingClientRect(); return s.display!=='none'&&s.visibility!=='hidden'&&b.width>0&&b.height>0; };
  const scr=[...document.querySelectorAll('.scr.on')].pop();
  const V=[...(scr?scr.querySelectorAll('button,h1,h2'):document.querySelectorAll('.tb,#tth,#rtBox,#rtSub.on,#tip.on,#toast.on,#map,#cmp,#gSpd,#gAlt,#sub2.on,.rb'))].filter(e=>shown(e)&&!e.closest('#rtLog')).map(e=>{ let b=e.getBoundingClientRect(); if(/^H[12]$/.test(e.tagName)){ const w=document.createTreeWalker(e,NodeFilter.SHOW_TEXT),R=[]; let t; while((t=w.nextNode())){ const r=document.createRange(); r.selectNodeContents(t); R.push(...r.getClientRects()); } const l=Math.min(...R.map(q=>q.left)),y=Math.min(...R.map(q=>q.top)),x=Math.max(...R.map(q=>q.right)),z=Math.max(...R.map(q=>q.bottom)); b={left:l,top:y,right:x,bottom:z,width:x-l,height:z-y}; } /* 标题按字实际占的地方算 */ return [e.id||e.textContent.trim().slice(0,12),b,e]; });
  /* 可滚动弹层里钉在底部的按钮，盖住滚上来的内容是正常的 */
  const stick=e=>{ for(let p=e;p&&p!==scr;p=p.parentElement) if(getComputedStyle(p).position==='sticky') return true; return false; };
  const sm=scr&&(scr.id==='menu'||scr.id==='pause'||scr.id==='over');
  if(scr&&scr.id==='menu'){ if(scr.scrollHeight>scr.clientHeight+1||scr.scrollWidth>scr.clientWidth+1) out.push('菜单要滚动 '+scr.scrollHeight+'>'+scr.clientHeight); }
  for(const [n,b,e] of V){ const inScroll=scr&&scr.id!=='menu'&&e.closest('.pane,.mbox')&&[...function*(){ let p=e.parentElement; while(p&&p!==scr){ yield p; p=p.parentElement; } yield scr; }()].some(p=>p.scrollHeight>p.clientHeight+1&&/auto|scroll/.test(getComputedStyle(p).overflowY));
    if(b.left<-1||b.right>innerWidth+1||(!inScroll&&(b.top<-1||b.bottom>innerHeight+1))) out.push(n+' 出屏 '+[b.left,b.top,b.right,b.bottom].map(Math.round));
    if(e.tagName==='BUTTON'&&e.scrollWidth>e.clientWidth+2) out.push(n+' 文字溢出 '+e.scrollWidth+'>'+e.clientWidth); }
  for(let i=0;i<V.length;i++) for(let j=i+1;j<V.length;j++){ const A=V[i][2],B=V[j][2]; if(A.contains(B)||B.contains(A)||stick(A)!==stick(B)) continue; const a=V[i][1],b=V[j][1],w=Math.min(a.right,b.right)-Math.max(a.left,b.left),h=Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top); if(w>2&&h>2) out.push(V[i][0]+' 压 '+V[j][0]+' '+Math.round(w)+'x'+Math.round(h)); }
  return out.join('；'); })()`;

(async()=>{
const p=spawn('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',['--headless=new','--remote-debugging-port='+(PT+100),'--user-data-dir='+prof,'--no-first-run','--enable-unsafe-swiftshader','--window-size=1000,640','about:blank'],{stdio:'ignore'});
let bad=0,n=0; const kill=()=>spawnSync('taskkill',['/PID',String(p.pid),'/T','/F'],{stdio:'ignore'}); const guard=setTimeout(()=>{ console.log('  失败 超时'); kill(); process.exit(1); },(+process.env.MAX||3600)*1000);
const ck=(name,ok,x='')=>{ n++; if(!ok){ bad++; process.exitCode=1; } console.log(ok?'  通过':'  失败',name,ok?'':x); };
try{
 let T; for(let i=0;i<300&&!T;i++){ await zz(300); try{ T=(await (await fetch(`http://127.0.0.1:${PT+100}/json`)).json()).find(t=>t.type==='page'); }catch(e){} }
 const ws=new WebSocket(T.webSocketDebuggerUrl); await new Promise(r=>ws.onopen=r); let id=0; const cb={},errs=[];
 ws.onmessage=m=>{ const d=JSON.parse(m.data); if(d.id) cb[d.id]?.(d); if(d.method==='Runtime.exceptionThrown') errs.push(String(d.params.exceptionDetails.exception?.description||d.params.exceptionDetails.text).slice(0,300)); };
 const send=(method,params={})=>new Promise(r=>{ cb[++id]=r; ws.send(JSON.stringify({id,method,params})); });
 const ev=async e=>{ const r=await send('Runtime.evaluate',{expression:e,awaitPromise:true,returnByValue:true}); if(r.result.exceptionDetails) throw new Error((r.result.exceptionDetails.exception?.description||r.result.exceptionDetails.text).slice(0,300)+'\n  在: '+e.slice(0,160)); return r.result.result.value; };
 const wait=async(e,s=90)=>{ for(let i=0;i<s*4;i++){ try{ if(await ev(e)) return true; }catch(x){} await zz(250); } return false; };
 await send('Runtime.enable'); await send('Page.enable'); await send('Page.addScriptToEvaluateOnNewDocument',{source:HOOK});
 const HT=`http://127.0.0.1:${PT}/`;
 const size=async(w,h,mob)=>{ await send('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:1,mobile:!!mob}); await zz(200); };
 const open=async(q,pre='')=>{ await send('Page.navigate',{url:HT+pre+'?'+q}); await zz(600); if(!await wait('!!(window.G&&(G.ready||G.err))',180)) throw new Error('页面没准备好 '+q); await ev('window.__watch(),window.__scan(),1'); };
 const clear=()=>ev("localStorage.clear(),1");
 /* 只看语言怎么选时不用等整个游戏加载完（软件渲染下要很久）：按钮亮了就说明语言已经定好 */
 const quick=async q=>{ await send('Page.navigate',{url:'about:blank'}); await zz(200); await send('Page.navigate',{url:HT+'?'+q}); if(!await wait("!!document.querySelector('#menu .lg.on')",180)) throw new Error('页面没准备好 '+q); };
 const key=async(code,k,vk)=>{ await send('Input.dispatchKeyEvent',{type:'keyDown',code,key:k,windowsVirtualKeyCode:vk}); await send('Input.dispatchKeyEvent',{type:'keyUp',code,key:k,windowsVirtualKeyCode:vk}); };
 const esc=()=>key('Escape','Escape',27);
 const shot=async nm=>{ if(!SH) return; fs.mkdirSync(SH,{recursive:true}); await ev('G.renderOnce(1/60),1'); await zz(150); const r=await send('Page.captureScreenshot',{format:'png'}); if(r.result&&r.result.data) fs.writeFileSync(path.join(SH,nm+'.png'),Buffer.from(r.result.data,'base64')); else console.log('  （截图没拍到：'+nm+'）'); };   /* 机器忙时截图偶尔失败，不算版面问题 */
 const texts=async()=>JSON.parse(await ev('JSON.stringify([...window.__T])'));
 const badText=(lang,L)=>{ const out=[]; for(const s of L){ const t=s.slice(s.indexOf(' ')+1); if(lang==='en'){ if(/[\u3000-\u303f\u4e00-\u9fff\uff00-\uffef]/.test(t)) out.push(s); } else { const c=[...t].filter((ch,i,a)=>SIMP.has(ch)||ch==='里'&&!/[公海英千]/.test(a[i-1]||'')); if(c.length) out.push(c.join('')+' ← '+s); } } return out; };
 const click=sel=>ev(`(()=>{ const e=document.querySelector(${JSON.stringify(sel)}); if(!e) return false; e.click(); window.__scan(); return true; })()`);
 const scan=()=>ev('window.__scan(),1');
 /* 子弹层和暂停页上的东西 */
 const panels=async()=>{ for(const b of ['#btnSet','#btnHelp','#btnSrc']){ await click(b); await scan(); await esc(); } await click('#btnSnd'); await click('#btnSnd'); };
 const pauseAll=async()=>{ await ev('G.pause(),window.__scan(),1'); for(const b of ['#pSet','#pHelp']){ await click(b); await esc(); await zz(50); } await ev("G.S&&G.S.phase==='pause'&&G.resume(),1"); };
 const run=(n,dt=1/30)=>ev(`(()=>{ for(let i=0;i<${n};i++){ G.step(1,${dt}); } G.renderOnce(1/60); window.__scan(); return 1; })()`);

 const menu=async()=>{ await panels(); const N=await ev("document.querySelectorAll('#menu .chip,#menu .mode').length");
   for(const y of ['prop','liner','jet']){ await ev(`(()=>{ const q=s=>document.querySelector(s); const c=q('#menu [data-type=${y}],#menu [data-ty=${y}],#menu [data-p=${y}]'); if(c) c.click(); G.OPT.type='${y}'; })()`); for(let i=0;i<N;i++){ await ev(`(()=>{ const e=document.querySelectorAll('#menu .chip,#menu .mode')[${i}]; if(e) e.click(); window.__scan(); })()`); } }
   await ev("G.toMenu(),window.__scan(),1"); };

 const islands=async()=>{
   await ev("G.OPT.type='prop'; G.go('free',{start:'air',tod:'noon'}),1"); await run(120); await key('KeyM','m',77); await key('KeyM','m',77); await pauseAll();
   await ev("G.S.P.p[1]=0,1"); await run(30); await run(200); await ev('G.endFlight(),window.__scan(),1'); await ev('G.toMenu(),1');
   /* 竞速：把飞机依次放到每个环前面穿过去 */
   await ev("G.OPT.type='prop'; G.go('race',{tod:'noon'}),1"); await run(30); await ev('G.ringBack(),1'); await pauseAll();
   await ev(`(()=>{ const s=G.S; for(let k=0;k<200&&s.phase==='play';k++){ const R=G.RINGS[s.ring],m=R.n; s.P=s.mk({p:[R.x-m[0]*4,R.y-m[1]*4,R.z-m[2]*4],yaw:Math.atan2(-m[0],-m[2]),v:80}); for(let i=0;i<4&&s.phase==='play';i++) G.step(1,.1); if(k===1) window.__scan(); } G.step(5,.1); window.__scan(); })()`); await ev('G.toMenu(),1');
   for(const [y,q] of [['prop',''],['liner',''],['jet','']]){ await ev(`G.OPT.type='${y}'; G.go('land',{tod:'dusk'}),1`); await run(30); await pauseAll();
     await ev(`(()=>{ const s=G.S; for(let k=0;k<200&&s.phase==='play';k++){ for(let i=0;i<30&&s.phase==='play';i++){ const P=s.P,I=s.I; I.mouse=true; P.aimYaw=G.RWY.yaw; P.aimPit=P.agl>12?-.052:-.012; I.thr=P.ground||P.agl<12?-1:0; I.brk=P.ground; G.step(1,1/30); } if(k%4===0) window.__scan(); } window.__scan(); })()`); await ev('G.toMenu(),1'); }
   for(const y of ['liner','jet']){ await ev(`G.LS.set('view_${y}','pit'); G.OPT.type='${y}'; G.go('free',{start:'runway',tod:'noon'}),1`); await run(60); await ev("G.sysKey&&1"); await run(10);
     for(const v of ['chase','pit']){ if(await ev('G.OPT.view')!==v) await ev('G.toggleView(),1'); await run(10); }
     await ev(`G.go('free',{start:'air',tod:'night'}),1`); await run(60);
     /* 依次制造：超速、失速、贴地没放轮 */
     await ev('G.S.P.v=300,1'); await run(20);
     await ev('(()=>{ const P=G.S.P; P.v=45; P.pit=.5; P.thr=0; })()'); await run(40);
     await ev('(()=>{ const P=G.S.P; G.S.P=G.S.mk({p:[G.RWY.x-2500,G.RWY.y+120,G.RWY.z],yaw:G.RWY.yaw,v:75}); })()'); await run(120);
     await pauseAll(); await ev('G.S.P.p[1]=0,1'); await run(60); await ev('G.endFlight(),window.__scan(),G.toMenu(),1'); } };

 const route=async(rr,start,end=true,max=260)=>{ await ev(PILOT); const r=await ev(`G.rtGo({ro:{route:'${rr}',start:'${start}',autoRb:false},view:'pit',simple:true,tips:true})`); if(r!=='ok') throw new Error('进航线失败 '+r);
   await ev("G.rtKey('log'),window.__scan(),PIL.k=0,PIL.roll=0,1"); await run(30); await pauseAll();
   let o; for(let c=0;c<max;c++){ o=JSON.parse(await ev(`(async()=>{ const s=G.S; for(let i=0;i<600&&s.phase==='play';i++){ PIL(.1); G.step(1,.1); if(i%100===99) await new Promise(r=>setTimeout(r,5)); } G.renderOnce(1/60); window.__scan(); return JSON.stringify([s.phase,s.atc.ph,Math.round(s.time),s.result&&s.result.total]); })()`)); if(c===3) await ev("G.rtKey('rate'),1"); if(o[0]!=='play') break; }
   await zz(200); await scan(); console.log('    ',rr,start,JSON.stringify(o)); if(end) ck(`${rr} ${start}：自动飞行员飞完全程`,o[0]==='over'&&o[1]==='DONE',JSON.stringify(o)); await ev('G.toMenu(),1'); };

 if(PARTS.includes('T')) for(const lang of ['en','zht']){ console.log('T '+lang); const all=new Set(); errs.length=0;
   const grab=async()=>{ for(const s of await texts()) all.add(s); };
   await size(1366,700); await open('noloop&small&q=low&size=240x135&lang='+lang); await clear(); await open('noloop&small&q=low&size=240x135&lang='+lang);
   await menu(); await grab(); await islands(); await grab();
   /* 离场只飞前几分钟（放行、推出、滑行、起飞）：页内小飞行员步子大时接不上爬升；全程的话语由 i18n.js 在 Node 里查 */
   await route(lang==='en'?'SZ':'ZH','gate',false,8); await grab(); await route(lang==='en'?'ZH':'SZ','descent'); await grab();
   await size(844,390,1); await send('Emulation.setTouchEmulationEnabled',{enabled:true}); await open('noloop&small&touch&q=low&size=240x135&lang='+lang);
   await panels(); await ev("G.OPT.type='liner'; G.go('free',{start:'air',tod:'noon'}),1"); await run(30); await pauseAll(); await ev('G.toMenu(),1');
   await route('SZ','descent',false); await grab();
   await send('Emulation.setTouchEmulationEnabled',{enabled:false});
   const bads=badText(lang,[...all]);
   ck(`${lang}：抓到的文字够多（${all.size} 条）`,all.size>600,String(all.size));
   ck(`${lang}：没有${lang==='en'?'汉字':'简体字'}`,!bads.length,bads.length+' 条\n      '+bads.slice(0,60).join('\n      '));
   const junk=[...all].filter(s=>/undefined|NaN|\[object /.test(s)); ck(`${lang}：没有 undefined / NaN`,!junk.length,junk.slice(0,20).join('\n      '));
   ck(`${lang}：没有脚本异常`,!errs.length,errs.slice(0,3).join(' | ')); }

 if(PARTS.includes('S')){ console.log('S 切换'); errs.length=0; await size(1366,700); const Q='small&q=low&size=240x135';
   await open('noloop&'+Q); await clear(); await open('noloop&'+Q);
   ck('noloop 默认简体',await ev("G.LANG==='zh'&&document.querySelector('#btnGo').textContent==='起飞'"));
   ck('主菜单三个按钮 简 繁 EN',await ev("[...document.querySelectorAll('#menu .lg')].map(b=>b.textContent).join()")==='简,繁,EN');
   await click('#menu .lg[data-lang=en]'); ck('点 EN 立即换',await ev("G.LANG==='en'&&document.querySelector('#btnGo').textContent==='Take off'&&document.title.startsWith('Above the Clouds')&&document.documentElement.lang==='en'"));
   await quick('noloop&'+Q); ck('刷新后记住 EN',await ev("LANG==='en'"));
   await quick('noloop&lang=zht&'+Q); ck('?lang=zht 优先于记住的选择',await ev("LANG==='zht'&&document.documentElement.lang==='zh-Hant'"));
   await open('noloop&'+Q); ck('?lang 不改记住的选择',await ev("G.LANG==='en'"));
   await click('#menu .lg[data-lang=zht]'); ck('点 繁 立即换',await ev("G.LANG==='zht'&&document.querySelector('#btnGo').textContent==='起飛'"));
   await click('#menu .lg[data-lang=zh]'); ck('点 简 换回来',await ev("G.LANG==='zh'&&document.querySelector('#btnGo').textContent==='起飞'&&document.title==='云上 · 真实飞行'"));
   /* 按浏览器语言自动选（不带 noloop） */
   for(const [nl,want] of [['zh-TW','zht'],['zh-HK','zht'],['zh-MO','zht'],['zh-Hant-TW','zht'],['zh-CN','zh'],['zh-SG','zh'],['en-US','en'],['ja-JP','en']]){ const r=await send('Page.addScriptToEvaluateOnNewDocument',{source:`Object.defineProperty(navigator,'languages',{get:()=>['${nl}']}); Object.defineProperty(navigator,'language',{get:()=>'${nl}'});`}); await clear(); await quick(Q); ck(`第一次打开 ${nl} → ${want}`,await ev('LANG')===want,await ev('LANG')); await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:r.result.identifier}); }
   /* 飞行中在暂停页换语言 */
   await clear(); await open('noloop&'+Q); await ev("G.OPT.type='liner'; G.go('free',{start:'air',tod:'noon'}),1"); await run(90); await ev('G.pause(),1');
   const s0=await ev('JSON.stringify([G.S.time,G.S.dist,G.S.P.p,G.S.phase])'); await click('#pause .lg[data-lang=en]');
   ck('暂停页换语言：飞行状态不变',await ev('JSON.stringify([G.S.time,G.S.dist,G.S.P.p,G.S.phase])')===s0);
   ck('暂停页换语言：暂停页和说明立即换',await ev("document.querySelector('#pause h2').textContent==='Paused'&&/Free flight/.test(document.getElementById('pzD').textContent)"),await ev("document.getElementById('pause').textContent.slice(0,200)"));
   await esc(); await run(30); ck('继续飞正常',await ev("G.S.phase==='play'&&G.S.time>"+JSON.parse(s0)[0])); await ev('G.toMenu(),1');
   /* 航线：飞到一半换语言，再存档、换语言读档 */
   await ev(PILOT); await ev("G.rtGo({ro:{route:'SZ',start:'gate',autoRb:false},view:'pit',simple:true})"); await ev("PIL.k=0,PIL.roll=0,1");
   await ev("(()=>{ for(let i=0;i<20*240;i++){ PIL(1/20); G.step(1,1/20); } })()"); await ev('G.pause(),1');
   const st="JSON.stringify([G.S.atc.ph,G.S.time,G.S.P.p,G.S.atc.vio.length,G.S.rt.pi,G.S.rt.eng])", a=await ev(st);
   for(const l of ['en','zht','zh','en']){ await click(`#pause .lg[data-lang=${l}]`); }
   ck('航线中来回换语言：进度不变',await ev(st)===a,a+' → '+await ev(st));
   ck('换语言后指令栏没有汉字',await ev("(()=>{ G.resume(); G.step(30,1/30); return !/[\\u4e00-\\u9fff]/.test(document.getElementById('rtBox').textContent); })()"),await ev("document.getElementById('rtBox').textContent"));
   await ev('G.pause(),G.toMenu(),1'); ck('主菜单有继续上次航程（英文）',await ev("/^Resume/.test(document.getElementById('btnCont').textContent)"),await ev("document.getElementById('btnCont').textContent"));
   const sv=await ev("localStorage.getItem('fx_rt_save')"); ck('有存档',!!sv);
   for(const l of ['zh','zht','en']){ await ev(`localStorage.setItem('fx_rt_save',${JSON.stringify(sv)}),1`); await open('noloop&lang='+l+'&'+Q); const c=await ev("(async()=>{ G.OPT.mode='route'; await G.rtStart(true); G.step(60,1/30); return JSON.stringify([G.S.atc.ph,G.S.rt.route,G.RT.err||'',document.getElementById('rtBox').textContent]); })()"); const v=JSON.parse(c); ck(`英文飞行中存的档用 ${l} 读回来`,v[0]===JSON.parse(a)[0]&&v[1]==='SZ'&&!v[2]&&(l!=='en'||!/[\u4e00-\u9fff]/.test(v[3])),c.slice(0,300)); await ev('G.toMenu(),1'); }
   ck('没有脚本异常',!errs.length,errs.slice(0,3).join(' | ')); }

 if(PARTS.includes('B')){ console.log('B 加载画面'); await size(1366,700); const Q='noloop&small&q=low&size=240x135';
   const loadText=()=>ev("(()=>{ const d=document.getElementById('load'); return [d.querySelector('h1').textContent,document.getElementById('loadT').textContent].join(' | '); })()");
   const good=(lang,s)=>!/undefined|NaN|\[object /.test(s)&&(lang==='zh'?/云上/.test(s):!badText(lang,['x '+s]).length);
   const nav=async q=>{ await send('Page.navigate',{url:'about:blank'}); await zz(300); await send('Page.navigate',{url:HT+'?'+q}); };
   for(const lang of ['zh','zht','en']){ const q=Q+'&lang='+lang; errs.length=0;
     HOLD=[]; await nav(q); await wait("!!document.getElementById('loadT')",60); for(let i=0;i<100&&!HOLD.length;i++) await zz(100); await zz(500); let v=await loadText(); ck(`${lang}：素材还没读完时的加载画面`,HOLD.length>0&&good(lang,v),v);
     const h=HOLD; HOLD=null; h.forEach(f=>f()); if(!await wait('!!(window.G&&(G.ready||G.err))',240)) throw new Error('页面没准备好'); const L=JSON.parse(await ev('JSON.stringify([...window.__load])')); ck(`${lang}：读素材过程中的每一句（${L.length} 句）`,L.length>=6&&(lang==='zh'||!badText(lang,L.map(s=>'x '+s)).length),L.join(' / '));
     if(lang==='zh') ck('zh：加载用语和改前一字不差',L.every(s=>['正在读取素材…','正在隆起山脉、刻出峡谷…','雨水正在冲刷山谷…','正在铺森林和小镇…','正在画出地貌…','正在攒云…','正在修路盖房…','正在组装飞机…','最后检查…'].includes(s)),L.join(' / '));
     await ev('G.R.forceContextLoss(),1'); await wait("/显卡|顯|raphics/.test(document.getElementById('loadT').textContent)",60); v=await loadText(); ck(`${lang}：显卡重置的提示`,good(lang,v)&&/显卡|顯|raphics/.test(v),v);
     NOV=true; await nav(q); await wait("/vendor/.test((document.getElementById('loadT')||{}).textContent)",60); v=await loadText(); NOV=false; ck(`${lang}：缺 vendor 文件的提示`,good(lang,v)&&/vendor/.test(v),v);
     const r=await send('Page.addScriptToEvaluateOnNewDocument',{source:"{ let a; Object.defineProperty(window,'FX_ASSETS',{configurable:true,get:()=>a,set:v=>{ a=new Proxy(v,{get:(t,k)=>{ if(k==='sky') throw new Error('boom'); return t[k]; }}); }}); }"}); await nav(q); await wait("/boom/.test((document.getElementById('loadT')||{}).textContent)",240); v=await loadText(); ck(`${lang}：启动失败的提示`,good(lang,v)&&/boom/.test(v),v); await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:r.result.identifier}); } }

 if(PARTS.includes('C')){ console.log('C 画布上的字换语言后重画'); errs.length=0; await size(1366,700); const Q='small&q=low&size=240x135';
   await open('noloop&'+Q); await clear(); await open('noloop&'+Q);
   const views=async()=>{ for(const y of ['liner','jet','prop']){ await ev(`G.OPT.type='${y}'; G.go('free',{start:'runway',tod:'noon'}),1`); await run(20); for(let k=0;k<2;k++){ await ev('G.toggleView(),1'); await run(20); if(y!=='prop'&&await ev("G.OPT.view==='pit'")){ await key('KeyC','c',67); await run(20); await key('KeyC','c',67); } } await ev('G.toMenu(),1'); } };
   await views(); const p0=await ev('G.info().programs'), m0=await ev('window.__mark()'); const n0=await ev('window.__han.size'); await ev("G.setUILang('en',false),1"); await views();
   const stale=JSON.parse(await ev(`JSON.stringify([...window.__han].filter(([c])=>c.__z<${m0}&&c.__t<${m0}).map(([c,s])=>c.width+'x'+c.height+(c.id?' #'+c.id:'')+' '+[...s].slice(0,4).join(' / ')))`));
   ck(`换成英文后，写过中文的画布（${n0} 张）都重画过`,n0>0&&!stale.length,stale.length+' 张没重画\n      '+stale.join('\n      '));
   const p1=await ev('G.info().programs'); ck('换语言不新编着色器',p1===p0,p0+' → '+p1);
   await ev("G.setUILang('zht',false),window.__scan(),1"); await click('#btnSrc'); const src=await ev("document.getElementById('srcB').textContent"); ck('繁体数据来源页写的是「主幹道」',src.includes('主幹道')&&!src.includes('主干道'),(src.match(/.{6}主.道.{6}/)||[''])[0]);
   ck('没有脚本异常',!errs.length,errs.slice(0,3).join(' | ')); }

 if(PARTS.includes('R')){ console.log('R 手机英文版压字、「怎么飞」面板、暂停页副标题、重新起飞按钮'); errs.length=0; const Q='noloop&small&touch&q=low&size=320x180&lang=en';
   await size(844,390,1); await send('Emulation.setTouchEmulationEnabled',{enabled:true}); await open(Q); await clear(); await open(Q);
   /* 菜单上起飞（提示开着）→ 回主菜单 → 换两次语言：面板不许冒出来，下一趟（提示关着）也没有 */
   const keysOn=()=>ev("document.getElementById('keys').classList.contains('on')");
   await click('#btnGo'); await run(5); ck('第一趟有「怎么飞」面板',await keysOn()); await ev('G.toMenu(),1'); await click('#menu .lg[data-lang=zh]'); await click('#menu .lg[data-lang=en]'); ck('回主菜单后换语言，面板不冒出来',!await keysOn()); await ev("G.LS.set('tips_'+G.OPT.type,'0'),G.LS.set('tips','0'),1"); await click('#btnGo'); await run(5); ck('下一趟不带着上一趟的面板',!await keysOn()); await ev('G.toMenu(),1');
   /* 页内：某些元素里的字和触屏按钮有没有压在一起 */
   const HIT=`((ids)=>{ const vis=e=>{ const s=getComputedStyle(e),b=e.getBoundingClientRect(); return s.display!=='none'&&s.visibility!=='hidden'&&b.width>0&&b.height>0; };
     const text=e=>{ const w=document.createTreeWalker(e,NodeFilter.SHOW_TEXT); let t,R=[]; while((t=w.nextNode())){ const r=document.createRange(); r.selectNodeContents(t); R.push(...r.getClientRects()); } return R; };
     const B=[...document.querySelectorAll('#touch .tb,#tth,#map')].filter(vis).map(e=>[e.id,e.getBoundingClientRect()]), cmp=document.getElementById('cmp'); const out=[];
     for(const id of ids){ const e=document.getElementById(id); if(!e||!vis(e)) continue; const R=text(e); for(const [n,b] of B.concat(id==='info'&&vis(cmp)?[['cmp',cmp.getBoundingClientRect()]]:[])) for(const a of R){ const w=Math.min(a.right,b.right)-Math.max(a.left,b.left),h=Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top); if(w>2&&h>2){ out.push(id+' 压 '+n+' '+Math.round(w)+'x'+Math.round(h)); break; } } if(R.some(a=>a.left<-1||a.right>innerWidth+1)) out.push(id+' 出屏'); } return out.join('；'); })`;
   const hit=ids=>ev(HIT+'('+JSON.stringify(ids)+')');
   for(const [w,h] of [[390,844],[360,640]]){ await size(w,h,1); await ev("window.dispatchEvent(new Event('resize')),1"); await ev("G.LS.set('view_liner','pit'),G.OPT.type='liner'; G.go('free',{start:'runway',tod:'noon'}),1"); await run(45); const on=await ev("getComputedStyle(document.getElementById('rot')).display!=='none'"), v=await hit(['rot','tip','info','pitL']); ck(`${w}×${h} 客机自由飞行：横屏提示在、不压按钮`,on&&!v,on+' '+v); await shot(`R_liner_${w}x${h}`); await ev('G.toMenu(),1'); }
   await size(568,320,1); await ev("window.dispatchEvent(new Event('resize')),1");
   for(const y of ['jet','prop','liner']){ await ev(`G.OPT.type='${y}'; G.go('land',{tod:'noon'}),1`); await run(45); let v=await hit(['tip','info']); const probs=[]; if(v) probs.push(v);
     await shot(`R_land_${y}_568x320`);
     for(const s of ['Right of course, correct left','Too low, pull up a little','Speed brake still out (tap Spd brk)','Fast: flaps 30 (tap Flaps dn)','Set takeoff flaps 5 (tap Flaps dn)']){ await ev(`(()=>{ const t=document.getElementById('tip'); t.textContent=${JSON.stringify(s)}; t.classList.add('on'); })()`); v=await hit(['tip']); if(v) probs.push(s+'：'+v); }
     ck(`568×320 ${y} 降落挑战：提示不压按钮、左上说明不进罗盘带`,!probs.length,probs.join('\n      ')); await ev('G.toMenu(),1'); }
   /* 停机位暂停：副标题不是「, At stand」；触屏黄色按钮放得下「重新起飞」的英文 */
   await size(844,390,1); await ev("window.dispatchEvent(new Event('resize')),1"); await ev(PILOT); await ev("G.rtGo({ro:{route:'SZ',start:'gate',autoRb:false},view:'pit',simple:true,tips:false})"); await run(10); await ev('G.pause(),1');
   const pz=await ev("document.getElementById('pzD').textContent"); ck('英文暂停页副标题：逗号后面不接大写开头的阶段名',/ · At stand/.test(pz)&&!/, At stand/.test(pz),pz); await ev('G.resume(),1');
   for(const [w,h] of [[844,390],[390,844],[568,320]]){ await size(w,h,1); await ev("window.dispatchEvent(new Event('resize')),1"); await run(5); const r=JSON.parse(await ev("JSON.stringify((()=>{ const b=document.getElementById('rtTk'); b.textContent=RT_SHORT['rto.again']; return [b.textContent,b.scrollWidth,b.clientWidth]; })())")); ck(`${w}×${h}：黄色按钮「${r[0]}」放得下`,r[0]==='New takeoff'&&r[2]>0&&r[1]<=r[2],JSON.stringify(r)); }
   await ev('G.toMenu(),1'); await send('Emulation.setTouchEmulationEnabled',{enabled:false}); ck('没有脚本异常',!errs.length,errs.slice(0,3).join(' | ')); }

 if(PARTS.includes('J')){ console.log('J 喷气机'); errs.length=0; await size(844,390,1); await send('Emulation.setTouchEmulationEnabled',{enabled:true}); const Q='noloop&small&touch&q=low&size=240x135';
   await open(Q+'&lang=zh'); await clear(); await open(Q+'&lang=zh');
   const tapId=id=>ev(`(()=>{ const e=document.getElementById('${id}'),o={pointerId:9,bubbles:true,pointerType:'touch'}; e.dispatchEvent(new PointerEvent('pointerdown',o)); e.dispatchEvent(new PointerEvent('pointerup',o)); window.__scan(); return document.getElementById('toast').textContent; })()`);
   const txtOf=sel=>ev(`[...document.querySelectorAll(${JSON.stringify(sel)})].map(e=>e.textContent).join('|')`);
   const want={en:{btn:'Level|Roll|Idle',crash:'Accident report',out:'Left the airspace'},zht:{btn:'改平|桶滾|收油',crash:'事故報告',out:'脫離空域'},zh:{btn:'改平|桶滚|收油',crash:'事故报告',out:'脱离空域'}};
   const clean=(lang,s)=>lang==='zh'||!badText(lang,['字 '+s]).length;
   await ev("G.OPT.type='jet'; G.go('free',{start:'air',tod:'noon'}),1"); await run(30);
   for(const lang of ['en','zht','zh','en']){ await ev(`G.pause(),G.setUILang('${lang}',false),window.__scan(),1`); const b=await txtOf('#tJet .tb'); ck(`${lang}：三个按钮`,b===want[lang].btn,b);
     await click('#pHelp'); const h=await txtOf('#helpB'); await scan(); await esc(); ck(`${lang}：操作说明是喷气机那套`,h.length>100&&clean(lang,h),h.slice(0,200)); await ev('G.resume(),1'); await run(5);
     const say=[await tapId('tLvl'),await tapId('tIdle')]; await run(60); say.push(await txtOf('#thrT,#spdK,#cfg,#pitL,#tip,#tthAB')); ck(`${lang}：按钮提示和读数`,say[0]&&say[1]&&say.every(x=>clean(lang,x)),say.join(' / ')); }
   /* 事故报告开着的时候换语言 */
   await ev('G.S.P.p[1]=-5,1'); await run(240); ck('触地后出了报告',await ev("G.S.phase==='over'"),await ev('G.S.phase'));
   for(const lang of ['en','zht','zh','en']){ await ev(`G.setUILang('${lang}',false),window.__scan(),1`); const h=await txtOf('#over h2'), all=await ev("document.getElementById('over').innerText"); ck(`${lang}：事故报告跟着换`,h===want[lang].crash&&clean(lang,all.replace(/[简繁]/g,'')),h+' '+all.slice(0,200)); await shot('report_'+lang); }
   ck('换语言不重复记事故次数',await ev("JSON.parse(localStorage.getItem('fx_jetstat')).n===1"),await ev("localStorage.getItem('fx_jetstat')"));
   await ev("G.toMenu(),G.OPT.type='jet',G.go('free',{start:'air',tod:'noon'}),1"); await run(10); await ev('G.S.P.p[0]=36000,1'); await run(30); await ev('G.S.P.p[0]=41000,1'); await run(60);
   for(const lang of ['en','zht']){ await ev(`G.setUILang('${lang}',false),window.__scan(),1`); const h=await txtOf('#over h2'), all=await ev("document.getElementById('over').innerText"); ck(`${lang}：脱离空域报告`,h===want[lang].out&&clean(lang,all),h+' '+all.slice(0,200)); }
   await ev('G.toMenu(),1'); await send('Emulation.setTouchEmulationEnabled',{enabled:false}); ck('没有脚本异常',!errs.length,errs.slice(0,3).join(' | ')); }

 if(PARTS.includes('L')){ console.log('L 版面'); errs.length=0;
   let mode=null;
   /* SIZES=1920x950,360x640 LANGS=en 只查一部分 */
   for(const [w,h,mob] of [[320,568,1],[360,640,1],[390,844,1],[667,375,1],[844,390,1],[1024,768,1],[1280,600,0],[1366,620,0],[1536,825,0],[1920,950,0]].filter(q=>!process.env.SIZES||process.env.SIZES.split(',').includes(q[0]+'x'+q[1]))){ await size(w,h,mob);
     const Q='noloop&small&q=low&size=320x180'+(mob?'&touch':'');
     if(mode!==mob){ mode=mob; await send('Emulation.setTouchEmulationEnabled',{enabled:!!mob}); await open(Q+'&lang=zh'); await clear(); await open(Q+'&lang=zh'); }
     await ev("window.dispatchEvent(new Event('resize')),1"); await zz(400);
     for(const lang of (process.env.LANGS||'zh,zht,en').split(',')){ const probs=[]; const lay=async nm=>{ await zz(100); let v=await ev(LAY); if(w<340) v=v.split('；').filter(x=>/^(简|繁|EN) 压 /.test(x)).join('；'); /* 320 宽改前的简体版面就要滚动，这一档只查语言按钮压不压别的 */ if(v) probs.push(nm+'：'+v); if(SH&&(w===320||w===360||w===844||w===1366||w===1536||w===390)) await shot(`${nm}_${lang}_${w}x${h}`); };
       await ev(`G.toMenu(),G.setUILang('${lang}',false),1`); await zz(300);   /* 系统开了减少动态效果时样式有 .01 秒过渡，要等画过一帧才量得准 */
       for(const [y,m] of [['prop','free'],['liner','free'],['prop','land']]){ await ev(`(()=>{ G.OPT.type='${y}'; const b=document.querySelector('.mode[data-m=${m}]'); b&&b.click(); })()`); await lay('菜单'+y+m); }
       for(const k of ['SZ','ZH']){ await ev(`(()=>{ G.OPT.type='liner'; const b=document.querySelector('.mode[data-rr=${k}]'); b&&b.click(); })()`); await lay('菜单航线'+k); }
       await ev("(()=>{ const c=document.getElementById('btnCont'); document.querySelector('.mode[data-rr=SZ]').click(); c.style.display=''; })()"); await ev(`G.setUILang('${lang}',false),(()=>{ const c=document.getElementById('btnCont'); c.style.display=''; if(!c.textContent.includes('(')&&!c.textContent.includes('（')) c.textContent={zh:'继续上次航程（深圳）',zht:'繼續上次航程（深圳）',en:'Resume (Shenzhen)'}['${lang}']; document.getElementById('bestTSZ').textContent={zh:'最好 97 分',zht:'最好 97 分',en:'Best 97'}['${lang}']; })()`); await lay('菜单航线');
       for(const [b,nm] of [['#btnSet','设置'],['#btnHelp','帮助']]){ await click(b); await lay(nm); await esc(); }
       await ev("G.OPT.type='liner'; G.go('free',{start:'air',tod:'noon'}),1"); await run(60); await lay('客机飞行'); await ev('G.pause(),1'); await lay('暂停'); await ev('G.resume(),1'); await run(200); await ev('G.endFlight(),1'); await lay('结算'); await ev('G.toMenu(),1');
       await ev(`G.rtGo({ro:{route:'SZ',start:'gate',autoRb:false},view:'pit',simple:false,tips:false})`); await ev("G.step(10,1/30);G.rtKey('ok');G.step(330,1/30);1"); await run(2); await lay('航线放行'); await ev('G.pause(),1'); await lay('航线暂停'); await ev('G.toMenu(),1');
       ck(`${w}×${h} ${lang}：不重叠、不出屏`,!probs.length,probs.join('\n      ')); } }
   await send('Emulation.setTouchEmulationEnabled',{enabled:false}); ck('没有脚本异常',!errs.length,errs.slice(0,3).join(' | ')); }

 if(PARTS.includes('Z')&&BASE){ console.log('Z 简体逐字对比'); await size(1366,700);
   /* 通播字母、别的飞机呼号是随机抽的：两边用同一串随机数 */
   await send('Page.addScriptToEvaluateOnNewDocument',{source:'{ let s=12345; Math.random=()=>{ s=(s*1103515245+12345)&0x7fffffff; return s/0x80000000; }; }'});
   const collect=async pre=>{ const all=new Set(); errs.length=0; const Q='noloop&small&q=low&size=240x135';
     await open(Q,pre); await clear(); await open(Q,pre); await menu(); await islands(); await route('SZ','gate',false,6); await route('ZH','descent',false); for(const s of await texts()) all.add(s);
     await send('Emulation.setTouchEmulationEnabled',{enabled:true}); await size(844,390,1); await open(Q+'&touch',pre); await panels(); await ev("G.OPT.type='liner'; G.go('free',{start:'air',tod:'noon'}),1"); await run(30); await pauseAll(); await ev('G.toMenu(),1'); await send('Emulation.setTouchEmulationEnabled',{enabled:false}); await size(1366,700);
     for(const s of await texts()) all.add(s); return all; };
   const collectAll=async pre=>{ const all=new Set(); const t=await collect(pre); for(const s of t) all.add(s); return all; };
   const A=await collectAll('base/'), B=await collectAll('');
   /* 数字会随帧推进略有出入：比较时把数字抹掉 */
   const norm=S=>new Set([...S].map(s=>s.replace(/^(界面|出现) /,'字 ').replace(/\d+(\.\d+)?/g,'#'))); const a=norm(A),b=norm(B);
   const han=s=>/[\u4e00-\u9fff]/.test(s); const lost=[...a].filter(s=>han(s)&&!b.has(s)), extra=[...b].filter(s=>han(s)&&!a.has(s));
   ck(`简体：改前有的字现在都有（改前 ${a.size} 条）`,!lost.length,lost.length+' 条\n      '+lost.slice(0,40).join('\n      '));
   ck('简体：没有多出改前没有的字',!extra.length,extra.length+' 条\n      '+extra.slice(0,40).join('\n      ')); }
}catch(e){ console.log('出错',e.message||e); bad++; process.exitCode=1; }
finally{ clearTimeout(guard); console.log(`i18n 页面：${n-bad}/${n} 项通过`); kill(); srv.close(); await zz(400); for(let i=0;i<20;i++){ try{ fs.rmSync(prof,{recursive:true,force:true}); break; }catch(e){ await zz(250); } } process.exit(); }
})();
