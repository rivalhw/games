// 极简 CDP 驱动（Node 自带 WebSocket，不装包）：起无界面 Edge/Chrome，真实鼠标 / 触摸输入、截图、收集控制台错误。
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { pathToFileURL } = require('url');

const BROWSERS = [
  process.env.DZ_BROWSER,
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
].filter(Boolean);

const sleep = n => new Promise(r => setTimeout(r, n));

async function launch() {
  const exe = BROWSERS.find(p => fs.existsSync(p));
  if (!exe) throw new Error('找不到 Edge / Chrome');
  const base = path.join(__dirname, '.profile');
  fs.mkdirSync(base, { recursive: true });
  const profile = fs.mkdtempSync(path.join(base, 'p-'));
  const proc = spawn(exe, [
    '--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + profile,
    '--no-first-run', '--no-default-browser-check', '--disable-gpu', '--mute-audio', '--hide-scrollbars',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-extensions',
    '--disable-component-update', '--disable-sync', '--disable-background-networking', 'about:blank',
  ], { stdio: 'ignore' });
  const portFile = path.join(profile, 'DevToolsActivePort');
  let text = '';
  for (let i = 0; i < 200; i++) {
    if (fs.existsSync(portFile)) { text = fs.readFileSync(portFile, 'utf8'); if (text.includes('\n')) break; }
    await sleep(100);
  }
  if (!text) { proc.kill(); throw new Error('浏览器没起来'); }
  const [port, wsPath] = text.trim().split('\n');
  const ws = new WebSocket('ws://127.0.0.1:' + port + wsPath.trim());
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = () => rej(new Error('ws 连接失败')); });
  let id = 0;
  const pending = new Map();
  const listeners = [];
  ws.onmessage = ev => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) {
      const { res, rej } = pending.get(m.id);
      pending.delete(m.id);
      m.error ? rej(new Error(m.error.message)) : res(m.result);
    } else if (m.method) listeners.forEach(f => f(m));
  };
  const send = (method, params = {}, sessionId) => new Promise((res, rej) => {
    const i = ++id;
    pending.set(i, { res, rej });
    ws.send(JSON.stringify({ id: i, method, params, sessionId }));
    setTimeout(() => { if (pending.has(i)) { pending.delete(i); rej(new Error('CDP 超时 ' + method)); } }, 90000);
  });
  async function close() {
    try { await send('Browser.close'); } catch (e) { /* 已关 */ }
    try { ws.close(); } catch (e) { /* 忽略 */ }
    await new Promise(r => { if (proc.exitCode != null) return r(); const t = setTimeout(() => { proc.kill(); r(); }, 4000); proc.once('exit', () => { clearTimeout(t); r(); }); });
    for (let i = 0; i < 20; i++) { try { fs.rmSync(profile, { recursive: true, force: true }); break; } catch (e) { await sleep(200); } }
    try { fs.rmdirSync(base); } catch (e) { /* 还有别的配置目录 */ }
  }
  return { send, listeners, close, pid: proc.pid };
}

