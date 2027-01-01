// T11 第 3 轮 Review 的回归检查（编号与 Review 清单一致）。
// 用法:  node tests/t11_review3.js [编号…]
//   环境变量 DZ_SRC 指向别的 index.html（改前备份，用来确认检查会变红）；DZ_SHOTDIR 指定时存截图。
const path = require('path');
const { launch, newPage, sleep } = require('./cdp');
const { ok, eq, done, HTML } = require('./load');

let browser;
const only = process.argv.slice(2).map(Number).filter(Boolean);
const SHOTDIR = process.env.DZ_SHOTDIR;
const shot = async (p, name) => { if (SHOTDIR) await p.shot(path.join(SHOTDIR, name + '.png')); };

async function open(w, h, mobile, query, lang = 'zh-CN') {
  const p = await newPage(browser);
  await p.viewport(w, h, mobile);
  await p.goto(HTML, query);
  await p.eval(`localStorage.clear(); localStorage.setItem('tx_fx', '1'); localStorage.setItem('tx_lang', '${lang}'); 1`);
  await p.goto(HTML, query);
  p.errors.length = 0;
  return p;
}
const myTurn = p => p.waitFor('!!(G.S && G.S.turnResolve)', 60000, 30);
/* 开局、发指定的牌、改筹码放在同一段脚本里 */
const start = (p, opts, { holes, board, button, stacks } = {}) => p.eval(`(() => { const c = s => G.DZ.parseCards(s);
  G.newGame(${JSON.stringify(opts)}); G.forceAI('call');
  ${stacks ? JSON.stringify(stacks) + '.forEach((v, i) => { G.S.T.seats[i].stack = v; });' : ''}
  const rig = {}; ${button != null ? 'rig.button = ' + button + ';' : ''} ${holes ? 'rig.holes = ' + JSON.stringify(holes) + '.map(c);' : ''} ${board ? "rig.board = c('" + board + "');" : ''} G.rig(rig); })()`);
const mine = p => p.eval('G.S.T.actions.filter(a => a.seat === 0).map(a => a.type)');
const panelOpen = `!document.querySelector('#raisePanel').classList.contains('hide')`;
const amount = `document.querySelector('#rpAmount').textContent`;
const SPACE = p => p.key(' ', 'Space');

const GEO = `
  const vis = e => !!e && e.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  const R = e => e.getBoundingClientRect();
  const hit = (a, b, m = 3) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > m && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > m;
  const all = s => [...document.querySelectorAll(s)].filter(vis);
  const tag = e => e.dataset.key || e.id || (e.closest('.seat') ? 'seat' + e.closest('.seat').dataset.i + '.' : '') + String(e.className) + ':' + e.textContent.slice(0, 16);
  const over = (A, B, m) => { const out = []; for (const a of all(A)) for (const b of all(B)) if (a !== b && !a.contains(b) && !b.contains(a) && hit(R(a), R(b), m)) out.push(tag(a) + '×' + tag(b)); return out; };
`;
const inPage = (p, body) => p.eval(`(() => { ${GEO} ${body} })()`);

const checks = {};

/* 1 加注面板开着时按空格不提交任何动作；其他键照旧 */
checks[1] = async () => {
  const p = await open(1366, 768, false, '?manual&seed=11');
  await start(p, { opp: 3, mode: 'cash' });
  await myTurn(p); await sleep(700);
  await p.click('#btnRaise'); await sleep(700);
  await p.click('#raisePanel [data-p="1"]'); await sleep(150); // 鼠标点过预设，焦点在 body
  await SPACE(p); await sleep(300);
  eq([await mine(p), await p.eval(panelOpen)], [[], true], '#1 鼠标点过预设后按空格: 不提交，面板还开着');
  await p.click('#rpPlus'); await sleep(150);
  await SPACE(p); await sleep(300);
  eq(await mine(p), [], '#1 鼠标点过 + 后按空格: 不提交');
  await p.eval(`document.querySelector('#rpSlider').focus(); 1`);
  await SPACE(p); await sleep(300);
  eq(await mine(p), [], '#1 焦点在滑杆上按空格: 不提交');
  await p.eval(`document.activeElement.blur(); 1`);
  // 其他键行为不变：数字键、方向键、回车
  await p.key('3', 'Digit3'); await sleep(150);
  const pot = await p.eval(amount);
  await p.key('ArrowUp', 'ArrowUp'); await sleep(150);
  ok(await p.eval(amount) !== pot, '#1 方向键仍能调金额');
  await p.key('Enter'); await sleep(400);
  eq(await mine(p), ['raise'], '#1 回车仍确认加注');
  await p.close();
  for (const [key, code, want] of [['f', 'KeyF', 'fold'], ['c', 'KeyC', 'call'], ['r', 'KeyR', 'raise']]) {
    const q = await open(1366, 768, false, '?manual&seed=11');
    await start(q, { opp: 3, mode: 'cash' });
    await myTurn(q); await sleep(700);
    await q.key('r', 'KeyR'); await sleep(700);
    await q.key(key, code); await sleep(400);
    eq(await mine(q), [want], '#1 面板开着按 ' + key + ' 行为不变');
    await q.close();
  }
};

