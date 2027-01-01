// T10 第 2 轮 Review 的回归检查（编号与 Review 清单一致）。
// 用法:  node tests/t10_review2.js [编号…]
//   环境变量 DZ_SRC 指向别的 index.html（改前备份，用来确认检查会变红）；DZ_SHOTDIR 指定时存截图。
const path = require('path');
const { launch, newPage, sleep } = require('./cdp');
const { ok, eq, done, HTML } = require('./load');

let browser;
const only = process.argv.slice(2).map(Number).filter(Boolean);
const SHOTDIR = process.env.DZ_SHOTDIR;
const shot = async (p, name) => { if (SHOTDIR) await p.shot(path.join(SHOTDIR, name + '.png')); };

async function open(w, h, mobile, query, ls = {}, before) {
  const p = await newPage(browser);
  await p.viewport(w, h, mobile);
  if (before) await before(p);
  await p.goto(HTML, query);
  const data = { tx_fx: '1', tx_lang: 'zh-CN', ...ls };
  await p.eval(`localStorage.clear(); const o = ${JSON.stringify(data)}; for (const k in o) if (o[k] !== null) localStorage.setItem(k, o[k]); 1`);
  await p.goto(HTML, query);
  p.errors.length = 0;
  return p;
}
const myTurn = p => p.waitFor('!!(G.S && G.S.turnResolve)', 60000, 30);
const squeezeUp = p => p.waitFor('!document.querySelector("#squeeze").classList.contains("off")', 90000, 30);
const handOver = p => p.waitFor('!!(G.S && G.S.nextResolve)', 90000, 40);
/* 开局、发指定的牌、改筹码放在同一段脚本里（第一手 250ms 后就发牌） */
const start = (p, opts, { holes, board, button, stacks, force = 'call', ai } = {}) => p.eval(`(() => { const c = s => G.DZ.parseCards(s);
  ${ai ? 'G.DZ.aiDecide = ' + ai + ';' : ''}
  G.newGame(${JSON.stringify(opts)}); ${force && !ai ? "G.forceAI('" + force + "');" : ''}
  ${stacks ? JSON.stringify(stacks) + '.forEach((v, i) => { G.S.T.seats[i].stack = v; });' : ''}
  const rig = {}; ${button != null ? 'rig.button = ' + button + ';' : ''} ${holes ? 'rig.holes = ' + JSON.stringify(holes) + '.map(c);' : ''} ${board ? "rig.board = c('" + board + "');" : ''} G.rig(rig); })()`);
const PASSIVE = 'v => v.legal.canCheck ? { type: "check" } : { type: "call" }';
const SHOVE = 'v => v.legal.canRaise ? { type: "raise", to: v.legal.maxTo } : v.legal.canCheck ? { type: "check" } : { type: "call" }';

const GEO = `
  const vis = e => !!e && e.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  const R = e => e.getBoundingClientRect();
  const hit = (a, b, m = 3) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > m && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > m;
  const all = s => [...document.querySelectorAll(s)].filter(vis);
  const tag = e => e.dataset.key || e.id || (e.closest('.seat') ? 'seat' + e.closest('.seat').dataset.i + '.' : '') + String(e.className);
  const over = (A, B) => { const out = []; for (const a of all(A)) for (const b of all(B)) if (a !== b && hit(R(a), R(b))) out.push(tag(a) + '×' + tag(b)); return out; };
  const alpha = e => { let a = 1; for (; e; e = e.parentElement) a *= +getComputedStyle(e).opacity; return a; };
`;
const inPage = (p, body) => p.eval(`(() => { ${GEO} ${body} })()`);
/* 页面内精确间隔的两下点击 / 按键（跨进程调用的间隔在慢机器上不可控） */
const twice = (p, js, gap) => p.eval(`(() => { const go = () => { ${js} }; go(); const t = performance.now(); while (performance.now() - t < ${gap}); go(); return 1; })()`);
const toFlop = async p => {
  for (let i = 0; i < 4; i++) { await myTurn(p); if (await p.eval('G.S.D.board.length >= 3')) break; await p.eval(`G.act(G.S.legal.canCheck ? 'check' : 'call')`); }
  await sleep(900);
};

