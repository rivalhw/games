// T2 随机 20 万组 7 张牌：引擎结果 == 独立参考实现在 21 种 5 张组合里取最大值。
// 阳性对照: node tests/t2_seven.js --mutate=fullhouse   或 --mutate=kicker
const { loadLogic, ok, eq, done } = require('./load');
const DZ = loadLogic({
  fullhouse: ['if (rest) return (6 << 20)', 'if (rest && false) return (6 << 20)'],
  kicker: ['return (3 << 20) | (t << 16) | ((TOP_T[r1 & ~(1 << (t - 2))] >>> 12) << 8);', 'return (3 << 20) | (t << 16);'],
});

/* 独立参考实现：排序 + 计数，不与引擎共用任何表 */
function ref5(cs) {
  const ranks = cs.map(c => (c >> 2) + 2).sort((a, b) => b - a);
  const flush = cs.every(c => (c & 3) === (cs[0] & 3));
  const cnt = {};
  for (const r of ranks) cnt[r] = (cnt[r] || 0) + 1;
  const groups = Object.keys(cnt).map(Number).sort((a, b) => cnt[b] - cnt[a] || b - a);
  let straight = 0;
  if (groups.length === 5) {
    if (ranks[0] - ranks[4] === 4) straight = ranks[0];
    else if (ranks.join() === '14,5,4,3,2') straight = 5;
  }
  let cat, keys = groups;
  if (straight && flush) { cat = 8; keys = [straight]; }
  else if (cnt[groups[0]] === 4) cat = 7;
  else if (cnt[groups[0]] === 3 && cnt[groups[1]] === 2) cat = 6;
  else if (flush) cat = 5;
  else if (straight) { cat = 4; keys = [straight]; }
  else if (cnt[groups[0]] === 3) cat = 3;
  else if (cnt[groups[0]] === 2 && cnt[groups[1]] === 2) cat = 2;
  else if (cnt[groups[0]] === 2) cat = 1;
  else cat = 0;
  let v = cat;
  for (let i = 0; i < 5; i++) v = v * 16 + (keys[i] || 0);
  return v;
}
const combos = [];
for (let i = 0; i < 7; i++) for (let j = i + 1; j < 7; j++) combos.push([0, 1, 2, 3, 4, 5, 6].filter(k => k !== i && k !== j));

const rng = DZ.seededU32(20261230);
const deck = DZ.newDeck();
const N = 200000;
let mismatch = 0;
const seen = new Array(9).fill(0);
for (let n = 0; n < N; n++) {
  for (let k = 0; k < 7; k++) {
    const j = k + DZ.randInt(rng, 52 - k);
    const t = deck[k]; deck[k] = deck[j]; deck[j] = t;
  }
  const seven = deck.slice(0, 7);
  let best = 0;
  for (const c of combos) best = Math.max(best, ref5(c.map(i => seven[i])));
  const got = DZ.evaluate(seven, 7);
  seen[DZ.catOf(got)]++;
  if (got !== best) {
    mismatch++;
    if (mismatch <= 5) console.log('  不一致: ' + seven.map(DZ.cardStr).join(' ') + ' 引擎 ' + got.toString(16) + ' 参考 ' + best.toString(16));
  }
  if (n % 50 === 0) { // bestFive 返回的五张确实就是那个分值
    const b = DZ.bestFive(seven);
    ok(b.score === got && b.cards.length === 5 && ref5(b.cards) === got && b.cards.every(c => seven.includes(c)), 'bestFive ' + seven.map(DZ.cardStr).join(' '));
  }
}
console.log('样本 ' + N + '，各类别出现次数(高牌..同花顺) ' + seen.join(' '));
eq(mismatch, 0, '不一致组数');
ok(seen.every(x => x > 0), '九个类别都应被抽到');

// 定向：轮子顺子、两个三条组成葫芦、三对取两对
const h = s => DZ.evaluate(DZ.parseCards(s));
ok(DZ.handKey(h('As 2d 3h 4c 5s Kd Qd')) === 'straight', 'A2345 是顺子');
ok(h('As 2d 3h 4c 5s Kd Qd') < h('2s 3d 4h 5c 6s Kd Qd'), '轮子小于 6 高顺');
ok(h('As Ad Ah Kc Ks Kd 2d') > h('Ks Kd Kh Ac Ad 3s 2d'), 'AAAKK 大于 KKKAA');
ok(h('As Ad Kh Kc Qs Qd 2d') === h('As Ad Kh Kc Qs 3d 2d'), '三对时第三对只当踢脚');
ok(DZ.handKey(h('Ts Js Qs Ks As 2d 3d')) === 'royal', '皇家同花顺');
done('T2 七张比对');
