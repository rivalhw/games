// T6 无界面浏览器实测（CDP，真实鼠标 / 触摸输入）：1366×768 与 375×812 × 三语，打若干手（含全下、搓牌），
// 控制台零报错、无横向滚动、无文字溢出、关键元素不重叠；截图存 tests/shots/。
// 用法:  node tests/t6_browser.js              全部（桌面与竖屏 × 三语，另加横屏 en、1~5 对手版面普查、默认语言探测与附加项）
//        node tests/t6_browser.js desk zh-CN   只跑一种尺寸 / 语言（尺寸: desk port land）
// 阳性对照: node tests/t6_browser.js --mutate=overflow | error | overlap | cover | layers | quit
//   （在临时副本里故意改坏，只跑一小段，应当失败；交付文件不动）
const fs = require('fs');
const path = require('path');
const { launch, newPage, sleep } = require('./cdp');
const { ok, eq, done, mutation, HTML } = require('./load');

const SHOTS = path.join(__dirname, 'shots');
const SIZES = { desk: [1366, 768, false], port: [375, 812, true], land: [812, 375, true] };
const args = process.argv.slice(2).filter(a => !a.startsWith('--'));
// 参数 extras: 只跑语言探测与附加项；layouts: 只跑版面普查
const onlyExtras = args.length === 1 && (args[0] === 'extras' || args[0] === 'layouts');
const sizes = onlyExtras ? [] : args.filter(a => SIZES[a]).length ? args.filter(a => SIZES[a]) : ['desk', 'port'];
const isLang = a => !SIZES[a] && a !== 'extras' && a !== 'layouts';
const langs = args.filter(isLang).length ? args.filter(isLang) : ['zh-CN', 'zh-TW', 'en'];

/* 阳性对照：只改临时副本 */
let target = HTML, tmpDir = null;
const MUT = {
  overflow: '<style>.act{flex:none !important; width:88px !important} .act span{font-size:34px !important; white-space:nowrap}</style>',
  error: '<script>setTimeout(()=>{ console.error("故意的错误"); }, 200)</script>',
  overlap: '<style>#potArea{margin-top:-70px !important}</style>',
  cover: '<style>#raisePanel{position:fixed !important; right:8px; bottom:150px; width:420px !important; background:#000}</style>', // 复现修过的缺陷：加注面板盖住牌桌
  layers: ['g.mini{display:none;}', ''], // 复现：大小两层牌面叠在一起
  quit: ['if (S !== st) return; // 确认框开着时返回了菜单', ''], // 复现：摊牌时返回菜单抛异常
};
if (mutation()) {
  const name = mutation() === 'default' ? 'overflow' : mutation();
  if (!MUT[name]) throw new Error('unknown mutation ' + name);
  tmpDir = path.join(__dirname, '.tmp');
  fs.mkdirSync(tmpDir, { recursive: true });
  target = path.join(tmpDir, 'mutant-' + name + '.html');
  const [from, to] = Array.isArray(MUT[name]) ? MUT[name] : ['</body>', MUT[name] + '</body>'];
  const src = fs.readFileSync(HTML, 'utf8');
  if (!src.includes(from)) throw new Error('mutation target not found: ' + from);
  fs.writeFileSync(target, src.replace(from, () => to));
  console.log('[阳性对照] 故意改坏: ' + name);
}

