// T8 AI 决策耗时（需求：不能让界面明显卡顿，约 50ms）。用真实迭代数，对每个难度取数百个决策点。
// 阳性对照: node tests/t8_perf.js --mutate=slow （把高手迭代数放大 60 倍，应超预算）
const { loadLogic, ok, done } = require('./load');
const DZ = loadLogic({ slow: ['hard: { iters: 1200,', 'hard: { iters: 72000,'] });
const BUDGET = 50; // ms（本机 Node；手机大约慢 2~4 倍）
const LIMIT = process.argv.some(a => a.startsWith('--mutate')) ? 60 : 400;

for (const difficulty of ['easy', 'mid', 'hard']) {
  const u32 = DZ.seededU32(77);
  const times = [], wall = [], byStreet = {};
  let T = null, hands = 0;
  while (times.length < LIMIT && hands < 4000) {
    if (!T || T.seats.filter(s => s.stack > 0).length < 2) {
      T = DZ.createTable({ mode: 'cash', sb: 10, bb: 20, buyIn: 2000, difficulty,
        players: [0, 1, 2, 3, 4, 5].map(i => ({ ai: true, persona: DZ.PERSONA_KEYS[i % 5], stack: 2000 })) });
    }
    DZ.startHand(T, u32);
    hands++;
    let guard = 0;
    while (T.toAct >= 0 && times.length < LIMIT && guard++ < 200) {
      const view = DZ.makeView(T, T.toAct);
      // 同一决策用同一随机源算 3 遍取最快：去掉机器上别的进程抢占造成的抖动，量的是计算本身
      const seed = 1000 + times.length;
      let ms = Infinity, a = null;
      for (let k = 0; k < 3; k++) {
        const rng = DZ.seededU32(seed);
        const t0 = process.hrtime.bigint();
        a = DZ.aiDecide(view, rng);
        const d = Number(process.hrtime.bigint() - t0) / 1e6;
        if (k === 0) wall.push(d);
        ms = Math.min(ms, d);
      }
      times.push(ms);
      (byStreet[view.street] = byStreet[view.street] || []).push(ms);
      DZ.act(T, a);
    }
    T.seats.forEach((s, i) => { if (s.stack === 0) DZ.rebuy(T, i); });
  }
  times.sort((a, b) => a - b); wall.sort((a, b) => a - b);
  const q = p => times[Math.min(times.length - 1, Math.floor(times.length * p))];
  console.log(difficulty.padEnd(5) + ' 单次墙钟（含外部抢占）: 99% ' + wall[Math.floor(wall.length * .99)].toFixed(1) + 'ms, 最大 ' + wall[wall.length - 1].toFixed(1) + 'ms');
  console.log(difficulty.padEnd(5) + ' 决策 ' + times.length + ' 次: 中位 ' + q(.5).toFixed(2) + 'ms, 95% ' + q(.95).toFixed(2) + 'ms, 99% ' + q(.99).toFixed(2) + 'ms, 最大 ' + q(1).toFixed(2) + 'ms; 翻后均值 ' +
    ['flop', 'turn', 'river'].map(s => s + ' ' + (byStreet[s] ? (byStreet[s].reduce((a, b) => a + b, 0) / byStreet[s].length).toFixed(1) : '-')).join(' / '));
  ok(q(.99) <= BUDGET, difficulty + ' 99 分位 ' + q(.99).toFixed(1) + 'ms 超过 ' + BUDGET + 'ms');
}
done('T8 AI 耗时');
