// T3 引擎对打（随机合法动作 1 万手 + AI 1 万手）与定向场景（断言到具体金额）。
// 阳性对照: node tests/t3_engine.js --mutate=rem | reopen | refund | headsup | pots | shortbb
const { loadLogic, ok, eq, done } = require('./load');
const DZ = loadLogic({
  shortbb: ["T.currentBet = T.bb; // 大盲不足额时", "T.currentBet = Math.max(...T.seats.map(s => s.bet)); // 大盲不足额时"],
  rem: ["amount: share + (k === 0 ? rem : 0)", "amount: share"],
  reopen: ["T.currentBet - s.actedAt >= T.minRaise", "T.currentBet - s.actedAt > 0"],
  refund: ["s.stack += back; s.bet -= back; s.total -= back;", "s.bet -= back; s.total -= back;"],
  headsup: ["T.sbSeat = nAlive === 2 ? T.button : nextSeat(T, T.button, alive);\n    T.bbSeat", "T.sbSeat = nextSeat(T, T.button, alive);\n    T.bbSeat"],
  pots: ["for (const s of S) amount += Math.max(0, Math.min(s.total, lv) - prev);", "for (const s of S) if (!s.folded) amount += Math.max(0, Math.min(s.total, lv) - prev);"],
});

const C = s => DZ.parseCards(s);
const sum = a => a.reduce((x, y) => x + y, 0);
const table = (stacks, extra = {}) => DZ.createTable({ sb: 10, bb: 20, buyIn: 2000, ...extra, players: stacks.map(stack => ({ stack, ai: true })) });
const stacks = T => T.seats.map(s => s.stack);
const rng = DZ.seededU32(7);
/* 依次执行动作: 'f' 'x' 'c' 'a' 或数字(加到) */
function run(T, list) {
  const ev = [];
  for (const a of list) {
    const action = typeof a === 'number' ? { type: 'raise', to: a } : { type: { f: 'fold', x: 'check', c: 'call', a: 'allin' }[a] };
    ev.push(...DZ.act(T, action));
  }
  return ev;
}
function scenario(name, fn) {
  try { fn(); } catch (e) { ok(false, name + ' 抛错: ' + e.message); }
}

/* ---------- 定向场景 ---------- */
scenario('多人边池', () => {
  // 座位 2 庄家先行动 / 0 小盲 / 1 大盲。短码 AA 拿主池，中码 KK 拿边池
  const T = table([100, 300, 500]);
  DZ.startHand(T, rng, { button: 2, holes: [C('As Ah'), C('Ks Kh'), C('Qs Qh')], board: C('2c 7d 9h 3s 4c') });
  eq([T.sbSeat, T.bbSeat, T.toAct], [0, 1, 2], '庄盲位置与首个行动者');
  const ev = run(T, ['a', 'a', 'a']);
  const sd = ev.find(e => e.t === 'showdown');
  eq(sd.pots.map(p => [p.amount, p.winners.map(w => w.seat)]), [[300, [0]], [400, [1]]], '主池 300 给座位 0，边池 400 给座位 1');
  eq(ev.filter(e => e.t === 'refund').map(e => [e.seat, e.amount]), [[2, 200]], '座位 2 无人跟的 200 退回');
  eq(stacks(T), [300, 400, 200], '最终筹码');
});

scenario('弃牌者的筹码留在池里', () => {
  const T = table([1000, 1000, 1000]);
  DZ.startHand(T, rng, { button: 0, holes: [C('As Ah'), C('2c 3d'), C('Ks Kh')], board: C('2s 7d 9h Jc 4c') });
  run(T, [100, 'c', 'c']);           // 三人各 100
  run(T, [200, 'c', 'f']);           // 翻牌：座位1 下注 200，2 跟，0 弃
  run(T, ['x', 'x']);
  run(T, ['x', 'x']);
  // 底池 700；座位 1 有一对 2，座位 2 一对 K
  eq(stacks(T), [900, 700, 1400], '弃牌者 100 归赢家');
});

