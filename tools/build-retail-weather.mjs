// Builds retail-weather-data.js from LandSandBoat's weather schedule.
//
//   node tools/build-retail-weather.mjs third_party/landsandboat-weather
//
// The folder holds data/weather.yaml (the weather pools), data/enums/weather.yaml, data/enums/zone.yaml and
// data/zones/<name>/zone.yaml (which pool a zone has) from https://github.com/LandSandBoat/server, with the
// commit they come from in COMMIT. tools/retail-weather-zones.json lists the zones I consider settled.
//
// A settled zone gets its pool's odds, from which retail-weather.js works out every change. A zone whose pool
// has one weather is constant. Every other zone gets the weathers named for each day and nothing more, so an
// exact time for it can't be worked out from this file, not even by mistake.
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { zoneKeys } from './zone-names.mjs';

const root = process.argv[2];
if (!root) { console.error('usage: node tools/build-retail-weather.mjs <folder with the LandSandBoat files>'); process.exit(2); }
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', DAYS = 2160;
const require = createRequire(import.meta.url), engine = require('../retail-weather.js'), page = require('../weather-data.js');
const text = (...p) => readFileSync(join(root, ...p), 'utf8');
const commit = /^([0-9a-f]{40})\s*$/.exec(text('COMMIT'))[1];
const { assessed, commit: assessedAt, settled: SETTLED } = JSON.parse(readFileSync(new URL('./retail-weather-zones.json', import.meta.url), 'utf8'));
if (assessedAt !== commit) throw new Error(`the settled zones were assessed at ${assessedAt}, not at ${commit}`);

