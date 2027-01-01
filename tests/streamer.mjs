// Streamer Mode in ffxi-timer: its timers against vana.js and retail-weather.js, and its page. The checks all
// trackers share are in streamer-shared.mjs.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { coreTests, fileTests, readmeTests, sourceTests } from './streamer-shared.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'), require = createRequire(import.meta.url);
const Core = require('../streamer-core.js'), Source = require('../streamer-source.js'), V = require('../vana.js'), Exact = require('../retail-weather.js');
const file = (p) => readFileSync(join(ROOT, p), 'utf8');
const FROM = Date.parse('2026-12-28T00:00:03Z'), MOMENTS = Array.from({ length: 60 }, (_, i) => FROM + i * 47 * 60000 + i * 13000);
const RETAIL = { server: 'retail', holidays: 'no' };
const one = (id, now, options = RETAIL) => Source.rows(id, now, { options, count: 1 })[0];

export function streamerTests(test, VERSION) {
  fileTests(test, ROOT);
  coreTests(test, Core);
  readmeTests(test, Core, Source, file('README.md'));
  // Every weather zone has the same few kinds of row, so the long walk takes every sixth of them.
  let zone = 0;
  sourceTests(test, Core, Source, { ids: JSON.parse(file('tests/fixtures/streamer-ids.json')), from: FROM, days: 3, sample: ({ id }) => !id.startsWith('weather-') || zone++ % 6 === 0 });

  test('Streamer Mode: the clock, the moon, JP midnight, the tally and RSE are the page\'s own', () => {
    for (const now of MOMENTS) {
      const c = V.clock(now);
      assert.equal(one('vana-clock', now).text, `${String(c.hour).padStart(2, '0')}:${String(c.minute).padStart(2, '0')}`);
      assert.ok(one('vana-clock', now).detail.startsWith(V.DAYS[c.weekday].name));
      assert.equal(one('vana-day', now).until, c.dayStart + V.DAY);
      assert.equal(one('jp-midnight', now).until, V.nextJpMidnight(now));
      assert.equal(one('conquest-tally', now).until, V.nextConquestTally(now));
      const r = V.rse(now); assert.deepEqual([one('rse', now).name, one('rse', now).detail, one('rse', now).until], [`RSE: ${V.RSE_RACES[r.race]}`, V.RSE_PLACES[r.place], r.end]);
    }
  });

  test('Streamer Mode: every ship leaves and every shop opens and closes when the page says', () => {
    let boarding = 0, open = 0;
    for (const now of MOMENTS) {
      for (const r of V.ROUTES) { const s = V.routeStatus(r, now), row = one(r.id, now); assert.equal(row.until, s.departs, r.id); assert.equal(row.state === 'on', s.state === 'boarding', r.id); if (row.state === 'on') boarding++; }
      for (const item of Source.groups.find((g) => g.id === 'guilds').items.filter((i) => !i.list)) {
        const g = V.SHOPS.find((x) => x.place === item.note && item.name.startsWith(x.craft)), s = V.guildStatus(g, now, false), row = one(item.id, now);
        assert.deepEqual([row.state, row.until], [s.open ? 'on' : 'next', s.until], item.id); if (s.open) open++;
      }
    }
    assert.ok(boarding > 20 && open > 100, `${boarding} boarding, ${open} open`);
  });

  test('Streamer Mode: a guild keeps its holiday only when asked to, and never on Retail', () => {
    const guilds = V.GUILDS.length; let closed = 0;
    for (let d = 0; d < 8; d++) { const now = FROM + d * V.DAY;
      for (const server of Object.keys(V.SERVERS)) {
        const rows = (holidays) => Source.rows('all-guilds', now, { options: { server, holidays }, count: guilds }).filter((r) => /holiday/.test(r.detail)).length;
        assert.equal(rows('no'), 0); if (!V.SERVERS[server].holidays) assert.equal(rows('yes'), 0, server); else closed += rows('yes');
      } }
    assert.ok(closed > 0);
  });

  test('Streamer Mode: weather says how sure it is: worked-out times are Experimental, a day\'s forecast is Likely', () => {
    const kinds = { Experimental: 0, Likely: 0, Always: 0 };
    for (const z of V.weatherZones()) for (const server of Object.keys(V.SERVERS)) for (const now of MOMENTS.slice(0, 5)) {
      const item = Source.groups.find((g) => g.id === 'weather').items.find((i) => i.name === z.name), row = one(item.id, now, { server, holidays: 'no' }), kind = server === 'retail' ? Exact.status(z.id) : null;
      if (kind === 'settled') { assert.deepEqual([row.tag, row.until], ['Experimental', Exact.now(z.id, now).current.end], z.name); kinds.Experimental++; }
      else if (row.text === 'Always') { assert.ok(kind === 'constant' || z.fixed, z.name); kinds.Always++; } else { assert.equal(row.tag, 'Likely', `${z.name} ${server}`); kinds.Likely++; }
    }
    assert.ok(Object.values(kinds).every((n) => n > 50), JSON.stringify(kinds));
  });

  test('Streamer Mode: overlay.html stays out of search results and loads only this site\'s files, each at this version', () => {
    const html = file('overlay.html');
    assert.match(html, /<meta name="robots" content="noindex">/);
    assert.match(html, /default-src 'none'; script-src 'self'; style-src 'self'; img-src data:; connect-src 'self'; base-uri 'none'; form-action 'none'/);
    assert.match(html, /<body><\/body>/);
    const files = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map((m) => m[1]).filter((x) => x !== 'data:,');
    for (const f of files) { assert.match(f, /^[\w.-]+\?v=[\d.]+$/, f); assert.ok(f.endsWith(`?v=${VERSION}`), f); assert.ok(existsSync(join(ROOT, f.split('?')[0])), f); }
    assert.ok(!files.some((f) => /^(app|news|style|streamer-dialog)\./.test(f)));
    assert.match(files.at(-1), /^overlay\.js/, 'the starter comes last');
  });

  test('Streamer Mode: the page names it in buttons and loads none of it before it is opened', () => {
    const html = file('index.html');
    assert.ok([...html.matchAll(/<button[^>]*data-streamer[^>]*aria-haspopup="dialog"/g)].length >= 2); assert.ok(!/src="(streamer|overlay)/.test(html));
    assert.match(file('app.js'), /const STREAMER_FILES = \['streamer-core\.js', 'streamer-source\.js', 'streamer-dialog\.js'\]/);
  });
}
