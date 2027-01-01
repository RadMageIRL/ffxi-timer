// A browser smoke test: the page in headless Chrome over the DevTools protocol, served from this repo on
// 127.0.0.1, with no packages. It starts the page with empty storage, reloads it, and starts it again with
// saved data from v0.8, and checks that it loads every file without errors and that the main controls work.
//
//   node tests/smoke.mjs        (CHROME=<path> picks the browser; otherwise the usual install paths are tried)
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { launch, serve, root, sleep } from './browser.mjs';
import { previewCheck } from './streamer-preview.mjs';

export { serve };
export const FIXTURE = JSON.parse(readFileSync(join(root, 'tests/fixtures/v0.8-storage.json'), 'utf8'));

// The checks run inside the page. Each returns a list of [name, passed, detail].
const PRELUDE = `const out = [], ok = (name, pass, detail = '') => out.push([name, !!pass, String(detail)]);
  const $ = (id) => document.getElementById(id), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const rows = (id) => $(id).querySelectorAll('tr:not(.empty)').length;
  const repaired = () => [...document.querySelectorAll('.toast strong')].some((x) => /repaired/i.test(x.textContent));`;
export const CHECKS = {
  fresh: `${PRELUDE}
  const away = performance.getEntriesByType('resource').map((r) => r.name).filter((u) => new URL(u).origin !== location.origin);
  ok('nothing is loaded from another site', away.length === 0, away.join(' '));
  ok("the clock shows a Vana'diel time", /^\\d\\d:\\d\\d$/.test($('v-time').textContent), $('v-time').textContent);
  const counts = ['routes', 'guilds', 'wx-body', 'magic-body', 'cal-body', 'nm-body'].map((id) => rows(id));
  ok('the ships, guilds, weather, magic, calendar and NM tables are filled', counts.every((n) => n > 0) && counts[5] >= 40, counts.join(','));
  ok('nothing was saved yet, so nothing was repaired', !repaired());
  document.querySelector('#view-tabs [data-view="simple"]').click(); await sleep(200);
  const simple = document.documentElement.classList.contains('simple-view') && rows('s-routes') > 0;
  document.querySelector('#view-tabs [data-view="full"]').click(); await sleep(200);
  ok('Simple shows the simple board and Full goes back', simple && !document.documentElement.classList.contains('simple-view'));
  document.querySelector('#server-tabs [data-server="horizon"]').click(); await sleep(400);
  const server = JSON.parse(localStorage.getItem('ffxi_timer_settings') || '{}').server;
  const pressed = document.querySelector('#server-tabs [data-server="horizon"]').getAttribute('aria-pressed');
  ok('the server pill picks HorizonXI and saves it', server === 'horizon' && pressed === 'true', server + ' ' + pressed);
  const name = document.querySelector('#nm-body .nm-name');
  name.click(); await sleep(200);
  const card = $('nm-card'), opened = !card.hidden && /Drops in LandSandBoat data/.test(card.textContent);
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await sleep(100);
  ok("an NM's card opens on a click and closes on Escape", opened && card.hidden, name.textContent);
  // Share hands the canonical address to the share sheet; with no sheet it copies it. The About
  // dialog's Share closes the dialog so the toast shows.
  const canonical = 'https://radmagelabs.com/ffxi/';
  const shared = [];
  let copied = null;
  Object.defineProperty(navigator, 'share', { configurable: true, value: async (d) => { shared.push(d.url); } });
  for (const b of document.querySelectorAll('.topbar [data-share], .footer [data-share]')) { b.click(); await sleep(100); }
  Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t) => { copied = t; } } });
  $('about-dialog').showModal();
  $('about-dialog').querySelector('[data-share]').click(); await sleep(100);
  const toasted = [...document.querySelectorAll('.toast')].some((t) => /^Link copied/.test(t.textContent) && t.textContent.includes(canonical));
  ok('Share passes the canonical address to the share sheet, or copies it and closes About where there is none',
    shared.length === 2 && shared.every((u) => u === canonical) && copied === canonical && toasted && !$('about-dialog').open, [shared.join(','), copied, toasted].join(' '));
  delete navigator.share; delete navigator.clipboard;
  const set = (id, v) => { const e = $(id); e.value = String(v); e.dispatchEvent(new Event('change', { bubbles: true })); };
  set('cv-year', 99999999); await sleep(1200);
  const refused = $('cv-year').classList.contains('invalid');
  [['cv-year', 1000], ['cv-month', 1], ['cv-date', 1], ['cv-hour', 0], ['cv-minute', 0]].forEach(([id, v]) => set(id, v)); await sleep(1200);
  const want = Math.floor(Vana.fromVana(1000, 1, 1, 0, 0) / 1000), got = Math.floor(new Date($('cv-earth').value).getTime() / 1000);
  ok('the converter refuses a year out of range and still converts C.E. 1000-01-01', refused && !$('cv-year').classList.contains('invalid') && got === want, $('cv-earth').value + ' / ' + new Date(want * 1000).toISOString());
  $('cv-now').click();
  $('theme-toggle').click(); await sleep(100);
  const theme = localStorage.getItem('ffxi_timer_theme');
  ok('the Theme button switches the theme and saves it', theme === 'light' && document.documentElement.dataset.theme === 'light', theme);
  return out;`,
  reload: `${PRELUDE}
  ok('after a reload the theme is set before the page draws, and the server is still HorizonXI', document.documentElement.dataset.theme === 'light'
    && document.querySelector('#server-tabs [data-server="horizon"]').getAttribute('aria-pressed') === 'true');
  ok('a reload repairs nothing', !repaired());
  // The news bar asked for nothing while closed (the request check after the first load); open, it
  // reads news.json and shows each headline as a link to the official site.
  const bar = $('news'), closed = !bar.open;
  bar.open = true; await sleep(1200);
  const links = [...bar.querySelectorAll('.news-list a')];
  const official = links.every((a) => a.protocol === 'https:' && VanaNews.HOSTS.includes(a.hostname) && a.target === '_blank' && /noopener/.test(a.rel));
  ok('the news bar starts closed, and opened it shows headlines from both feeds linking to the official site',
    closed && links.length > 0 && official && bar.querySelectorAll('.news-col .news-list').length === VanaNews.FEEDS.length, links.length);
  bar.open = false; await sleep(100);
  ok('closing the news bar keeps it closed for this tab', JSON.parse(localStorage.getItem('ffxi_timer_settings') || '{}').newsOpen === false);
  return out;`,
  fixture: (f) => `${PRELUDE}
  const f = ${JSON.stringify(f)}, st = f.settings;
  ok('saved data from v0.8 loads with no repair note', !repaired());
  ok('its settings and alarms are left exactly as v0.8 saved them', localStorage.getItem('ffxi_timer_settings') === JSON.stringify(st) && localStorage.getItem('ffxi_timer_alarms') === JSON.stringify(f.alarms));
  const kills = [...document.querySelectorAll('#nm-body .kill-time')].filter((x) => x.value).length;
  const shown = [rows('timer-body'), rows('alarms'), rows('zones-body'), document.querySelectorAll('.saved-plan').length, kills];
  const want = [st.timers.length, f.alarms.length, st.starredZones.length, st.savedPlans.length, Object.keys(st.nmKills).length];
  ok('its timers, alarms, starred zones, saved searches and NM kill times all show', shown.join() === want.join(), shown.join() + ' / ' + want.join());
  const tab = document.querySelector('#route-tabs .active');
  document.querySelector('#route-tabs [data-tab="starred"]').click(); await sleep(1200); // the table is rebuilt on the next tick
  const starred = rows('routes');
  ok('its starred routes, ships tab, theme, 24-hour clock and forecast length apply', starred === st.starred.length && tab.dataset.tab === st.routeTab
    && document.documentElement.dataset.theme === f.theme && $('hour-toggle').textContent === '24h' && $('wx-count').value === String(st.wxCount),
    [starred, tab.dataset.tab, document.documentElement.dataset.theme, $('hour-toggle').textContent, $('wx-count').value].join(','));
  return out;`,
};
// What to put in storage before the v0.8 load.
export const fixtureStorage = (f) => ({ ffxi_timer_settings: JSON.stringify(f.settings), ffxi_timer_alarms: JSON.stringify(f.alarms), ffxi_timer_theme: f.theme });
// Messages browsers log that say nothing about the page: audio blocked until a click.
export const harmless = (text) => /AudioContext|autoplay/i.test(text);