/* 页面内的版面检查 */
const AUDIT = `(() => {
  const out = [], vw = innerWidth, vh = innerHeight;
  const seen = e => e.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  const name = e => (e.id ? '#' + e.id : e.tagName.toLowerCase() + (e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\\s+/)[0] : ''));
  const sw = Math.max(document.documentElement.scrollWidth, document.body.scrollWidth);
  if (sw > vw) out.push('横向滚动 ' + sw + '>' + vw);
  for (const e of document.querySelectorAll('.overlay:not(.off), .scroll, #app'))
    if (seen(e) && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX !== 'hidden' && e.id !== 'app') out.push('容器横向滚动 ' + name(e));
  const open = [...document.querySelectorAll('.overlay:not(.off)')];
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let n;
  while ((n = walk.nextNode())) {
    const s = n.textContent.trim(), e = n.parentElement;
    if (!s || !e || e.closest('svg,script,style') || !seen(e)) continue;
    if (open.length && !e.closest('.overlay,#banner,#toast,.pop')) continue; // 弹层盖住的不查
    const range = document.createRange(); range.selectNodeContents(n);
    const r = range.getBoundingClientRect();
    if (!r.width) continue;
    const label = name(e) + ' "' + s.slice(0, 24) + '"';
    const scroller = e.closest('.scroll,#menu');
    if (r.left < -1 || r.right > vw + 1) out.push('超出视口(横) ' + label);
    if (!scroller && (r.top < -1 || r.bottom > vh + 1)) out.push('超出视口(纵) ' + label);
    const box = e.closest('button,.plate,.tile,.bubble,#potPill,#topInfo span,#handName,#eqBox,.stat,.rankRow,.dlg,.odds,.bet b,#banner .bs,#toast');
    if (box) {
      const b = box.getBoundingClientRect();
      if (r.left < b.left - 1.5 || r.right > b.right + 1.5) out.push('超出容器 ' + label + ' @' + name(box) + ' ' + Math.round(r.width) + '>' + Math.round(b.width));
    }
    for (let p = e; p && p !== document.body; p = p.parentElement) {
      const cs = getComputedStyle(p);
      if (cs.overflowX !== 'hidden' || p.id === 'bg') continue;
      const pr = p.getBoundingClientRect(); // 只看文字本身有没有出框（扫光等装饰伪元素不算）
      if (r.left < pr.left - 1.5 || r.right > pr.right + 1.5) { out.push('被截断 ' + label + ' @' + name(p)); break; }
    }
  }
  // 牌面分大牌层和小牌层：任何一张牌同一时刻只显示一层
  for (const svg of document.querySelectorAll('svg')) {
    const layers = svg.querySelectorAll(':scope > g.full, :scope > g.mini');
    if (layers.length !== 2) continue;
    const on = [...layers].filter(g => getComputedStyle(g).display !== 'none').length;
    if (on !== 1) { out.push('牌面显示了 ' + on + ' 层 ' + name(svg.parentElement)); break; }
  }
  // 可点的控件至少 44px
  for (const b of document.querySelectorAll('button,input[type=range],summary')) {
    if (!seen(b) || (open.length && !b.closest('.overlay,.pop'))) continue;
    const r = b.getBoundingClientRect();
    if (r.width && (r.width < 43.5 || r.height < 43.5)) out.push('触控目标过小 ' + name(b) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height));
  }
  // 加注面板打开时：不许盖住自己的底牌（和其他元素的重叠在下面一起查）
  const rp = document.querySelector('#raisePanel');
  if (window.G.S && !open.length && !rp.classList.contains('hide')) {
    const r = rp.getBoundingClientRect(), mine = [...document.querySelectorAll('#cards .pc[data-key^="h0"]')].map(e => e.getBoundingClientRect());
    if (mine.some(m => Math.min(r.right, m.right) - Math.max(r.left, m.left) > 4 && Math.min(r.bottom, m.bottom) - Math.max(r.top, m.top) > 4)) out.push('加注面板盖住底牌');
  }
  // 牌桌上的关键元素两两不重叠
  if (window.G.S && !open.length) {
    const items = [];
    const add = (tag, group, e) => { if (e && seen(e)) { const r = e.getBoundingClientRect(); if (r.width > 1 && r.height > 1) items.push({ tag, group, r }); } };
    document.querySelectorAll('.seat').forEach(s => { if (s.classList.contains('out')) return; add('名牌' + s.dataset.i, 'plate', s.querySelector('.plate')); add('头像' + s.dataset.i, 'ava' + s.dataset.i, s.querySelector('.ava')); });
    document.querySelectorAll('#cards .pc[data-key^="b"]').forEach(c => add('公共牌' + c.dataset.key, 'board', c));
    document.querySelectorAll('#cards .pc[data-key^="h0"]').forEach(c => add('我的牌', 'hero', c));
    document.querySelectorAll('#bets .bet').forEach(b => add('注码' + b.dataset.i, 'bet' + b.dataset.i, b.firstElementChild ? b : null));
    add('底池', 'pot', document.querySelector('#potPill'));
    add('牌型', 'hud', document.querySelector('#handName'));
    add('胜率', 'hud', document.querySelector('#eqBox'));
    add('庄钮', 'dealer', document.querySelector('#dealerBtn'));
    add('加注面板', 'panel', document.querySelector('#raisePanel:not(.hide)'));
    document.querySelectorAll('#turnRow .act, #preBtn, #btnNext').forEach(b => add('按钮' + (b.id || ''), 'btn', b));
    add('顶栏', 'top', document.querySelector('#topbar'));
    for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) {
      const a = items[i], b = items[j];
      if (a.group === b.group) continue;
      if ((a.group === 'plate' && b.group.startsWith('ava')) && a.tag.slice(2) === b.tag.slice(2)) continue;
      if ((b.group === 'plate' && a.group.startsWith('ava')) && a.tag.slice(2) === b.tag.slice(2)) continue;
      const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left), h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
      if (w > 4 && h > 4) out.push('重叠 ' + a.tag + ' × ' + b.tag + ' ' + Math.round(w) + 'x' + Math.round(h));
    }
  }
  return out;
})()`;