const checks = {};

/* 1 单挑翻前全下：不管谁筹码多，从下注到搓河牌的时间相近 */
checks[1] = async () => {
  const run = async stacks => {
    const p = await open(1366, 768, false, '?manual&seed=5');
    await p.eval('Math.random = () => .5; 1'); // 思考时间固定
    await start(p, { opp: 1, mode: 'cash' }, { button: 0, holes: ['As Ad', 'Ks Kd'], board: '2c 3h 7s 8d 4c', stacks });
    await myTurn(p); await sleep(700);
    await p.eval(`(() => { const sq = document.querySelector('#squeeze'); window.__took = 0; const t0 = performance.now();
      new MutationObserver((m, o) => { if (!sq.classList.contains('off')) { window.__took = performance.now() - t0; o.disconnect(); } }).observe(sq, { attributes: true });
      G.act('raise', G.S.legal.maxTo); })()`);
    await p.waitFor('window.__took > 0', 90000, 100);
    const took = await p.eval('window.__took');
    await p.close();
    return took;
  };
  const a = await run([1000, 2000]), b = await run([2000, 1000]);
  console.log('  全下到搓牌: 我筹码少 ' + (a / 1000).toFixed(1) + 's, 我筹码多 ' + (b / 1000).toFixed(1) + 's');
  ok(Math.abs(a - b) / Math.max(a, b) < .15, '#1 两种情况到搓牌的时间差 ' + Math.round(Math.abs(a - b) / Math.max(a, b) * 100) + '% 应 <15%');
};

/* 2 弃牌后的快节奏里，每个气泡至少停 500ms */
checks[2] = async () => {
  const p = await open(1366, 768, false, '?manual&seed=11');
  await start(p, { opp: 3, mode: 'cash' });
  await p.eval(`(() => { const log = window.__bub = [], cur = new Map();
    const scan = () => document.querySelectorAll('#seats .bubble').forEach((b, i) => { const t = b.textContent, c = cur.get(b), now = performance.now();
      if (c && c.t !== t) { log.push([i, c.t, Math.round(now - c.at)]); cur.delete(b); } if (t && !cur.has(b)) cur.set(b, { t, at: now }); });
    new MutationObserver(scan).observe(document.querySelector('#seats'), { childList: true, subtree: true, characterData: true }); })()`);
  await myTurn(p); await p.eval(`G.act('fold')`);
  await handOver(p); await sleep(600);
  const log = await p.eval('window.__bub');
  const short = log.filter(x => x[2] < 480);
  console.log('  气泡被清/换 ' + log.length + ' 次, 最短 ' + Math.min(...log.map(x => x[2])) + 'ms');
  ok(log.length >= 6, '#2 采到的气泡够多: ' + log.length);
  eq([short.length, short.slice(0, 4)], [0, []], '#2 没有停留不足 500ms 的气泡');
  eq(p.errors.slice(0, 3), [], '#2 控制台零报错');
  await p.close();
};

/* 3 系统开了“减少动态效果”也默认开特效；手动关过的仍然尊重 */
checks[3] = async () => {
  const reduce = p => p.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  const p = await open(1366, 768, false, '?manual&seed=11', { tx_fx: null }, reduce);
  const state = `[document.body.classList.contains('lite'), document.querySelector('#menuFx').getAttribute('aria-pressed'), !!document.querySelector('#fxHint')]`;
  eq(await p.eval(state), [false, 'true', false], '#3 首次打开: 特效开着，没有提示条');
  await p.click('#menuFx');
  await p.goto(HTML, '?manual&seed=11');
  eq(await p.eval(state), [true, 'false', false], '#3 手动关过之后仍然是关');
  await p.close();
};