/* 2 双击“加注”：第二下不能改金额；面板刚打开时指针一律不接，键盘照常 */
checks[2] = async () => {
  for (const [w, h, m] of [[1366, 768, false], [1920, 1080, false], [640, 800, false], [375, 812, true], [812, 375, true]]) {
    const p = await open(w, h, m, '?manual&seed=11');
    await start(p, { opp: 3, mode: 'cash' });
    await myTurn(p); await sleep(700);
    // 两下点在同一个位置、紧挨着（放在页面里连发：经调试协议发两次点击间隔太长）
    const r = await p.eval(`(() => { const b = document.querySelector('#btnRaise').getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2;
      const tap = () => { const e = document.elementFromPoint(x, y); e.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 })); return e.id || (e.closest('button') || e).dataset.p || e.tagName; };
      tap(); const before = document.querySelector('#rpAmount').textContent; const second = tap();
      const inside = [...document.querySelectorAll('#raisePanel button, #rpSlider')].filter(e => { const q = e.getBoundingClientRect(), t = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2); return t === e || e.contains(t); }).map(e => e.id || e.dataset.p);
      return { second, before, after: document.querySelector('#rpAmount').textContent, mine: G.S.T.actions.filter(a => a.seat === 0).length, inside }; })()`);
    eq([r.after, r.mine, r.inside], [r.before, 0, []], '#2 ' + w + '×' + h + ' 双击加注: 金额不变、没提交、面板控件此刻不接指针 (第二下点到 ' + r.second + ')');
    await sleep(700);
    await p.click('#raisePanel [data-p="all"]'); await sleep(150);
    ok(await p.eval(`document.querySelector('#raisePanel [data-p="all"]').classList.contains('sel')`), '#2 ' + w + '×' + h + ' 稍后点预设照常');
    await p.close();
  }
  const p = await open(1366, 768, false, '?manual&seed=11');
  await start(p, { opp: 3, mode: 'cash' });
  await myTurn(p); await sleep(700);
  const k = await p.eval(`(() => { document.querySelector('#btnRaise').click(); const a = document.querySelector('#rpAmount').textContent;
    dispatchEvent(new KeyboardEvent('keydown', { key: '3' })); const b = document.querySelector('#rpAmount').textContent;
    document.querySelector('#raisePanel [data-p="all"]').click(); return [a !== b, document.querySelector('#raisePanel [data-p="all"]').classList.contains('sel')]; })()`);
  eq(k, [true, true], '#2 面板刚打开时键盘（数字键、按钮的键盘触发）不受影响');
  await p.close();
};

/* 3 焦点在某个按钮上时，空格只触发那个按钮 */
checks[3] = async () => {
  const run = async (focus, prep) => {
    const p = await open(1366, 768, false, '?manual&seed=11');
    await start(p, { opp: 3, mode: 'cash' });
    await myTurn(p); await sleep(700);
    if (prep) { await prep(p); await myTurn(p); await sleep(900); }
    const n = (await mine(p)).length;
    if (focus) await p.eval(`document.querySelector('${focus}').focus(); 1`);
    await SPACE(p); await sleep(400);
    const r = { acts: (await mine(p)).slice(n), armed: await p.eval('G.S.armed'), open: await p.eval(panelOpen), check: await p.eval('!!G.S.legal && G.S.legal.canCheck') };
    await p.close();
    return r;
  };
  let r = await run('#btnFold');
  eq(r.acts, ['fold'], '#3 焦点在弃牌上按空格 = 弃牌');
  r = await run('#btnCall');
  eq(r.acts, ['call'], '#3 焦点在跟注上按空格 = 跟注（一次）');
  r = await run('#btnRaise');
  eq([r.acts, r.open], [[], true], '#3 焦点在加注上按空格 = 打开加注面板');
  r = await run('#btnFold', p => p.eval(`G.act('call')`)); // 到翻牌圈，可以免费过牌
  eq([r.check, r.acts, r.armed], [true, [], 'fold'], '#3 可过牌时焦点在弃牌上按空格 = 进入弃牌确认，不是过牌');
  r = await run(null);
  eq(r.acts, ['call'], '#3 没有焦点时空格仍是跟注');
};

