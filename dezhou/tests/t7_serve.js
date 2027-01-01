// T7 serve.ps1：只做语法解析（绝不运行它），并与 fps/serve.ps1 逐行比对；脚本与 bat 纯 ASCII。
// 阳性对照: node tests/t7_serve.js --mutate=syntax | ascii | diff
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { ok, eq, done, mutation, ROOT } = require('./load');

const read = f => fs.readFileSync(f, 'utf8').replace(/^﻿/, '');
let src = read(path.join(ROOT, 'dezhou', 'serve.ps1'));
const mut = mutation() === 'default' ? 'syntax' : mutation();
const change = (a, b) => { if (!src.includes(a)) throw new Error('mutation anchor missing'); src = src.replace(a, b); };
if (mut === 'syntax') change('while ($listener.IsListening) {', 'while ($listener.IsListening) {{');
else if (mut === 'ascii') change('Press Ctrl+C to stop.', '按 Ctrl+C 停止');
else if (mut === 'diff') change('$allCode -ne 5', '$allCode -ne 183');
else if (mut) throw new Error('unknown mutation ' + mut);
if (mut) console.log('[阳性对照] 故意改坏: ' + mut);

/* 语法解析（PowerShell 5.1 的解析器，脚本内容经环境变量传入，不执行） */
const cmd = "$t=[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($env:DZ_PS_B64));$e=$null;$k=$null;" +
  "[void][System.Management.Automation.Language.Parser]::ParseInput($t,[ref]$k,[ref]$e);" +
  "'errors=' + @($e).Count; 'ps=' + $PSVersionTable.PSVersion.ToString(); @($e) | ForEach-Object { 'line ' + $_.Extent.StartLineNumber + ': ' + $_.ErrorId }";
const out = execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', cmd],
  { env: { ...process.env, DZ_PS_B64: Buffer.from(src, 'utf8').toString('base64') }, encoding: 'utf8' });
console.log(out.trim());
ok(/errors=0\b/.test(out), 'PowerShell 解析零语法错误');
ok(/ps=5\.1/.test(out), '用的是 PowerShell 5.1 解析器');
ok(/^[\x00-\x7f]*$/.test(src), 'serve.ps1 纯 ASCII');
ok(!/&&|\?\?|\?\./.test(src), '没有 5.1 不支持的运算符');

/* 与 fps/serve.ps1 逐行比对：只允许端口、名字和一处目录保护不同 */
const fpsPath = [path.join(ROOT, 'fps', 'serve.ps1'), 'C:\\git\\game\\fps\\serve.ps1'].find(f => fs.existsSync(f));
if (!fpsPath) console.log('找不到 fps/serve.ps1，跳过逐行比对');
else {
  const want = read(fpsPath)
    .replace(/8892/g, '8899').replace(/8893/g, '8900')
    .replace('for the FPS (wave survival) game', "for the Gilded Table (Texas Hold'em) game")
    .replace(/FPS game server/g, 'Dezhou game server').replace(/FpsGame/g, 'DezhouGame')
    .replace('(Test-Path $file)', '(Test-Path $file -PathType Leaf)')
    .split(/\r?\n/);
  const got = src.split(/\r?\n/);
  const diff = [];
  for (let i = 0; i < Math.max(want.length, got.length); i++) if (want[i] !== got[i]) diff.push('第 ' + (i + 1) + ' 行: ' + JSON.stringify(got[i]) + ' 应为 ' + JSON.stringify(want[i]));
  console.log('比对 ' + got.length + ' 行，不一致 ' + diff.length + ' 处');
  eq(diff.slice(0, 5), [], '与 fps/serve.ps1 一致（除端口 / 名字 / -PathType Leaf）');
}

const bat = read(path.join(ROOT, 'dezhou', '启动手机服务.bat'));
ok(/^[\x00-\x7f]*$/.test(bat), 'bat 纯 ASCII');
ok(/-File serve\.ps1/.test(bat) && /cd \/d "%~dp0"/.test(bat), 'bat 调用同目录 serve.ps1');
done('T7 serve 脚本');