scenario('不足额全下不重开加注权', () => {
  const T = table([1000, 1000, 130, 1000]);
  DZ.startHand(T, rng, { button: 3 }); // 小盲 0 大盲 1，座位 2 首先行动
  eq([T.sbSeat, T.bbSeat, T.toAct], [0, 1, 2], '位置');
  run(T, ['c']);               // 2 跟 20（剩 110，下面全下 130）
  run(T, [100]);               // 3 加到 100
  run(T, ['c']);               // 0 跟 100
  run(T, ['f']);               // 1 弃
  eq(T.toAct, 2, '轮到短码');
  run(T, ['a']);               // 2 全下到 130：只加了 30 < 80
  eq([T.currentBet, T.minRaise], [130, 80], '当前注 130，最小加注额仍为 80');
  eq(T.toAct, 3, '轮到原加注者');
  let L = DZ.legalActions(T);
  eq([L.canRaise, L.callAmount], [false, 30], '原加注者只能跟 30 或弃牌');
  let threw = false;
  try { DZ.act(T, { type: 'raise', to: 400 }); } catch (e) { threw = true; }
  ok(threw, '引擎应拒绝不合法的再加注');
  run(T, ['c']);
  L = DZ.legalActions(T);
  eq([L.seat, L.canRaise, L.callAmount], [0, false, 30], '跟注者同样不能再加');
});

scenario('两次短全下累计够一个完整加注则重开', () => {
  const T = table([1000, 1000, 150, 210, 1000]);
  DZ.startHand(T, rng, { button: 4 }); // 小盲 0 大盲 1，首先行动 2
  run(T, ['c', 'c', 100 /* 座位4 */, 'c' /* 0 */, 'f' /* 1 */]);
  run(T, ['a']); // 2 全下到 150 (+50)
  run(T, ['a']); // 3 全下到 210 (+60)，累计 110 >= 80
  eq(T.toAct, 4, '轮到原加注者');
  const L = DZ.legalActions(T);
  eq([L.canRaise, L.minTo, L.callAmount], [true, 290, 110], '重开加注权，最小加到 290');
});

scenario('最小加注 = 上一次完整加注额', () => {
  const T = table([2000, 2000, 2000]);
  DZ.startHand(T, rng, { button: 0 });
  let L = DZ.legalActions(T);
  eq([L.minTo, L.callAmount], [40, 20], '翻前最小加到 40');
  run(T, [70]);
  L = DZ.legalActions(T);
  eq([L.minTo, L.callAmount], [120, 60], '加到 70 后（增量 50）最小再加到 120');
  run(T, [300]);
  L = DZ.legalActions(T);
  eq(L.minTo, 530, '再加到 300（增量 230）后最小 530');
  run(T, ['c', 'c']);
  L = DZ.legalActions(T);
  eq([T.street, L.minTo, L.canCheck], ['flop', 20, true], '翻牌后最小下注 = 大盲');
});

scenario('大盲不足额全下时，仍按整个大盲跟注', () => {
  const T = table([1000, 1000, 12]); // 大盲只有 12
  DZ.startHand(T, rng, { button: 0 });
  eq([T.sbSeat, T.bbSeat, T.toAct, T.seats[2].allIn, T.seats[2].bet], [1, 2, 0, true, 12], '大盲 12 全下，轮到庄家');
  let L = DZ.legalActions(T);
  eq([T.currentBet, L.callAmount, L.minTo], [20, 20, 40], '面对短大盲: 仍跟 20，最小加到 40');
  run(T, ['c']);
  L = DZ.legalActions(T);
  eq([L.seat, L.callAmount], [1, 10], '小盲补足到 20');
});

scenario('无人跟的下注退回', () => {
  const T = table([1000, 1000, 1000]);
  DZ.startHand(T, rng, { button: 0 });
  const ev = run(T, [500, 'f', 'f']);
  eq(ev.filter(e => e.t === 'refund').map(e => [e.seat, e.amount]), [[0, 480]], '退回超出大盲的 480');
  eq(ev.find(e => e.t === 'win').amount, 50, '实赢池 = 20+20+10');
  eq(stacks(T), [1030, 990, 980], '最终筹码');
});

