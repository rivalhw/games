// T9 第 1 轮 Review 查出问题的行为级回归检查（编号与 Review 清单一致）。
// 用法:  node tests/t9_review.js            全部
//        node tests/t9_review.js 3 4 11     只跑指定编号
//   环境变量 DZ_SRC 可指向别的 index.html（例如改前备份，用来确认检查会变红）。
const { launch, newPage, sleep } = require('./cdp');
const { ok, eq, done, HTML } = require('./load');

let browser;
const only = process.argv.slice(2).map(Number).filter(Boolean);

async function open(w, h, mobile, query, ls = {}) {
  const p = await newPage(browser);
  await p.viewport(w, h, mobile);
  await p.goto(HTML, query);
  const data = { tx_fx: '1', tx_lang: 'zh-CN', ...ls };
  await p.eval(`localStorage.clear(); const o = ${JSON.stringify(data)}; for (const k in o) localStorage.setItem(k, o[k]); 1`);
  await p.goto(HTML, query);
  p.errors.length = 0;
  return p;
}
const myTurn = p => p.waitFor('!!(G.S && G.S.turnResolve)', 60000, 30);
const squeezeUp = p => p.waitFor('!document.querySelector("#squeeze").classList.contains("off")', 90000, 30);
const handOver = p => p.waitFor('!!(G.S && G.S.nextResolve)', 90000, 40);
/* 开局、发指定的牌、改筹码必须放在同一段脚本里：第一手 250ms 后就发牌，分两次调用在慢机器上会赶不上 */
const start = (p, opts, { holes, board, button, stacks, force = 'call' } = {}) => p.eval(`(() => { const c = s => G.DZ.parseCards(s);
  G.newGame(${JSON.stringify(opts)}); ${force ? "G.forceAI('" + force + "');" : ''}
  ${stacks ? JSON.stringify(stacks) + '.forEach((v, i) => { G.S.T.seats[i].stack = v; });' : ''}
  ${holes ? 'G.rig({ ' + (button != null ? 'button: ' + button + ', ' : '') + 'holes: ' + JSON.stringify(holes) + ".map(c), board: c('" + board + "') });" : ''} })()`);

/* 页面内几何工具 */
const GEO = `
  const vis = e => !!e && e.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  const R = e => e.getBoundingClientRect();
  const hit = (a, b, m = 3) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > m && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > m;
  const all = s => [...document.querySelectorAll(s)].filter(vis);
  const over = (A, B) => { const out = []; for (const a of all(A)) for (const b of all(B)) if (hit(R(a), R(b))) out.push((a.dataset.key || a.id || a.className) + '×' + (b.dataset.key || b.id || b.className)); return out; };
`;
const inPage = (p, body) => p.eval(`(() => { ${GEO} ${body} })()`);

const checks = {};

/* 1 小牌图层：任何一张牌面同一时刻只显示一层（大牌层或小牌层） */
checks[1] = async () => {
  const LAYERS = `return [...document.querySelectorAll('svg')].map(svg => {
      const f = svg.querySelector(':scope > g.full'), m = svg.querySelector(':scope > g.mini');
      if (!f || !m) return null;
      const on = [f, m].filter(g => getComputedStyle(g).display !== 'none').length;
      return on === 1 ? null : (svg.parentElement.className || svg.parentElement.id) + ' 显示 ' + on + ' 层';
    }).filter(Boolean)`;
  const p = await open(1366, 768, false, '?fast=0.5&manual&seed=11');
  const clean = async where => { const bad = await inPage(p, LAYERS); eq([bad.length, bad.slice(0, 3)], [0, []], '#1 ' + where + '每张牌只显示一层'); };
  await clean('首页扇面');
  eq(await p.eval(`[...document.querySelectorAll('#menuFan svg > g.full')].every(g => getComputedStyle(g).display !== 'none')`), true, '#1 首页扇面用大牌层');
  await p.click('#btnRules'); await clean('规则页'); await p.click('#rulesOv [data-close]');
  await start(p, { opp: 1, mode: 'cash' }, { holes: ['As Ah', '7c 2d'], board: 'Kd 9h 5s 4c 8h' }); // 我必赢，不会进补码弹层
  await myTurn(p); await clean('牌桌');
  await p.eval(`G.act('allin')`);
  await squeezeUp(p); await sleep(500);
  await clean('搓牌层');
  eq(await p.eval(`[...document.querySelectorAll('#sqCard svg > g.full')].every(g => getComputedStyle(g).display !== 'none')`), true, '#1 搓开的河牌用大牌层');
  await p.click('#sqOpen'); await handOver(p);
  await p.click('#btnHistory'); await clean('历史回顾'); await p.click('#histOv [data-close]');
  eq(p.errors.slice(0, 3), [], '#1 控制台零报错');
  await p.close();
};

