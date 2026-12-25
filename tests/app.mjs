// Browser tests of what the page does over time and with real input: dates typed on the keyboard, focus,
// storage that fails, and alarms with a clock the test moves, notifications it records and a Discord it
// answers itself. Nothing here can reach Discord or any other site; the first block shows that, and the
// rest doesn't start unless it passes.
//
//   node tests/app.mjs            every block
//   node tests/app.mjs dates      one block, after the isolation block
import { createRequire } from 'node:module';
import { launch, serve, sleep } from './browser.mjs';
import { run, FIXTURE, fixtureStorage, harmless } from './smoke.mjs';

const WEBHOOK = 'https://discord.com/api/webhooks/1/made-up-for-tests';
const site = await serve(), only = process.argv[2];
let passed = 0, failed = 0;
function ok(name, pass, detail = '') {
  if (pass) passed++; else failed++;
  console.log(`${pass ? 'ok  ' : 'FAIL'} ${name}${pass ? '' : `: ${typeof detail === 'string' ? detail : JSON.stringify(detail)}`}`);
}

// ---- Isolation ----
// "localhost" is this machine under a name that isn't on the guards' list, so it stands in for another site:
// a request that got through would show in the test server's own list, and nothing goes out to the network.
const elsewhere = site.url.replace('127.0.0.1', 'localhost');
const reached = (mark) => site.requests.some((r) => r.path.includes(mark));
async function guardAlone(without, mark) {
  const browser = await launch({ without });
  try {
    const tab = await browser.tab();
    await tab.load(`${site.url}news.json`, 500);
    const got = await tab.evaluate(`const go = (u) => fetch(u, { method: 'POST', mode: 'no-cors' }).then(() => 'reached', () => 'refused');
      return [await go('${site.url}${mark}-here'), await go('${elsewhere}${mark}')]`);
    return { got, noted: browser.refused().map((r) => r.url) };
  } finally { await browser.close(); }
}
async function isolation() {
  const control = await fetch(`${elsewhere}control`, { method: 'POST' }).then(() => reached('control'), () => false);
  ok('control: without a guard, a request to the other name does arrive', control);
  const resolver = await guardAlone('holding', 'by-resolver');
  ok('the resolver rule alone stops a request to another site, and lets the test server through', resolver.got.join() === 'reached,refused' && reached('by-resolver-here') && !site.requests.some((r) => r.path === '/by-resolver'), resolver);
  const holding = await guardAlone('resolver', 'by-holding');
  ok('holding requests alone stops it too, and notes it', holding.got.join() === 'reached,refused' && !site.requests.some((r) => r.path === '/by-holding') && holding.noted.join() === `${elsewhere}by-holding`, holding);
  ok('no browser starts without either guard', await launch({ without: 'both' }).then(() => false, () => true));
  ok('the smoke test turns away a browser that has no guard', await run({}, site).then(() => false, (e) => /no guard/.test(e.message)));
  if (failed) return;
  // Both guards on from here. The page itself tries to post, and the test has to notice.
  const browser = await launch();
  try {
    const tab = await browser.tab();
    await tab.load(site.url);
    await tab.evaluate(`document.getElementById('discord-url').value = '${WEBHOOK}'; document.getElementById('discord-test').click(); await new Promise((r) => setTimeout(r, 500));`);
    ok('a webhook post nobody expected is refused and noted, with its text', browser.refused().length === 1 && browser.sent[0].url === WEBHOOK && browser.sent[0].method === 'POST' && /ffxi-timer test/.test(browser.sent[0].body?.content), browser.sent);
    browser.sent.length = 0;
    await tab.close(); // it would be the tab that delivers alarms
    // The saved v0.8 data at a moment when its JP midnight alarm comes due while the smoke test looks at it.
    const jp = FIXTURE.alarms.find((a) => a.kind === 'jp'), day = 86400000, midnight = Math.ceil(Date.UTC(2026, 9, 24, 12) / day) * day - 9 * 3600000 + day;
    // It comes due 2 seconds after the load starts, and a machine that needs longer than that to load the page never
    // sees it. So it gets three tries.
    const smoke = Object.assign(await browser.tab(), { sent: browser.sent });
    let bad = [];
    for (let i = 0; i < 3 && !browser.sent.length; i++) bad = (await run(smoke, site, { fixtureClock: midnight - jp.lead * 60000 - 2000 })).filter((r) => !r[1]).map((r) => r[0]);
    ok('the smoke test fails when an alarm in its saved data tries to post', bad.includes('no request is made to Discord or any other site') && browser.refused().some((r) => /JP midnight/.test(r.body?.content)), { bad, sent: browser.sent });
  } finally { await browser.close(); }
}

// ---- What the blocks share ----
// Runs before the page: a clock the test can move, and records of notifications and chimes.
const STAGE = `(() => {
  const real = Date.now.bind(Date);
  window.__shift = window.__shift || 0; const base = Date.now; Date.now = () => base() + window.__shift;
  window.__notes = []; window.__asked = 0; window.__chimes = 0;
  window.__permission = 'granted';
  window.Notification = class { constructor(title, o = {}) { window.__notes.push({ title, body: o.body, tag: o.tag, at: Date.now() }); }
    static get permission() { return window.__permission; }
    static requestPermission() { window.__asked++; window.__permission = 'granted'; return Promise.resolve('granted'); } };
  const start = window.OscillatorNode && OscillatorNode.prototype.start;
  if (start) OscillatorNode.prototype.start = function (...a) { window.__chimes += 0.5; return start.apply(this, a); }; // two notes each
})();`;
const PAGE = `const $ = (id) => document.getElementById(id), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const settings = () => JSON.parse(localStorage.getItem('ffxi_timer_settings') || '{}'), alarms = () => JSON.parse(localStorage.getItem('ffxi_timer_alarms') || '[]');
  const rows = (id) => [...$(id).querySelectorAll('tr:not(.empty)')];`;
// The page's clock starts here in every block, so a run gives the same result at any time of day.
const START = Date.UTC(2026, 11, 24, 18, 0);
// A browser with empty storage, or with what `store` holds, and one tab on the page; closed after the block.
async function withPage(block, { store = {}, before = '', at = START } = {}) {
  const browser = await launch();
  try {
    const open = async (url = site.url) => {
      const tab = await browser.tab();
      await tab.clock(at);
      await tab.before(STAGE + before);
      tab.run = (body) => tab.evaluate(PAGE + body);
      // On a busy machine the page can take longer than the wait, so it also waits until the lists are filled.
      const drawn = () => until(() => tab.evaluate(`return location.pathname !== '/' || (document.readyState === 'complete' && !!document.querySelector('#routes .icon-btn') && /\\d/.test(document.getElementById('v-time').textContent))`), (x) => x, 15000);
      const { load, reload } = tab;
      tab.load = async (...a) => { await load(...a); await drawn(); };
      tab.reload = async (...a) => { await reload(...a); await drawn(); };
      if (url) await tab.load(url, 900);
      return tab;
    };
    const first = await open(`${site.url}news.json`);
    await first.run(`localStorage.clear(); ${Object.entries(store).map(([k, v]) => `localStorage.setItem(${JSON.stringify(k)}, ${JSON.stringify(typeof v === 'string' ? v : JSON.stringify(v))});`).join(' ')}`);
    await first.load(site.url, 900);
    await block(first, { browser, open });
    const errors = first.errors.filter((e) => !harmless(e) && !/ERR_FAILED|ERR_BLOCKED|ERR_INTERNET|status of 4|status of 5/.test(e));
    ok('no errors in the console, and nothing asked of another site unexpectedly', !errors.length && !browser.refused().length, { errors: errors.slice(0, 3), refused: browser.refused() });
  } finally { await browser.close(); }
}
// Another tab hears of a change a moment later, on a busy machine a longer one: asks again until the answer is
// good, and gives the last answer when it never is.
async function until(ask, good, ms = 8000) {
  const end = Date.now() + ms;
  for (;;) { const answer = await ask(); if (good(answer) || Date.now() > end) return answer; await sleep(150); }
}
const type = async (tab, keys) => { for (const k of keys) { await tab.key(k); await sleep(60); } };
const local = (...a) => new Date(...a).getTime(); // the browser runs in this machine's time zone too