scenario('超出短码的部分退回', () => {
  const T = table([1000, 300]);
  DZ.startHand(T, rng, { button: 0, holes: [C('2c 7d'), C('As Ah')], board: C('3s 9d Jh 4c 5s') });
  const ev = run(T, ['a', 'c']);
  eq(ev.filter(e => e.t === 'refund').map(e => [e.seat, e.amount]), [[0, 700]], '退 700');
  eq(stacks(T), [700, 600], '最终筹码');
});

scenario('平分时零头给庄家顺时针第一位赢家', () => {
  const board = C('As Ks Qd Jh Tc'); // 公共牌就是顺子，留下的人平分
  const T = DZ.createTable({ sb: 5, bb: 10, players: [{ stack: 1000 }, { stack: 1000 }, { stack: 1000 }] });
  DZ.startHand(T, rng, { button: 0, board, holes: [C('2c 3d'), C('4c 5d'), C('6c 7d')] });
  run(T, ['c', 'f', 'x']);          // 小盲弃 5，池 25
  for (let i = 0; i < 3; i++) run(T, ['x', 'x']);
  // 赢家 0 和 2：庄家顺时针下一位起是 1(弃),2,0 → 座位 2 多拿 1
  eq(stacks(T), [1002, 995, 1003], '13 给座位 2，12 给座位 0');
});

scenario('三人平分的零头全给第一位', () => {
  const board = C('As Ks Qd Jh Tc');
  const T = DZ.createTable({ sb: 5, bb: 10, players: [{ stack: 100 }, { stack: 100 }, { stack: 100 }, { stack: 100 }] });
  DZ.startHand(T, rng, { button: 0, board, holes: [C('2c 3d'), C('4c 5d'), C('6c 7d'), C('8c 9d')] });
  run(T, [21, 'c', 'f', 'c']);      // 3 加到 21，0 跟，1(小盲 5) 弃，2 跟
  for (let i = 0; i < 3; i++) run(T, ['x', 'x', 'x']);
  // 池 = 21*3+5 = 68，三个赢家 2,3,0：各 22 + 零头 2
  eq(stacks(T), [101, 95, 103, 101], '零头 2 给座位 2');
});

scenario('单挑：庄家下小盲、翻前先行动、翻后后行动', () => {
  const T = table([1000, 1000]);
  DZ.startHand(T, rng, { button: 0 });
  eq([T.sbSeat, T.bbSeat, T.toAct], [0, 1, 0], '庄家=小盲且先行动');
  run(T, ['c']);
  eq(T.toAct, 1, '大盲有过牌/加注选择');
  ok(DZ.legalActions(T).canCheck && DZ.legalActions(T).canRaise, '大盲可过可加');
  run(T, ['x']);
  eq([T.street, T.toAct], ['flop', 1], '翻后大盲先行动');
  run(T, ['x', 'x', 'x', 'x', 'x', 'x']);
  eq(T.street, 'done', '手牌结束');
  DZ.startHand(T, rng);
  eq([T.button, T.sbSeat, T.bbSeat], [1, 1, 0], '下一手盲位互换');
});

scenario('淘汰到单挑时不会连下两次大盲', () => {
  for (let b = 0; b < 3; b++) {
    const T = table([1000, 1000, 1000]);
    DZ.startHand(T, rng, { button: b });
    while (T.toAct >= 0) run(T, ['f']);
    const prevBB = T.bbSeat;
    for (let out = 0; out < 3; out++) {
      const T2 = table([1000, 1000, 1000]);
      T2.button = T.button; T2.sbSeat = T.sbSeat; T2.bbSeat = T.bbSeat; T2.seats[out].out = true;
      DZ.startHand(T2, rng);
      ok(T2.bbSeat !== prevBB || out === -1, '大盲未连续: 庄 ' + b + ' 淘汰 ' + out + ' 前大盲 ' + prevBB + ' 现大盲 ' + T2.bbSeat);
      eq(T2.sbSeat, T2.button, '单挑庄家下小盲');
    }
  }
});

scenario('大盲不足额时按整大盲跟，多出部分退回', () => {
  const T = table([1000, 6]);
  const ev = DZ.startHand(T, rng, { button: 0, holes: [C('2c 7d'), C('As Ah')], board: C('3s 9d Jh 4c 5s') });
  eq(ev.filter(e => e.t === 'refund').map(e => [e.seat, e.amount]), [[0, 4]], '小盲 10 超过短大盲 6，退 4');
  eq(stacks(T), [994, 12], '最终筹码');
  eq(T.street, 'done', '直接发完');
});