const problems = new Map();
async function audit(p, where) {
  await sleep(450); // 等过渡结束
  // 发牌 / 翻牌还在飞的时候量位置没有意义：等有限时长的动画放完
  try {
    await p.waitFor('!document.getAnimations().some(a => a.playState === "running" && a.effect && a.effect.target && a.effect.target.closest && a.effect.target.closest("#cards,#fly") && a.effect.getComputedTiming().iterations !== Infinity)', 8000);
  } catch (e) { /* 超时就照量，有问题会报出来 */ }
  const list = await p.eval(AUDIT);
  for (const m of list) if (!problems.has(where.split(' ')[0] + ' ' + where.split(' ')[1] + ' ' + m)) problems.set(where.split(' ')[0] + ' ' + where.split(' ')[1] + ' ' + m, where);
  ok(!list.length, where + ': ' + list.slice(0, 6).join(' | '));
}

const STATE = '(()=>{const S=G.S;return S?{hand:S.T.handNo,pot:G.DZ.potTotal(S.T),stacks:S.T.seats.map(s=>s.stack),board:S.D.board.join(),street:S.T.street,toAct:S.T.toAct}:null})()';
const WAIT_TURN = '!!(G.S && (G.S.turnResolve || G.S.nextResolve || !document.querySelector("#squeeze").classList.contains("off") || !document.querySelector("#result").classList.contains("off")))';
const where = () => `(!G.S ? 'none' : G.S.turnResolve ? 'turn' : G.S.nextResolve ? 'next' : !document.querySelector('#squeeze').classList.contains('off') ? 'squeeze' : !document.querySelector('#result').classList.contains('off') ? 'result' : 'other')`;

/* 二次确认按钮有 3.2 秒时限；机器忙时可能“查到已点亮、点下去时已过期”，所以点到动作真的提交为止 */
async function confirmClick(p, sel) {
  for (let i = 0; i < 6; i++) {
    if (!await p.eval('!!(G.S && G.S.turnResolve)')) return;
    await p.click(sel);
    await sleep(200); // 进入待确认后 350ms 内的再次点击会被忽略
  }
  throw new Error('二次确认点了 6 次仍未提交: ' + sel);
}