/* 2 任何时刻返回菜单都干净：不报错、横幅 / 粒子 / 牌不残留（确认框打开期间流程停在某个 untilFree 上） */
checks[2] = async () => {
  const heroBest = { holes: ['As Ah', '2c 7d', '3c 8d', '4c 9d'], board: 'Ac Kd 9h 5s 2d' };
  const aiBest = { holes: ['2c 7d', 'As Ah', '3c 8d', '4c 6d'], board: 'Ac Kd 9h 5s 2d' };
  const moments = [
    ['发牌中', `G.S.phase === 'deal' && document.querySelectorAll('#cards .pc').length > 0`, heroBest],
    ['对手思考中', `G.S.D.acting > 0`, heroBest],
    ['全下亮牌时', `G.S.D.revealed`, heroBest],
    ['翻牌时', `G.S.D.board.length === 3`, heroBest],
    ['摊牌时(我赢)', `G.S.phase === 'show'`, heroBest],
    ['摊牌时(对手赢)', `G.S.phase === 'show'`, aiBest],
    ['派彩横幅时', `G.S.phase === 'show' && !!document.querySelector('.bubble.win')`, aiBest],
    ['一手结束时', `!!G.S.nextResolve`, heroBest],
  ];
  for (const [name, cond, cards] of moments) {
    const p = await open(1366, 768, false, '?fast=0.5&seed=11');
    await start(p, { opp: 3, mode: 'cash' }, { button: 0, ...cards });
    await p.eval(`window.__armed = 0; window.__t = setInterval(() => {
      if (!G.S) return;
      if (${cond}) { clearInterval(window.__t); document.querySelector('#btnMenu').click(); window.__armed = 1; return; }
      if (G.S.turnResolve) G.act('allin');
      else if (!document.querySelector('#squeeze').classList.contains('off')) document.querySelector('#sqOpen').click();
    }, 15); 1`);
    try {
      await p.waitFor('window.__armed === 1', 60000, 30);
      await sleep(2500); // 让流程走到下一个等待点
      await p.click('#btnYes');
      await sleep(1500);
      const s = await inPage(p, `return { S: !!G.S, banner: document.querySelector('#banner').classList.contains('show'), particles: G.FX.count,
        cards: document.querySelectorAll('#cards .pc').length, menu: getComputedStyle(document.querySelector('#menu')).visibility, dim: document.querySelector('#arena').classList.contains('allin') }`);
      eq(s, { S: false, banner: false, particles: 0, cards: 0, menu: 'visible', dim: false }, '#2 ' + name + '返回菜单后干净');
      eq(p.errors.slice(0, 2).map(e => e.slice(0, 120)), [], '#2 ' + name + '返回菜单无异常');
    } catch (e) { ok(false, '#2 ' + name + ' 中断: ' + e.message); }
    await p.close();
  }
};

/* 3 手抖连点“跟注”不能误勾预选；换位后稍等片刻预选框照常可点 */
checks[3] = async () => {
  const p = await open(375, 812, true, '?seed=11');
  await p.eval(`G.newGame({ opp: 3 }); G.forceAI('call'); 1`);
  await myTurn(p); await sleep(900);
  // 两下点在同一个位置、紧挨着。放在页面里连发：这台机器经调试协议发两次点击要隔 1 秒左右，模拟不出连点
  const second = await p.eval(`(() => { const r = document.querySelector('#btnCall').getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    const tap = () => { const e = document.elementFromPoint(x, y); e.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 })); return (e.closest('button') || e).id; };
    return [tap(), tap(), !!G.S.turnResolve, G.S.pre]; })()`);
  eq([second[0], second[2], second[3]], ['btnCall', false, false], '#3 双击跟注: 只跟注一次，预选没被勾上 (第二下点到的是 ' + second[1] + ')');
  await p.waitFor('!G.S.turnResolve && !document.querySelector("#preBtn").classList.contains("hide")', 15000, 30);
  await sleep(700);
  if (await p.eval('!G.S.turnResolve && !document.querySelector("#preBtn").classList.contains("hide")')) {
    await p.click('#preBtn');
    eq(await p.eval('G.S.pre'), true, '#3 稍后点预选框仍然有效');
  }
  await p.close();
  // 反方向：正要点预选框时换成了行动按钮，刚换上的那一刻不能接住这一下
  const q = await open(375, 812, true, '?seed=11');
  // 开局前就挂上观察器，行动按钮一出现立刻像手指一样点一下“跟注”（detail=1，区别于键盘触发）
  await q.eval(`(() => { window.__early = 'pending'; const row = document.querySelector('#turnRow');
    new MutationObserver((m, o) => { if (row.classList.contains('hide')) return; o.disconnect();
      queueMicrotask(() => { document.querySelector('#btnCall').dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }));
        window.__early = G.S.turnResolve ? '没动作' : '已提交'; }); }).observe(row, { attributes: true, attributeFilter: ['class'] }); })()`);
  await q.eval(`G.newGame({ opp: 3 }); G.forceAI('call'); 1`);
  await q.waitFor('window.__early !== "pending"', 30000, 30);
  eq(await q.eval('window.__early'), '没动作', '#3 行动按钮刚换上时点一下不会触发它');
  await q.close();
};