// ---- Dates ----
// Chrome's date box is six small fields, and it reports a change each time a digit leaves a whole date in the
// box. The digits are typed the way a player types them, in the order this browser's language uses.
const ORDER = `const parts = new Intl.DateTimeFormat(undefined, { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date(2026, 0, 2, 3, 4)); return parts.map((p) => p.type).filter((t) => t !== 'literal');`;
// A box whose saved time has seconds, as after Killed, shows a field for them too.
function digits(order, [y, mo, d, h, mi], seconds) {
  const two = (n) => String(n).padStart(2, '0'), h12 = order.includes('dayPeriod');
  const part = { year: `${y}`, month: two(mo), day: two(d), hour: two(h12 ? h % 12 || 12 : h), minute: two(mi) + (seconds ? '00' : ''), dayPeriod: h < 12 ? 'a' : 'p' };
  // A four-digit year doesn't move on by itself, since the box takes six.
  return order.flatMap((t) => (t === 'year' ? [...part.year, 'ArrowRight'] : [...part[t]]));
}
const BOXES = {
  'kill time': { open: `const b = [...document.querySelectorAll('#nm-body tr')].find((r) => [...r.querySelectorAll('button')].some((x) => x.textContent === 'Killed')); window.__name = b.querySelector('.nm-name').dataset.nm; [...b.querySelectorAll('button')].find((x) => x.textContent === 'Killed').click(); await sleep(500);`,
    box: `[...document.querySelectorAll('#nm-body tr')].find((r) => r.querySelector('.nm-name')?.dataset.nm === window.__name)?.querySelector('.kill-time')`, saved: 'settings().nmKills?.[window.__name]' },
  'timer start': { open: `$('timer-add').click(); await sleep(500);`, box: `document.querySelector('#timer-body .kill-time')`, saved: 'settings().timers?.[0]?.start' },
};
async function dates() {
  for (const [what, { open, box, saved }] of Object.entries(BOXES)) {
    await withPage(async (tab, { open: openTab }) => {
      const get = (body) => tab.run(`const box = ${box}; ${body}`), value = () => tab.run(`return ${saved}`);
      const seconds = () => get('return /:\\d\\d:(?!00)\\d\\d/.test(box.value)');
      const order = await tab.run(ORDER), now = await tab.run('return Date.now()');
      await tab.run(open);
      const start = await value();
      ok(`${what}: starts at now`, Math.abs(start - now) < 5000, { start, now });
      // Every date has a two-digit month and day, whose first digits are dates of their own (01, 02).
      const typeDate = async (when) => { await get('box.focus(); box.scrollIntoView({ block: "center" });'); await type(tab, digits(order, when, await seconds())); };
      await typeDate([2026, 12, 24, 21, 35]); await sleep(400);
      const typing = await get('return { same: document.activeElement === box, value: box.value.slice(0, 16) }');
      ok(`${what}: the box keeps focus and every digit while a date is typed`, typing.same && typing.value === '2026-12-24T21:35', typing);
      await tab.key('Enter'); await sleep(500);
      ok(`${what}: Enter saves the date that was typed, in local time`, await value() === local(2026, 11, 24, 21, 35), new Date(await value()).toString());
      ok(`${what}: Enter leaves the keyboard on the same box`, await get('return document.activeElement === box'));
      await typeDate([2026, 11, 13, 10, 20]);
      const before = await value();
      ok(`${what}: a date still being typed isn't saved yet`, before === local(2026, 11, 24, 21, 35), new Date(before).toString());
      for (let i = 0; i < 9 && await get('return document.activeElement === box'); i++) await tab.key('Tab');
      await sleep(500);
      ok(`${what}: leaving the box with Tab saves it`, await value() === local(2026, 10, 13, 10, 20), new Date(await value()).toString());
      const next = await tab.run('const a = document.activeElement; return { tag: a.tagName, on: a.isConnected, label: a.getAttribute("aria-label") }');
      ok(`${what}: Tab goes on to the next control, not back to the page's start`, next.tag === 'BUTTON' && next.on, next);
      // The list is rebuilt under a half-typed date: another tab saves something.
      await get('box.focus(); box.scrollIntoView({ block: "center" });');
      const all = digits(order, [2025, 10, 31, 23, 59]);
      await type(tab, all.slice(0, 4));
      const other = await openTab(); await other.run(`$('sound-toggle').click(); await sleep(500);`); await other.close();
      await type(tab, all.slice(4)); await tab.key('Enter'); await sleep(500);
      ok(`${what}: another tab's save doesn't disturb a date being typed`, await value() === local(2025, 9, 31, 23, 59), new Date(await value()).toString());
      ok(`${what}: and the other tab's change is kept`, await tab.run('return settings().sound') === false);
      // One part deleted, then left: nothing to save, and the box says so.
      await get('box.focus();'); await tab.key('Delete'); await sleep(200); await tab.run('document.activeElement.blur(); await sleep(100);');
      const partly = await get('return { value: box.value, invalid: box.classList.contains("invalid") }');
      ok(`${what}: an incomplete date is marked and doesn't replace the saved one`, partly.value === '' && partly.invalid && await value() === local(2025, 9, 31, 23, 59), partly);
      await get('box.focus(); box.value = "0202-12-24T10:00"; box.dispatchEvent(new Event("input", { bubbles: true })); box.dispatchEvent(new Event("change", { bubbles: true })); box.blur(); await sleep(400);');
      ok(`${what}: a year outside 2000 to 2200 is marked and not saved`, await get('return box.classList.contains("invalid")') && await value() === local(2025, 9, 31, 23, 59));
      // The picker: the browser sets the whole value and reports it, and the player then clicks elsewhere.
      await get('box.focus(); box.value = "2026-06-15T08:30"; box.dispatchEvent(new Event("input", { bubbles: true })); box.dispatchEvent(new Event("change", { bubbles: true })); await sleep(300);');
      const at = await get('document.querySelector(".topbar, header, h1").scrollIntoView(); const r = document.querySelector("h1").getBoundingClientRect(); return [r.left + 5, r.top + 5]');
      await tab.mouse('mousePressed', ...at); await tab.mouse('mouseReleased', ...at); await sleep(500);
      ok(`${what}: a date set by the picker is saved by clicking elsewhere`, await value() === local(2026, 5, 15, 8, 30), new Date(await value()).toString());
      // Closing or reloading the page while still in the box.
      await typeDate([2026, 12, 11, 22, 45]);
      await tab.reload(1200);
      if (what === 'kill time') await tab.run(`window.__name = Object.keys(settings().nmKills)[0];`);
      ok(`${what}: a whole date still in the box when the page closes is saved`, await value() === local(2026, 11, 11, 22, 45), new Date(await value()).toString());
      const shown = what === 'timer start' ? await get('return box.value') : await tab.run(`return [...document.querySelectorAll('#nm-body .kill-time')].map((b) => b.value).join()`);
      ok(`${what}: after a reload the box shows the saved date`, shown.startsWith('2026-12-11T22:45'), shown);
      // A click on a button of the same row, with a new date in the box: the date is saved, then the button works.
      await typeDate([2026, 10, 12, 11, 15]);
      const x = await get('const r = box.closest("tr").querySelector(".button.danger").getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]');
      await tab.mouse('mousePressed', ...x); await sleep(700); await tab.mouse('mouseReleased', ...x); await sleep(500);
      ok(`${what}: a slow press on the row's own button still counts after a date was typed`, await value() == null, await value());
    });
  }
  // Another tab's save replaces the list of timers while the start of one is being typed.
  await withPage(async (tab, { open }) => {
    const { box } = BOXES['timer start'], order = await tab.run(ORDER);
    await tab.run(BOXES['timer start'].open); await tab.run(`${box}.focus();`);
    const all = digits(order, [2026, 12, 11, 22, 45], await tab.run(`return /:\\d\\d:(?!00)\\d\\d/.test(${box}.value)`));
    await type(tab, all.slice(0, 4));
    const other = await open(); await other.run(`$('timer-label').value = 'second'; $('timer-add').click(); await sleep(500);`); await other.close();
    await type(tab, all.slice(4)); await tab.key('Enter'); await sleep(500);
    const r = await tab.run(`return settings().timers.map((t) => [t.label, t.start])`);
    ok('a start typed while another tab adds a timer is saved, and so is the new timer', r.length === 2 && r.find((t) => t[0] !== 'second')[1] === local(2026, 11, 11, 22, 45), r);
  });
  // The page's times are local ones: the same digits mean another moment in another time zone.
  await withPage(async (tab) => {
    await tab.send('Emulation.setTimezoneOverride', { timezoneId: 'Asia/Tokyo' });
    await tab.load(site.url, 900);
    await tab.run(`$('timer-add').click(); await sleep(400); const box = document.querySelector('#timer-body .kill-time'); box.focus(); box.value = '2026-12-24T09:00'; box.dispatchEvent(new Event('input', { bubbles: true })); box.dispatchEvent(new Event('change', { bubbles: true })); box.blur(); await sleep(400);`);
    const got = await tab.run('return settings().timers[0].start');
    ok('a date is read in the time zone of the device', got === Date.UTC(2026, 11, 24, 0, 0), new Date(got).toISOString());
  });
}

// A number box keeps to what the search uses.
async function planner() {
  await withPage(async (tab) => {
    const set = (id, v) => `$('${id}').value = '${v}'; $('${id}').dispatchEvent(new Event('change', { bubbles: true }));`;
    const r = await tab.run(`${set('pl-min', '-5')} ${set('pl-max', '250')} await sleep(400); const over = [$('pl-min').value, $('pl-max').value, settings().planner.minPercent, settings().planner.maxPercent].join();
      ${set('pl-min', '42.6')} ${set('pl-max', '')} await sleep(400); const odd = [$('pl-min').value, $('pl-max').value, settings().planner.minPercent, settings().planner.maxPercent].join(); return { over, odd }`);
    ok('the moon percent boxes show the numbers the search uses', r.over === '0,100,0,100' && r.odd === '43,,43,', r);
    const weather = await tab.run(`document.querySelector('[data-server="lsb"]').click(); $('pl-clear').click(); ${set('pl-zone', 'x')} location.hash = '#plan&zone=103&wx=ice&double=1'; await sleep(600); const forecast = $('pl-body').textContent; location.hash = '#plan&moon=0&pct=50-60'; await sleep(600); return { forecast, moon: $('pl-body').textContent }`);
    ok('a search that finds nothing says so about the forecast when it has a weather in it', weather.forecast === 'No day in the forecast has these conditions together.' && weather.moon === 'These conditions never line up.', weather);
    const notes = await tab.run(`const o = {}; for (const s of ['retail', 'horizon', 'lsb']) { document.querySelector('[data-server="' + s + '"]').click(); await sleep(500); o[s] = $('wx-server-note').hidden ? '' : $('wx-server-note').textContent; } return o`);
    ok('the forecast has a note for each server', /^Retail's weather follows a schedule/.test(notes.retail) && /haven't been timed/.test(notes.retail) && /^LandSandBoat servers/.test(notes.horizon) && notes.lsb === notes.horizon, notes);
  });
}

