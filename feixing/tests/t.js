// 浏览器内截图 / 集成测试助手
(()=>{ const zz=ms=>new Promise(r=>setTimeout(r,ms)); const T=window.TT={
 async ready(){ for(let i=0;i<300&&!G.ready&&!G.err;i++) await zz(200); return JSON.stringify({ready:G.ready,err:G.err,ms:G.bootMs}); },
 async save(n){ const d=document.getElementById('view').toDataURL('image/jpeg',.9); await fetch('/shot',{method:'POST',body:JSON.stringify({n,d})}); },
 async cap(n,f){ const t=performance.now(); let i=f(); if(!i||!i.calls) i=G.info(); await T.save(n); return n+' '+JSON.stringify(i)+' '+(performance.now()-t|0)+'ms'; },
 shot:(n,p,l,f)=>T.cap(n,()=>G.shot(p,l,f)),
 fly:(n,o,view='chase',steps=30,inp)=>T.cap(n,()=>{ G.put(o,view); if(inp) for(let i=0;i<steps;i++){ Object.assign(G.S.I,inp); G.S.I.tx=inp.x; G.S.I.ty=inp.y; if(inp.x>0) G.K.add('r'); if(inp.x<0) G.K.add('l'); if(inp.y>0) G.K.add('up'); G.step(1,1/30); } else G.step(steps,1/30); const r=G.renderOnce(1/60); G.K.clear(); return r; }) }; })();
TT.close=(n,az,el,d,o={},view)=>TT.cap(n,()=>{ G.put({p:[-900,420,5900],yaw:-.9,v:80,...o},'chase'); G.step(6,1/60); const p=G.S.P.p; return G.orbit(az,el,d); });
TT.tods=async(pre,o,view)=>{ const r=[]; for(const k of ['dawn','noon','dusk','night','over']){ G.setTOD(k); r.push(await TT.fly(pre+k,o,view,24)); } return r.join('\n'); };
