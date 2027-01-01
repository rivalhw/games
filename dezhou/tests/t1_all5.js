// T1 穷举全部 2,598,960 种 5 张组合，核对各牌型数量。
// 阳性对照: node tests/t1_all5.js --mutate=wheel
const { loadLogic, eq, done } = require('./load');
const DZ = loadLogic({
  wheel: ['if (!STR_T[m] && (m & 0x100F) === 0x100F) STR_T[m] = 5;', ''],
});

const count = { hc: 0, pair: 0, twopair: 0, trips: 0, straight: 0, flush: 0, full: 0, quads: 0, sf: 0, royal: 0 };
const c = [0, 0, 0, 0, 0];
let total = 0;
const t0 = Date.now();
for (let a = 0; a < 48; a++) { c[0] = a;
  for (let b = a + 1; b < 49; b++) { c[1] = b;
    for (let d = b + 1; d < 50; d++) { c[2] = d;
      for (let e = d + 1; e < 51; e++) { c[3] = e;
        for (let f = e + 1; f < 52; f++) { c[4] = f;
          const k = DZ.handKey(DZ.evaluate(c, 5));
          count[k]++; total++;
        }
      }
    }
  }
}
// 皇家同花顺计入同花顺
const sfAll = count.sf + count.royal;
console.log('组合数 ' + total + '，耗时 ' + (Date.now() - t0) + ' ms');
console.log('同花顺(含皇家) ' + sfAll + ' (皇家 ' + count.royal + ')  铁支 ' + count.quads + '  葫芦 ' + count.full +
  '  同花 ' + count.flush + '  顺子 ' + count.straight + '  三条 ' + count.trips + '  两对 ' + count.twopair +
  '  一对 ' + count.pair + '  高牌 ' + count.hc);

eq(total, 2598960, '组合总数');
eq(sfAll, 40, '同花顺');
eq(count.royal, 4, '皇家同花顺');
eq(count.quads, 624, '铁支');
eq(count.full, 3744, '葫芦');
eq(count.flush, 5108, '同花');
eq(count.straight, 10200, '顺子');
eq(count.trips, 54912, '三条');
eq(count.twopair, 123552, '两对');
eq(count.pair, 1098240, '一对');
eq(count.hc, 1302540, '高牌');
done('T1 五张穷举');