async function run(p, size, lang) {
  const tag = size + ' ' + lang;
  // 截图偶尔被卡住时记为失败，但不打断后面的功能检查
  const shot = async n => {
    try { await p.shot(path.join(SHOTS, size + '-' + lang + '-' + n + '.png')); }
    catch (e) { ok(false, tag + ' 截图失败 ' + n + ': ' + e.message); }
  };
  const t0 = Date.now();
  const [w, h, mobile] = SIZES[size];
  await p.viewport(w, h, mobile);
  const Q = '?fast=0.25&manual&seed=11';
  await p.goto(target, Q);
  await p.eval(`localStorage.clear(); localStorage.setItem('tx_fx','1'); 1`);
  await p.goto(target, Q);
  p.errors.length = 0;

  /* ---- 菜单 ---- */
  await p.click('#menuLang [data-lang="' + lang + '"]');
  eq(await p.eval('[document.documentElement.lang, G.lang, localStorage.getItem("tx_lang")]'), [lang, lang, lang], tag + ' 菜单切换语言');
  await audit(p, tag + ' 菜单');
  await shot('01-menu');
  await p.click('#btnRules');
  await audit(p, tag + ' 规则弹层');
  await shot('02-rules');
  await p.click('#rulesOv [data-close]');
  await p.click('#btnStats');
  await audit(p, tag + ' 战绩弹层');
  await p.click('#statsOv [data-close]');
  await p.click('.tile[data-mode="cash"]');
  await p.click('#oppChips [data-n="5"]');
  await p.click('#diffChips [data-d="mid"]');
  await p.click('#btnStart');
  eq(await p.eval('G.S.T.seats.length'), 6, tag + ' 开局 6 人');
  await p.eval(`G.forceAI('call'); 1`);

  /* ---- 第 1 手：过牌 / 跟注打到底 ---- */
  await p.waitFor(WAIT_TURN, 60000);
  await sleep(500);
  await audit(p, tag + ' 首次行动');
  await shot('03-preflop');
  let turns = 0, flopShot = false;
  for (;;) {
    await p.waitFor(WAIT_TURN, 60000);
    const at = await p.eval(where());
    if (at === 'next') break;
    ok(at === 'turn', tag + ' 第1手应轮到我, 实为 ' + at);
    if (at !== 'turn') break;
    const st = await p.eval('G.S.T.street');
    if (st === 'flop' && !flopShot) { flopShot = true; await sleep(700); await audit(p, tag + ' 翻牌圈'); await shot('04-flop'); }
    await p.click('#btnCall');
    if (++turns > 8) break;
    await sleep(120);
  }
  await sleep(900);
  await audit(p, tag + ' 第1手结束');
  await shot('05-showdown');
  eq(await p.eval('G.S.history.length'), 1, tag + ' 历史记录 1 手');

  /* ---- 第 2 手：加注面板、局中换语言、预选、弃牌确认 ---- */
  await p.click('#btnNext');
  await p.waitFor(WAIT_TURN + ' && G.S.T.handNo===2', 60000);
  await sleep(400);
  await p.click('#btnRaise');
  await audit(p, tag + ' 加注面板');
  await shot('06-raise');
  await p.click('#raisePanel [data-p="1"]');
  const amt = await p.eval('document.querySelector("#rpAmount").textContent');
  ok(/\d/.test(amt), tag + ' 满池金额 ' + amt);
  await p.click('#raisePanel [data-p="0.5"]');

  if (!mobile) { // 键盘：R 开面板，3 = 满池，Esc 关闭
    await p.key('Escape');
    ok(await p.eval('document.querySelector("#raisePanel").classList.contains("hide")'), tag + ' Esc 关闭加注面板');
    await p.key('r', 'KeyR');
    ok(await p.eval('!document.querySelector("#raisePanel").classList.contains("hide")'), tag + ' R 打开加注面板');
    await p.key('3', 'Digit3');
    eq(await p.eval('document.querySelector("#rpAmount").textContent'), amt, tag + ' 数字键 3 = 满池');
    await p.key('1', 'Digit1');
  }

  // 局中切换语言：状态不变、文字跟着换
  const before = await p.eval(STATE);
  const other = lang === 'en' ? 'zh-TW' : 'en';
  await p.click('#rpClose');
  const callText = await p.eval('document.querySelector("#btnCall span").textContent');
  await p.click('#btnLang');
  await p.click('#langPop [data-lang="' + other + '"]');
  eq(await p.eval(STATE), before, tag + ' 换语言后牌局状态不变');
  eq(await p.eval('[document.documentElement.lang, document.title]'), [other, await p.eval(`G.I18N.dict['${other}']['app.title']`)], tag + ' lang 与标题跟着换');
  ok(await p.eval('document.querySelector("#btnCall span").textContent') !== callText, tag + ' 按钮文字已换');
  await audit(p, tag + ' 局中换语言');
  await p.click('#btnLang');
  await p.click('#langPop [data-lang="' + lang + '"]');
  eq(await p.eval('document.querySelector("#btnCall span").textContent'), callText, tag + ' 换回原语言');

  await p.click('#btnRaise');
  await p.click('#raisePanel [data-p="0.5"]');
  await p.click('#rpOk');
  await p.waitFor('!G.S.turnResolve', 20000);
  ok(await p.eval('G.S.T.actions.some(a=>a.seat===0 && (a.type==="raise"||a.type==="bet"))'), tag + ' 加注已执行');
  // 之后：有免费过牌时试“弃牌二次确认”，否则跟注
  let testedFold = false;
  for (let i = 0; i < 10; i++) {
    await p.waitFor(WAIT_TURN, 60000);
    if (await p.eval(where()) !== 'turn') break;
    if (!testedFold && await p.eval('G.S.legal.canCheck')) {
      testedFold = true;
      await p.click('#btnFold');
      ok(await p.eval('!!G.S.turnResolve && !G.S.T.seats[0].folded'), tag + ' 可过牌时弃牌需二次确认');
      await audit(p, tag + ' 弃牌确认');
      await shot('07-confirm-fold');
      await confirmClick(p, '#btnFold');
      await p.waitFor('G.S.T.seats[0].folded || G.S.T.street==="done"', 10000);
      ok(true, tag + ' 第二次点击才弃牌');
    } else await p.click('#btnCall');
    await sleep(120);
  }
  await p.waitFor('!!G.S.nextResolve', 60000);

  /* ---- 第 3 手：全下（二次确认）→ 河牌搓牌（真实拖动） ---- */
  await p.eval(`for (let i=0;i<G.S.T.seats.length;i++) G.S.T.seats[i].stack = 2000; 1`);
  await p.click('#btnNext');
  await p.waitFor(WAIT_TURN + ' && G.S.T.handNo===3', 60000);
  await sleep(300);
  await p.click('#btnRaise');
  await p.click('#raisePanel [data-p="all"]');
  await p.click('#rpOk');
  ok(await p.eval('!!G.S.turnResolve && !G.S.T.seats[0].allIn'), tag + ' 全下需二次确认');
  await audit(p, tag + ' 全下确认');
  if (await p.eval('document.querySelector("#raisePanel").classList.contains("hide")')) await p.click('#btnRaise');
  await confirmClick(p, '#rpOk');
  await p.waitFor('!document.querySelector("#squeeze").classList.contains("off")', 60000);
  await sleep(500);
  await audit(p, tag + ' 搓牌界面');
  const box = await p.eval('(()=>{const r=document.querySelector("#sqCard").getBoundingClientRect();return{l:r.left,t:r.top,w:r.width,h:r.height}})()');
  const from = { x: box.l + box.w * .12, y: box.t + box.h * .96 };
  const mid = { x: box.l + box.w * .42, y: box.t + box.h * .52 };
  const boardBefore = await p.eval('G.S.D.board.length');
  eq(boardBefore, 4, tag + ' 搓牌时河牌尚未公开');
  await p.drag(from, mid, { release: false });
  await sleep(150);
  ok(await p.eval('getComputedStyle(document.querySelector("#sqCard .sqFlap")).display==="block" && !document.querySelector("#sqCard").classList.contains("done")'), tag + ' 拖动中掀起牌角');
  await shot('08-squeeze');
  await p.release(mid);
  await sleep(500);
  ok(await p.eval('!document.querySelector("#sqCard").classList.contains("done") && !document.querySelector("#squeeze").classList.contains("off")'), tag + ' 半途松手回弹不开牌');
  await p.drag(from, { x: box.l + box.w * .8, y: box.t - box.h * .1 });
  await p.waitFor('document.querySelector("#squeeze").classList.contains("off")', 15000);
  await sleep(350);
  await shot('09-allin-result');
  await p.waitFor('!!G.S.nextResolve || !document.querySelector("#result").classList.contains("off")', 60000);
  await sleep(400);
  if (await p.eval(where()) === 'result') {
    await audit(p, tag + ' 补码弹层');
    await shot('10-bust');
    await p.click('#resMain');
    await p.waitFor('!!G.S.nextResolve', 20000);
  }
  await audit(p, tag + ' 第3手结束');

  /* ---- 第 4 手：指定皇家同花顺，用“直接开牌”，看大牌庆祝 ---- */
  await p.eval(`for (let i=0;i<G.S.T.seats.length;i++) G.S.T.seats[i].stack = 2000;
    G.rig({ holes: [G.DZ.parseCards('As Ks'), G.DZ.parseCards('9c 9d'), G.DZ.parseCards('Ah Ad'), G.DZ.parseCards('7h 6h'), G.DZ.parseCards('Kd Kc'), G.DZ.parseCards('2c 3d')], board: G.DZ.parseCards('Qs Js 4h 5d Ts') }); 1`);
  await p.click('#btnNext');
  await p.waitFor(WAIT_TURN + ' && G.S.T.handNo===4', 60000);
  await sleep(300);
  await p.click('#btnRaise');
  await p.click('#raisePanel [data-p="all"]');
  await p.click('#rpOk');
  await confirmClick(p, '#rpOk');
  await p.waitFor('G.S.D.revealed && G.S.D.board.length>=3', 60000);
  await audit(p, tag + ' 全下亮牌');
  await shot('11-allin-reveal');
  await p.waitFor('!document.querySelector("#squeeze").classList.contains("off")', 60000);
  await sleep(300);
  await p.click('#sqOpen');
  await p.waitFor('document.querySelector("#banner").classList.contains("t3") && G.FX.count > 50', 30000, 30);
  ok(true, tag + ' 皇家同花顺: 三级横幅 + 全屏粒子');
  await sleep(700); // 等横幅入场过渡放完再截图
  await shot('12-royal');
  await audit(p, tag + ' 大牌横幅');
  await p.waitFor('!!G.S.nextResolve', 60000);
  await p.waitFor('!G.FX.running', 30000);
  ok(true, tag + ' 粒子结束后 rAF 停止');

  /* ---- 历史 / 返回菜单 ---- */
  if (mobile && size === 'port') { await p.click('#btnMore'); await audit(p, tag + ' 更多菜单'); await p.click('#morePop [data-go="btnHistory"]'); }
  else await p.click('#btnHistory');
  await p.click('#histBody summary');
  await audit(p, tag + ' 历史弹层');
  await shot('13-history');
  await p.click('#histOv [data-close]');
  await p.click('#btnMenu');
  await audit(p, tag + ' 返回确认');
  await p.click('#btnNo');
  ok(await p.eval('!!G.S'), tag + ' 取消后仍在牌局');
  await p.click('#btnMenu');
  await p.click('#btnYes');
  await p.waitFor('!G.S && getComputedStyle(document.querySelector("#menu")).visibility==="visible" && document.querySelector("#confirmOv").classList.contains("off")', 20000);
  await sleep(600);
  await p.click('#btnStats');
  ok(await p.eval(`document.querySelector('#statsBody b').textContent === '4'`), tag + ' 战绩总手数 4');
  await shot('14-stats');
  await p.click('#statsOv [data-close]');

  /* ---- 锦标赛：拿冠军 / 出局排名（发牌用指定牌，真实点击全下） ---- */
  for (const [hero, v1, v2, file] of [['As Ah', '2c 7d', '3c 8d', '15-champion'], ['2c 7d', 'As Ah', 'Ks Kh', '16-eliminated']]) {
    await p.click('.tile[data-mode="tourney"]');
    await p.click('#oppChips [data-n="2"]');
    // 指定牌必须在第一手发出去之前放好，所以开局和指定牌放在同一次脚本里（开局按钮的真实点击前面已测过）
    await p.eval(`(() => { document.querySelector('#btnStart').click(); G.forceAI('call'); const c = s => G.DZ.parseCards(s); G.rig({ button: 0, holes: [c('${hero}'), c('${v1}'), c('${v2}')], board: c('Ac Kd 9h 5s 4c') }); })()`);
    await p.waitFor('!!(G.S && G.S.turnResolve)', 60000);
    eq(await p.eval('[G.S.T.mode, G.S.T.seats.map(s=>s.stack+s.bet)]'), ['tourney', [1500, 1500, 1500]], tag + ' 锦标赛开局筹码相等');
    await sleep(300);
    await p.click('#btnRaise');
    await p.click('#raisePanel [data-p="all"]');
    await p.click('#rpOk');
    await confirmClick(p, '#rpOk');
    await p.waitFor('!document.querySelector("#squeeze").classList.contains("off")', 60000);
    await p.click('#sqOpen');
    await p.waitFor('!document.querySelector("#result").classList.contains("off")', 60000);
    await sleep(500);
    const [title, sub] = await p.eval('[document.querySelector("#resTitle").textContent, document.querySelector("#resSub").textContent]');
    const dict = `G.I18N.dict['${lang}']`;
    if (file === '15-champion') eq(title, await p.eval(dict + "['res.champion']"), tag + ' 冠军画面');
    else ok(await p.eval(`[2,3].some(n => G.I18N.format('${lang}', 'res.place', {n}) === ${JSON.stringify(title)})`), tag + ' 出局排名画面: ' + title + ' / ' + sub);
    await audit(p, tag + ' ' + file);
    await shot(file);
    await p.click('#resAlt');
    await p.waitFor('!G.S && getComputedStyle(document.querySelector("#menu")).visibility==="visible"', 20000);
    await sleep(400);
  }

  eq(p.errors.slice(0, 6), [], tag + ' 控制台零报错');
  console.log(tag + ' 用时 ' + Math.round((Date.now() - t0) / 1000) + 's');
}