/* 4 确认框默认焦点在“取消”一侧：回车 / 空格不结束牌局、不清空战绩 */
checks[4] = async () => {
  for (const [key, code] of [['Enter', 'Enter'], [' ', 'Space']]) {
    const p = await open(1366, 768, false, '?manual&seed=11');
    await p.click('#btnStart'); await myTurn(p);
    await p.click('#btnMenu'); await sleep(250);
    eq(await p.eval('document.activeElement.id'), 'btnNo', '#4 返回确认默认焦点在取消 (' + code + ')');
    await p.key(key, code); await sleep(300);
    eq(await p.eval('[!!G.S, document.querySelector("#confirmOv").classList.contains("off")]'), [true, true], '#4 返回确认按 ' + code + ' 牌局还在');
    await p.close();
    const q = await open(1366, 768, false, '?manual&seed=11', { tx_stats: '{"hands":99,"wins":40}' });
    await q.click('#btnStats'); await q.click('#btnReset'); await sleep(250);
    await q.key(key, code); await sleep(300);
    eq(await q.eval('JSON.parse(localStorage.getItem("tx_stats")).hands'), 99, '#4 清空战绩确认按 ' + code + ' 战绩还在');
    await q.close();
  }
};

/* 5 焦点在加注面板的按钮上时，回车 / 空格只做那个按钮的事 */
checks[5] = async () => {
  const cases = [
    ['×', '#rpClose', 'Enter', 'closed'], ['×', '#rpClose', 'Space', 'closed'],
    ['+', '#rpPlus', 'Space', 'up'], ['+', '#rpPlus', 'Enter', 'up'], ['−', '#rpMinus', 'Enter', 'down'], ['−', '#rpMinus', 'Space', 'down'],
    ['满池', '#raisePanel [data-p="1"]', 'Space', 'preset'], ['滑杆', '#rpSlider', 'Space', 'same'],
    ['确认加注', '#rpOk', 'Enter', 'raise'], ['确认加注', '#rpOk', 'Space', 'raise'],
  ];
  const p = await open(1366, 768, false, '?manual&seed=11');
  for (const [name, sel, code, want] of cases) {
    await p.eval(`G.newGame({ opp: 3 }); G.forceAI('call'); 1`);
    await myTurn(p); await sleep(500);
    await p.click('#btnRaise');
    const amt = () => p.eval('+document.querySelector("#rpAmount").textContent.replace(/,/g, "")');
    if (sel === '#rpMinus') await p.click('#rpPlus');
    const before = await amt();
    await p.eval(`document.querySelector('${sel}').focus()`);
    await p.key(code === 'Space' ? ' ' : 'Enter', code); await sleep(250);
    const st = await p.eval('({ pending: !!G.S.turnResolve, mine: G.S.T.actions.filter(a => a.seat === 0).map(a => a.type), open: !document.querySelector("#raisePanel").classList.contains("hide") })');
    const tag = '#5 焦点在' + name + ' 按' + code;
    if (want === 'raise') eq([st.pending, st.mine], [false, ['raise']], tag + ' → 加注一次');
    else {
      eq([st.pending, st.mine], [true, []], tag + ' 不提交任何动作');
      if (!st.pending) continue;
      if (want === 'closed') ok(!st.open, tag + ' 关闭面板');
      else if (want === 'up') ok(await amt() > before, tag + ' 金额增加');
      else if (want === 'down') ok(await amt() < before, tag + ' 金额减少');
      else if (want === 'preset') ok(await p.eval(`document.querySelector('${sel}').classList.contains('sel')`), tag + ' 选中满池');
      else eq(await amt(), before, tag + ' 金额不变');
    }
  }
  await p.close();
};

/* 6 开局版面要按填好内容后的顶栏来算 */
checks[6] = async () => {
  for (const [w, h] of [[640, 800], [683, 700]]) {
    const p = await open(w, h, false, '?manual&seed=11', { tx_lang: 'en' });
    await p.eval(`G.newGame({ opp: 5, mode: 'tourney' }); G.forceAI('call'); 1`);
    await myTurn(p); await sleep(900);
    eq(await p.eval('[Math.round(G.layout.W), Math.round(G.layout.H)]'), await p.eval('(r => [Math.round(r.width), Math.round(r.height)])(document.querySelector("#arena").getBoundingClientRect())'), '#6 ' + w + '×' + h + ' 版面尺寸与桌面区域一致');
    const bad = await inPage(p, `return [...over('#turnRow .act, #eqBox, #handName', '#cards .pc[data-key^="h0"], .seat .plate, .seat .ava').filter(s => !/^(eqBox|handName)×(plate|ava)$/.test(s)), ...over('#turnRow .act', '.seat.hero .plate, #eqBox')]`);
    eq(bad.slice(0, 5), [], '#6 ' + w + '×' + h + ' 操作按钮不盖手牌和座位');
    await p.close();
  }
};