/* 4 预选“过牌 / 弃牌”只在当前这一街有效 */
checks[4] = async () => {
  const slow = p => p.eval('Math.random = () => .999; 1');
  const acts = `G.S.T.actions.filter(a => a.seat === 0).map(a => a.street + ':' + a.type)`;
  let p = await open(1366, 768, false, '?manual&seed=25');
  await slow(p);
  await start(p, { opp: 3, mode: 'cash' }, { button: 1, ai: 'v => v.street === "flop" && v.currentBet === 0 && v.legal.canRaise ? { type: "raise", to: 100 } : v.legal.canCheck ? { type: "check" } : { type: "call" }' });
  await myTurn(p); await sleep(700);
  await p.eval(`G.act('call')`);
  await p.click('#preBtn');
  eq(await p.eval('[!!G.S.pre, G.S.D.board.length]'), [true, 0], '#4 翻牌前勾上了预选');
  await p.waitFor('G.S.D.seats[0].folded || (G.S.D.board.length === 3 && !!G.S.turnResolve)', 40000, 50);
  await sleep(700);
  eq(await p.eval('[G.S.D.seats[0].folded, !!G.S.turnResolve]'), [false, true], '#4 翻牌圈对手下注: 没有被上一街的预选自动弃掉');
  await p.eval(`G.act('call')`);
  await p.waitFor('!document.querySelector("#preBtn").classList.contains("hide")', 20000, 30);
  eq(await p.eval(`document.querySelector('#preBtn').getAttribute('aria-pressed')`), 'false', '#4 换街后按钮显示为未勾选');
  await p.close();
  // 同一街内：有人加注仍按原语义弃牌；没人加注则过牌
  for (const [ai, want, name] of [['v => v.legal.canRaise && v.currentBet === 20 ? { type: "raise", to: 100 } : { type: "call" }', 'preflop:fold', '同一街有人加注 → 自动弃牌'],
    [PASSIVE, 'preflop:check', '同一街没人加注 → 自动过牌']]) {
    p = await open(1366, 768, false, '?manual&seed=25');
    await slow(p);
    await start(p, { opp: 1, mode: 'cash' }, { button: 1, ai });
    await p.click('#preBtn');
    await p.waitFor(acts + '.some(s => s.startsWith("preflop:") && !/bb|sb/.test(s))', 30000, 30);
    eq((await p.eval(acts)).filter(s => !/bb|sb/.test(s))[0], want, '#4 ' + name);
    await p.close();
  }
};

/* 5 中文牌型名横幅不断行 */
checks[5] = async () => {
  for (const [w, h] of [[812, 375], [740, 360], [667, 375]]) for (const lang of ['zh-CN', 'zh-TW', 'en']) {
    const p = await open(w, h, true, '?manual&seed=11', { tx_lang: lang });
    await p.eval(`G.newGame({ opp: 5 }); G.forceAI('call'); 1`);
    await myTurn(p); await sleep(700);
    const bad = [];
    for (const key of ['royal', 'sf', 'quads', 'full', 'flush', 'straight', 'trips', 'twopair']) {
      await p.eval(`showBanner({ title: msg('hand.${key}'), sub: msg('win.you'), tier: 3 }, 2900)`);
      await sleep(80);
      const r = await p.eval(`(() => { const bt = document.querySelector('#banner .bt'), words = bt.textContent.split(' '), n = bt.firstChild;
        const lines = (a, b) => { const g = document.createRange(); g.setStart(n, a); g.setEnd(n, b); return new Set([...g.getClientRects()].filter(x => x.width).map(x => Math.round(x.top / 4))).size; };
        let at = 0, broken = 0; for (const w of ${lang === 'en'} ? words : [bt.textContent]) { if (lines(at, at + w.length) > 1) broken++; at += w.length + 1; }
        return [bt.textContent, broken, bt.scrollWidth <= bt.clientWidth + 1]; })()`);
      if (r[1] || !r[2]) bad.push(r.join(' '));
      if (key === 'royal') { await sleep(500); await shot(p, '05-royal-' + w + 'x' + h + '-' + lang); }
    }
    eq(bad.slice(0, 3), [], '#5 ' + w + '×' + h + ' ' + lang + ' 牌型名不从词中断开、不溢出');
    await p.close();
  }
};