/* 版面普查：三种尺寸 × 1~5 个对手（英文最长），首次行动 / 加注面板 / 打到摊牌各查一遍 */
async function layouts(p) {
  for (const [size, [w, h, mobile]] of Object.entries(SIZES)) {
    await p.viewport(w, h, mobile);
    await p.goto(target, '?fast=0.25&manual&seed=3');
    await p.eval(`localStorage.clear(); localStorage.setItem('tx_fx','1'); localStorage.setItem('tx_lang','en'); 1`);
    await p.goto(target, '?fast=0.25&manual&seed=3');
    p.errors.length = 0;
    for (let n = 1; n <= 5; n++) {
      const tag = size + ' en' + n;
      try {
        await p.eval(`G.newGame({opp:${n},mode:'cash',diff:'mid'}); G.forceAI('call'); 1`);
        await p.waitFor('!!(G.S && G.S.turnResolve)', 60000);
        eq(await p.eval('G.S.T.seats.length'), n + 1, tag + ' 人数');
        await sleep(500);
        await audit(p, tag + ' 首次行动');
        // 所有座位同时摆上大额注码，一次把每个注位都量到（量完还原）
        await p.eval(`G.S.D.seats.forEach(s => { s.keep = s.bet; s.bet = 19800; }); G.setLang('en'); 1`);
        await audit(p, tag + ' 全员下注');
        await p.shot(path.join(SHOTS, size + '-en-31-bets' + n + '.png'));
        await p.eval(`G.S.D.seats.forEach(s => { s.bet = s.keep; }); G.setLang('en'); 1`);
        await p.click('#btnRaise');
        await audit(p, tag + ' 加注面板');
        await p.click('#rpClose');
        for (let i = 0; i < 8; i++) {
          await p.waitFor('!!(G.S.turnResolve || G.S.nextResolve)', 60000);
          if (await p.eval('!!G.S.nextResolve')) break;
          await p.click('#btnCall');
          await sleep(120);
        }
        await sleep(900);
        await audit(p, tag + ' 摊牌');
        await p.shot(path.join(SHOTS, size + '-en-30-opp' + n + '.png'));
      } catch (e) { ok(false, tag + ' 中断: ' + e.message); }
    }
    eq(p.errors.slice(0, 6), [], size + ' 版面普查控制台零报错');
  }
}

