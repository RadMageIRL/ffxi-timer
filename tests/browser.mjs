// The browser the tests drive: headless Chrome over the DevTools protocol, with no packages, and a small
// web server for this repo on 127.0.0.1. Every browser test starts Chrome here, because this is what keeps a
// test from reaching Discord or any other site. Two guards do that, each enough without the other:
//
//   1. Every request a page makes is held before it leaves the browser. One for 127.0.0.1 goes on. One for a
//      Discord webhook is answered here when the test set `discord`. Anything else is refused, and noted in
//      `sent`, so the test can fail on it.
//   2. Chrome is started without a proxy and with a rule under which no host name resolves, so a request the
//      first guard missed has no address to go to.
//
// tests/app.mjs shows that each guard works alone, against this machine only.
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { readFileSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { join, dirname, normalize } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

export const root = join(dirname(fileURLToPath(import.meta.url)), '..');
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const HERE = '127.0.0.1';

// The repo over http on 127.0.0.1, recording every request and its status.
export async function serve(dir = root) {
  const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png' };
  const requests = [];
  const server = createServer((req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^[\\/]+/, '') || 'index.html';
    let status = 404, body = 'not found';
    if (path === 'favicon.ico') status = 204;
    else if (!path.startsWith('..')) { try { body = readFileSync(join(dir, path)); status = 200; } catch (e) {} }
    requests.push({ path: req.url, status });
    res.writeHead(status, status === 200 ? { 'content-type': types[path.slice(path.lastIndexOf('.'))] || 'application/octet-stream', 'cache-control': 'no-store' } : {});
    res.end(status === 204 ? undefined : body);
  });
  await new Promise((r) => server.listen(0, HERE, r));
  return { url: `http://${HERE}:${server.address().port}/`, requests, close: () => server.close() };
}

const isDiscord = (host) => /(^|\.)discord(app)?\.com$/i.test(host);
// The JSON a webhook post carries in its form, or null.
function payload(request) {
  const text = (request.postDataEntries || []).map((e) => Buffer.from(e.bytes || '', 'base64').toString('utf8')).join('') || request.postData || '';
  const m = /name="payload_json"\r\n\r\n([\s\S]*?)\r\n--/.exec(text);
  try { return m ? JSON.parse(m[1]) : null; } catch (e) { return null; }
}