/* 6 庆祝 / 揭晓粒子画在冠军页和搓牌层之上，且不挡点击 */
checks[6] = async () => {
  const z = `['#fx', '#result', '#squeeze'].map(s => +getComputedStyle(document.querySelector(s)).zIndex)`;
  const p = await open(1366, 768, false, '?seed=11&manual');
  const [fx, res, sq] = await p.eval(z);
  ok(fx > res && fx > sq, '#6 粒子层在结算页 (' + res + ') 和搓牌层 (' + sq + ') 之上: ' + fx);
  eq(await p.eval(`getComputedStyle(document.querySelector('#fx')).pointerEvents`), 'none', '#6 粒子层不挡点击');
  await start(p, { opp: 1, mode: 'tourney' }, { button: 0, holes: ['As Ah', '7c 2d'], board: 'Kd 9h 5s 4c 8h' });
  await myTurn(p); await sleep(700);
  await p.eval(`G.act('allin')`);
  await squeezeUp(p); await sleep(600);
  await p.click('#sqOpen'); await sleep(420);
  await shot(p, '06-squeeze-burst');
  await p.waitFor('!document.querySelector("#result").classList.contains("off")', 60000, 30);
  await sleep(900);
  await shot(p, '06-champion');
  await p.click('#resAlt'); // 粒子还在飞时按钮照样能点
  await p.waitFor('!G.S', 10000);
  eq(p.errors.slice(0, 3), [], '#6 控制台零报错');
  await p.close();
};

/* 7 鼠标点过顶栏按钮 / 胜率条后，空格仍是过牌 / 跟注；键盘焦点行为不变 */
checks[7] = async () => {
  const p = await open(1366, 768, false, '?fast=0.5&manual&seed=11');
  await start(p, { opp: 2, mode: 'cash' });
  const space = async name => {
    const n = await p.eval('G.S.T.actions.filter(a => a.seat === 0).length');
    await p.key(' ', 'Space'); await sleep(350);
    return eq(await p.eval('G.S.T.actions.filter(a => a.seat === 0).length'), n + 1, '#7 ' + name + ' 后按空格 = 过牌 / 跟注');
  };
  const ensure = () => p.eval(`G.S.turnResolve ? G.act(G.S.legal.canCheck ? 'check' : 'call') : 0`);
  await myTurn(p); await sleep(700);
  const sound = `document.querySelector('#btnSound').getAttribute('aria-pressed')`;
  await p.click('#btnSound');
  const after = await p.eval(sound);
  if (!await space('点过音效按钮')) await ensure();
  eq(await p.eval(sound), after, '#7 空格没有再切换一次音效');
  await myTurn(p); await sleep(700);
  await p.click('#eqBox');
  if (!await space('点过胜率条')) await ensure();
  await myTurn(p); await sleep(700);
  await p.click('#btnRulesTop'); await sleep(300); await p.click('#rulesOv [data-close]'); await sleep(300);
  if (!await space('鼠标开关规则页')) await ensure();
  // 键盘用户：焦点在按钮上时空格 / 回车仍然操作按钮，关弹层后焦点回到原处
  await myTurn(p); await sleep(700);
  await p.eval(`document.querySelector('#btnRulesTop').focus(); 1`);
  await p.key('Enter'); await sleep(400);
  eq(await p.eval(`!document.querySelector('#rulesOv').classList.contains('off')`), true, '#7 键盘回车打开规则页');
  await p.key('Escape'); await sleep(400);
  eq(await p.eval('document.activeElement.id'), 'btnRulesTop', '#7 键盘关掉后焦点回到原按钮');
  const n = await p.eval('G.S.T.actions.filter(a => a.seat === 0).length');
  await p.eval(`document.querySelector('#btnSound').focus(); 1`);
  const before = await p.eval(sound);
  await p.key(' ', 'Space'); await sleep(300);
  eq(await p.eval(`[${sound} !== '${before}', G.S.T.actions.filter(a => a.seat === 0).length]`), [true, n], '#7 键盘焦点在音效按钮上按空格只切音效');
  await p.close();
};