// The enums and weather.yaml in the shape LandSandBoat writes them: one value a line, nested by two spaces, with
// { } and [ ] only on one line. Anything else stops the build.
const weatherId = Object.fromEntries([...text('data', 'enums', 'weather.yaml').matchAll(/^ {2}([a-z_]+):\s+(\d+)$/gm)].map((m) => [m[1], +m[2]]));
const id = (name) => { if (!(name in weatherId)) throw new Error(`no weather ${name}`); return weatherId[name]; };
const pools = {};
{
  let pool = null, weather = null, inWeather = false;
  const range = (s) => { const m = /^\{base:\s*(\d+), span:\s*(\d+)\}$/.exec(s); return [+m[1], +m[2]]; };
  const list = (s) => /^\[(.*)\]$/.exec(s)[1].split(',').map((x) => x.trim());
  for (const [n, raw] of text('data', 'weather.yaml').split(/\r?\n/).entries()) {
    const line = raw.replace(/(^|\s)#.*$/, '').trimEnd();
    if (!line) continue;
    if (/^\S/.test(line)) { inWeather = line === 'weather:'; continue; } // the file's other part describes itself
    if (!inWeather) continue;
    const m = /^( *)([a-z0-9_]+):\s*(.*)$/.exec(line), bad = () => { throw new Error(`weather.yaml line ${n + 1} is not as expected: ${raw}`); };
    if (!m) bad();
    const [, indent, key, value] = m, depth = indent.length / 2;
    if (depth === 1 && !value) { pools[key] = pool = { weathers: new Map() }; weather = null; }
    else if (depth === 2 && key === 'rolls') pool.first = +list(value)[0];
    else if (depth === 2 && key === 'initial_weather') pool.start = id(value);
    else if (depth === 2 && (key === 'id' || (key === 'weathers' && !value))) continue;
    else if (depth === 3 && !value) pool.weathers.set(id(key), weather = { after: 0, rows: [] });
    else if (depth === 4 && key === 'duration') weather.duration = range(value);
    else if (depth === 4 && key === 'fade') range(value); // the last seconds of a weather, which the page doesn't show
    else if (depth === 4 && key === 'after') weather.after = list(value).reduce((bits, w) => bits | (1 << id(w)), 0);
    else if (depth === 4 && key === 'weights' && !value) continue;
    else if (depth === 5 && /^\d+$/.test(key)) weather.rows.push([+key, list(value).map(Number)]);
    else bad();
  }
}

// One pool as the engine reads it: [first roll, first weather, days, times, weathers, [shortest, span], what each may
// follow as bits, odds]. The odds are written as differences from the row before, which compresses better.
function encode(name) {
  const p = pools[name], ids = [...p.weathers.keys()].sort((a, b) => a - b), all = ids.map((w) => p.weathers.get(w));
  const days = all[0].rows.length, times = all[0].rows[0][1].length, odds = [];
  all.forEach((w, k) => {
    if (w.rows.length !== days || w.rows.some(([day, row], i) => day !== (360 / days) * i || row.length !== times || row.some((x) => !(x >= 0 && x <= 255)))) throw new Error(`${name}: the odds of weather ${ids[k]} are not as expected`);
    w.rows.forEach(([, row], r) => row.forEach((x, c) => odds.push((x - (r ? w.rows[r - 1][1][c] : 0)) & 255)));
  });
  return [p.first, p.start, days, times, ids, all.map((w) => w.duration), all.map((w) => w.after), Buffer.from(odds).toString('base64')];
}

const keys = zoneKeys(join(root, 'data', 'enums', 'zone.yaml'));
const zones = [...page.zones, ...page.fixed].map(([z]) => z).sort((a, b) => a - b);
const poolOf = (z) => { const m = /^weather:\s*(\S+)$/m.exec(text('data', 'zones', keys[z], 'zone.yaml').replace(/\r/g, '')); if (!m || !pools[m[1]]) throw new Error(`zone ${z} has no weather pool`); return m[1]; };
const data = { commit, assessed, settled: [], zones: {}, constant: {}, alphabet: ALPHABET, names: [], unresolved: {} };
const known = new Map(), open = new Map(), openPools = [];
for (const z of zones) {
  const name = poolOf(z), pool = pools[name];
  if (pool.weathers.size === 1) {
    if (SETTLED.includes(z)) throw new Error(`zone ${z} never changes and doesn't belong in the settled list`);
    data.constant[z] = [...pool.weathers.keys()][0];
  } else if (SETTLED.includes(z)) {
    if (!known.has(name)) { known.set(name, data.settled.length); data.settled.push(encode(name)); }
    data.zones[z] = known.get(name);
  } else {
    if (!open.has(name)) { open.set(name, open.size); openPools.push(name); }
    data.unresolved[z] = open.get(name);
  }
}
for (const z of SETTLED) if (!(z in data.zones)) throw new Error(`settled zone ${z} is not on the page`);
for (const name of open.keys()) if (known.has(name)) throw new Error(`pool ${name} is settled for one zone and not for another`);

// The day names of the open pools, worked out here with the same engine and written as names only.
engine.useData({ settled: openPools.map(encode), zones: Object.fromEntries(openPools.map((_, i) => [i, i])), constant: {}, unresolved: {}, names: [], alphabet: ALPHABET });
data.names = openPools.map((_, i) => {
  const days = Array.from({ length: DAYS }, (_, d) => { const n = engine.day(i, d); return (n.normal << 10) | (n.common << 5) | n.rare; });
  const count = new Map();
  for (const v of days) count.set(v, (count.get(v) || 0) + 1);
  const palette = [...count.keys()].sort((a, b) => count.get(b) - count.get(a) || a - b);
  if (palette.length > ALPHABET.length) throw new Error(`palette of ${palette.length}`);
  return [palette, days.map((v) => ALPHABET[palette.indexOf(v)]).join('')];
});

const js = `// Generated by tools/build-retail-weather.mjs from LandSandBoat's data/weather.yaml. Do not edit by hand.
// settled: [first roll, first weather, days, times, weathers, [shortest, span] of each, weathers each may follow as
// bits, odds in base64 as differences from the row before]; zones: zone id to its entry in settled; constant: zone id
// to the one weather it has; names: [palette of packed usual/common/rare weathers, one character per day of the
// 2,160-day cycle]; unresolved: zone id to its entry in names. An unresolved zone has no odds here, only those names.
// Derived from LandSandBoat (https://github.com/LandSandBoat/server) at commit ${commit},
// Copyright (c) LandSandBoat Dev Teams, under the GNU General Public License version 3 (see COPYING). Modified by
// RadMageIRL on ${assessed}: zones selected, odds re-encoded, and the unresolved zones reduced to daily names.
// The LandSandBoat files it is built from are in third_party/landsandboat-weather/.
(function (root) {
  var data = ${JSON.stringify(data)};
  if (typeof module === 'object' && module.exports) module.exports = data;
  else root.RetailWeatherData = data;
})(typeof globalThis !== 'undefined' ? globalThis : this);
`;
writeFileSync(new URL('../retail-weather-data.js', import.meta.url), js);
console.log(`${Object.keys(data.zones).length} settled zones in ${data.settled.length} pools, ${Object.keys(data.constant).length} constant, ${Object.keys(data.unresolved).length} unresolved in ${data.names.length} pools, ${js.length} bytes`);
