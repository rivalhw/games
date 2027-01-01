// T4 AI 不偷看：把别人的底牌和牌堆整个打乱换掉，同一种子下视图和决定都不变。
// 内置阳性对照：一个会泄露底牌的作弊视图 + 偷看的决策函数必须被同一套检查抓出来。
// 另外 node tests/t4_nopeek.js --mutate=leak 直接改坏引擎的 makeView。
const { loadLogic, ok, eq, done } = require('./load');
const DZ = loadLogic({
  leak: ['players: T.seats.map(p => ({ stack: p.stack,', 'players: T.seats.map(p => ({ hole: p.hole.slice(), stack: p.stack,'],
});

const clone = o => JSON.parse(JSON.stringify(o));
function scramble(T, seat, rng) {
  const T2 = clone(T);
  const fixed = new Set([...T.seats[seat].hole, ...T.board]);
  const hidden = DZ.shuffle(DZ.newDeck().filter(c => !fixed.has(c)), rng);
  let k = 0;
  T2.seats.forEach((s, i) => { if (i !== seat) s.hole = s.hole.map(() => hidden[k++]); });
  T2.deck = hidden.slice(k);
  T2.deckPos = 0;
  return T2;
}

function collect(n) { // 从 AI 对打里取决策点
  const r = DZ.seededU32(404), rai = DZ.seededU32(405);
  const out = [];
  let T = null;
  const fresh = () => T = DZ.createTable({
    sb: 10, bb: 20, buyIn: 2000, difficulty: ['easy', 'mid', 'hard'][DZ.randInt(r, 3)],
    players: Array.from({ length: 3 + DZ.randInt(r, 4) }, (_, i) => ({ ai: true, persona: DZ.PERSONA_KEYS[i % 5], stack: 300 + DZ.randInt(r, 2000) })),
  });
  fresh();
  while (out.length < n) {
    T.seats.forEach((s, i) => DZ.rebuy(T, i));
    if (T.handNo > 30) fresh();
    DZ.startHand(T, r);
    while (T.toAct >= 0) {
      out.push(clone(T));
      DZ.act(T, DZ.aiDecide(DZ.makeView(T, T.toAct), rai));
    }
  }
  return out.slice(0, n);
}

for (const k of Object.keys(DZ.AI_LEVELS)) DZ.AI_LEVELS[k].iters = Math.min(DZ.AI_LEVELS[k].iters, 200);
const states = collect(600);

function check(makeViewFn, decideFn) {
  const rng = DZ.seededU32(777);
  let viewDiffs = 0, decisionDiffs = 0, changedHidden = 0, mutated = 0, unstable = 0;
  states.forEach((T, n) => {
    const seat = T.toAct;
    const T2 = scramble(T, seat, rng);
    if (T2.seats.some((s, i) => i !== seat && s.hole.join() !== T.seats[i].hole.join())) changedHidden++;
    const v1 = makeViewFn(T, seat), v2 = makeViewFn(T2, seat);
    if (JSON.stringify(v1) !== JSON.stringify(v2)) viewDiffs++;
    const before = JSON.stringify(v1);
    const d1 = JSON.stringify(decideFn(v1, DZ.seededU32(n)));
    if (JSON.stringify(v1) !== before) mutated++;
    if (JSON.stringify(decideFn(v1, DZ.seededU32(n))) !== d1) unstable++;
    if (JSON.stringify(decideFn(v2, DZ.seededU32(n))) !== d1) decisionDiffs++;
  });
  return { viewDiffs, decisionDiffs, changedHidden, mutated, unstable };
}

const real = check(DZ.makeView, DZ.aiDecide);
console.log('真实视图: ' + JSON.stringify(real) + '（决策点 ' + states.length + '）');
ok(real.changedHidden > states.length * .9, '暗牌确实被换过');
eq(real.viewDiffs, 0, '换掉暗牌后视图不变');
eq(real.decisionDiffs, 0, '换掉暗牌后决定不变');
eq(real.mutated, 0, 'aiDecide 不修改视图');
eq(real.unstable, 0, '同视图同种子结果一致');

// 视图里不得出现任何牌堆 / 别人底牌字段
const v = DZ.makeView(states[0], states[0].toAct);
ok(!('deck' in v) && !('seats' in v) && v.players.every(p => !('hole' in p)), '视图不含牌堆与他人底牌字段');

/* 阳性对照：作弊视图 + 偷看的决策 */
const cheatView = (T, seat) => ({ ...DZ.makeView(T, seat), peek: T.seats.map((s, i) => i === seat ? null : s.hole.slice()), next: T.deck.slice(T.deckPos, T.deckPos + 6) });
const cheatDecide = (view, rng) => {
  const best = Math.max(-9, ...view.peek.filter((h, i) => h && h.length && !view.players[i].folded).map(h => DZ.chen(h)));
  if (DZ.chen(view.hole) < best) return view.legal.canCheck ? { type: 'check' } : { type: 'fold' };
  return DZ.aiDecide(view, rng);
};
const bad = check(cheatView, cheatDecide);
console.log('作弊视图(对照): ' + JSON.stringify(bad));
ok(bad.viewDiffs > states.length * .9, '对照：作弊视图被视图比对抓出');
ok(bad.decisionDiffs > 0, '对照：偷看的决策被决定比对抓出');
done('T4 不偷看');