/* 8 弃牌后自己的两张牌一直暗着到下一手 */
checks[8] = async () => {
  const p = await open(1366, 768, false, '?fast=0.5&manual&seed=11');
  await start(p, { opp: 3, mode: 'cash' });
  await myTurn(p); await sleep(700);
  await p.eval(`G.act('fold')`);
  await p.eval(`(() => { window.__lit = 0; const scan = () => document.querySelectorAll('#cards .pc[data-key^="h0"]').forEach(c => { if (!c.classList.contains('dim')) window.__lit++; });
    new MutationObserver(scan).observe(document.querySelector('#cards'), { subtree: true, attributes: true, attributeFilter: ['class'] }); })()`);
  await handOver(p); await sleep(500);
  eq(await p.eval(`[window.__lit, [...document.querySelectorAll('#cards .pc[data-key^="h0"]')].map(c => c.classList.contains('dim'))]`), [0, [true, true]], '#8 弃掉的底牌始终是暗的');
  await shot(p, '08-folded');
  await p.close();
};

/* 9 加注面板打开时，名牌筹码、底池、公共牌、底牌、胜率框都不被盖住或压暗 */
checks[9] = async () => {
  for (const [w, h, m] of [[375, 812, true], [375, 667, true], [812, 375, true], [667, 375, true], [740, 360, true], [640, 800, false], [1366, 768, false], [1920, 1080, false]]) {
    const p = await open(w, h, m, '?fast=0.5&manual&seed=11', { tx_lang: 'en' });
    await p.eval(`G.newGame({ opp: 5 }); G.forceAI('call'); 1`);
    await toFlop(p);
    await p.click('#btnRaise'); await sleep(1100);
    const KEYS = `'.seat:not(.hero) .plate, .seat.hero .plate, #potPill, #cards .pc[data-key^="b"], #cards .pc[data-key^="h0"], #eqBox'`;
    const r = await inPage(p, `const panel = R(document.querySelector('#raisePanel'));
      return { covered: over('#raisePanel', ${KEYS}), dim: all(${KEYS}).filter(e => alpha(e) < .99).map(tag),
        out: [...all(${KEYS}), ...all('#raisePanel button, #rpSlider')].filter(e => { const x = R(e); return x.left < -1 || x.right > innerWidth + 1 || x.top < -1 || x.bottom > innerHeight + 1; }).map(tag),
        small: all('#raisePanel button, #rpSlider').filter(e => R(e).width < 43.5 || R(e).height < 43.5).map(tag),
        clash: over('#raisePanel button, #rpSlider, #rpAmount', '#raisePanel button, #rpSlider, #rpAmount'),
        cut: all('#raisePanel button, #rpAmount').filter(e => e.scrollWidth > e.clientWidth + 1).map(tag),
        amount: vis(document.querySelector('#rpAmount')) || /\\d/.test(document.querySelector('#rpOk').textContent) }`);
    await shot(p, '09-raise-' + w + 'x' + h);
    eq({ covered: r.covered.slice(0, 4), dim: r.dim.slice(0, 4), out: r.out.slice(0, 4), small: r.small, clash: r.clash.slice(0, 3), cut: r.cut, amount: r.amount },
      { covered: [], dim: [], out: [], small: [], clash: [], cut: [], amount: true }, '#9 ' + w + '×' + h + ' 加注面板');
    await p.click('#rpClose'); await sleep(700);
    eq(await p.eval(`document.querySelector('#raisePanel').classList.contains('hide') && !document.querySelector('#turnRow').classList.contains('hide') && document.querySelector('#btnCall').getClientRects().length > 0`), true, '#9 ' + w + '×' + h + ' 关掉面板回到三个按钮');
    await p.close();
  }
};