/* 阳性对照用的短流程：开局、首次行动、打开加注面板 */
async function quick(p) {
  await p.viewport(1366, 768, false);
  await p.goto(target, '?fast=0.25&manual&seed=11');
  await p.eval(`localStorage.clear(); localStorage.setItem('tx_fx','1'); localStorage.setItem('tx_lang','zh-CN'); 1`);
  await p.goto(target, '?fast=0.25&manual&seed=11');
  await p.click('#oppChips [data-n="5"]');
  await p.click('#btnStart');
  await p.eval(`G.forceAI('call'); 1`);
  await p.waitFor('!!(G.S && G.S.turnResolve)', 60000);
  await sleep(500);
  await audit(p, 'desk zh-CN 首次行动');
  await p.click('#btnRaise');
  await audit(p, 'desk zh-CN 加注面板');
  eq(p.errors.slice(0, 6), [], '控制台零报错');
}

/* 浏览器默认语言（不设 tx_lang 时） */
async function detect(p) {
  await p.viewport(1366, 768, false);
  await p.goto(target, '?fast');
  await p.eval('localStorage.clear(); 1');
  for (const [accept, want] of [['zh-TW,zh', 'zh-TW'], ['zh-HK,en', 'zh-TW'], ['zh-CN,zh,en', 'zh-CN'], ['en-US,en', 'en'], ['fr-FR,fr', 'en']]) {
    await p.language(accept);
    await p.goto(target, '?fast&a=' + want);
    eq(await p.eval('[navigator.languages[0], document.documentElement.lang]'), [accept.split(',')[0], want], '默认语言随浏览器 ' + accept);
  }
  await p.click('#menuLang [data-lang="zh-CN"]');
  await p.goto(target, '?fast&b=1');
  eq(await p.eval('document.documentElement.lang'), 'zh-CN', '手动选择优先于浏览器语言');
}