async function newPage(browser) {
  const { targetId } = await browser.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await browser.send('Target.attachToTarget', { targetId, flatten: true });
  const send = (m, p) => browser.send(m, p, sessionId);
  const errors = [];
  browser.listeners.push(m => {
    if (m.sessionId !== sessionId) return;
    if (m.method === 'Runtime.exceptionThrown') {
      const d = m.params.exceptionDetails;
      errors.push('异常: ' + (d.exception && d.exception.description || d.text));
    } else if (m.method === 'Runtime.consoleAPICalled' && (m.params.type === 'error' || m.params.type === 'assert' || m.params.type === 'warning')) {
      errors.push('console.' + m.params.type + ': ' + m.params.args.map(a => a.value || a.description).join(' '));
    } else if (m.method === 'Log.entryAdded' && (m.params.entry.level === 'error' || m.params.entry.level === 'warning')) {
      errors.push('日志 ' + m.params.entry.level + ': ' + m.params.entry.text);
    }
  });
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Log.enable');

  let touch = false;
  const page = {
    errors, send,
    async viewport(width, height, mobile) {
      touch = !!mobile;
      await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: !!mobile });
      await send('Emulation.setTouchEmulationEnabled', { enabled: !!mobile, maxTouchPoints: mobile ? 5 : 1 });
    },
    async language(acceptLanguage) {
      const { result } = await send('Runtime.evaluate', { expression: 'navigator.userAgent', returnByValue: true });
      await send('Emulation.setUserAgentOverride', { userAgent: result.value, acceptLanguage });
    },
    async goto(file, query = '') {
      await send('Page.navigate', { url: pathToFileURL(file).href + query });
      await page.waitFor('document.readyState === "complete" && !!window.G', 30000);
    },
    async eval(expression) {
      const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, userGesture: false });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception && r.exceptionDetails.exception.description || r.exceptionDetails.text);
      return r.result.value;
    },
    async waitFor(expression, timeout = 20000, step = 80) {
      const t0 = Date.now();
      for (;;) {
        let v;
        try { v = await page.eval(expression); } catch (e) { v = false; }
        if (v) return v;
        if (Date.now() - t0 > timeout) throw new Error('等待超时: ' + expression);
        await sleep(step);
      }
    },
    /* 元素中心点；同时确认它没有被别的东西盖住 */
    async point(selector) {
      return page.eval(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});if(!e)return {err:'没有元素'};
        e.scrollIntoView({block:'nearest',inline:'nearest'});
        const r=e.getBoundingClientRect();if(!r.width||!r.height)return {err:'不可见'};
        const x=r.left+r.width/2,y=r.top+r.height/2,top=document.elementFromPoint(x,y);
        if(!(top===e||e.contains(top)))return {err:'被遮挡: '+(top&&(top.id||top.getAttribute('class')||top.tagName))+' @'+(top&&top.closest('[id]')&&top.closest('[id]').id)};
        return {x,y,w:r.width,h:r.height};})()`);
    },
    async clickAt(x, y) {
      if (touch) {
        await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
        await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      } else {
        await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
        await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
        await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
      }
    },
    async click(selector) {
      // 弹层入场过渡的第一帧还点不到：像真人一样等它能点了再点（一直被盖住仍然报错）
      let p = await page.point(selector);
      for (const t0 = Date.now(); p.err && Date.now() - t0 < 6000;) { await sleep(60); p = await page.point(selector); }
      if (p.err) throw new Error('点击 ' + selector + ' 失败: ' + p.err);
      await page.clickAt(p.x, p.y);
      return p;
    },
    async key(key, code) {
      const vk = key.length === 1 ? key.toUpperCase().charCodeAt(0) : { Enter: 13, Escape: 27 }[key] || 0;
      const text = key.length === 1 ? key : key === 'Enter' ? '\r' : undefined;
      await send('Input.dispatchKeyEvent', { type: 'keyDown', key, code: code || key, windowsVirtualKeyCode: vk, text });
      await send('Input.dispatchKeyEvent', { type: 'keyUp', key, code: code || key, windowsVirtualKeyCode: vk });
    },
    /* 按住从 from 拖到 to；release=false 时停在半路（用于截图） */
    async drag(from, to, { steps = 14, release = true, pause = 16 } = {}) {
      const at = k => ({ x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k });
      if (touch) await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [from] });
      else { await send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...from }); await send('Input.dispatchMouseEvent', { type: 'mousePressed', ...from, button: 'left', buttons: 1, clickCount: 1 }); }
      for (let i = 1; i <= steps; i++) {
        if (touch) await send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [at(i / steps)] });
        else await send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...at(i / steps), button: 'left', buttons: 1 });
        await sleep(pause);
      }
      if (release) await page.release(to);
    },
    async release(to) {
      if (touch) await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      else await send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...to, button: 'left', clickCount: 1 });
    },
    async close() { try { await browser.send('Target.closeTarget', { targetId }); } catch (e) { /* 已关 */ } },
    async shot(file) {
      const r = await send('Page.captureScreenshot', { format: 'png' });
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, Buffer.from(r.data, 'base64'));
    },
  };
  return page;
}

module.exports = { launch, newPage, sleep };
