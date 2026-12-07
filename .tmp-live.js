const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const chrome = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const prof = path.join('E:\\Revive 26', '.tmp-live-profile');
const port = 9372;
const child = spawn(chrome, ['--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars', '--remote-debugging-port=' + port, '--user-data-dir=' + prof, 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  let target;
  for (let i = 0; i < 100; i++) {
    try { const res = await fetch(`http://127.0.0.1:${port}/json/list`); target = (await res.json()).find(t => t.type === 'page'); if (target) break; } catch {}
    await sleep(200);
  }
  if (!target) throw new Error('no chrome target');
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 0; const pending = new Map(); const errors = []; const failed = [];
  ws.onmessage = ev => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
    if (m.method === 'Runtime.exceptionThrown') errors.push('EX: ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text));
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push('CONSOLE: ' + m.params.args.map(a => a.value ?? a.description ?? '').join(' ').slice(0, 250));
    if (m.method === 'Network.responseReceived' && m.params.response.status >= 400) failed.push(m.params.response.status + ' ' + m.params.response.url.slice(0, 120));
  };
  const send = (method, params = {}) => new Promise(res => { const mid = ++id; pending.set(mid, res); ws.send(JSON.stringify({ id: mid, method, params })); });
  await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 1000, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: 'https://jesusyouthplpy.web.app/gallery' });
  await sleep(7000);
  const res = await send('Runtime.evaluate', {
    expression: `(() => {
      const s = document.getElementById('live-gallery');
      return JSON.stringify({
        hidden: s.hidden,
        status: document.getElementById('live-status').textContent,
        counts: [document.getElementById('live-photo-count').textContent, document.getElementById('live-video-count').textContent],
        cards: document.querySelectorAll('#live-grid .gallery-item').length,
        firebaseDb: !!window.reviveDb
      });
    })()`,
    returnByValue: true
  });
  console.log('LIVE:', res.result?.result?.value || JSON.stringify(res.result).slice(0, 800));
  await send('Runtime.evaluate', { expression: 'document.getElementById("live-gallery").scrollIntoView({block:"start"}); 1', returnByValue: true });
  await sleep(500);
  const shot = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join('E:\\Revive 26', '.tmp-live-gallery.png'), Buffer.from(shot.result.data, 'base64'));
  console.log('errors:', errors.length ? JSON.stringify(errors).slice(0, 1000) : 'none');
  console.log('failed:', failed.length ? failed.slice(0, 6) : 'none');
  ws.close(); child.kill(); await sleep(600); try { fs.rmSync(prof, { recursive: true, force: true }); } catch {} process.exit(0);
})().catch(e => { console.error(e); child.kill(); process.exit(1); });