scenario('河牌前全下：亮牌后发完公共牌', () => {
  const T = table([500, 500]);
  DZ.startHand(T, rng, { button: 0 });
  const ev = run(T, ['a', 'c']);
  const kinds = ev.map(e => e.t);
  ok(kinds.indexOf('reveal') >= 0 && kinds.indexOf('reveal') < kinds.indexOf('street'), '先亮牌后发牌');
  eq(ev.filter(e => e.t === 'street').map(e => e.street), ['flop', 'turn', 'river'], '发完三条街');
  eq(T.board.length, 5, '五张公共牌');
});

scenario('锦标赛淘汰名次与冠军、升盲', () => {
  const T = DZ.createTable({ mode: 'tourney', levelEvery: 2, players: [{ stack: 1500 }, { stack: 200 }, { stack: 100 }] });
  const ev0 = DZ.startHand(T, rng, { button: 0, holes: [C('As Ah'), C('Ks Kh'), C('Qs Qh')], board: C('2c 7d 9h 3s 4c') });
  eq([T.sb, T.bb], [10, 20], '第一级盲注');
  const ev = [...ev0, ...run(T, ['a', 'a', 'a'])];
  eq(ev.filter(e => e.t === 'bust').map(e => [e.seat, e.place]), [[2, 3], [1, 2]], '同手出局时原筹码多的名次靠前');
  eq(ev.filter(e => e.t === 'champion').map(e => e.seat), [0], '冠军');
  eq(stacks(T), [1800, 0, 0], '筹码归冠军');
  const T2 = DZ.createTable({ mode: 'tourney', levelEvery: 2, players: [{ stack: 1500 }, { stack: 1500 }] });
  const lv = [];
  for (let h = 0; h < 5; h++) {
    const e = DZ.startHand(T2, rng)[0];
    lv.push([e.sb, e.bb, e.levelUp]);
    while (T2.toAct >= 0) run(T2, ['f']);
  }
  eq(lv, [[10, 20, false], [10, 20, false], [15, 30, true], [15, 30, false], [25, 50, true]], '每 2 手升盲');
});

scenario('现金局补码', () => {
  const T = table([0, 500]);
  ok(DZ.rebuy(T, 0) && T.seats[0].stack === 2000, '补到买入额');
  ok(!DZ.rebuy(T, 1), '有筹码不能补');
});

scenario('洗牌均匀性', () => {
  const r = DZ.seededU32(99), N = 120000, hit = {};
  for (let i = 0; i < N; i++) { const k = DZ.shuffle([0, 1, 2, 3], r).join(''); hit[k] = (hit[k] || 0) + 1; }
  const exp = N / 24, chi = Object.values(hit).reduce((a, v) => a + (v - exp) ** 2 / exp, 0);
  ok(Object.keys(hit).length === 24 && chi < 60, '4 元素 24 种排列应均匀 chi2=' + chi.toFixed(1));
  const c = DZ.cryptoU32(); let bad = 0;
  for (let i = 0; i < 1000; i++) { const v = DZ.randInt(c, 52); if (!(v >= 0 && v < 52)) bad++; }
  eq(bad, 0, 'crypto 源取值范围');
});