/* 10 二次确认：进入待确认后 350ms 内的再次点击 / 按键不算 */
checks[10] = async () => {
  const click = id => `document.querySelector('${id}').click()`;
  const key = k => `dispatchEvent(new KeyboardEvent('keydown', { key: '${k}' }))`;
  const cases = [
    ['全下跟注(点击)', { button: 1, ai: SHOVE }, null, click('#btnCall')],
    ['全下跟注(C 键)', { button: 1, ai: SHOVE }, null, key('c')],
    ['可过牌时弃牌', { button: 1, ai: PASSIVE }, null, click('#btnFold')],
    ['面板全下加注', { button: 0, ai: PASSIVE }, `document.querySelector('#btnRaise').click(); document.querySelector('#raisePanel [data-p="all"]').click()`, click('#rpOk')],
    ['不足最小加注的全下', { button: 1, ai: PASSIVE, stacks: [30, 2000] }, null, click('#btnRaise')],
  ];
  for (const [name, o, prep, js] of cases) {
    const p = await open(1366, 768, false, '?fast=0.5&manual&seed=11');
    await start(p, { opp: 1, mode: 'cash' }, o);
    await myTurn(p); await sleep(700);
    if (prep) await p.eval(prep + '; 1');
    await twice(p, js, 90);
    eq(await p.eval('[!!G.S.turnResolve, !!G.S.armed]'), [true, true], '#10 ' + name + ': 90ms 内连按只进入待确认');
    await sleep(450);
    await p.eval(js + '; 1');
    eq(await p.eval('!!(G.S && G.S.turnResolve && G.S.armed)'), false, '#10 ' + name + ': 过了 350ms 再按才执行');
    await p.close();
  }
};

/* 11 多个底池：最后的横幅报实际赢得总额；派过的池从边池条移除；横屏手机也看得到边池 */
checks[11] = async () => {
  for (const [w, h, m] of [[1366, 768, false], [812, 375, true], [667, 375, true]]) {
    const p = await open(w, h, m, '?fast=0.35&manual&seed=11');
    await start(p, { opp: 5, mode: 'cash' }, { button: 3, holes: ['As Ah', '2c 7d', 'Ks Kh', 'Qs Qh', 'Js Jh', 'Ts Th'], board: '3s 4d 8c 9h 2s', stacks: [1500, 100, 300, 600, 900, 1200] });
    await myTurn(p);
    await p.eval(`G.act('allin')`);
    await squeezeUp(p);
    await p.eval(`(() => { window.__side = []; window.__sub = ''; const s = document.querySelector('#sidePots'), b = document.querySelector('#banner .bs');
      new MutationObserver(() => window.__side.push(s.children.length)).observe(s, { childList: true });
      new MutationObserver(() => { if (b.textContent) window.__sub = b.textContent; }).observe(b, { childList: true, characterData: true, subtree: true }); })()`);
    const n0 = await p.eval(`[...document.querySelectorAll('#sidePots span')].filter(e => e.getClientRects().length).length`);
    ok(n0 >= 3, '#11 ' + w + '×' + h + ' 摊牌前看得到各个池: ' + n0);
    const clash = await inPage(p, `return over('#sidePots span', '#cards .pc, #slots .slot, #potPill, .seat .plate, #heroHud > *, .bet b')`);
    eq(clash.slice(0, 4), [], '#11 ' + w + '×' + h + ' 边池条不压别的东西');
    await shot(p, '11-sidepots-' + w + 'x' + h);
    await p.click('#sqOpen'); await handOver(p); await sleep(300);
    const r = await p.eval(`({ total: G.S.history[0].results.filter(x => x.seat === 0).reduce((a, x) => a + x.amount, 0), sub: window.__sub, side: window.__side })`);
    ok(r.sub.includes(r.total.toLocaleString('en-US')), '#11 ' + w + '×' + h + ' 最后的横幅报总额 ' + r.total + ': ' + r.sub);
    ok(r.side.some((x, i) => x > 0 && x < n0 && i < r.side.length - 1), '#11 ' + w + '×' + h + ' 派过的池从边池条移除: ' + r.side.join(','));
    await p.close();
  }
};