/* 7 加注时看得见公共牌和底牌，面板开着改变窗口也一样（第 2 轮起面板只占底部操作区，不再抬牌） */
checks[7] = async () => {
  const look = p => inPage(p, `const rp = document.querySelector('#raisePanel'), mine = all('#cards .pc[data-key^="h0"]');
    return { 手牌压公共牌: over('#cards .pc[data-key^="h0"]', '#cards .pc[data-key^="b"], #slots .slot').length,
      面板压公共牌: over('#raisePanel', '#cards .pc[data-key^="b"]').length, 面板压手牌: over('#raisePanel', '#cards .pc[data-key^="h0"]').length,
      手牌出屏: mine.filter(c => R(c).bottom > innerHeight + 4 || R(c).top < 0).length,
      底牌缩小: mine.filter(c => R(c).height < window.__h0 - 2).length }`);
  const clean = { 手牌压公共牌: 0, 面板压公共牌: 0, 面板压手牌: 0, 手牌出屏: 0, 底牌缩小: 0 };
  const heroH = p => p.eval(`window.__h0 = Math.min(...[...document.querySelectorAll('#cards .pc[data-key^="h0"]')].map(c => c.getBoundingClientRect().height)), 1`);
  const toFlop = async p => {
    await p.eval(`G.newGame({ opp: 5 }); G.forceAI('call'); 1`);
    for (let i = 0; i < 4; i++) { await myTurn(p); if (await p.eval('G.S.D.board.length >= 3')) break; await p.eval(`G.act(G.S.legal.canCheck ? 'check' : 'call')`); }
    await sleep(900);
  };
  for (const [w, h] of [[375, 667], [375, 812], [360, 640], [390, 664], [320, 568]]) {
    const p = await open(w, h, true, '?fast=0.5&manual&seed=11', { tx_lang: 'en' });
    await toFlop(p);
    await heroH(p);
    await p.click('#btnRaise'); await sleep(900);
    await heroH(p); // 底部区域变高时整桌会等比重排一次，以重排后的大小为准
    eq(await look(p), clean, '#7 ' + w + '×' + h + ' 翻牌圈打开加注面板');
    await p.click('#rpClose'); await sleep(600);
    eq(await p.eval('document.querySelector("#raisePanel").classList.contains("hide") && !document.querySelector("#controls").classList.contains("raising")'), true, '#7 ' + w + '×' + h + ' 面板能关掉');
    await p.close();
  }
  const p = await open(375, 667, true, '?fast=0.5&manual&seed=11');
  await toFlop(p);
  await p.click('#btnRaise'); await sleep(900);
  await p.viewport(667, 375, true); await sleep(1200);
  await heroH(p);
  eq(await look(p), clean, '#7 面板开着转成横屏');
  await p.viewport(375, 667, true); await sleep(1200);
  await heroH(p);
  eq(await look(p), clean, '#7 面板开着转回竖屏');
  await p.close();
};

/* 8 手机横屏：自己的牌、名牌、牌型胜率不出屏幕；注码不压名牌 */
checks[8] = async () => {
  for (const [w, h] of [[667, 375], [740, 360], [812, 375]]) for (const lang of ['en', 'zh-CN']) {
    const p = await open(w, h, true, '?manual&seed=11', { tx_lang: lang });
    await p.eval(`G.newGame({ opp: 5 }); G.forceAI('call'); 1`);
    await myTurn(p); await sleep(800);
    const out = await inPage(p, `return all('.seat.hero .plate, .seat.hero .ava, #cards .pc[data-key^="h0"], #heroHud').filter(e => R(e).bottom > innerHeight + .5 || R(e).right > innerWidth + .5 || R(e).left < -.5).map(e => (e.id || e.className) + ' 底 ' + Math.round(R(e).bottom) + '/' + innerHeight)`);
    eq(out.slice(0, 4), [], '#8 ' + w + '×' + h + ' ' + lang + ' 我的区域在屏幕内');
    await p.eval(`G.S.D.seats.forEach(s => { s.bet = 19800; }); G.setLang('${lang}'); 1`);
    await sleep(500);
    eq((await inPage(p, `return over('.bet', '.seat .plate')`)).slice(0, 4), [], '#8 ' + w + '×' + h + ' ' + lang + ' 注码不压名牌');
    await p.close();
  }
};

/* 9 节奏（正常速度，实测秒表）：弃牌后到本手结束约 8 秒内；6 人全下到亮牌同样要快。
   第 2 轮起自己全下时亮牌开牌按原速演，所以到搓牌的时间只记录、给一个宽松上限 */