// ---- Focus ----
// Everything here is done with the keyboard. After each press the lists have been rebuilt, and the keyboard
// has to be somewhere sensible, with the page where it was.
async function focus() {
  await withPage(async (tab, { open }) => {
    const here = () => tab.run(`const a = document.activeElement; return { tag: a.tagName, id: a.id, label: a.getAttribute('aria-label') || a.textContent, pressed: a.getAttribute('aria-pressed'), row: a.closest('tr')?.innerText.replace(/\\s+/g, ' ').slice(0, 60) || '', y: Math.round(scrollY), end: Math.round(document.documentElement.scrollHeight - innerHeight) }`);
    // Puts the keyboard on a control, presses a key there, and says where it was and where it is.
    const press = async (find, key = 'Enter') => {
      await tab.run(`const e = ${find}; e.scrollIntoView({ block: 'center' }); e.focus(); await sleep(50);`);
      const was = await here(); await tab.key(key); await sleep(600);
      return { was, is: await here() };
    };
    const stays = (r) => r.is.label === r.was.label && r.is.tag === 'BUTTON' && r.is.pressed !== r.was.pressed && r.is.y === r.was.y;
    const chip = (box, text) => `[...document.querySelectorAll('#${box} button')].find((b) => b.textContent === '${text}')`;
    let r;
    for (const [name, find] of [['a route star', `document.querySelectorAll('#routes .icon-btn')[2]`], ['a planner day', chip('pl-days', 'Firesday')], ['a planner moon', chip('pl-phases', 'Full Moon')],
      ['a planner weather', chip('pl-wx', 'Fire')], ['Double only', chip('pl-wx', 'Double only')], ['a weather in the finder', chip('wf-chips', 'Fog')], ['a guild bell', `document.querySelectorAll('#guilds .bell')[0]`], ['a guild filter', chip('guild-filter', 'Alchemy')],
      ['Open now', chip('guild-filter', 'Open now')], ['a magic element', chip('magic-elements', 'Ice')], ['a preset search', chip('planner-presets', 'Moon at 100%')]]) {
      r = await press(find);
      ok(`${name}: Enter leaves the keyboard on it, and the page doesn't scroll`, stays(r), r);
    }
    r = await press(`document.querySelectorAll('#routes .icon-btn')[2]`, ' '); await tab.key('Tab'); const next = await here();
    ok('Space works too, and Tab goes on from there', stays(r) && /^Alarm before/.test(next.label), { r, next });
    // Rows that go away.
    await tab.run(`document.querySelectorAll('#routes .icon-btn').forEach((b, i) => { if (i < 3 && b.getAttribute('aria-pressed') === 'false') b.click(); }); document.querySelector('#route-tabs [data-tab="starred"]').click(); await sleep(500);`);
    const names = await tab.run(`return [...document.querySelectorAll('#routes .icon-btn')].map((b) => b.getAttribute('aria-label'))`);
    r = await press(`document.querySelectorAll('#routes .icon-btn')[1]`);
    ok('unstarring in the Starred list goes to the row that takes its place', names.length === 3 && r.is.label === names[2] && r.is.y === r.was.y, { names, r });
    r = await press(`document.querySelectorAll('#routes .icon-btn')[1]`);
    ok('unstarring the last row goes to the row before it', r.is.label === names[0], r);
    r = await press(`document.querySelectorAll('#routes .icon-btn')[0]`);
    ok('unstarring the only one goes to the panel', r.is.id === 'transport-panel' && r.is.y === r.was.y, r);
    await tab.key('Tab'); const inPanel = await tab.run(`return document.activeElement.closest('.panel')?.id`);
    ok('and Tab goes on inside that panel', inPanel === 'transport-panel', inPanel);
    // Kill times.
    const killed = `[...document.querySelectorAll('#nm-body button')].filter((b) => b.textContent === 'Killed')[1]`;
    const nm = await tab.run(`return ${killed}.closest('tr').querySelector('.nm-name').textContent`);
    r = await press(killed);
    ok("Killed goes to that NM's kill time", r.is.tag === 'INPUT' && r.is.label === `When ${nm} was killed` && r.is.y === r.was.y, r);
    r = await press(`document.querySelector('#nm-body .button.danger')`);
    ok("clearing a kill time goes back to that NM's Killed button", r.is.label === 'Killed' && r.is.row.startsWith(nm) && Math.abs(r.is.y - Math.min(r.was.y, r.is.end)) < 60, r); // the list gets shorter, and with it the page
    await press(killed);
    r = await press(`$('nm-clear')`);
    ok('clearing every kill time goes to the NM panel', r.is.id === 'nm-panel', r);
    // An NM's name opens its card when the player moves to it, not when the list is rebuilt around it.
    await tab.run(`const b = document.querySelectorAll('#nm-body .nm-name')[3]; b.scrollIntoView({ block: 'center' }); b.focus(); await sleep(100);`);
    await tab.key('Escape'); const other = await open(); await other.run(`$('sound-toggle').click(); await sleep(500);`); await other.close(); await sleep(400);
    const name = await tab.run(`return { on: document.activeElement.className, card: $('nm-card').hidden }`);
    ok("a rebuilt list keeps the keyboard on an NM's name without opening its card again", name.on === 'nm-name' && name.card, name);
    // Timers.
    await tab.run(`for (const n of ['one', 'two', 'three']) { $('timer-label').value = n; $('timer-add').click(); await sleep(30); } await sleep(500);`);
    r = await press(`document.querySelectorAll('#timer-body .button.danger')[0]`);
    ok('removing a timer goes to the next one', /^Remove .*(one|two|three)/.test(r.is.label) && r.is.label !== r.was.label && r.is.y === r.was.y, r);
    r = await press(`$('timer-clear')`);
    ok('clearing the timers goes to Start now', r.is.id === 'timer-add', r);
    // The alarm list. Its Remove buttons all have the same name, so the row tells them apart.
    await tab.run(`document.querySelector('[data-alarm="jp:"]').click(); document.querySelector('[data-alarm="conquest:"]').click(); await sleep(500);`);
    const list = `[...document.querySelectorAll('#alarms tr')].find((t) => /JP midnight/.test(t.textContent))`;
    r = await press(`${list}.querySelector('select')`, 'ArrowDown');
    ok('changing a warning keeps the keyboard on it', r.is.tag === 'SELECT' && /JP midnight/.test(r.is.row) && await tab.run(`return alarms().find((a) => a.kind === 'jp').lead`) === 5, r);
    r = await press(`[...${list}.querySelectorAll('button')].find((b) => b.textContent === 'On')`);
    ok('switching an alarm off keeps the keyboard on the switch', r.is.label === 'Off' && /JP midnight/.test(r.is.row), r);
    await tab.run(`while (alarms().length > 2) { document.querySelector('#alarms .danger').click(); await sleep(300); }`);
    const order = await tab.run(`return [...document.querySelectorAll('#alarms tr')].map((t) => t.cells[0].textContent)`);
    r = await press(`document.querySelectorAll('#alarms .danger')[0]`);
    ok('removing an alarm goes to the next one', r.is.label === 'Remove alarm' && r.is.row.startsWith(order[1]), { order, r });
    r = await press(`document.querySelectorAll('#alarms .danger')[0]`);
    ok('removing the last alarm goes to the panel', r.is.id === 'alarm-panel', r);
    // Starred zones and saved searches.
    await tab.run(`$('wx-star').click(); await sleep(500);`);
    r = await press(`document.querySelector('#zones-body .icon-btn')`);
    ok('unstarring the only zone stays at the top of the page', r.is.tag === 'SECTION' && r.is.y === r.was.y, r);
    await tab.run(`$('pl-clear').click(); ${chip('pl-days', 'Firesday')}.click(); $('pl-save').click(); ${chip('pl-days', 'Iceday')}.click(); $('pl-save').click(); await sleep(500);`);
    r = await press(`document.querySelectorAll('#planner-presets .chip-x')[0]`);
    ok('forgetting a saved search goes to the next one', /^Forget/.test(r.is.label) && r.is.label !== r.was.label, r);
    // A list that rebuilds by itself: the trip on top leaves.
    await tab.run(`document.querySelectorAll('#trips .bell')[0].focus();`);
    const first = await here();
    await tab.run(`window.__shift += Vana.findTrips('Port Bastok', 'Kazham', Date.now(), 1, 60000)[0].departs - Date.now() + 1000; await sleep(700);`);
    const later = await here();
    ok('a list that rebuilds by itself keeps the keyboard in the same place', later.tag === 'BUTTON' && /^Alarm before/.test(later.label) && later.row !== first.row, { first, later });
    // And nothing pulls the keyboard in from elsewhere.
    await tab.run(`$('wx-zone').focus(); document.querySelectorAll('#nm-body .bell')[2].click(); await sleep(600);`);
    ok('a rebuild leaves the keyboard alone when it is somewhere else', (await here()).id === 'wx-zone', await here());
    // The list the keyboard is in gets another button in front: the same one keeps the keyboard, not the same place.
    await tab.run(`${chip('guild-filter', 'Alchemy')}.focus(); document.querySelector('[data-server="lsb"]').click(); await sleep(600);`);
    ok('a button that moves along keeps the keyboard', (await here()).label === 'Alchemy' && await tab.run(`return !!${chip('guild-filter', 'Guild holidays')}`), await here());
    // A list waits while the mouse is held on it, and only then.
    const star = await tab.run(`const b = document.querySelectorAll('#routes .icon-btn')[0] || (document.querySelector('#route-tabs button').click(), await sleep(500), document.querySelectorAll('#routes .icon-btn')[0]); b.scrollIntoView({ block: 'center' }); window.__star = b.getAttribute('aria-pressed'); const q = b.getBoundingClientRect(); return [q.left + q.width / 2, q.top + q.height / 2]`);
    await tab.mouse('mousePressed', ...star); await tab.mouse('mouseReleased', ...star); await sleep(700);
    const starred = await tab.run(`return { was: window.__star, is: document.querySelectorAll('#routes .icon-btn')[0].getAttribute('aria-pressed') }`);
    ok('a mouse click on a star shows at once', starred.is !== starred.was, starred);
    // With the mouse, no focus ring appears where there was none.
    const at = await tab.run(`const b = document.querySelectorAll('#nm-body .bell')[4]; b.scrollIntoView({ block: 'center' }); const q = b.getBoundingClientRect(); return [q.left + q.width / 2, q.top + q.height / 2]`);
    await tab.mouse('mousePressed', ...at); await tab.mouse('mouseReleased', ...at); await sleep(600);
    ok('a mouse click leaves no focus ring behind', !(await tab.run(`return !!document.querySelector(':focus-visible')`)));
  });
  // Clearing a kill time makes the rows above shorter. At this moment of the calendar they get so much shorter
  // that the browser would move the page to hold the button still, if it had the focus too early.
  await withPage(async (tab) => {
    const r = await tab.run(`const clear = '#nm-body .button.danger'; [...document.querySelectorAll('#nm-body button')].filter((b) => b.textContent === 'Killed')[1].click(); await sleep(600);
      const b = document.querySelector(clear); b.scrollIntoView({ block: 'center' }); b.focus({ preventScroll: true }); await sleep(100); const y = scrollY, tall = $('nm-panel').offsetHeight; b.click(); await sleep(700);
      return { moved: scrollY - y, shorter: tall - $('nm-panel').offsetHeight, on: document.activeElement.textContent }`);
    ok('the page stays where it is when a list above the button gets shorter', Math.abs(r.moved) < 60 && r.shorter > 200 && r.on === 'Killed', r);
  }, { at: Date.UTC(2026, 11, 24, 3, 17) });
}

// ---- Storage ----
// Storage that refuses: full (writes fail), unreadable (reads fail too), or blocked altogether.
const REFUSING = `(() => { for (const f of ['setItem', 'removeItem']) { const real = Storage.prototype[f]; Storage.prototype[f] = function (...a) { if (window.__full && this === window.localStorage) throw new DOMException('full', 'QuotaExceededError'); return real.apply(this, a); }; }
  const get = Storage.prototype.getItem; Storage.prototype.getItem = function (...a) { if (window.__unreadable && this === window.localStorage) throw new DOMException('no', 'SecurityError'); return get.apply(this, a); };
  const now = performance.now.bind(performance); window.__later = 0; performance.now = () => now() + window.__later; })();`;