/* 12 观感项 */
checks[12] = async () => {
  // 庄钮不被亮出的牌或气泡压住（摊牌时，庄位轮流放在各个座位）
  for (const [w, h, m] of [[375, 812, true], [1920, 1080, false]]) for (const button of [1, 2, 3, 4, 5]) {
    const p = await open(w, h, m, '?fast=0.25&manual&seed=11', { tx_lang: 'en' });
    await start(p, { opp: 5, mode: 'cash' }, { button, holes: ['As Ah', '2c 7d', 'Ks Kh', 'Qs Qh', 'Js Jh', 'Ts Th'], board: '3s 4d 8c 9h 2s' }); // 让自己赢，免得停在补码弹层
    await myTurn(p); await p.eval(`G.act('allin')`);
    await squeezeUp(p); await p.click('#sqOpen');
    await handOver(p); await sleep(900);
    const bad = await inPage(p, `return over('#dealerBtn', '#cards .pc.up:not([data-key^="b"]), .bubble:not(:empty), .plate, #cards .pc[data-key^="b"]')`);
    eq(bad.slice(0, 3), [], '#12 庄钮 ' + w + '×' + h + ' 庄位 ' + button);
    if (button === 1) await shot(p, '12-dealer-' + w + 'x' + h);
    await p.close();
  }
  // 派彩时状态栏不再写“开牌”
  let p = await open(1366, 768, false, '?fast=0.5&manual&seed=11');
  await start(p, { opp: 1, mode: 'cash' }, { button: 0, holes: ['As Ah', '7c 2d'], board: 'Kd 9h 5s 4c 8h' });
  await myTurn(p);
  await p.eval(`(() => { window.__st = []; window.__anim = []; document.addEventListener('animationstart', e => window.__anim.push(e.animationName), true); const t = document.querySelector('#idleText'); setInterval(() => { if (G.S && G.S.phase === 'show' && !document.querySelector('#idleRow').classList.contains('hide')) window.__st.push(t.textContent); }, 40); G.act('allin'); })()`);
  await squeezeUp(p); await sleep(100);
  eq(await p.eval(`window.__anim.includes('sqIn')`), true, '#12 搓牌弹出动画在打开时播放');
  await p.click('#sqOpen'); await sleep(250);
  eq(await p.eval(`['.sqUnder', '.sqBack', '.sqFinal'].map(s => getComputedStyle(document.querySelector('#sqCard ' + s)).borderTopLeftRadius)`), ['9% 6.43%', '9% 6.43%', '9% 6.43%'], '#12 搓牌层圆角与牌面一致');
  await sleep(150); await shot(p, '12-squeeze-done');
  await handOver(p);
  const st = await p.eval(`[...new Set(window.__st)]`);
  eq([st.length > 0, st.includes('全下 · 开牌')], [true, false], '#12 派彩时状态栏: ' + st.join('|'));
  await p.close();
  // 手机横屏全下时自己的名牌不出屏
  for (const [w, h] of [[812, 375], [667, 375], [740, 360]]) {
    p = await open(w, h, true, '?fast=0.5&manual&seed=11');
    await start(p, { opp: 1, mode: 'cash' }, { button: 0, holes: ['As Ah', '7c 2d'], board: 'Kd 9h 5s 4c 8h' });
    await myTurn(p); await p.eval(`G.act('allin')`);
    await squeezeUp(p); await sleep(300);
    const b = await p.eval(`document.querySelector('.seat.hero .plate').getBoundingClientRect().bottom`);
    ok(b <= h + .5, '#12 ' + w + '×' + h + ' 全下时名牌底 ' + b.toFixed(1) + ' ≤ ' + h);
    await p.close();
  }
  // 640 宽英文顶栏不超过两行
  p = await open(640, 800, false, '?manual&seed=11', { tx_lang: 'en' });
  await p.eval(`G.newGame({ opp: 5, mode: 'tourney' }); 1`); await sleep(900);
  const rows = await p.eval(`new Set([...document.querySelectorAll('#topInfo span')].map(e => Math.round(e.getBoundingClientRect().top))).size`);
  ok(rows <= 2, '#12 640 宽英文顶栏 ' + rows + ' 行');
  await shot(p, '12-topbar-640');
  await p.close();
  // 1920×1080 普通赢牌的横幅字号；4 点牌面
  p = await open(1920, 1080, false, '?manual&seed=11');
  await p.eval(`G.newGame({ opp: 3 }); G.forceAI('call'); 1`); await myTurn(p); await sleep(700);
  await p.eval(`showBanner({ title: msg('win.you'), sub: msg('log.winYou', { n: 120 }), tier: 1 }, 30000)`); await sleep(600);
  const size = await p.eval(`parseFloat(getComputedStyle(document.querySelector('#banner .bt')).fontSize)`);
  ok(size >= 58, '#12 1920×1080 “你赢了”字号 ' + size);
  await shot(p, '12-banner-1920');
  await p.eval(`hideBanner(); const d = document.createElement('div'); d.id = 'cardsheet'; d.style.cssText = 'position:fixed;left:0;top:0;z-index:999;background:#123;padding:10px;display:flex;gap:8px';
    d.innerHTML = G.DZ.parseCards('4s 4h 5c 8d 9s Th').map(c => '<div style="width:110px">' + cardSVG(c) + '</div>').join(''); document.body.appendChild(d); 1`);
  await shot(p, '12-pips');
  eq(await p.eval(`document.querySelector('#cardsheet g.full > text').getAttribute('font-family').startsWith("'Times")`), true, '#12 数字角标用等高数字，不沉进下面的花色');
  eq(await p.eval(`(() => { const g = document.querySelector('#cardsheet svg'); const idx = g.querySelector('g.full > text').getBBox(), pip = [...g.querySelectorAll('g.full > use')].map(u => u.getBBox()).filter(b => b.width === 19);
    return pip.filter(b => Math.min(idx.y + 22, b.y + b.height) - Math.max(idx.y, b.y) > 4 && b.x - (idx.x + idx.width) < 8).length; })()`), 0, '#12 4 点牌面: 花色点不和角标点数挤成一行');
  await p.close();
};