checks[9] = async () => {
  const LIMIT = 10000; // 目标约 8 秒；机器忙时页面定时器会有拖延
  const rows = [];
  const report = () => console.log('  节奏实测:\n    ' + rows.join('\n    '));
  process.once('exit', report);
  for (const force of [null, 'call']) {
    // ?manual 只停“下一手”倒计时这类自动计时，不影响量到的时间；机器卡时倒计时会在脚本看到结果前就开下一手
    const p = await open(375, 812, true, '?manual&seed=5');
    await p.eval(`G.newGame({ opp: 5, mode: 'cash', diff: 'mid' }); ${force ? `G.forceAI('${force}');` : ''} 1`);
    const hands = force ? 1 : 4;
    for (let h = 0; h < hands; h++) {
      await p.waitFor('!!(G.S && (G.S.turnResolve || G.S.nextResolve))', 90000, 30);
      if (await p.eval('!!G.S.turnResolve')) {
        const t0 = Date.now();
        await p.eval(`G.act('fold')`);
        try { await p.waitFor('!!G.S.nextResolve', 120000, 30); }
        catch (e) { throw new Error(e.message + ' 现场: ' + await p.eval(`JSON.stringify({ phase: G.S.phase, acting: G.S.D.acting, hand: G.S.T.handNo, street: G.S.T.street, turn: !!G.S.turnResolve, n: G.S.T.actions.length, board: G.S.D.board.length, ov: [...document.querySelectorAll('.overlay:not(.off)')].map(x => x.id) })`) + ' ' + p.errors.slice(0, 2)); }
        const used = Date.now() - t0;
        const n = await p.eval('[G.S.T.actions.length, G.S.D.board.length]');
        rows.push((force ? '(对手全跟) ' : '') + '第' + (h + 1) + '手 弃牌→本手结束 ' + (used / 1000).toFixed(1) + 's (本手动作 ' + n[0] + ' 个, 公共牌 ' + n[1] + ' 张)');
        ok(used <= LIMIT, '#9 弃牌后 ' + (used / 1000).toFixed(1) + 's 超过 ' + LIMIT / 1000 + 's' + (force ? ' (对手全跟)' : ''));
      } else rows.push('第' + (h + 1) + '手 没轮到我就结束');
      await p.eval(`document.querySelector('#btnNext').click()`);
    }
    await p.close();
  }
  for (const seed of [11, 23]) {
    const p = await open(375, 812, true, '?manual&seed=' + seed);
    await p.eval(`G.newGame({ opp: 5, mode: 'cash' }); G.forceAI('call'); 1`);
    await myTurn(p); await sleep(600);
    const t0 = Date.now();
    await p.eval(`G.act('allin')`);
    await p.waitFor('!!(G.S && G.S.D.revealed)', 90000, 30);
    const shown = Date.now() - t0;
    await squeezeUp(p);
    const used = Date.now() - t0;
    rows.push('seed ' + seed + ' 6 人全下→亮牌 ' + (shown / 1000).toFixed(1) + 's，→出现搓牌 ' + (used / 1000).toFixed(1) + 's');
    ok(shown <= LIMIT, '#9 全下到亮牌 ' + (shown / 1000).toFixed(1) + 's 超过 ' + LIMIT / 1000 + 's');
    ok(used <= 2 * LIMIT, '#9 全下到搓牌 ' + (used / 1000).toFixed(1) + 's 超过 ' + 2 * LIMIT / 1000 + 's');
    await p.close();
  }
  process.removeListener('exit', report);
  report();
};

/* 10 摊牌时横幅、气泡、底池 / 边池都不压住亮着的牌，也不出屏幕 */
checks[10] = async () => {
  const SAMPLER = `(() => { ${GEO}
    window.__bad = {}; window.__n = 0; let since = 0, last = '';
    window.__t = setInterval(() => {
      if (!G.S || (!G.S.D.board.length && !G.S.D.seats.some(v => v.shown))) return;
      const ban = document.querySelector('#banner'), key = ban.className + ban.textContent;
      if (key !== last) { last = key; since = performance.now(); }
      const cards = all('#cards .pc.up');
      const test = (tag, e) => { if (!vis(e)) return; const r = R(e); if (r.width < 2) return;
        for (const c of cards) if (hit(r, R(c))) window.__bad[tag + ' 压住牌 ' + c.dataset.key] = 1; };
      if (ban.classList.contains('show') && performance.now() - since > 600) {
        for (const s of ['.bt', '.bs']) { const e = ban.querySelector(s); test('横幅' + s, e); const r = R(e); if (e.textContent && (r.left < -1 || r.right > innerWidth + 1)) window.__bad['横幅出屏'] = 1; }
      }
      if (G.S.phase === 'show' || G.S.phase === 'over') {
        document.querySelectorAll('.seat:not(.hero) .bubble').forEach(b => { if (b.textContent) test('气泡(' + b.dataset.cls + ')', b); });
        document.querySelectorAll('#sidePots span').forEach(s => { test('边池条', s); const r = R(s); if (vis(s) && (r.left < 0 || r.right > innerWidth)) window.__bad['边池条出屏'] = 1; });
        test('底池', document.querySelector('#potPill'));
        window.__n++;
      }
    }, 90); })()`;
  const holes = ['2c 7d', 'As Ah', 'Ks Kh', 'Qs Qh', 'Js Jh', 'Ts Th'];
  for (const [w, h, mobile, lang] of [[375, 812, true, 'en'], [375, 667, true, 'zh-CN'], [1366, 768, false, 'zh-CN'], [812, 375, true, 'en']]) {
    const p = await open(w, h, mobile, '?manual&seed=11', { tx_lang: lang });
    await start(p, { opp: 5, mode: 'cash' }, { button: 3, holes, board: '3s 4d 8c 9h 2s', stacks: [1500, 100, 300, 600, 900, 1200] });
    await myTurn(p);
    await p.eval(SAMPLER);
    await p.eval(`G.act('allin')`);
    await squeezeUp(p); await p.click('#sqOpen');
    await handOver(p); await sleep(1200);
    const r = await p.eval('clearInterval(window.__t), ({ bad: Object.keys(window.__bad), n: window.__n })');
    ok(r.n > 20, '#10 ' + w + '×' + h + ' 采样到了摊牌过程 (' + r.n + ')');
    eq([r.bad.length, r.bad.slice(0, 8)], [0, []], '#10 ' + w + '×' + h + ' ' + lang + ' 摊牌时牌看得清');
    if (process.env.DZ_SHOTS) await p.shot(require('path').join(__dirname, 'shots', 't9-10-' + w + 'x' + h + '.png'));
    await p.close();
  }
};