/* 4 庄钮不盖“小盲 / 大盲”角标，挪开后也不压别的东西 */
checks[4] = async () => {
  const OTHERS = `'.pos:not(:empty), .seat .plate, .bet b, #cards .pc, #potPill, .bubble:not(:empty), #handName, #eqBox'`;
  for (const [w, h, m] of [[375, 812, true], [375, 667, true], [568, 320, true], [667, 375, true], [812, 375, true], [640, 800, false], [1366, 768, false], [1920, 1080, false]]) {
    for (const [opp, button, lang] of [[1, 0, 'zh-CN'], [1, 1, 'en'], [5, 0, 'en'], [5, 5, 'zh-CN']]) {
      const p = await open(w, h, m, '?fast=0.25&manual&seed=11', lang);
      await start(p, { opp, mode: 'cash' }, { button });
      await myTurn(p); await sleep(900);
      const bad = await inPage(p, `return over('#dealerBtn', ${OTHERS})`);
      eq(bad.slice(0, 3), [], '#4 ' + w + '×' + h + ' 对手' + opp + ' 庄位' + button + ' ' + lang + ' 庄钮');
      if (opp === 1 && button === 0 && lang === 'zh-CN') await shot(p, '04-dealer-' + w + 'x' + h);
      await p.close();
    }
  }
};

/* 5 六人 5 个池：每个池的标签都完整可读 */
checks[5] = async () => {
  const hands = [['As Ks', 'Qs Js Ts 3d 4c'], ['7h 7d', '7s 4d 8c 9h 2s']]; // 牌型标签最长的两种：皇家同花顺 / Three of a Kind
  for (const [w, h] of [[568, 320], [667, 375], [812, 375]]) for (const lang of ['zh-CN', 'zh-TW', 'en']) for (const [hole, board] of hands) {
    const p = await open(w, h, true, '?fast=0.4&manual&seed=11', lang);
    await start(p, { opp: 5, mode: 'cash' }, { button: 3, holes: [hole, '2c 5d', 'Kc Kh', 'Qc Qh', 'Jc Jh', 'Tc Th'], board, stacks: [1500, 100, 300, 600, 900, 1200] });
    await myTurn(p); await sleep(400);
    await p.eval(`G.act('allin')`);
    await p.waitFor('G.S.D.revealed && G.S.D.board.length >= 3 && !!G.S.D.sidePots', 60000, 30);
    await sleep(650);
    const r = await inPage(p, `const spans = [...document.querySelectorAll('#sidePots span')];
      return { n: spans.filter(vis).length, name: document.querySelector('#handName').textContent,
        covered: over('#sidePots span', '#heroHud > *, #cards .pc, #potPill, .seat .plate, .seat .ava, .bet b, #dealerBtn, .bubble:not(:empty), #slots .slot, #sidePots span', 1),
        out: spans.filter(e => { const a = R(document.querySelector('#arena')), q = R(e); return q.left < a.left - 1 || q.right > a.right + 1 || q.bottom > innerHeight + .5 || e.scrollWidth > e.clientWidth + 1; }).map(tag) };`);
    const t = '#5 ' + w + '×' + h + ' ' + lang + ' 「' + r.name + '」';
    eq([r.n, r.covered.slice(0, 3), r.out.slice(0, 3)], [5, [], []], t + ' 5 个池完整可读');
    if (lang === 'en' && hole === '7h 7d' || lang === 'zh-CN' && hole === 'As Ks') await shot(p, '05-pots-' + w + 'x' + h + '-' + lang);
    await p.close();
  }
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
  done('T11 第 3 轮 Review 回归');
})().catch(e => { console.error(e); process.exit(1); });