/* 14（清单第 12 条里的一项）盲注气泡在的时候收起同一座位的盲注角标，不重复写两遍 */
checks[14] = async () => {
  for (const [w, h, m] of [[812, 375, true], [1366, 768, false], [375, 812, true]]) {
    const p = await open(w, h, m, '?fast=0.5&manual&seed=11');
    await start(p, { opp: 5, mode: 'cash' }, { button: 0 });
    await p.waitFor(`[...document.querySelectorAll('.bubble')].filter(b => b.textContent).length >= 2`, 20000, 20);
    eq(await inPage(p, `return all('.seat').filter(s => s.querySelector('.bubble').textContent && s.querySelector('.pos').textContent && vis(s.querySelector('.pos'))).map(s => s.querySelector('.bubble').textContent + ' + ' + s.querySelector('.pos').textContent)`), [], '#12 ' + w + '×' + h + ' 盲注气泡和盲注角标不同时出现');
    if (w === 812) await shot(p, '12-blinds');
    await p.close();
  }
};

/* 13 多个对手同时补码只弹一条，写全名字 */
checks[13] = async () => {
  const p = await open(1366, 768, false, '?fast=0.25&manual&seed=11');
  await start(p, { opp: 3, mode: 'cash' }, { button: 0, holes: ['As Ah', '7c 2d', '8c 3d', '9c 4d'], board: 'Kd Qh 5s 2c Jh', stacks: [2000, 500, 500, 500], ai: SHOVE });
  await myTurn(p); await p.eval(`G.act(G.S.legal.callAmount >= G.S.T.seats[0].stack ? 'call' : 'allin')`);
  await squeezeUp(p); await p.click('#sqOpen');
  await handOver(p); await sleep(400);
  eq(await p.eval('G.S.T.seats.slice(1).map(s => s.stack)'), [0, 0, 0], '#13 三家都输光了');
  await p.click('#btnNext');
  await p.waitFor('G.S.D.handNo === 2', 30000, 30);
  const [toast, names] = await p.eval(`[document.querySelector('#toast').textContent, G.S.T.seats.slice(1).map(s => G.I18N.dict['zh-CN']['name.' + s.persona])]`);
  eq(names.filter(n => !toast.includes(n)), [], '#13 一条提示里写全三家: ' + toast);
  await p.close();
};

(async () => {
  browser = await launch();
  try {
    for (const k of Object.keys(checks).map(Number)) {
      if (only.length && !only.includes(k)) continue;
      const t0 = Date.now();
      try { await checks[k](); }
      catch (e) { ok(false, '#' + k + ' 中断: ' + e.message.slice(0, 200)); }
      console.log('-- #' + k + ' 完成 (' + Math.round((Date.now() - t0) / 1000) + 's)');
    }
  } finally { await browser.close(); }
  done('T10 第 2 轮 Review 回归');
})().catch(e => { console.error(e); process.exit(1); });