/* 11 搓牌时第二根手指碰上来不能把牌直接掀开 */
checks[11] = async () => {
  const p = await open(375, 812, true, '?manual&seed=11');
  await p.eval(`G.newGame({ opp: 1 }); G.forceAI('call'); 1`);
  await myTurn(p);
  await p.eval(`G.act('allin')`);
  await squeezeUp(p); await sleep(700);
  const box = await p.eval('(r => ({ l: r.left, t: r.top, w: r.width, h: r.height }))(document.querySelector("#sqCard").getBoundingClientRect())');
  const touch = (type, points) => p.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y, id]) => ({ x, y, id })) });
  const a = [box.l + box.w * .12, box.t + box.h * .96], b = [box.l + box.w * .88, box.t + box.h * .05];
  const opened = () => p.eval('document.querySelector("#sqCard").classList.contains("done")');
  await touch('touchStart', [[...a, 1]]);
  await touch('touchMove', [[a[0] + 8, a[1] - 8, 1]]);
  await touch('touchStart', [[a[0] + 8, a[1] - 8, 1], [...b, 2]]);
  await touch('touchMove', [[a[0] + 11, a[1] - 11, 1], [...b, 2]]);
  await sleep(150);
  eq(await opened(), false, '#11 第二指按下后第一指轻微移动，不开牌');
  await touch('touchMove', [[a[0] + 11, a[1] - 11, 1], [b[0] - box.w * .8, b[1] + box.h * .8, 2]]);
  await sleep(150);
  eq(await opened(), false, '#11 第二指乱划不开牌');
  await touch('touchMove', [[a[0] + 11, a[1] - 11, 1]]); // 第二指抬起
  await touch('touchEnd', []);
  await sleep(500);
  eq(await opened(), false, '#11 松手后回弹');
  await p.drag({ x: a[0], y: a[1] }, { x: box.l + box.w * .8, y: box.t - box.h * .1 });
  await p.waitFor('document.querySelector("#squeeze").classList.contains("off")', 15000);
  ok(true, '#11 单指照常能搓开');
  eq(p.errors.slice(0, 3), [], '#11 控制台零报错');
  await p.close();
};

/* 12 本地战绩被改坏时战绩页照样能打开 */
checks[12] = async () => {
  const bads = ['{"best":5,"bestCards":"abc"}', '{"best":5,"bestCards":[99]}', '{"best":5,"bestCards":[1,2,3,4,99]}', '{"best":5,"bestCards":{"0":1}}',
    '{"best":"x","bestCards":[0,4,8,12,16],"hands":"abc","cash":null,"biggest":{}}', 'null', '{{{', '[1,2]'];
  for (const s of bads) {
    const p = await open(1366, 768, false, '?fast=0.25&manual&seed=11', { tx_stats: s });
    try {
      await p.click('#btnStats'); await sleep(300);
      const txt = await p.eval('document.querySelector("#statsBody").textContent');
      ok(await p.eval('!document.querySelector("#statsOv").classList.contains("off")') && txt.length > 10 && !/NaN|undefined|null|object/.test(txt), '#12 战绩页可打开 ' + s + ' → ' + txt.slice(0, 60));
      await p.click('#statsOv [data-close]');
      await p.click('#btnStart'); await p.eval(`G.forceAI('fold'); 1`);
      await p.waitFor('!!(G.S.turnResolve || G.S.nextResolve)', 60000);
      if (await p.eval('!!G.S.turnResolve')) await p.eval(`G.act('fold')`);
      await handOver(p);
      eq(await p.eval('typeof JSON.parse(localStorage.getItem("tx_stats")).hands'), 'number', '#12 打一手后总手数仍是数字 ' + s);
      eq(p.errors.slice(0, 1).map(e => e.slice(0, 100)), [], '#12 无异常 ' + s);
    } catch (e) { ok(false, '#12 ' + s + ' 中断: ' + e.message.slice(0, 100)); }
    await p.close();
  }
};