/* 摊牌时返回菜单：确认框开着时流程停在半路，回到菜单后不能报错、不能留下横幅和粒子 */
async function quitShowdown(p) {
  await p.viewport(1366, 768, false);
  await p.goto(target, '?fast=0.5&seed=11');
  await p.eval(`localStorage.clear(); localStorage.setItem('tx_fx','1'); localStorage.setItem('tx_lang','zh-CN'); 1`);
  await p.goto(target, '?fast=0.5&seed=11');
  p.errors.length = 0;
  await p.eval(`(() => { const c = s => G.DZ.parseCards(s); G.newGame({ opp: 3, mode: 'cash' }); G.forceAI('call');
    G.rig({ button: 0, holes: [c('2c 7d'), c('As Ah'), c('3c 8d'), c('4c 6d')], board: c('Ac Kd 9h 5s 2d') });
    window.__t = setInterval(() => { if (!G.S) return;
      if (G.S.phase === 'show') { clearInterval(window.__t); document.querySelector('#btnMenu').click(); window.__armed = 1; return; }
      if (G.S.turnResolve) G.act('allin'); else if (!document.querySelector('#squeeze').classList.contains('off')) document.querySelector('#sqOpen').click(); }, 15); })()`);
  await p.waitFor('window.__armed === 1', 60000, 30);
  await sleep(2500);
  await p.click('#btnYes');
  await sleep(1500);
  eq(await p.eval(`[!!G.S, document.querySelector('#banner').classList.contains('show'), G.FX.count, document.querySelectorAll('#cards .pc').length]`), [false, false, 0, 0], '摊牌时返回菜单: 没有残留的横幅 / 粒子 / 牌');
  eq(p.errors.slice(0, 3).map(e => e.slice(0, 120)), [], '摊牌时返回菜单: 控制台零报错');
}