const NOTICE = `const notice = () => [...document.querySelectorAll('.toast')].some((t) => /Not saved/.test(t.textContent)), hint = () => { const h = $('alarm-unsaved'); return !!h && !h.hidden; }, listed = () => rows('alarms').map((r) => r.cells[0].textContent);`;
const JP = `document.querySelector('[data-alarm="jp:"]').click();`, TALLY = `document.querySelector('[data-alarm="conquest:"]').click();`;
const toJp = `window.__shift += Vana.nextJpMidnight(Date.now()) - Date.now() - (alarms().find((a) => a.kind === 'jp')?.lead ?? 3) * 60000 + 500;`;
async function storage() {
  await withPage(async (tab, { open }) => {
    const go = (body) => tab.run(NOTICE + body);
    let r = await go(`${JP} await sleep(400); return [notice(), hint(), alarms().length]`);
    ok('an alarm that is saved brings no warning', r.join() === 'false,false,1', r);
    r = await go(`window.__full = true; ${TALLY} document.querySelectorAll('#routes .icon-btn')[0].click(); await sleep(500); return { notice: notice(), hint: hint(), listed: listed(), stored: alarms().length, star: document.querySelectorAll('#routes .icon-btn.on').length }`);
    ok('a full storage is reported at once, by a notice and next to the alarms', r.notice && r.hint, r);
    ok('and the alarm and the star still work in this tab, though they are not stored', r.listed.length === 2 && r.star === 1 && r.stored === 1, r);
    r = await go(`await sleep(9500); return notice()`);
    ok('the notice stays', r === true);
    r = await go(`document.dispatchEvent(new Event('visibilitychange')); await sleep(400); return { listed: listed().length, star: document.querySelectorAll('#routes .icon-btn.on').length }`);
    ok('coming back to the tab does not lose what could not be saved', r.listed === 2 && r.star === 1, r);
    // Another tab that can save changes things meanwhile.
    const two = await open(); await two.run(`document.querySelectorAll('#routes .icon-btn')[1].click(); document.querySelectorAll('#routes .icon-btn')[2].click(); document.querySelector('[data-alarm="moon:4"]').click(); await sleep(500);`); await sleep(300);
    r = await until(() => go(`return { listed: listed().length, star: document.querySelectorAll('#routes .icon-btn.on').length }`), (x) => x.listed === 3 && x.star === 3);
    ok("another tab's changes come in on top of it", r.listed === 3 && r.star === 3, r);
    r = await go(`document.querySelectorAll('#routes .icon-btn')[1].click(); document.querySelectorAll('#routes .icon-btn')[1].click(); await sleep(300); return 1`);
    await two.run(`document.querySelectorAll('#routes .icon-btn')[2].click(); document.querySelector('[data-alarm="moon:4"]').click(); await sleep(500);`); 
    await until(() => go('return listed().length'), (n) => n === 2); await two.close();
    // Storage works again: the page's own retry saves everything.
    r = await go(`window.__full = false; window.__later += 31000; for (let i = 0; i < 50 && notice(); i++) await sleep(100); return { notice: notice(), hint: hint(), again: [...document.querySelectorAll('.toast')].some((t) => /Saved again/.test(t.textContent)), alarms: alarms().map((a) => a.kind).sort().join(), stars: settings().starred.length }`);
    ok('once storage works again the page saves by itself and says so', !r.notice && !r.hint && r.again, r);
    ok('with this tab\'s changes and the other\'s, and without what the other took out', r.alarms === 'conquest,jp' && r.stars === 2, r);
    await tab.load(site.url, 900);
    r = await go(`return [listed().length, document.querySelectorAll('#routes .icon-btn.on').length, notice()]`);
    ok('and it is all there after a reload', r.join() === '2,2,false', r);
  }, { before: REFUSING });

  await withPage(async (tab) => {
    const go = (body) => tab.run(NOTICE + body);
    let r = await go(`window.__full = true; ${JP} await sleep(500); ${toJp} for (let i = 0; i < 40 && !__notes.length; i++) await sleep(100); await sleep(300); return { notes: __notes.map((n) => n.title), listed: listed() }`);
    ok('an alarm that could not be saved still fires while the tab is open', r.notes.join() === 'JP midnight' && r.listed.length === 1, r);
    r = await go(`$('timer-add').click(); await sleep(500); window.__unreadable = true; document.dispatchEvent(new Event('visibilitychange')); await sleep(400); return { timers: rows('timer-body').length, listed: listed().length, notice: notice() }`);
    ok('storage that stops answering does not empty the lists', r.timers === 1 && r.listed === 1 && r.notice, r);
    r = await go(`window.__unreadable = false; const theme = document.documentElement.dataset.theme || 'system'; $('theme-toggle').click(); await sleep(100); const picked = document.documentElement.dataset.theme; document.dispatchEvent(new Event('visibilitychange')); await sleep(200); return { theme, picked, kept: document.documentElement.dataset.theme }`);
    ok('a theme that could not be saved stays on in this tab', r.picked !== r.theme && r.kept === r.picked, r);
    r = await go(`$('sound-toggle').focus(); const b = [...document.querySelectorAll('.toast')].find((t) => /Not saved/.test(t.textContent))?.querySelector('button'); b?.focus(); b?.click(); await sleep(100); const closed = { notice: notice(), back: document.activeElement.id, hint: hint() }; ${TALLY} await sleep(400); return { ...closed, again: notice() }`);
    ok('the notice can be closed; the keyboard goes back, and the line by the alarms stays', !r.notice && r.back === 'sound-toggle' && r.hint && !r.again, r);
  }, { before: REFUSING });

  // An alarm only this tab knows can't be left to the tab that delivers alarms.
  await withPage(async (tab, { open }) => {
    const two = await open();
    await two.run(`${JP} await sleep(500);`);
    await two.run(`window.__full = true; ${TALLY} await sleep(500);`);
    await tab.run(`window.dispatchEvent(new PointerEvent('pointerdown')); await sleep(400);`);
    const role = await until(async () => [await tab.run(`return $('alarm-tab').hidden`), await two.run(`return $('alarm-tab').hidden`)], (a) => a.join() === 'true,false');
    // The conquest tally is itself a JP midnight, so both alarms come due together.
    const jump = `window.__shift += Vana.nextConquestTally(Date.now()) - Date.now() - 180000 + 500;`;
    await Promise.all([tab.run(jump), two.run(jump)]); await sleep(4000); // a daily alarm steps through the days in between first
    const notes = [await tab.run(`return __notes.map((n) => n.title)`), await two.run(`return __notes.map((n) => n.title)`)];
    ok('an alarm one tab could not save fires there, though another tab delivers the alarms', role.join() === 'true,false' && notes[1].includes('Conquest tally'), { role, notes });
    ok('and an alarm both tabs know still fires once', notes.flat().filter((n) => n === 'JP midnight').length === 1, notes);
  }, { before: REFUSING });

  // Everything is saved, and then the browser stops answering.
  await withPage(async (tab) => {
    const r = await tab.run(`${NOTICE} ${JP} $('timer-add').click(); await sleep(500); window.__unreadable = true; document.dispatchEvent(new Event('visibilitychange')); await sleep(500); return { timers: rows('timer-body').length, listed: listed() }`);
    ok('saved timers and alarms stay on the page when storage can no longer be read', r.timers === 1 && r.listed.join() === 'JP midnight', r);
  }, { before: REFUSING });
  // What another tab saved is its change, not this tab's: it can take it back while this tab can't save.
  await withPage(async (tab) => {
    const theirs = (sound) => `window.__full = false; localStorage.setItem('ffxi_timer_settings', JSON.stringify({ ...settings(), sound: ${sound} })); window.__full = true;`, star = (n) => `document.querySelectorAll('#routes .icon-btn')[${n}].click(); await sleep(400);`;
    const r = await tab.run(`${star(0)} ${theirs(false)} ${star(1)} const heard = $('sound-toggle').textContent; ${theirs(true)} ${star(2)} window.__full = false; ${star(3)} return { heard, sound: settings().sound, stars: settings().starred.length }`);
    ok("a change another tab takes back stays taken back", /off/.test(r.heard) && r.sound === true && r.stars === 4, r);
  }, { before: REFUSING });

  // Another tab saved a moment ago and this tab hasn't heard of it yet: a write in the page itself tells nobody.
  await withPage(async (tab) => {
    let r = await tab.run(`localStorage.setItem('ffxi_timer_settings', JSON.stringify({ ...settings(), sound: false })); document.querySelectorAll('#routes .icon-btn')[0].click(); await sleep(400);
      return { sound: settings().sound, stars: document.querySelectorAll('#routes .icon-btn.on').length, button: $('sound-toggle').textContent }`);
    ok("a save keeps the settings another tab stored just before it", r.sound === false && r.stars === 1 && /off/.test(r.button), r);
    r = await tab.run(`${JP} await sleep(400); const theirs = { ...alarms()[0], id: 'other', kind: 'moon', ref: 4 }; localStorage.setItem('ffxi_timer_alarms', JSON.stringify([...alarms(), theirs])); ${TALLY} await sleep(400);
      return { stored: alarms().map((x) => x.kind).sort().join() }`);
    ok('and the alarms', r.stored === 'conquest,jp,moon', r);
  });

  // Damaged data: the page starts from what can be saved of it, keeps the damaged text, and says so once.
  const damaged = '{"server":"horizon","sound":"loud","timers":7}';
  await withPage(async (tab) => {
    const repaired = `[...document.querySelectorAll('.toast')].some((t) => /Saved data repaired/.test(t.textContent))`;
    let r = await tab.run(`return { told: ${repaired}, backup: localStorage.getItem('ffxi_timer_settings_backup'), stored: settings() }`);
    ok('damaged settings are repaired and the damaged text is kept', r.told && r.backup === damaged && r.stored.server === 'horizon' && r.stored.sound !== 'loud' && r.stored.timers !== 7, r);
    await tab.reload(1200);
    r = await tab.run(`return { told: ${repaired}, server: settings().server }`);
    ok('the next load finds nothing left to repair', !r.told && r.server === 'horizon', r);
  }, { store: { ffxi_timer_settings: damaged } });

  // Storage switched off from the start, as some privacy settings do.
  await withPage(async (tab) => {
    const r = await tab.run(`${NOTICE} const start = notice(); ${JP} await sleep(500); return { start, notice: notice(), hint: hint(), listed: listed().length, clock: $('v-time').textContent }`);
    ok('with storage blocked the page works, and warns when there is something to save', !r.start && r.notice && r.hint && r.listed === 1 && /\d\d:\d\d/.test(r.clock), r);
  }, { before: `if (location.pathname === '/') Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('blocked', 'SecurityError'); } });` });
}

// ---- Alarms ----
// The clock is moved to just before an alarm is due, and what the page does is counted: its notifications,
// its chimes, its toasts, and what it posts to a Discord that this test answers itself.
const DONE = `const fired = () => __notes.map((n) => n.title), toasts = () => [...document.querySelectorAll('.toast strong')].map((t) => t.textContent), listed = () => rows('alarms').map((r) => r.cells[0].textContent);
  const next = (kind) => { const f = { jp: Vana.nextJpMidnight, conquest: Vana.nextConquestTally }[kind]; return f(Date.now()); };
  const skip = async (t) => { window.__shift += t - Date.now(); await sleep(700); }; // to a time with nothing due
  // Waits longer while nothing has fired, so a busy machine doesn't look like an alarm that never came.
  const goto = async (t, wait = 900) => { const had = __notes.length; window.__shift += t - Date.now(); await sleep(wait); for (let i = 0; i < 20 && __notes.length === had; i++) await sleep(100); };
  const row = (text) => rows('alarms').find((r) => r.cells[0].textContent.includes(text)), button = (r, text) => [...r.querySelectorAll('button')].find((b) => b.textContent.startsWith(text) || b.getAttribute('aria-label') === text);`;