/* 13 读屏文字、单复数、换语言时已弹出的横幅与提示 */
checks[13] = async () => {
  const p = await open(375, 812, true, '?manual&seed=11');
  for (const [lang, more] of [['zh-CN', '更多'], ['zh-TW', '更多'], ['en', 'More']]) {
    await p.eval(`G.setLang('${lang}'); 1`);
    eq(await p.eval('document.querySelector("#btnMore").getAttribute("aria-label")'), more, '#13 ' + lang + ' ⋯ 按钮读作“更多”');
  }
  const opp = await p.eval('[...document.querySelectorAll("#oppChips button")].map(b => b.getAttribute("aria-label"))');
  ok(!/\b1 opponents\b/.test(opp[0]), '#13 英文不出现 “1 opponents”: ' + opp[0]);
  const CJK = /[㐀-鿿]/;
  const toastText = () => p.eval('document.querySelector("#toast").textContent');
  await p.eval(`G.setLang('zh-CN'); document.querySelector('#menuSound').click(); 1`);
  await p.eval(`G.setLang('en'); 1`);
  ok(!CJK.test(await toastText()), '#13 显示中的提示跟着换语言');
  await p.eval(`G.setLang('zh-CN'); document.querySelector('#menuSound').click(); 1`);
  await p.waitFor('!document.querySelector("#toast").classList.contains("show")', 15000, 20);
  await p.eval(`G.setLang('en'); 1`);
  ok(!CJK.test(await toastText()), '#13 正在淡出的提示跟着换语言: ' + await toastText());
  await p.eval(`G.setLang('zh-CN'); G.newGame({ opp: 1 }); G.forceAI('fold'); 1`);
  const bannerText = () => p.eval('document.querySelector("#banner .bt").textContent + " | " + document.querySelector("#banner .bs").textContent');
  const winBanner = async () => {
    for (let i = 0; i < 4; i++) {
      await p.waitFor('!!(G.S.turnResolve || G.S.nextResolve) || document.querySelector("#banner").classList.contains("show")', 60000, 20);
      if (await p.eval('document.querySelector("#banner").classList.contains("show")')) return;
      if (await p.eval('!!G.S.turnResolve')) await p.eval(`G.act(G.S.legal.canCheck ? 'check' : 'call')`);
      else await p.eval(`document.querySelector('#btnNext').click()`);
      await sleep(100);
    }
  };
  await winBanner();
  await p.eval(`G.setLang('en'); 1`);
  ok(!CJK.test(await bannerText()), '#13 显示中的横幅跟着换语言: ' + await bannerText());
  await p.eval(`G.setLang('zh-CN'); 1`);
  await p.waitFor('!document.querySelector("#banner").classList.contains("show")', 15000, 20);
  await p.eval(`G.setLang('en'); 1`);
  ok(!CJK.test(await bannerText()), '#13 正在淡出的横幅跟着换语言: ' + await bannerText());
  eq(p.errors.slice(0, 3), [], '#13 控制台零报错');
  await p.close();
};

/* 14 一人赢多个底池，头顶金额是合计 */
checks[14] = async () => {
  const p = await open(1366, 768, false, '?fast=0.25&manual&seed=11');
  await start(p, { opp: 5, mode: 'cash' }, { button: 3, holes: ['As Ah', '2c 7d', 'Ks Kh', 'Qs Qh', 'Js Jh', 'Ts Th'], board: '3s 4d 8c 9h 2s', stacks: [1500, 100, 300, 600, 900, 1200] });
  await myTurn(p);
  await p.eval(`G.act('allin')`);
  await squeezeUp(p); await p.click('#sqOpen');
  await handOver(p); await sleep(500);
  const r = await p.eval(`({ pots: G.S.history[0].results.filter(x => x.seat === 0).map(x => x.amount), bubble: document.querySelector('.seat.hero .bubble').textContent })`);
  ok(r.pots.length >= 3, '#14 我赢了多个底池: ' + r.pots);
  eq(+r.bubble.replace(/[^\d]/g, ''), r.pots.reduce((a, x) => a + x, 0), '#14 头顶金额 = 各池合计 (' + r.pots.join('+') + ')');
  await p.close();
};