/* ---------- 对打 ---------- */
function soak(label, hands, seed, decide) {
  const r = DZ.seededU32(seed), rAct = DZ.seededU32(seed + 1);
  let T = null, bank = 0, done_ = 0, actions = 0, errors = 0, tables = 0, showdowns = 0, multiPot = 0, allins = 0, refunds = 0, rebuys = 0, champions = 0;
  const typeCount = {};
  const newTable = () => {
    tables++;
    const n = 2 + DZ.randInt(r, 5);
    const tourney = tables % 3 === 0;
    T = DZ.createTable({
      mode: tourney ? 'tourney' : 'cash', sb: 10, bb: 20, buyIn: 2000, levelEvery: 3,
      players: Array.from({ length: n }, (_, i) => ({ ai: true, persona: DZ.PERSONA_KEYS[i % 5], stack: tourney ? 1500 : 20 + DZ.randInt(r, 3000) })),
      difficulty: ['easy', 'mid', 'hard'][tables % 3],
    });
    bank = sum(stacks(T));
  };
  newTable();
  while (done_ < hands) {
    if (T.mode === 'cash') T.seats.forEach((s, i) => { if (DZ.rebuy(T, i)) { bank += T.buyIn; rebuys++; } });
    if (T.seats.filter(s => !s.out && s.stack > 0).length < 2 || T.handNo >= 60) { newTable(); continue; }
    try {
      const ev = DZ.startHand(T, r);
      let steps = 0;
      while (T.toAct >= 0) {
        const L = DZ.legalActions(T);
        const a = decide(T, L, rAct);
        const before = T.actions.length;
        ev.push(...DZ.act(T, a));
        if (T.actions.length !== before + 1 && T.street !== 'done') throw new Error('action not recorded');
        typeCount[a.type] = (typeCount[a.type] || 0) + 1;
        actions++;
        if (++steps > 200) throw new Error('hand does not terminate');
        const tot = sum(stacks(T)) + (T.street === 'done' ? 0 : DZ.potTotal(T));
        if (tot !== bank) throw new Error('chips not conserved mid-hand ' + tot + ' vs ' + bank);
        if (T.seats.some(s => s.stack < 0 || s.bet < 0 || !Number.isInteger(s.stack))) throw new Error('negative or fractional stack');
      }
      if (T.street !== 'done') throw new Error('hand did not finish: ' + T.street);
      if (sum(stacks(T)) !== bank) throw new Error('chips not conserved ' + sum(stacks(T)) + ' vs ' + bank);
      for (const e of ev) {
        if (e.t === 'showdown') { showdowns++; if (e.pots.length > 1) multiPot++; if (sum(e.pots.map(p => p.amount)) !== DZ.potTotal(T)) throw new Error('pots do not add up'); }
        if (e.t === 'reveal') allins++;
        if (e.t === 'refund') refunds++;
        if (e.t === 'champion') champions++;
      }
      done_++;
    } catch (e) {
      errors++;
      if (errors <= 5) console.log('  错误(' + label + ' 第 ' + done_ + ' 手): ' + e.message);
      done_++;
      newTable();
    }
  }
  console.log(label + ': ' + done_ + ' 手, ' + actions + ' 个动作, 牌桌 ' + tables + ', 摊牌 ' + showdowns + ', 多池 ' + multiPot +
    ', 全下发完 ' + allins + ', 退注 ' + refunds + ', 补码 ' + rebuys + ', 决出冠军 ' + champions + ', 错误 ' + errors);
  console.log('  动作分布 ' + JSON.stringify(typeCount));
  eq(errors, 0, label + ' 错误手数');
  ok(multiPot > 0 && allins > 0 && refunds > 0, label + ' 应覆盖到边池/全下/退注');
}

let t0 = Date.now();
soak('随机合法动作', 10000, 1001, (T, L, r) => {
  const opts = ['fold'];
  if (L.canCheck) opts.push('check', 'check', 'check');
  if (L.canCall) opts.push('call', 'call', 'call');
  if (L.canRaise) opts.push('raise', 'raise');
  const type = opts[DZ.randInt(r, opts.length)];
  if (type !== 'raise') return { type };
  const pick = DZ.randInt(r, 4);
  const to = pick === 0 ? L.minTo : pick === 1 ? L.maxTo : L.minTo + DZ.randInt(r, L.maxTo - L.minTo + 1);
  return { type, to };
});
console.log('  耗时 ' + (Date.now() - t0) + ' ms');

for (const k of Object.keys(DZ.AI_LEVELS)) DZ.AI_LEVELS[k].iters = 30; // 测试中调低模拟次数
t0 = Date.now();
soak('AI 代理', 10000, 2002, (T, L, r) => DZ.aiDecide(DZ.makeView(T, L.seat), r));
console.log('  耗时 ' + (Date.now() - t0) + ' ms');

done('T3 引擎对打与定向场景');
