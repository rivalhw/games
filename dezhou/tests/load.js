// 从 dezhou/index.html 抽出 LOGIC / I18N 段供 Node 测试使用。
// 阳性对照：测试带 --mutate=名字 运行时，在内存里故意改坏源码（交付文件不动），应当看到测试失败。
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const HTML = process.env.DZ_SRC || path.join(ROOT, 'dezhou', 'index.html');

function section(name) {
  const src = fs.readFileSync(HTML, 'utf8').replace(/\r\n/g, '\n'); // 交付文件是 CRLF；改坏用的锚点按 LF 写
  const a = src.indexOf('/*==' + name + '==*/');
  const b = src.indexOf('/*==END ' + name + '==*/');
  if (a < 0 || b < 0) throw new Error('section ' + name + ' not found in ' + HTML);
  return src.slice(a, b);
}

function mutation() {
  const m = process.argv.find(a => a.startsWith('--mutate'));
  return m ? (m.split('=')[1] || 'default') : null;
}

function apply(src, list) {
  const name = mutation();
  if (!name) return src;
  const pick = name === 'default' ? Object.keys(list)[0] : name;
  const m = list[pick];
  if (!m) throw new Error('unknown mutation ' + pick + ', have: ' + Object.keys(list).join(', '));
  if (!src.includes(m[0])) throw new Error('mutation target not found: ' + m[0]);
  console.log('[阳性对照] 故意改坏: ' + pick);
  return src.replace(m[0], m[1]);
}

function loadLogic(mutations = {}) {
  return new Function(apply(section('LOGIC'), mutations) + '\nreturn DZ;')();
}
function loadI18n(mutations = {}) {
  return new Function(apply(section('I18N'), mutations) + '\nreturn I18N;')();
}

/* 极简断言与汇总 */
let fails = 0, passes = 0;
function ok(cond, msg) {
  if (cond) passes++;
  else { fails++; if (fails <= (+process.env.DZ_MAXFAIL || 20)) console.log('  FAIL: ' + msg); }
  return !!cond;
}
function eq(actual, expected, msg) {
  const a = JSON.stringify(actual), e = JSON.stringify(expected);
  return ok(a === e, msg + '  期望 ' + e + ' 实得 ' + a);
}
function done(name) {
  console.log((fails ? '✗ ' : '✓ ') + name + ': ' + passes + ' 通过, ' + fails + ' 失败');
  process.exitCode = fails ? 1 : 0;
}

module.exports = { loadLogic, loadI18n, section, mutation, ok, eq, done, ROOT, HTML };