/* 15 小屏平板与最小手机 */
checks[15] = async () => {
  const p = await open(768, 1024, true, '?manual&seed=11', { tx_lang: 'en' });
  await p.eval(`G.newGame({ opp: 5 }); G.forceAI('call'); 1`);
  await myTurn(p); await sleep(900);
  eq(await inPage(p, `return over('.seat.hero .plate', '#cards .pc[data-key^="h0"]')`), [], '#15 768×1024 名牌不压手牌');
  await p.close();
  for (const lang of ['en', 'zh-CN']) {
    const q = await open(320, 568, true, '?manual&seed=11', { tx_lang: lang });
    await sleep(500);
    const r = await inPage(q, `const m = document.querySelector('#menu'); return { scroll: Math.max(0, m.scrollWidth - m.clientWidth), out: all('#menu button, #menu .opt > span, #menu h1').filter(e => !e.closest('.fan') && (R(e).right > innerWidth + .5 || R(e).left < -.5)).map(e => e.id || e.textContent.trim()).slice(0, 4) }`);
    eq(r, { scroll: 0, out: [] }, '#15 320×568 ' + lang + ' 菜单不横向溢出');
    await q.close();
  }
};

/* 16 现金局里对手输光：结算画面保持 0，下一手开始时才补码并提示 */
checks[16] = async () => {
  const p = await open(1366, 768, false, '?fast=0.25&manual&seed=11');
  await start(p, { opp: 1, mode: 'cash' }, { button: 0, holes: ['As Ah', '7c 2d'], board: 'Kd 9h 5s 4c 8h', stacks: [2000, 500] });
  await myTurn(p);
  await p.eval(`G.act('allin')`);
  await squeezeUp(p); await p.click('#sqOpen');
  await handOver(p); await sleep(900);
  const rebuyText = `[G.I18N.dict['zh-CN']['toast.rebuy'].split('{name}')[1].split('{n}')[0].trim()]`;
  eq(await p.eval(`[G.S.T.seats[1].stack, document.querySelector('.seat[data-i="1"] .st').textContent, document.querySelector('#toast').textContent.includes(${rebuyText}[0])]`), [0, '0', false], '#16 结算画面: 对手筹码 0，还没补码');
  await p.click('#btnNext');
  await p.waitFor('G.S.T.handNo === 2 && G.S.D.handNo === 2', 30000, 30);
  eq(await p.eval(`[G.S.T.seats[1].stack + G.S.T.seats[1].bet > 1900, document.querySelector('#toast').textContent.includes(${rebuyText}[0])]`), [true, true], '#16 开下一手时补码并提示');
  eq(p.errors.slice(0, 3), [], '#16 控制台零报错');
  await p.close();
};

/* 17 本地存储用 tx_ 前缀：斗地主已经在用 dz_lang / dz_sound / dz_fx 等，同源打开时不能互相读写 */
checks[17] = async () => {
  const OTHER = { dz_lang: 'en', dz_sound: '0', dz_fx: '0', dz_eq: '0', dz_opts: '{"mode":"tourney","opp":1,"diff":"hard"}', dz_stats: '{"hands":99,"wins":40}', dz_music: '1', dz_counter: '0', dz_score: '12' };
  const p = await newPage(browser);
  await p.language('zh-CN');
  await p.viewport(1366, 768, false);
  await p.goto(HTML, '?manual&seed=11');
  await p.eval(`localStorage.clear(); const o = ${JSON.stringify(OTHER)}; for (const k in o) localStorage.setItem(k, o[k]); 1`);
  await p.goto(HTML, '?manual&seed=11');
  p.errors.length = 0;
  const fxDefault = 'true'; // 默认开，不跟随系统设置
  eq(await p.eval(`[document.documentElement.lang, document.querySelector('#menuSound').getAttribute('aria-pressed'), document.querySelector('#menuFx').getAttribute('aria-pressed'), G.opts.mode, G.opts.opp, G.opts.diff]`),
    ['zh-CN', 'true', fxDefault, 'cash', 3, 'mid'], '#17 不读别的游戏的 dz_ 值');
  // 把每一项设置都改一遍，再打完一手
  await p.click('#menuLang [data-lang="zh-TW"]');
  await p.click('#menuSound');
  await p.click('#menuFx');
  await p.click('#oppChips [data-n="2"]');
  await p.click('#btnStart');
  await p.eval(`G.forceAI('call'); 1`);
  await myTurn(p); await sleep(700);
  await p.click('#eqBox');
  await p.eval(`G.act('fold')`);
  await handOver(p);
  eq(await p.eval(`Object.keys(${JSON.stringify(OTHER)}).map(k => localStorage.getItem(k))`), Object.values(OTHER), '#17 别的游戏的 dz_ 值原样未动');
  eq(await p.eval(`Object.keys(localStorage).filter(k => !(k in ${JSON.stringify(OTHER)})).sort()`), ['tx_eq', 'tx_fx', 'tx_lang', 'tx_opts', 'tx_sound', 'tx_stats'], '#17 自己的设置和战绩都写在 tx_ 前缀下');
  eq(await p.eval(`[localStorage.getItem('tx_lang'), localStorage.getItem('tx_sound'), JSON.parse(localStorage.getItem('tx_stats') || '{}').hands]`), ['zh-TW', '0', 1], '#17 写进去的值正确（战绩从 0 起算）');
  eq(p.errors.slice(0, 3), [], '#17 控制台零报错');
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
  done('T9 Review 回归');
})().catch(e => { console.error(e); process.exit(1); });