// Every file index.html loads came back, and nothing else was asked for apart from the favicon.
export function requestCheck(requests) {
  const index = readFileSync(join(root, 'index.html'), 'utf8');
  const assets = [...index.matchAll(/<(?:script src|link rel="stylesheet" href)="([^"]+)"/g)].map((m) => `/${m[1]}`);
  const missing = assets.filter((a) => !requests.some((r) => r.path === a && r.status === 200));
  const extra = requests.filter((r) => r.path !== '/' && !r.path.startsWith('/?') && r.path !== '/favicon.ico' && !assets.includes(r.path));
  return ['every script and the stylesheet load, and nothing else is requested', missing.length === 0 && extra.length === 0, JSON.stringify({ missing, extra })];
}

// A moment when none of the alarms in the v0.8 data is inside its warning, or comes due for five minutes. (At 12:00
// one is, and a page opened then rings.) Those alarms have Discord on and a made-up webhook, so on the real clock the page would try to post whenever a run met one of them.
export const FIXTURE_CLOCK = Date.UTC(2026, 9, 24, 12, 1);

// The whole run against one browser tab: { load, evaluate, clock, errors } and `sent`, the list its guard
// keeps of requests meant for other sites. A driver without that guard is turned away, since the saved data
// has a webhook in it.
/** Timers that make an overlay taller than the preview's box. */
const MANY = 'vana-clock,jp-midnight,conquest-tally,rse,all-ferry,all-airship,all-guilds';
export async function run(browser, site, { fixtureClock = FIXTURE_CLOCK } = {}) {
  if (!Array.isArray(browser.sent)) throw new Error('this browser driver has no guard against reaching other sites; see tests/browser.mjs');
  const results = [];
  const record = (list) => { for (const r of list) results.push(r); };
  await browser.load(site.url, 600);
  await browser.evaluate(`localStorage.clear(); return 1`);
  site.requests.length = 0; browser.errors.length = 0;
  await browser.load(site.url);
  record(await browser.evaluate(CHECKS.fresh));
  results.push(requestCheck(site.requests));
  await browser.load(site.url);
  record(await browser.evaluate(CHECKS.reload));
  const setup = fixtureStorage(FIXTURE);
  await browser.evaluate(`localStorage.clear(); ${Object.entries(setup).map(([k, v]) => `localStorage.setItem(${JSON.stringify(k)}, ${JSON.stringify(v)});`).join(' ')} return 1`);
  await browser.clock(fixtureClock);
  await browser.load(site.url);
  record(await browser.evaluate(CHECKS.fixture(FIXTURE)));
  await browser.clock(null);
  // Streamer Mode: a preview taller than its box, with scroll bars that take width and ones that do not.
  // Without the saved data: its alarms would come due by the real clock and post to its webhook.
  await browser.evaluate('localStorage.clear(); return 1');
  const page = {
    eval: (expression) => browser.evaluate(`return (${expression.replace(/;\s*$/, '')})`),
    async waitFor(expression, timeout = 8000) { for (const end = Date.now() + timeout; !(await page.eval(expression));) { if (Date.now() > end) throw new Error(`waited for ${expression}`); await sleep(50); } },
  };
  for (const [width, height, mobile] of [[1280, 900, false], [390, 560, false], [390, 560, true]]) {
    await browser.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
    await browser.load(site.url);
    const name = `Streamer Mode: at ${width} x ${height}${mobile ? ' on a phone' : ''} a tall preview scrolls up and down and never sideways`;
    try { await previewCheck(page, { many: MANY, few: 'jp-midnight', bars: !mobile }); results.push([name, true, '']); } catch (e) { results.push([name, false, e.message]); }
  }
  await browser.send('Emulation.clearDeviceMetricsOverride');
  results.push(['no request is made to Discord or any other site', browser.sent.length === 0, browser.sent.map((r) => `${r.method} ${r.url}`).join(', ')]);
  const errors = browser.errors.filter((e) => !harmless(e));
  results.push(['no errors or warnings in the console', errors.length === 0, errors.slice(0, 3).join(' | ')]);
  return results;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const site = await serve();
  let browser, failed = 0;
  try {
    browser = await launch();
    const tab = Object.assign(await browser.tab(), { sent: browser.sent });
    for (const [name, pass, detail] of await run(tab, site)) {
      if (!pass) failed++;
      console.log(`${pass ? 'ok  ' : 'FAIL'} ${name}${pass || !detail ? '' : `: ${detail}`}`);
    }
  } catch (e) { failed++; console.log(`FAIL ${e.message}`); }
  if (browser) await browser.close();
  site.close();
  console.log(failed ? `${failed} failed` : 'smoke test passed');
  process.exit(failed ? 1 : 0);
}