// Starts Chrome. `without` leaves out one guard, 'holding' or 'resolver', for the one other name the test tries,
// so it can show that the other guard works alone; there is no way to leave out both.
export async function launch({ without = null } = {}) {
  if (without !== null && !['holding', 'resolver'].includes(without)) throw new Error(`no such guard: ${without}`);
  const paths = [process.env.CHROME, '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser',
    'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].filter(Boolean);
  const bin = paths.find((p) => existsSync(p));
  if (!bin) throw new Error('no Chrome found; set CHROME to its path');
  const profile = mkdtempSync(join(tmpdir(), 'ffxi-smoke-'));
  const args = ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', '--disable-gpu', '--window-size=1366,900',
    '--no-proxy-server', '--disable-background-networking'];
  // Without the resolver guard only this machine's other name, localhost, gets through as well. The rest stays shut,
  // because Chrome itself looks up its maker's sites when it starts.
  args.push(`--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE ${HERE}${without === 'resolver' ? ' , EXCLUDE localhost' : ''}`);
  if (process.env.CI) args.push('--no-sandbox'); // Linux runners don't allow Chrome's sandbox
  const proc = spawn(bin, [...args, 'about:blank'], { stdio: 'ignore' });
  let port;
  for (let i = 0; i < 150 && !port; i++) { await sleep(200); try { port = readFileSync(join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0]; } catch (e) {} }
  if (!port) { proc.kill(); throw new Error('Chrome did not start'); }
  const devtools = `http://${HERE}:${port}`;

  const browser = {
    name: 'Chrome',
    // Every request that was meant for another site: { url, method, body, answered }. None of them left.
    sent: [],
    // How to answer a Discord webhook: null refuses it, { status } answers with that status, 'offline' drops it.
    discord: null,
    refused: () => browser.sent.filter((r) => !r.answered),
    tab, close,
  };

  async function tab() {
    const info = await (await fetch(`${devtools}/json/new?about:blank`, { method: 'PUT' })).json();
    const ws = new WebSocket(info.webSocketDebuggerUrl);
    await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
    let id = 0, clockScript = null;
    const pending = new Map(), errors = [];
    const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
    function held({ requestId, request }) {
      const url = new URL(request.url);
      if (url.hostname === HERE) { send('Fetch.continueRequest', { requestId }); return; }
      const answer = isDiscord(url.hostname) ? browser.discord : null;
      browser.sent.push({ url: request.url, method: request.method, body: payload(request), answered: answer !== null });
      if (answer && answer.status) send('Fetch.fulfillRequest', { requestId, responseCode: answer.status, responseHeaders: [{ name: 'content-type', value: 'application/json' }], body: '' });
      else send('Fetch.failRequest', { requestId, errorReason: answer ? 'InternetDisconnected' : 'BlockedByClient' });
    }
    ws.onmessage = (m) => {
      const msg = JSON.parse(m.data), p = msg.params;
      if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
      if (msg.method === 'Fetch.requestPaused') held(p);
      if (msg.method === 'Runtime.exceptionThrown') errors.push(p.exceptionDetails.exception?.description || p.exceptionDetails.text);
      if (msg.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(p.type)) errors.push(`console.${p.type}: ${p.args.map((a) => a.value ?? a.description).join(' ')}`);
      if (msg.method === 'Log.entryAdded' && ['error', 'warning'].includes(p.entry.level)) errors.push(`${p.entry.level}: ${p.entry.text}`);
    };
    if (without !== 'holding') {
      const on = await send('Fetch.enable', { patterns: [{ urlPattern: '*' }] });
      if (on.error) throw new Error(`requests can't be held: ${on.error.message}`);
    }
    await send('Page.enable'); await send('Runtime.enable'); await send('Log.enable');
    await send('Emulation.setFocusEmulationEnabled', { enabled: true });
    const page = {
      errors, send,
      // Runs a script at the start of every page this tab loads from now on.
      before: (source) => send('Page.addScriptToEvaluateOnNewDocument', { source }),
      async load(url, wait = 1800) { await send('Page.navigate', { url: 'about:blank' }); await send('Page.navigate', { url }); await sleep(wait); },
      // A reload, as the player does it: the old page is told that it closes before the new one starts.
      async reload(wait = 1800) { await send('Page.reload'); await sleep(wait); },
      async evaluate(body) {
        const r = await send('Runtime.evaluate', { expression: `(async () => { ${body} })()`, awaitPromise: true, returnByValue: true, userGesture: true });
        if (r.error) throw new Error(r.error.message);
        if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text);
        return r.result.result.value;
      },
      // Loads after this start with the page's clock at `t`, running on from there; null gives the real clock back.
      async clock(t) {
        if (clockScript) await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: clockScript });
        clockScript = t == null ? null : (await send('Page.addScriptToEvaluateOnNewDocument', { source: `Date.now = () => Math.round(${t} + performance.now());` })).result.identifier;
      },
      async key(key, { shift = false } = {}) {
        const code = { Tab: 9, Enter: 13, Escape: 27, ' ': 32, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, Backspace: 8, Delete: 46 }[key] || key.toUpperCase().charCodeAt(0);
        const text = key === 'Enter' ? '\r' : key.length === 1 ? key : undefined, base = { key, windowsVirtualKeyCode: code, modifiers: shift ? 8 : 0 };
        await send('Input.dispatchKeyEvent', { type: 'keyDown', text, ...base });
        await send('Input.dispatchKeyEvent', { type: 'keyUp', ...base });
      },
      async mouse(type, x, y) { await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 }); },
      async close() { await fetch(`${devtools}/json/close/${info.id}`); ws.close(); },
    };
    return page;
  }

  async function close() {
    try {
      const ws = new WebSocket((await (await fetch(`${devtools}/json/version`)).json()).webSocketDebuggerUrl);
      await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
      ws.send(JSON.stringify({ id: 1, method: 'Browser.close' }));
    } catch (e) {}
    await sleep(500);
    proc.kill();
    for (let i = 0; i < 5; i++) { try { rmSync(profile, { recursive: true, force: true }); break; } catch (e) { await sleep(400); } }
  }
  return browser;
}