/* 预选“过牌 / 弃牌”、键盘 F/C、系统“减少动态效果”下仍默认开特效 */
async function extras(p) {
  await p.viewport(1366, 768, false);
  await p.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await p.goto(target, '?manual&seed=5');
  await p.eval('localStorage.clear(); localStorage.setItem("tx_lang","zh-CN"); 1');
  await p.goto(target, '?manual&seed=5');
  p.errors.length = 0;
  eq(await p.eval('[document.body.classList.contains("lite"), !!document.querySelector("#fxHint")]'), [false, false], '系统减少动态效果: 仍默认开特效，没有提示条');
  await p.click('#menuFx'); // 下面接着测“关掉特效后没有粒子”
  eq(await p.eval('[document.body.classList.contains("lite"), localStorage.getItem("tx_fx")]'), [true, '0'], '手动关特效并记住');
  await audit(p, 'desk zh-CN 减少动效菜单');
  await p.shot(path.join(SHOTS, 'desk-zh-CN-20-reduced-motion-menu.png'));
  await p.click('#oppChips [data-n="3"]');
  await p.click('#btnStart');
  await p.eval(`G.forceAI('call'); 1`);
  await p.waitFor('!!G.S && G.S.T.handNo===1 && !G.S.turnResolve && !document.querySelector("#preBtn").classList.contains("hide")', 30000, 20)
    .then(async () => {
      await p.click('#preBtn');
      ok(await p.eval('G.S.pre === true'), '预选已勾上');
      await p.waitFor('G.S.T.actions.some(a=>a.seat===0 && (a.type==="fold"||a.type==="check"))', 30000);
      ok(true, '预选: 轮到我时自动过牌 / 弃牌');
    }, e => ok(false, '没等到可预选的时机: ' + e.message));
  eq(await p.eval('G.FX.count'), 0, '关特效时没有粒子');
  await p.click('#btnMenu');
  await p.click('#btnYes');
  await sleep(500);
  await p.click('#menuFx');
  eq(await p.eval('[document.body.classList.contains("lite"), localStorage.getItem("tx_fx")]'), [false, '1'], '重新开启特效并记住');
  // 搓牌超时自动开牌（不带 ?manual）：任何情况下都不能卡住流程
  await p.goto(target, '?fast=0.25&seed=5');
  await p.eval(`(() => { document.querySelector('#btnStart').click(); G.forceAI('call'); })()`);
  await p.waitFor('!!(G.S && G.S.turnResolve)', 30000);
  // 这一段不带 ?manual，二次确认有时限：用页面内点击，机器忙也不会过期
  await p.eval(`(() => { const q = s => document.querySelector(s); q('#btnRaise').click(); q('#raisePanel [data-p="all"]').click(); q('#rpOk').click(); setTimeout(() => q('#rpOk').click(), 450); })()`);
  await p.waitFor('!document.querySelector("#squeeze").classList.contains("off")', 60000);
  await p.waitFor('document.querySelector("#squeeze").classList.contains("off")', 30000);
  ok(true, '搓牌没人理会时超时自动开牌');
  await p.goto(target, '?manual&seed=5');
  // 二次确认几秒后自动撤销（不带 ?manual 才有）
  await p.goto(target, '?fast=0.25&seed=5');
  await p.eval(`(() => { document.querySelector('#btnStart').click(); G.forceAI('call'); })()`);
  await p.waitFor('!!(G.S && G.S.turnResolve)', 30000);
  await p.click('#btnRaise');
  await p.click('#raisePanel [data-p="all"]');
  await p.click('#rpOk');
  await p.waitFor('G.S.armed === null && !!G.S.turnResolve && !G.S.T.seats[0].allIn', 30000);
  ok(true, '全下确认过期后撤销，不会自己提交');
  await p.goto(target, '?manual&seed=5');
  // 键盘跟注 / 弃牌
  await p.click('#btnStart');
  await p.eval(`G.forceAI('call'); 1`);
  await p.waitFor('!!(G.S && G.S.turnResolve)', 30000);
  await p.key('c', 'KeyC');
  await p.waitFor('G.S.T.actions.some(a=>a.seat===0 && (a.type==="call"||a.type==="check"))', 15000);
  ok(true, '键盘 C 跟注 / 过牌');
  await p.waitFor('!!(G.S.turnResolve || G.S.nextResolve)', 60000);
  if (await p.eval('!!G.S.turnResolve')) {
    for (let i = 0; i < 6 && await p.eval('!!G.S.turnResolve'); i++) { await p.key('f', 'KeyF'); await sleep(400); }
    await p.waitFor('G.S.T.seats[0].folded', 15000);
    ok(true, '键盘 F 弃牌');
  }
  await p.send('Emulation.setEmulatedMedia', { features: [] });
  eq(p.errors.slice(0, 6), [], '附加项控制台零报错');
}

const combos = sizes.flatMap(s => langs.map(l => [s, l]));
if (!args.length) combos.push(['land', 'en']); // 全量时另跑一遍手机横屏

(async () => {
  const browser = await launch();
  try {
    if (mutation() === 'quit') await quitShowdown(await newPage(browser));
    else if (mutation()) await quick(await newPage(browser));
    else for (const [size, lang] of combos) {
      const p = await newPage(browser); // 每组一个新标签页，前一组卡住不连累后面
      try { await run(p, size, lang); }
      catch (e) {
        ok(false, size + ' ' + lang + ' 中断: ' + e.message);
        try { await p.shot(path.join(SHOTS, 'fail-' + size + '-' + lang + '.png')); console.log('  ' + await p.eval(where())); } catch (x) { /* 页面已不可用 */ }
        if (p.errors.length) console.log('  ' + p.errors.slice(0, 5).join('\n  '));
      }
      await p.close();
    }
    if (!mutation() && (!args.length || args.includes('layouts'))) await layouts(await newPage(browser));
    if (!mutation() && (!args.length || args.includes('extras'))) {
      await detect(await newPage(browser));
      await quitShowdown(await newPage(browser));
      await extras(await newPage(browser));
    }
  } finally {
    await browser.close();
    if (tmpDir) fs.rmSync(tmpDir, { recursive: true, force: true });
  }
  if (problems.size) { console.log('版面问题汇总 (' + problems.size + '):'); for (const [m, w] of [...problems].slice(0, 60)) console.log('  ' + m + '   [' + w + ']'); }
  done('T6 浏览器实测');
})().catch(e => { console.error(e); process.exit(1); });