const MIN = 60000, HOUR = 3600000;
async function alarms() {
  const alarm = (kind, ref = '', more = {}) => ({ kind, ref, lead: 3, on: true, discord: true, ...more });
  const posts = (browser) => browser.sent.map((p) => p.body?.content || '');

  await withPage(async (tab) => {
    const go = (body) => tab.run(DONE + body);
    // Making, changing and removing one.
    let r = await go(`window.__permission = 'default'; const b = document.querySelector('[data-alarm="jp:"]'); b.click(); await sleep(400); return { on: b.getAttribute('aria-pressed'), stored: alarms(), listed: listed(), asked: __asked, notify: $('notify-button').textContent }`);
    ok('a bell adds an alarm, saves it and lists it', r.on === 'true' && r.listed.join() === 'JP midnight' && JSON.stringify(r.stored) === JSON.stringify([{ kind: 'jp', ref: '', lead: 3, on: true, discord: true }]), r);
    ok('the first alarm asks for permission to notify, and the button shows the answer', r.asked === 1 && r.notify === 'Notifications on', r);
    r = await go(`document.querySelector('[data-alarm="conquest:"]').click(); await sleep(500); const at = Vana.nextConquestTally(Date.now());
      return { asked: __asked, day: row('Conquest').cells[2].textContent.includes(new Intl.DateTimeFormat(undefined, { weekday: 'short' }).format(at)), far: at - Date.now() >= 18 * ${HOUR}, text: row('Conquest').cells[2].textContent }`);
    ok('it asks only once', r.asked === 1, r);
    ok('an alarm more than 18 hours away shows its weekday', r.day === r.far, r);
    r = await go(`const s = $('lead-default'); s.value = '10'; s.dispatchEvent(new Event('change', { bubbles: true })); document.querySelector('[data-alarm="moon:0"]').click(); await sleep(400); return alarms().map((a) => a.lead).join()`);
    ok('a new alarm takes the warning time chosen for new ones, and older ones keep theirs', r === '3,3,10', r);
    r = await go(`const sel = row('JP midnight').querySelector('select'); sel.value = '5'; sel.dispatchEvent(new Event('change', { bubbles: true })); await sleep(400); button(row('Conquest'), 'On').click(); await sleep(400); return { stored: alarms(), next: row('Conquest').cells[2].textContent, off: !!button(row('Conquest'), 'Off') }`);
    ok("an alarm's warning can be changed and the alarm switched off", r.stored[0].lead === 5 && r.stored[1].on === false && r.off && r.next === 'off', r);
    r = await go(`button(row('New Moon'), 'Remove alarm').click(); await sleep(300); const b = document.querySelector('[data-alarm="moon:0"]').getAttribute('aria-pressed'); document.querySelector('[data-alarm="conquest:"]').click(); await sleep(300); return { listed: listed(), bell: b, stored: alarms().length }`);
    ok('Remove and a second press on the bell both take an alarm out', r.listed.join() === 'JP midnight' && r.bell === 'false' && r.stored === 1, r);
    r = await go(`$('pl-clear').click(); await sleep(300); const n = alarms().length; $('pl-alarm').click(); await sleep(300); const none = alarms().length === n; [...document.querySelectorAll('#pl-days button')][0].click(); await sleep(300); $('pl-alarm').click(); await sleep(300); const q = alarms().at(-1); const name = listed().at(-1); $('pl-alarm').click(); await sleep(300); return { none, q, name, after: alarms().length === n }`);
    ok('a planner alarm needs a condition, and is for the search on screen', r.none && r.q.kind === 'planner' && r.q.ref.weekdays.join() === '0' && r.name === 'Planner: Firesday' && r.after, r);

    // Firing: five minutes before, once, with everything it should do.
    r = await go(`window.dispatchEvent(new PointerEvent('pointerdown')); const at = next('jp'); await goto(at - 5 * ${MIN} - 8000); const early = fired().length; await goto(at - 5 * ${MIN} + 200); return { early, late: __notes[0]?.at - (at - 5 * ${MIN}), fired: fired(), toasts: toasts(), chimes: __chimes, body: __notes[0]?.body, tag: __notes[0]?.tag }`);
    ok('an alarm fires at its warning time and not before', r.early === 0 && r.late >= 0 && r.fired.join() === 'JP midnight', r);
    ok('it shows a toast, chimes once and says how long is left', r.toasts.includes('JP midnight') && r.chimes === 1 && /^in (5:00|4:5\d) · 00:00 Vana'diel · /.test(r.body) && r.tag === 'jp:', r);
    r = await go(`const run = Date.now, at = next('jp') + 24 * ${HOUR}; Date.now = () => at - 2 * ${HOUR} + 500; await sleep(700); const text = row('JP midnight').cells[3].textContent; Date.now = run; await sleep(400); return text`);
    ok('a countdown counts a second that has begun as a whole one', r === '2:00:00', r);
    r = await go(`await sleep(1500); const still = fired().length; const text = row('JP midnight').cells[2].textContent, soon = row('JP midnight').cells[3].textContent; return { still, soon }`);
    ok('it does not fire again for the same event, and waits for the next one', r.still === 1 && /^1d 00:0|^2[34]:/.test(r.soon), r);
    r = await go(`await skip(next('jp') + ${HOUR}); await goto(next('jp') - 5 * ${MIN} + 200); return fired().length`);
    ok('it fires again for the next event', r === 2, r);
    // Made inside its own warning, and found late.
    r = await go(`document.querySelector('[data-alarm="jp:"]').click(); await sleep(300); await skip(next('jp') + ${HOUR}); await goto(next('jp') - ${MIN}); __notes.length = 0; document.querySelector('[data-alarm="jp:"]').click(); await sleep(900); return { fired: fired(), soon: row('JP midnight').cells[3].textContent }`);
    ok('an alarm made with its event already inside the warning waits for the one after', r.fired.length === 0 && /^1d 00:0/.test(r.soon), r);
    r = await go(`await skip(next('jp') + ${HOUR}); __notes.length = 0; await goto(next('jp') + 30 * 1000, 1200); return { fired: fired(), soon: row('JP midnight').cells[3].textContent }`);
    ok('after a sleep past the event it says nothing about what is over, and is set for the next', r.fired.length === 0 && /^23:59/.test(r.soon), r);
    r = await go(`await goto(next('jp') - 2 * ${MIN}, 1200); return fired()`);
    ok('after a sleep that ends inside the warning it still fires, late but before the event', r.join() === 'JP midnight', r);
    // Settings it has to respect.
    r = await go(`$('sound-toggle').click(); await sleep(300); await skip(next('jp') + ${HOUR}); __notes.length = 0; __chimes = 0; window.__permission = 'denied'; await goto(next('jp') - 5 * ${MIN} + 200); const quiet = { sound: settings().sound, notes: fired().length, chimes: __chimes, toast: toasts().filter((t) => t === 'JP midnight').length }; window.__permission = 'granted'; return quiet`);
    ok('with sound off and notifications refused, the toast is what is left', r.sound === false && r.notes === 0 && r.chimes === 0 && r.toast >= 1, r);
    r = await go(`button(row('JP midnight'), 'On').click(); await sleep(300); await skip(next('jp') + ${HOUR}); __notes.length = 0; await goto(next('jp') - 5 * ${MIN} + 200); const off = fired().length; await skip(next('jp') + ${HOUR}); button(row('JP midnight'), 'Off').click(); await sleep(300); await goto(next('jp') - 5 * ${MIN} + 200); return { off, on: fired().length }`);
    ok('an alarm switched off is silent, and switched on again fires', r.off === 0 && r.on === 1, r);
  });

  // The chime needs a real click first; browsers play nothing before one.
  await withPage(async (tab) => {
    const r = await tab.run(`${DONE} document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); $('test-alarm').click(); await sleep(300); const on = __chimes; $('sound-toggle').click(); await sleep(300); $('test-alarm').click(); await sleep(300); return { on, off: __chimes, notes: fired() }`);
    ok('Test shows and sounds like an alarm, and Sound off silences it', r.on === 1 && r.off === 1 && r.notes.length === 2, r);
  });

  // Each kind of alarm: what it is set for, and what makes it move.
  const kill = Date.UTC(2026, 9, 24, 11), start = Date.UTC(2026, 9, 24, 11);
  await withPage(async (tab) => {
    const go = (body) => tab.run(DONE + body);
    let r = await go(`const at = (t) => row(t)?.cells[2].textContent, vana = (t) => { const m = Vana.minuteOfDay(t); return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(Math.floor(m % 60)).padStart(2, '0') + " Vana'diel"; };
      const route = Vana.ROUTES.find((x) => x.id === 'jeuno-bastok'), guild = Vana.SHOPS.find((g) => g.npc.startsWith('Babubu')), now = Date.now();
      return { route: at('Airship')?.endsWith(vana(Vana.nextDeparture(route, now + 3 * ${MIN}))), guild: at('Fishing guild')?.endsWith(vana(Vana.nextGuildOpening(guild, now + 3 * ${MIN}, false))), moon: at('Full Moon begins')?.endsWith('00:00 Vana\\'diel'), timer: at('Custom'), nm: at('Dosetsu'), count: listed().length }`);
    ok('alarms for a ship, a guild, the moon, an NM and a timer are all set', r.route && r.guild && r.moon && r.count === 6 && r.timer !== '-' && r.nm !== '-', r);
    r = await go(`await goto(${start} + 30 * ${HOUR} - 3 * ${MIN} + 200); return fired().filter((t) => /^Custom/.test(t))`);
    ok('a timer alarm fires before the timer is ready', r.join() === 'Custom (mine) is ready', r);
    // Moving the start to now sets the alarm again.
    r = await go(`const box = document.querySelector('#timer-body .kill-time'), d = new Date(Date.now()), two = (n) => String(n).padStart(2, '0'); box.focus(); box.value = d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate()) + 'T' + two(d.getHours()) + ':' + two(d.getMinutes()); box.dispatchEvent(new Event('input', { bubbles: true })); box.blur(); await sleep(600); __notes.length = 0; return row('Custom').cells[3].textContent`);
    ok('a new start time sets its alarm again', /^1d 05:5|^1d 06:00/.test(r), r);
    r = await go(`const before = row('Dosetsu').cells[2].textContent, name = Object.keys(settings().nmKills)[0]; const cell = [...document.querySelectorAll('#nm-body tr')].find((t) => t.querySelector('.nm-name').dataset.nm === 'Dosetsu Tree|126'); [...cell.querySelectorAll('button')].find((b) => b.textContent === 'Killed').click(); await sleep(600); const x = Vana.nmList().find((n) => n.name === 'Dosetsu Tree'); return { before, after: row('Dosetsu').cells[3].textContent, wait: x.respawn ? x.respawn.min : x.lottery.cooldown }`);
    const [h, m] = r.after.split(':').map(Number);
    ok("Killed moves that NM's alarm past its timer", /d /.test(r.after) || h * 3600 + m * 60 + 60 >= r.wait, r);
    // Guild holidays exist only on the other servers, and move a guild's alarm when they are turned on.
    r = await go(`const g = Vana.SHOPS.find((x) => x.npc.startsWith('Babubu')); document.querySelector('[data-server="lsb"]').click(); await sleep(300);
      let t = Date.now(); while (Vana.nextGuildOpening(g, t + 3 * ${MIN}, true) === Vana.nextGuildOpening(g, t + 3 * ${MIN}, false)) t += ${HOUR} / 4; await skip(t);
      // How far the alarm is from the opening it should be set for; after the jump it gets there event by event.
      const off = async (holidays) => { let gap; for (let i = 0; i < 100; i++) { const n = Date.now(), [, d, h, m, s] = /^(?:(\\d+)d )?(?:(\\d+):)?(\\d+):(\\d+)$/.exec(row('Fishing guild').cells[3].textContent) || [];
        const shown = d ? (+d * 24 + +m) * ${HOUR} + +s * ${MIN} : (+(h || 0)) * ${HOUR} + +m * ${MIN} + +s * 1000; gap = n + shown - Vana.nextGuildOpening(g, n + 3 * ${MIN}, holidays); if (Math.abs(gap) < 61000) break; await sleep(100); } return gap; };
      const open = await off(false); [...document.querySelectorAll('#guild-filter button')].find((b) => b.textContent === 'Guild holidays').click(); await sleep(600); return { open, holiday: await off(true) }`);
    ok('Guild holidays moves the alarm past the holiday', Math.abs(r.open) < 61000 && Math.abs(r.holiday) < 61000, r);
    // An alarm on a removed timer goes with it.
    r = await go(`document.querySelector('#timer-body .danger').click(); await sleep(500); return listed().filter((t) => /Custom/.test(t)).length + alarms().filter((a) => a.kind === 'timer').length`);
    ok('removing a timer removes its alarm', r === 0, r);
  }, { at: Date.UTC(2026, 9, 24, 12), store: {
    ffxi_timer_settings: { lead: 3, timers: [{ id: 't1', kind: 'custom', label: 'mine', start, hours: 30 }], sound: false },
    ffxi_timer_alarms: [alarm('route', 'jeuno-bastok'), alarm('guild', 'Babubu'), alarm('moon', '4'), alarm('nm', 'Dosetsu Tree|126'), alarm('timer', 't1'), alarm('jp')],
  } });

  // A time that moves nearer sets the alarm at once. The page works it out afresh when it loads, so a reload has
  // to show the same.
  await withPage(async (tab, { open }) => {
    const move = (box, hours) => `{ const b = ${box}, d = new Date(Date.now() - ${hours} * ${HOUR}), two = (n) => String(n).padStart(2, '0'); b.focus(); b.value = d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate()) + 'T' + two(d.getHours()) + ':' + two(d.getMinutes()); b.dispatchEvent(new Event('input', { bubbles: true })); b.blur(); await sleep(700); }`;
    const next = (text) => tab.run(`${DONE} return row('${text}').cells[2].textContent`), fresh = async (text) => { await tab.reload(1200); return next(text); };
    const timer = `document.querySelector('#timer-body .kill-time')`;
    for (const [name, text, change] of [
      ['an earlier kill time', 'Xolotl', () => tab.run(move(`document.querySelector('#nm-body .kill-time')`, 200))],
      ['an earlier start', 'Custom', () => tab.run(move(timer, 10))],
      ['an earlier start set in another tab', 'Custom', async () => { const two = await open(); await two.run(move(timer, 25)); await two.close(); await sleep(500); }],
    ]) {
      const before = await next(text); await change(); const after = await next(text), again = await fresh(text);
      ok(`${name} sets the alarm for the new time`, after !== before && after === again, { before, after, again });
    }
  }, { store: {
    ffxi_timer_settings: { timers: [{ id: 't1', kind: 'custom', label: 'mine', start: START - HOUR, hours: 30 }], nmKills: { 'Xolotl|7': START - HOUR }, sound: false },
    ffxi_timer_alarms: [alarm('nm', 'Xolotl|7'), alarm('timer', 't1')],
  } });

  // Discord, answered by this test.
  await withPage(async (tab, { browser }) => {
    const go = (body) => tab.run(DONE + body);
    browser.discord = { status: 204 };
    let r = await go(`$('discord-url').value = 'https://example.com/api/webhooks/1/x'; $('discord-save').click(); await sleep(200); const bad = { text: $('discord-status').textContent, saved: settings().discord }; $('discord-test').click(); await sleep(300); return { ...bad, test: $('discord-status').textContent }`);
    ok('an address that is not a Discord webhook is refused, and nothing is sent to it', /not a Discord webhook/.test(r.text) && !r.saved && /Enter a Discord/.test(r.test) && browser.sent.length === 0, { r, sent: browser.sent });
    r = await go(`$('discord-url').value = '${WEBHOOK}'; $('discord-save').click(); await sleep(500); $('discord-test').click(); await sleep(400); return { saved: settings().discord, status: $('discord-status').textContent }`);
    ok('a webhook is saved and Send test posts one message', r.saved === WEBHOOK && /Test sent/.test(r.status) && posts(browser).length === 1 && /ffxi-timer test/.test(posts(browser)[0]), { r, sent: browser.sent });
    browser.sent.length = 0;
    r = await go(`$('timer-label').value = '@everyone <@&1>'; const k = $('timer-kind'); k.value = 'custom'; k.dispatchEvent(new Event('change', { bubbles: true })); $('timer-hours').value = '1'; $('timer-add').click(); await sleep(500); document.querySelector('#timer-body .bell').click(); await sleep(400);
      const at = settings().timers[0].start + ${HOUR}; await goto(at - 3 * ${MIN} + 200, 1200); return { at, fired: fired() }`);
    const post = browser.sent[0] || {};
    ok('an alarm posts once, with the time as a Discord timestamp', browser.sent.length === 1 && post.url === WEBHOOK && post.method === 'POST' && post.body?.content.includes(`<t:${Math.round(r.at / 1000)}:T>`) && r.fired.length === 1, { r, sent: browser.sent });
    ok('and nothing in it can ping anyone', JSON.stringify(post.body?.allowed_mentions) === '{"parse":[]}' && post.body.content.includes('@everyone'), post);
    // Per alarm.
    browser.sent.length = 0;
    r = await go(`document.querySelector('[data-alarm="jp:"]').click(); await sleep(400); button(row('JP midnight'), 'Discord: on').click(); await sleep(400); await goto(next('jp') - 3 * ${MIN} + 200, 1200); return { fired: fired(), stored: alarms().find((a) => a.kind === 'jp') }`);
    ok('an alarm with Discord off fires here and posts nothing', r.stored.discord === false && r.fired.includes('JP midnight') && browser.sent.length === 0, { r, sent: browser.sent });
    // Discord failing, in the ways it can.
    await go(`button(row('JP midnight'), 'Discord: off').click(); await sleep(300);`);
    for (const [name, answer] of [['Discord answers 404', { status: 404 }], ['Discord answers 500', { status: 500 }], ['the network is down', 'offline']]) {
      browser.discord = answer; browser.sent.length = 0;
      r = await go(`await skip(next('jp') + ${HOUR}); __notes.length = 0; const at = next('jp'); await goto(at - 3 * ${MIN} + 200, 1500); return { fired: fired(), again: row('JP midnight').cells[3].textContent }`);
      ok(`when ${name}, the alarm still fires here, once, is posted once and is set for the next day`, r.fired.join() === 'JP midnight' && browser.sent.length === 1 && /^1d 00:0|^2[34]:/.test(r.again), { r, sent: browser.sent });
    }
    browser.discord = { status: 204 }; browser.sent.length = 0;
    r = await go(`$('discord-url').value = ''; $('discord-save').click(); await sleep(400); await skip(next('jp') + ${HOUR}); __notes.length = 0; await goto(next('jp') - 3 * ${MIN} + 200, 1200); return { fired: fired().length, saved: settings().discord, buttons: !!button(row('JP midnight'), 'Discord') }`);
    ok('with the webhook taken out, alarms fire and post nothing', r.fired === 1 && r.saved === '' && !r.buttons && browser.sent.length === 0, { r, sent: browser.sent });
  });

  // An alarm saved before the per-alarm switch existed has no discord field and posts.
  await withPage(async (tab, { browser }) => {
    browser.discord = { status: 204 };
    const r = await tab.run(`${DONE} await goto(next('jp') - 3 * ${MIN} + 200, 1200); return fired()`);
    ok('an alarm saved before the Discord switch existed still posts', r.join() === 'JP midnight' && browser.sent.length === 1, { r, sent: browser.sent });
  }, { store: { ffxi_timer_settings: { discord: WEBHOOK }, ffxi_timer_alarms: [{ kind: 'jp', ref: '', lead: 3, on: true }] } });

  // No notification support, and permission refused when asked.
  await withPage(async (tab) => {
    const r = await tab.run(`${DONE} const label = $('notify-button').textContent, off = $('notify-button').disabled; document.querySelector('[data-alarm="jp:"]').click(); await sleep(300); await goto(next('jp') - 3 * ${MIN} + 200, 1200); return { label, off, toasts: toasts() }`);
    ok('a browser without notifications says so, and the alarm still shows its toast', r.label === 'No notifications here' && r.off && r.toasts.includes('JP midnight'), r);
  }, { before: 'delete window.Notification;' });
  await withPage(async (tab) => {
    const r = await tab.run(`${DONE} document.querySelector('[data-alarm="jp:"]').click(); await sleep(300); const label = $('notify-button').textContent; await goto(next('jp') - 3 * ${MIN} + 200, 1200); return { label, notes: fired(), toasts: toasts() }`);
    ok('with notifications refused when asked, the button says so and the toast still shows', r.label === 'Notifications blocked' && r.notes.length === 0 && r.toasts.includes('JP midnight'), r);
  }, { before: `window.__permission = 'default'; Notification.requestPermission = () => { window.__asked++; window.__permission = 'denied'; return Promise.resolve('denied'); };` });
}

// ---- Several tabs ----
// Three tabs of one browser: every alarm is delivered once, by one of them, whatever happens to that one.
async function tabs() {
  const each = (list, body) => Promise.all(list.map((t) => t.run(DONE + body)));
  const jump = (kind) => `const at = next('${kind}') - 3 * ${MIN} + 200; await goto(at, 1800); return fired()`;
  const role = `return $('alarm-tab').hidden`;
  await withPage(async (one, { browser, open }) => {
    browser.discord = { status: 204 };
    const two = await open(), three = await open(), all = [one, two, three];
    await one.run(`$('discord-url').value = '${WEBHOOK}'; $('discord-save').click(); document.querySelector('[data-alarm="jp:"]').click(); await sleep(700);`);
    let r = await until(() => each(all, `return listed().join()`), (a) => a.every((x) => x === 'JP midnight'));
    ok('an alarm added in one tab shows in the others', r.every((x) => x === 'JP midnight'), r);
    r = await until(() => each(all, role), (a) => a.filter(Boolean).length === 1);
    ok('one tab delivers and the other two say so', r.filter(Boolean).length === 1, r);
    r = await each(all, jump('jp'));
    ok('three tabs: one notification and one Discord post', r.flat().join() === 'JP midnight' && browser.sent.length === 1, { r, sent: browser.sent.length });
    await two.run(`window.dispatchEvent(new PointerEvent('pointerdown')); await sleep(400);`);
    r = await until(() => each(all, role), (a) => a.join() === 'false,true,false');
    ok('a click in a tab moves delivery there', r.join() === 'false,true,false', r);
    browser.sent.length = 0; await each(all, `await skip(next('jp') + ${HOUR}); __notes.length = 0;`);
    r = await each(all, jump('jp'));
    ok('and that tab delivers the next one', r.map((x) => x.length).join() === '0,1,0' && browser.sent.length === 1, { r, sent: browser.sent.length });
    await two.close(); await sleep(700);
    r = await until(() => each([one, three], role), (a) => a.filter(Boolean).length === 1);
    ok('when it closes, one of the others takes over', r.filter(Boolean).length === 1, r);
    // A frozen tab gives the job away and queues up again when it runs.
    const [boss, rest] = r[0] ? [one, three] : [three, one];
    await boss.run(`document.dispatchEvent(new Event('freeze')); await sleep(500);`);
    r = await until(() => each([boss, rest], role), (a) => a.join() === 'false,true');
    ok('a tab the browser freezes hands over', r.join() === 'false,true', r);
    await boss.run(`document.dispatchEvent(new Event('resume')); await sleep(300);`);
    browser.sent.length = 0; await each([one, three], `await skip(next('jp') + ${HOUR}); __notes.length = 0;`);
    r = await each([boss, rest], jump('jp'));
    ok('and after it wakes there is still one delivery', r.map((x) => x.length).join() === '0,1' && browser.sent.length === 1, { r, sent: browser.sent.length });
    // Switched off, changed and removed from the tab that doesn't deliver.
    await boss.run(`${DONE} button(row('JP midnight'), 'On').click();`);
    await until(() => each([one, three], `return !!button(row('JP midnight'), 'Off')`), (a) => a.every(Boolean));
    browser.sent.length = 0; await each([one, three], `await skip(next('jp') + ${HOUR}); __notes.length = 0;`);
    r = await each([one, three], jump('jp'));
    ok('an alarm switched off in one tab is silent in all', r.flat().length === 0 && browser.sent.length === 0, r);
    // Both tabs add at the same moment.
    await Promise.all([one, three].map((t, i) => t.run(`document.querySelector('#guild-filter button:nth-child(2)').click(); await sleep(300); for (let k = 0; k < 8; k++) { document.querySelectorAll('#guilds .bell')[${i} * 8 + k].click(); await sleep(7); }`)));
    r = await until(() => each([one, three], `return [listed().length, alarms().length]`), (a) => a.flat().every((n) => n === 17));
    ok('alarms added in two tabs at once are all kept', r.flat().every((n) => n === 17), r);
  });

  // Storage events that never arrive: the tab reads storage before it delivers, so it can't act on old news.
  await withPage(async (one, { open }) => {
    await one.run(`document.querySelector('[data-alarm="jp:"]').click(); await sleep(500);`);
    const two = await open();
    await two.run(`${DONE} button(row('JP midnight'), 'On').click(); await sleep(500);`);
    let r = await one.run(`${DONE} return { listed: listed().length, on: !!button(row('JP midnight'), 'On') }`);
    ok('(this tab did not hear that the alarm was switched off)', r.listed === 1 && r.on, r);
    r = await one.run(DONE + jump('jp'));
    ok('an alarm another tab switched off does not fire from an older copy', r.length === 0, r);
    await one.run(`$('timer-kind').value = 'custom'; $('timer-kind').dispatchEvent(new Event('change', { bubbles: true })); $('timer-hours').value = '2'; $('timer-add').click(); await sleep(400); document.querySelector('#timer-body .bell').click(); await sleep(500);`);
    // Another tab moves the timer's start an hour on; this tab is still set for the old time.
    await two.run(`const s = settings(); s.timers[0].start += ${HOUR}; localStorage.setItem('ffxi_timer_settings', JSON.stringify(s));`);
    r = await one.run(`${DONE} __notes.length = 0; const at = settings().timers[0].start - ${HOUR} + 2 * ${HOUR}; await goto(at - 3 * ${MIN} + 200, 1200); const early = fired().length; await goto(at + ${HOUR} - 3 * ${MIN} + 200, 1200); return { early, then: fired() }`);
    ok("a timer moved in another tab doesn't fire at its old time, and does at its new one", r.early === 0 && r.then.join() === 'Custom is ready', r);
  }, { before: `addEventListener('storage', (e) => e.stopImmediatePropagation(), true);` });

  // Without Web Locks every tab tries, and the shared record of deliveries keeps it to one.
  const noLocks = `delete Navigator.prototype.locks;`;
  const noDatabase = `Object.defineProperty(window, 'indexedDB', { get() { throw new DOMException('no', 'SecurityError'); } });`;
  for (const [name, before] of [['without Web Locks', noLocks], ['without IndexedDB', noDatabase]]) {
    await withPage(async (one, { open }) => {
      const two = await open();
      await one.run(`document.querySelector('[data-alarm="jp:"]').click(); await sleep(600);`);
      const r = await each([one, two], jump('jp'));
      ok(`${name}: two tabs still deliver once`, r.flat().join() === 'JP midnight', r);
      const next = [await one.run(`${DONE} await skip(next('jp') + ${HOUR}); __notes.length = 0; return 1`), await two.run(`${DONE} await skip(next('jp') + ${HOUR}); __notes.length = 0; return 1`)];
      const again = await each([one, two], jump('jp'));
      ok(`${name}: and once again the next day`, next.length === 2 && again.flat().join() === 'JP midnight', again);
    }, { before });
  }
  // With neither, one after the other: the record in storage is what stops the second.
  await withPage(async (one, { open }) => {
    const two = await open();
    await one.run(`document.querySelector('[data-alarm="jp:"]').click(); await sleep(600);`);
    const r = [await one.run(DONE + jump('jp')), await two.run(DONE + jump('jp'))];
    ok('with neither, a tab that comes second does not repeat it', r.flat().join() === 'JP midnight', r);
  }, { before: noLocks + noDatabase });
}

// ---- Weather ----
// Retail's exact times on the page, against the schedule worked out here. That the schedule itself is right is
// what tests/retail-weather.mjs is for.
const require = createRequire(import.meta.url), Exact = require('../retail-weather.js'), Vana = require('../vana.js');
Exact.useData(require('../retail-weather-data.js'));
const JUGNER = 104, THUNDER = 14;
const SAVED = { wxZone: JUGNER, magicZone: JUGNER, magicElement: 'lightning', wxFind: [THUNDER], starredZones: [JUGNER, 82, 202], server: 'retail', hour12: false,
  planner: { weekdays: [], phases: [], from: null, to: null, minPercent: null, maxPercent: null, zone: JUGNER, weatherElements: ['lightning'], weatherDouble: false, weatherChance: 'any' } };
// What the page says, read the way a player sees it: nothing from a part that is hidden.
const SEE = `const shown = (e) => !!e && e.getClientRects().length > 0, text = (e) => (shown(e) ? e.innerText.replace(/\\s+/g, ' ').trim() : ''), all = (sel) => [...document.querySelectorAll(sel)].filter(shown).map((e) => text(e));
  const time = (ms) => new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', second: '2-digit', hour12: false }).format(ms);
  const secs = (t) => t.split(':').reduce((a, x) => a * 60 + Number(x), 0), server = async (id) => { document.querySelector('[data-server="' + id + '"]').click(); await sleep(900); };
  const labels = () => [...document.querySelectorAll('.experimental')].filter(shown).map((e) => e.id).sort().join();
  const ready = async () => { for (let i = 0; i < 100 && !$('nm-body').querySelector('.nm-name'); i++) await sleep(100); };`;
const LABELS = 'fishing-experimental,magic-experimental,nm-experimental,pl-exact,wf-experimental,wx-experimental,zones-experimental';
async function weather() {
  const block = (fn, more = {}) => withPage(async (tab, rest) => fn((body) => tab.run(DONE + SEE + body), tab, rest), { store: { ffxi_timer_settings: { ...SAVED, ...more.settings } }, ...more });
  const PANELS = `({ weather: text($('weather-panel')), finder: text($('finder-panel')), planner: text($('pl-body')), magic: text($('magic-panel')), stars: text($('zones-card')), nm: text($('nm-body')), fish: text($('fishing-panel')) })`;

  await block(async (go) => {
    // One moment, and what every panel has to say about it.
    const at = await go(`await ready(); return Date.now()`), { current, next } = Exact.now(JUGNER, at), coming = [];
    for (let t = next.start; coming.length < 8; t = coming[coming.length - 1].end) coming.push(Exact.now(JUGNER, t).current);
    const name = (p) => Vana.WEATHERS[p.weather];
    let r = await go(`return { cards: all('#wx-now .wx-card'), rows: rows('wx-coming').map((r) => [...r.cells].map(text)), want: ${JSON.stringify(coming)}.map((p) => [time(p.start), time(p.end)]), since: time(${current.start}), until: time(${current.end}), then: time(${next.end}), left: (${current.end} - Date.now()) / 1000, days: $('wx-days').open, labels: labels() }`);
    ok('the Weather panel shows the weather now, when it changes and what comes then', r.cards.length === 3 && r.cards[0].includes(name(current)) && r.cards[0].includes(r.since) && r.cards[1].includes(r.until) && r.cards[2].includes(name(next)) && r.cards[2].includes(r.then), r);
    ok('its countdown runs to the change', Math.abs(Number(r.cards[1].split(' ')[2].split(':').reduce((a, x) => a * 60 + Number(x), 0)) - r.left) < 2.5, r);
    ok('the eight changes after it have the right weather, start and end, to the second', r.rows.length === 8 && r.rows.every((c, i) => c[0] === name(coming[i]) && c[1] === r.want[i][0] && c[2] === r.want[i][1]), r);
    ok('the daily forecast is folded away under them', r.days === false, r);
    ok('every part of the page that uses these times is labeled Experimental', r.labels === LABELS, r.labels);

    const thunder = Exact.periods(JUGNER, at, at + 5 * Vana.DAY).find((p) => p.weather === THUNDER && p.end > at + 5000);
    r = await go(`const f = rows('wf-exact').find((x) => x.innerText.includes('Jugner Forest')); return { want: [time(${thunder.start}), time(${thunder.end})], finder: [...f.cells].map(text), planner: [...rows('pl-body')[0].cells].map(text), star: text(rows('zones-body')[0]), magic: text(rows('magic-body').find((x) => x.classList.contains('live')) || rows('magic-body')[0]) }`);
    ok('the finder and the planner have the same time for the next Thunder there', r.finder[2] === r.want[0] && r.planner[0].endsWith(r.want[0]) && r.planner[1].endsWith(r.want[1]), r);
    ok('the starred zone says the same weather as the panel', r.star.includes(`now ${name(current)} for`) && r.star.includes(`then ${name(next)} until`), r);
    const day = Vana.clock(at).dayNumber, hm = (t) => { const c = Vana.clock(t); return `${String(c.hour).padStart(2, '0')}:${String(c.minute).padStart(2, '0')}`; };
    const slots = Vana.useWeatherData(require('../weather-data.js')) || Exact.periods(JUGNER, Vana.dayStartOf(day), Vana.dayStartOf(day + 1)).filter((p) => p.weather === THUNDER).map((p) => hm(Math.max(p.start, Vana.dayStartOf(day))));
    ok("elemental magic has today's Thunder at the same Vana'diel times", slots.length > 0 && slots.every((s) => r.magic.includes(s)), { slots, magic: r.magic });

    // A change goes by.
    r = await go(`await skip(${current.end} - 3000); const before = all('#wx-now .wx-card')[0]; await skip(${current.end} + 300); const after = all('#wx-now .wx-card'); return { before, after, first: text(rows('wx-coming')[0]), star: text(rows('zones-body')[0]) }`);
    ok('when it changes, the cards, the list and the starred zone all move on', r.before.includes(name(current)) && r.after[0].includes(name(next)) && r.first.startsWith(name(coming[1])) && r.star.includes(`now ${name(next)}`), r);
    // The computer's clock is set back.
    r = await go(`await skip(${current.start} + 2000); return { cards: all('#wx-now .wx-card'), star: text(rows('zones-body')[0]), first: [...rows('wx-coming')[0].cells].map(text), want: time(${next.start}) }`);
    ok('after the clock is set back the cards, the list and the starred zone are right again', r.cards[0].includes(name(current)) && /^changes in \d/i.test(r.cards[1]) && !/-\d/.test(r.cards[1].split('·')[0]) && r.first[0] === name(next) && r.first[1] === r.want && r.star.includes(`now ${name(current)} for`), r);
  });

  // Zones without exact times, and one that never changes.
  await block(async (go) => {
    let r = await go(`await ready(); return { note: text($('wx-server-note')), exact: shown($('wx-exact')) || shown($('wx-now')), days: rows('wx-body').length, open: $('wx-days').open, label: shown($('wx-experimental')), count: $('wx-count').selectedOptions[0].textContent, stars: rows('zones-body').map(text) }`);
    ok('a zone whose times are not known says so and has the daily forecast only', /^The exact times aren't known for this zone yet/.test(r.note) && !r.exact && r.days === 8 && r.open && !r.label && r.count === '8 days', r);
    ok('starred, it shows today and tomorrow beside the zones with times', /today .* tomorrow/.test(r.stars[1]) && /^★ Jugner Forest now /.test(r.stars[0]) && /always Thunderstorms$/.test(r.stars[2]), r.stars);
    r = await go(`location.hash = '#weather&zone=202'; await sleep(700); return { note: text($('wx-server-note')), cards: all('#wx-now .wx-card'), exact: shown($('wx-exact')) }`);
    ok('a zone that never changes says that, without a countdown', r.note === 'The weather here never changes.' && r.cards.length === 1 && /^Always /i.test(r.cards[0]) && !r.exact, r);
    r = await go(`location.hash = '#find&w=14'; await sleep(900); return { exact: rows('wf-exact').map((x) => x.cells[0].innerText), days: rows('wf-soon').map((x) => x.cells[0].innerText) }`);
    const zones = (list) => new Set(list.flatMap((t) => t.split(',').map((x) => x.trim())).filter(Boolean)), a = zones(r.exact), d = zones(r.days);
    ok('the finder keeps zones with times and zones without them in tables of their own', a.has('Jugner Forest') && d.has('Jugner Forest [S]') && ![...a].some((z) => d.has(z)), r);
    r = await go(`location.hash = '#find&w=0'; await sleep(900); return { on: document.querySelector('#wf-chips [aria-pressed="true"]')?.textContent, rows: rows('wf-exact').length }`);
    ok('Clear can be searched for on Retail', r.on === 'Clear' && r.rows > 5, r);
  }, { settings: { wxZone: 82 } });

  // The three servers, one after another on the same page.
  await block(async (go) => {
    const r = await go(`await ready(); const seen = {}; const was = Date.now; const fixed = Date.now(); Date.now = () => fixed; await sleep(600);
      for (const s of ['retail', 'horizon', 'lsb', 'retail']) { await server(s); await sleep(1800); const k = seen[s] ? s + '2' : s, panels = ${PANELS}; seen[k] = { ...panels, plain: Object.values(panels).map((t) => t.replace(/ ?experimental/gi, '')), labels: labels(), chance: shown($('pl-chance')), exact: ['wx-now', 'wx-exact', 'wf-exact-wrap'].filter((id) => shown($(id))).join(), now: / now \\w+ for \\d/.test(text($('zones-card'))) }; } return seen`);
    ok('with HorizonXI or LSB picked nothing on the page is exact or labeled so', ['horizon', 'lsb'].every((s) => r[s].labels === '' && r[s].exact === '' && r[s].chance && !r[s].now && !/Experimental/i.test(JSON.stringify(r[s]))), { h: [r.horizon.labels, r.horizon.exact, r.horizon.chance, r.horizon.now], l: [r.lsb.labels, r.lsb.exact] });
    ok('HorizonXI and LSB show the same weather', ['weather', 'finder', 'planner', 'stars'].every((k) => r.horizon[k] === r.lsb[k]), { h: r.horizon.weather.slice(0, 300), l: r.lsb.weather.slice(0, 300) });
    ok('back on Retail every panel says what it said before', Object.keys(r.retail).every((k) => JSON.stringify(r.retail[k]) === JSON.stringify(r.retail2[k])), Object.keys(r.retail).filter((k) => r.retail[k] !== r.retail2[k]));
    ok('every panel that uses weather differs between Retail and LSB', r.retail.plain.length === 7 && r.retail.plain.every((t, i) => t !== r.lsb.plain[i]), r.retail.plain.map((t, i) => t !== r.lsb.plain[i]));
  });

  // A server picked in one tab: the other one's forecast goes with it, both ways.
  await block(async (go, tab, { open }) => {
    const second = await open(), look = () => second.run(DONE + SEE + `return labels() + '|' + (shown($('wx-exact')) ? rows('wx-coming').length : 0) + '|' + text($('wx-server-note')).slice(0, 12)`);
    const retail = await until(look, (x) => x.startsWith(LABELS)), lsb = (await go(`await ready(); await server('lsb')`), await until(look, (x) => x.startsWith('|'))), back = (await go(`await server('retail')`), await until(look, (x) => x.startsWith(LABELS)));
    ok('a server picked in another tab brings its own weather along', retail === `${LABELS}|8|Retail's wea` && lsb === '|0|LandSandBoat' && back === retail, { retail, lsb, back });
  });

  // The new data file or program is missing: the page goes on with the daily table and says so.
  for (const lost of ['RetailWeatherData', 'RetailWeather']) {
    await block(async (go) => {
      const r = await go(`await ready(); return { note: text($('wx-server-note')), days: rows('wx-body').length, labels: labels(), finder: rows('wf-soon').length, planner: rows('pl-body').length, nm: rows('nm-body').length, stars: rows('zones-body').length }`);
      ok(`without ${lost} the page has the daily forecast everywhere and says the times are missing`, /^The exact times didn't load/.test(r.note) && r.days === 8 && r.labels === '' && r.finder > 5 && r.planner === 8 && r.nm > 30 && r.stars === 3, r);
    }, { before: `Object.defineProperty(window, '${lost}', { get() { return undefined; }, set() {}, configurable: false });` });
  }

  // Alarms for a weather.
  const plan = { kind: 'planner', ref: SAVED.planner, lead: 3, on: true, discord: false };
  const next = Exact.periods(JUGNER, START, START + 20 * Vana.DAY).filter((p) => p.weather === THUNDER && p.start > START + 10 * MIN);
  await block(async (go) => {
    let r = await go(`await goto(${next[0].start} - 3 * ${MIN} - 6000, 700); const early = fired().length; await goto(${next[0].start} - 3 * ${MIN} + 200); return { early, late: __notes[0]?.at - (${next[0].start} - 3 * ${MIN}), n: __notes.length, body: __notes[0]?.body }`);
    ok('a planner alarm for a weather rings before the moment it starts, once', r.early === 0 && r.n === 1 && r.late >= 0 && r.late < 1500, r);
    r = await go(`await goto(${next[1].start} - 3 * ${MIN} + 200); return { n: __notes.length, late: __notes[1]?.at - (${next[1].start} - 3 * ${MIN}) }`);
    ok('and again for the next time', r.n === 2 && r.late >= 0 && r.late < 1500, r);
    // Another server: the alarm follows its forecast, whole days, and nothing rings for the switch itself.
    r = await go(`const q = settings().planner; await server('lsb'); const n = __notes.length, soon = [...rows('alarms')[0].cells].map(text), day = Vana.findWindows(Date.now(), q, 3).find((w) => w.start > Date.now() + 3 * ${MIN}); await goto(day.start - 3 * ${MIN} + 200); return { n, soon, whole: Vana.clock(day.start).hour + ':' + Vana.clock(day.start).minute, rang: __notes.length, late: __notes[__notes.length - 1].at - (day.start - 3 * ${MIN}) }`);
    ok('after a switch to LSB it rings for the start of a day that names the weather, and not for the switch', r.n === 2 && r.whole === '0:0' && r.rang === 3 && r.late >= 0 && r.late < 1500, r);
    r = await go(`await server('retail'); const n = __notes.length, now = Date.now(); return { n, now }`);
    const after = Exact.periods(JUGNER, r.now, r.now + 20 * Vana.DAY).find((p) => p.weather === THUNDER && p.start > r.now + 4 * MIN), m = await go(`await skip(${after.start} - 3 * ${MIN} - 8000); const n = __notes.length; await goto(${after.start} - 3 * ${MIN} + 200); return { n, rang: __notes.length, late: __notes[__notes.length - 1].at - (${after.start} - 3 * ${MIN}) }`);
    ok('back on Retail it rings for the exact start again', r.n === 3 && m.rang === m.n + 1 && m.late >= 0 && m.late < 1500, { r, m });
  }, { store: { ffxi_timer_settings: SAVED, ffxi_timer_alarms: [plan] } });

  // A weather that comes back sooner than the warning is long: both times ring, each once.
  const starts = Exact.periods(JUGNER, START, START + 40 * Vana.DAY).filter((p) => p.weather === THUNDER && p.start > START + 11 * MIN).map((p) => p.start), i = starts.findIndex((t, n) => n > 0 && t - starts[n - 1] < 9 * MIN && t - starts[n - 1] > 2 * MIN);
  await block(async (go) => {
    const r = await go(`await skip(${starts[i - 1]} - 10 * ${MIN} - 30000); await sleep(9000); /* catching up takes a moment for each start skipped */ __notes.length = 0; await goto(${starts[i - 1]} - 10 * ${MIN} + 200); const one = __notes.length; await goto(${starts[i]} - 10 * ${MIN} + 200); const two = __notes.length; await skip(${starts[i]} - 60000); return { one, two, end: __notes.length, late: __notes[1]?.at - (${starts[i]} - 10 * ${MIN}) }`);
    ok('two starts closer together than the warning both ring', i > 0 && r.one === 1 && r.two === 2 && r.late >= 0 && r.late < 1500, { i, gap: (starts[i] - starts[i - 1]) / MIN, r });
  }, { store: { ffxi_timer_settings: SAVED, ffxi_timer_alarms: [{ ...plan, lead: 10 }] } });

  // Times far away have a date, the best of a day is over when its weather is, and the converter agrees with the times shown.
  await block(async (go) => {
    Vana.useForecast(Exact);
    const far = Vana.findWindows(START, { weekdays: [5], phases: [0], zone: JUGNER, weatherElements: ['lightning'] }, 8).map((w) => w.start);
    Vana.useForecast(null);
    let r = await go(`await ready(); return { rows: rows('pl-body').map((x) => text(x.cells[0])), want: ${JSON.stringify(far)}.map((t) => String(new Date(t).getDate())) }`);
    ok('a window more than six days away has its date', far[2] - START > 6 * 24 * HOUR && r.rows.length === 8 && r.rows.slice(2).every((t, n) => /[A-Z][a-z]{2} \d|\d \w/.test(t) && t.includes(r.want[n + 2])), r);
    // Lightningday with its last Thunder over: the best is the next one, not that day.
    const list = Exact.periods(JUGNER, START, START + 30 * Vana.DAY), day = (() => { for (let d = Vana.clock(START).dayNumber + 1; ; d++) { if (Vana.mod(d, 8) !== 5) continue; const end = Vana.dayStartOf(d + 1), last = list.filter((p) => p.weather === THUNDER && p.start < end && p.end > Vana.dayStartOf(d)).pop(); if (last && end - last.end > 3 * MIN) return { over: last.end }; } })();
    r = await go(`await skip(${day.over} + 30000); await sleep(800); return text($('magic-best'))`);
    ok('elemental magic does not call a bonus running after its weather ended', !/ now, /.test(r) && / in \d/.test(r), r);
    const change = Exact.now(JUGNER, START).next, c = Vana.clock(change.start);
    r = await go(`const ids = ['cv-year', 'cv-month', 'cv-date', 'cv-hour', 'cv-minute']; [${c.year}, ${c.month}, ${c.date}, ${c.hour}, ${c.minute}].forEach((v, i) => { $(ids[i]).value = String(v); }); $(ids[4]).dispatchEvent(new Event('change', { bubbles: true })); await sleep(600); return { out: text($('cv-out')) }`);
    ok("the converter has the new weather at the Vana'diel time a change is shown at", r.out.includes(`Jugner Forest ${Vana.WEATHERS[change.weather]}`), r);
    // A saved search says "usual" where that counts.
    r = await go(`const names = () => [...document.querySelectorAll('.saved-plan .chip')].map((x) => x.title).join(); const a = names(); await server('horizon'); const b = names(); await server('retail'); return [a, b, names()]`);
    ok("a saved search's name follows the server", !/usual/.test(r[0]) && /\(usual\)/.test(r[1]) && r[2] === r[0], r);
  }, { settings: { planner: { ...SAVED.planner, weekdays: [5], phases: [0] }, savedPlans: [{ ...SAVED.planner, weatherChance: 'usual' }] } });

  // The time zone of the device: the same moment, with that zone's hour.
  await block(async (go, tab) => {
    const seen = [];
    for (const zone of ['Asia/Tokyo', 'America/Chicago', 'Australia/Lord_Howe']) {
      await tab.send('Emulation.setTimezoneOverride', { timezoneId: zone });
      await tab.reload(900);
      const r = await go(`return { now: Date.now(), change: text(rows('wx-coming')[0].cells[1]), offset: new Date().getTimezoneOffset() }`), want = Exact.now(JUGNER, r.now).next.start;
      seen.push({ zone, offset: r.offset, change: r.change, want: new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: zone }).format(want) });
    }
    ok('in another time zone the changes have the same moment and its local time', new Set(seen.map((s) => s.offset)).size === 3 && seen.every((s) => s.change.replace(/^24/, '00').padStart(8, '0') === s.want), seen);
  });

  // Phones: nothing makes the page wider, and the list of changes fits without scrolling sideways.
  await block(async (go, tab) => {
    const bad = [];
    for (const width of [320, 390, 768]) {
      await tab.send('Emulation.setDeviceMetricsOverride', { width, height: 800, deviceScaleFactor: 1, mobile: true });
      for (const s of ['retail', 'lsb']) {
        const r = await go(`await server('${s}'); return { page: document.documentElement.scrollWidth - innerWidth, list: ['wx-coming', 'wf-exact', 'zones-body'].map((id) => { const w = $(id).closest('.table-wrap'); return w && shown(w) ? w.scrollWidth - w.clientWidth : 0; }) }`);
        if (r.page > 0 || (s === 'retail' && width >= 360 && r.list.some((x) => x > 0))) bad.push({ width, s, r });
      }
    }
    ok('on phone widths the page is no wider than the screen, and the new lists fit', !bad.length, bad);
  });
}

const BLOCKS = { dates, planner, focus, storage, weather, alarms, tabs };

await isolation();
if (failed) console.log('A guard did not hold, so nothing else was run.');
else {
  for (const [name, block] of Object.entries(BLOCKS)) {
    if (only && only !== name) continue;
    console.log(`-- ${name}`);
    try { await block(); } catch (e) { ok(`${name} ran to its end`, false, e.stack); }
  }
}
site.close();
console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
