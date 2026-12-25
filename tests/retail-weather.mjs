// Tests for retail's weather schedule: retail-weather.js on its own, and the page's math in vana.js while it uses it.
// tests/run.mjs runs them. Four kinds of evidence, which don't stand in for one another:
//   recorded    seven changes timed in a recording of the game in Jugner Forest on 2026-12-24
//   reference   a second program in Python, written before this one from the same LandSandBoat data
//   released    what v1.0.3 answered for HorizonXI and LSB, which has to stay as it was
//   synthetic   times made up here, to test the program; they say nothing about the game
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url), file = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const V = require('../vana.js'), R = require('../retail-weather.js'), data = require('../retail-weather-data.js');
const reference = JSON.parse(file('tests/fixtures/retail-weather-reference.json')).zones, assessed = JSON.parse(file('tools/retail-weather-zones.json'));

export default function retailWeather(test) {
  V.useWeatherData(require('../weather-data.js'));
  V.useNmData(require('../nm-data.js'));
  R.useData(data);
  // With retail's schedule in use, as when Retail is picked. The table comes back after each test.
  const retail = (name, fn) => test(name, () => { V.useForecast(R); try { fn(); } finally { V.useForecast(null); } });
  const undelayed = (fn) => { R.useDelay(0); try { return fn(); } finally { R.useDelay(); } };
  const ZONES = V.weatherZones().map((z) => z.id), by = (kind) => ZONES.filter((z) => R.status(z) === kind);
  const SETTLED = by('settled'), CONSTANT = by('constant'), OPEN = by('unresolved');
  const LISTS = [...new Map(SETTLED.map((z) => [R.key(z), z])).values()]; // one zone for each list of weathers
  const schedule = (z) => R.schedule(data.zones[z]);
  const at = (cycle, minute) => R.EPOCH + R.DELAY + (cycle * R.CYCLE + minute) * 2400;
  const sha = (x) => createHash('sha256').update(JSON.stringify(x)).digest('hex');
  let seed = 4711;
  const random = (n) => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return seed % n; };
  const NOW = Date.UTC(2026, 11, 25, 4, 20);

  // ---- Zones ----
  test('retail: 149 zones have exact times, 28 never change and 41 have daily names only, and those are all the page has', () => {
    assert.deepEqual([SETTLED.length, CONSTANT.length, OPEN.length, ZONES.length], [149, 28, 41, 218]);
    assert.deepEqual([...SETTLED].sort((a, b) => a - b), assessed.settled);
    assert.deepEqual(Object.keys(reference).map(Number).sort((a, b) => a - b), [...ZONES].sort((a, b) => a - b));
  });
  test('retail: a zone without exact times has no odds in the data, and nothing answers with a time for it', () => {
    for (const z of OPEN) {
      assert.ok(!(z in data.zones) && !(z in data.constant), z);
      assert.deepEqual([R.now(z, NOW), R.periods(z, 0, NOW), R.share(z, [1, 2])], [null, null, null], `zone ${z}`);
      assert.ok(R.day(z, 5), `zone ${z}`);
    }
    assert.equal(data.names.length, 20);
  });
  test('retail: a zone that never changes has one weather without start or end, and an unknown zone has nothing', () => {
    for (const z of CONSTANT) assert.deepEqual(R.now(z, NOW), { current: { weather: data.constant[z], start: -Infinity, end: Infinity }, next: null });
    assert.deepEqual([R.status(9999), R.key(9999), R.now(9999, NOW), R.day(9999, 0), R.periods(9999, 0, 1), R.share(9999, [1])], [null, null, null, null, null, null]);
  });
  test('retail: without its data file the schedule says so and answers nothing', () => {
    R.useData(null);
    try { assert.deepEqual([R.ready(), R.status(104), R.now(104, NOW), R.day(104, 0), R.prepare(0)], [false, null, null, null, false]); } finally { R.useData(data); }
    assert.equal(R.ready(), true);
  });

  // ---- Reference ----
  test('reference: every change of a cycle in every zone with exact times is the one the Python program gives', () => {
    for (const z of SETTLED) { const s = schedule(z); assert.deepEqual([s.at.length, sha([...s.at].map((t, i) => [t, s.is[i]])).slice(0, 16)], reference[z].slice(0, 2), `zone ${z}`); }
  });
  test('reference: the usual, common and rare weather of all 2,160 days in all 218 zones are the ones the Python program gives', () => {
    for (const z of ZONES) assert.equal(sha(Array.from({ length: 2160 }, (_, d) => { const n = R.day(z, d); return [n.normal, n.common, n.rare]; })).slice(0, 16), reference[z][2], `zone ${z}`);
  });

  // ---- Recorded ----
  // The first frame that shows each change, by the clock of the computer that recorded it. An eighth change in
  // between, Clouds to Sunshine at 22:15:31 by the schedule, shows no icon; the picture fits it, but it has no
  // measured time, so it isn't one of these.
  const SEEN = [['21:59:05.370', 14, 3], ['22:03:39.704', 3, 14], ['22:08:20.553', 14, 2], ['22:19:08.434', 1, 14], ['22:25:32.660', 14, 1], ['22:28:51.482', 1, 14], ['22:36:20.390', 14, 2]]
    .map(([time, from, to]) => ({ seen: Date.parse(`2026-12-24T${time}-06:00`), from, to }));
  const JUGNER = 104, mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
  // How long after its scheduled time each change was seen. The change is looked up by time alone.
  const late = () => SEEN.map(({ seen, from, to }) => {
    const { current } = R.now(JUGNER, seen);
    assert.deepEqual([R.now(JUGNER, current.start - 1).current.weather, current.weather], [from, to], new Date(seen).toISOString());
    return seen - current.start;
  });
  test('recorded: the seven timed changes in Jugner Forest come after their time and within 1.4 s of it, 1.04 s on average', () => {
    const times = late();
    assert.ok(times.every((x) => x > 0 && x < 1400), times.join());
    assert.equal(Math.round(mean(times)), 1043);
  });
  test('recorded: without the delay the same seven come 31.8 to 32.7 s after their time, 32.37 s on average', () => {
    const times = undelayed(late);
    assert.deepEqual([Math.min(...times), Math.max(...times), Math.round(mean(times))], [31770, 32660, 32370]);
  });
  test('recorded: nothing else was due between them but the change without an icon', () => {
    const all = R.periods(JUGNER, SEEN[0].seen, SEEN[6].seen).map((p) => p.weather);
    assert.deepEqual(all, [3, 14, 2, 1, 14, 1, 14, 2]);
  });

  // ---- The delay ----
  test('the delay is 31.327 s, set in one place, and moves every change by itself and nothing else in the schedule', () => {
    assert.equal(R.DELAY, 31327);
    for (const z of LISTS) {
      const a = R.periods(z, NOW, NOW + 20 * V.DAY), b = undelayed(() => R.periods(z, NOW - R.DELAY, NOW - R.DELAY + 20 * V.DAY));
      assert.deepEqual(a.map((p) => [p.weather, p.start - 31327, p.end - 31327]), b.map((p) => [p.weather, p.start, p.end]), `zone ${z}`);
    }
    R.useDelay(5000);
    try { assert.equal(R.timeOf(0), R.EPOCH + 5000); } finally { R.useDelay(); }
    assert.equal(R.timeOf(0), R.EPOCH + 31327);
    for (const f of ['vana.js', 'app.js', 'store.js', 'index.html', 'weather-data.js', 'retail-weather-data.js']) assert.doesNotMatch(file(f), /31327|31\.327|DELAY\b/, f);
  });
  test("the delay never reaches the Vana'diel clock, the moon, ships, guilds, RSE or the day a forecast is for", () => {
    const t = Date.UTC(2026, 11, 25, 4, 18, 36);
    const all = () => JSON.stringify([V.EPOCH, V.MIN, V.clock(t), V.moon(t), V.ROUTES.map((r) => V.routeStatus(r, t)), V.SHOPS.map((g) => V.guildStatus(g, t)), V.rse(t), V.nextDays(t, 3), V.nextConquestTally(t),
      V.findWindows(t, { phases: [4], from: 18, to: 6 }, 3), ZONES.map((z) => V.weatherOf(z, V.clock(t).dayNumber))]);
    const table = all();
    V.useForecast(R);
    try {
      const picked = all();
      for (const ms of [0, 60000, -5000]) { R.useDelay(ms); assert.equal(all(), picked, `${ms}`); }
      assert.equal(picked.slice(0, picked.lastIndexOf('[{"normal"')), table.slice(0, table.lastIndexOf('[{"normal"')));
    } finally { R.useDelay(); V.useForecast(null); }
    const c = V.clock(t);
    assert.deepEqual([V.DAYS[c.weekday].name, c.hour, c.minute, c.second], ['Earthsday', 20, 45, 0]);
    assert.deepEqual([R.EPOCH, R.DAY], [V.EPOCH, V.DAY]);
  });

  // ---- Boundaries (synthetic) ----
  test('the millisecond before a change is the old weather and the change is the new one, in every zone, long ago and far ahead', () => {
    for (const z of LISTS) {
      const s = schedule(z);
      for (let i = 1; i < s.at.length; i += 97) for (const cycle of [0, 1, 105, 300]) {
        const t = at(cycle, s.at[i]), a = R.now(z, t - 1), b = R.now(z, t);
        assert.deepEqual([a.current.weather, a.current.end, a.next.start, a.next.weather, b.current.start, b.current.weather], [s.is[i - 1], t, t, s.is[i], t, s.is[i]], `zone ${z} change ${i} cycle ${cycle}`);
      }
    }
  });
  test('periods follow one another without a gap or a repeat, also over the start of a cycle on 2027-01-28 UTC', () => {
    assert.equal(new Date(at(106, 0)).toISOString(), new Date(V.dayStartOf(106 * 2160) + 31327).toISOString());
    for (const z of LISTS) {
      const list = R.periods(z, at(106, -6000), at(106, 6000));
      assert.ok(list[0].start <= at(106, -6000) && list[list.length - 1].end >= at(106, 6000));
      for (let i = 1; i < list.length; i++) assert.ok(list[i].start === list[i - 1].end && list[i].weather !== list[i - 1].weather, `zone ${z}`);
    }
  });
  test('a weather that goes on over the start of a cycle is one period with its real start', () => {
    const zones = LISTS.filter((z) => { const s = schedule(z); return s.is[0] === s.is[s.is.length - 1]; });
    assert.ok(zones.length > 0);
    for (const z of zones) { const s = schedule(z), { current } = R.now(z, at(106, 5)); assert.deepEqual([current.start, current.end], [at(105, s.at[s.at.length - 1]), at(106, s.at[1])], `zone ${z}`); }
  });
  test("a weather that goes on over a Vana'diel midnight is one period", () => {
    let over = 0;
    for (const p of R.periods(JUGNER, NOW, NOW + 60 * V.DAY)) if (V.clock(p.start).dayNumber !== V.clock(p.end - 1).dayNumber) { over++; assert.deepEqual(R.now(JUGNER, V.clock(p.end - 1).dayStart).current, p); }
    assert.ok(over > 20);
  });
  test('the weather is the same one cycle and a hundred cycles apart, from 1990 to 2200', () => {
    for (const z of LISTS) for (let i = 0; i < 25; i++) {
      const m = 4000 + random(R.CYCLE - 8000), same = [0, 1, 105, 106, 205].map((c) => R.now(z, at(c, m)).current);
      assert.ok(same.every((p) => p.weather === same[0].weather && p.end - p.start === same[0].end - same[0].start), `zone ${z} minute ${m}`);
    }
    for (const year of [1990, 2000, 2010, 2026, 2100, 2200]) { const t = Date.UTC(year, 5, 1), { current, next } = R.now(JUGNER, t); assert.ok(current.start <= t && t < current.end && next.start === current.end, `${year}`); }
  });
  test('the time zone of the device and its clock changes move nothing', () => {
    // Around the hour the United States moves its clocks, in 2026 and 2027.
    const ask = () => JSON.stringify([Date.UTC(2026, 10, 1, 7), Date.UTC(2027, 2, 14, 8)].map((t) => R.periods(JUGNER, t - 7200000, t + 7200000))), before = process.env.TZ, answers = new Set(), hours = new Set();
    try {
      for (const zone of ['UTC', 'America/Chicago', 'Asia/Tokyo', 'Europe/Berlin', 'Australia/Lord_Howe']) { process.env.TZ = zone; hours.add(new Date(NOW).getHours()); answers.add(ask()); }
    } finally { if (before === undefined) delete process.env.TZ; else process.env.TZ = before; }
    assert.equal(answers.size, 1);
    assert.ok(hours.size >= 4, 'the time zone really changed');
  });
  test('the shares of all weathers add up to the whole cycle, and the times one starts are the ones in the list', () => {
    for (const z of LISTS) {
      const total = V.WEATHERS.reduce((sum, _, w) => sum + R.share(z, [w]).share, 0);
      assert.ok(Math.abs(total - 1) < 1e-9, `zone ${z}: ${total}`);
    }
    const thunder = R.periods(JUGNER, at(105, 5000), at(106, 5000)).filter((p) => p.weather === 14 && p.start >= at(105, 5000)).length;
    assert.ok(Math.abs(R.share(JUGNER, [14]).times - thunder) <= 1);
    assert.deepEqual([R.share(CONSTANT[0], [data.constant[CONSTANT[0]]]), R.share(CONSTANT[0], [0])], [{ share: 1, times: 0 }, { share: 0, times: 0 }]);
  });

  // ---- Other servers ----
  test('released: with HorizonXI or LSB every weather answer is the one v1.0.3 gave, before and after Retail was picked', () => {
    const T = Date.UTC(2026, 11, 25, 4), everything = () => {
      const h = createHash('sha256'), put = (x) => h.update(JSON.stringify(x));
      for (const z of V.weatherZones()) { put([z, V.hasMorningFog(z.id)]); for (let n = 0; n < 2160; n++) put(V.weatherOf(z.id, n)); }
      for (let w = 0; w < 20; w++) { put(V.findWeather(T, [w], 32).map((f) => [f.group.key, f.tier, f.weather, f.always, f.start, f.end])); put(V.weatherOdds([w]).map((r) => [r.group.key, r.counts, r.share])); }
      for (const nm of V.nmList()) { put(V.nmQuery(nm)); put(V.findWindows(T, V.nmQuery(nm), 5)); }
      for (const z of [104, 126, 249, 50, 156, 82]) for (const e of ['fire', 'light']) { for (let n = 0; n < 60; n++) put(V.magicDay(e, z, 420000 + n)); for (const c of ['any', 'usual']) put(V.findWindows(T, { zone: z, weatherElements: [e], weatherChance: c, weekdays: [1, 6], from: 20, to: 4 }, 8)); }
      return h.digest('hex');
    };
    const V103 = '7a3a30ee8d8e97dc4b40a85115c6cc5a3f869d41487486d7dc92a2fa8b32a429';
    assert.equal(everything(), V103);
    V.useForecast(R);
    try { assert.notEqual(everything(), V103); } finally { V.useForecast(null); }
    assert.equal(everything(), V103);
  });
  test('with the table in use no zone has exact times, and nothing asks the schedule', () => {
    assert.ok(ZONES.every((z) => !V.hasExactWeather(z)));
    assert.deepEqual([V.findWeather(NOW, [14], 16).some((f) => f.exact), V.findWindows(NOW, { zone: 104, weatherIds: [14] }, 3).some((w) => w.weathers), V.weatherShare([14])], [false, false, []]);
  });
  retail("retail's daily names differ from the table in 59 zones: the 58 that name another weather on some days, and Throne Room [S], which changes", () => {
    const named = () => ZONES.map((z) => Array.from({ length: 2160 }, (_, d) => { const w = V.weatherOf(z, d); return `${w.normal},${w.common},${w.rare}`; }));
    const now = named();
    V.useForecast(null);
    const table = named();
    const differ = new Map(ZONES.map((z, i) => [z, now[i].filter((x, d) => x !== table[i][d]).length]).filter(([, n]) => n));
    assert.deepEqual([differ.size, [...differ.values()].reduce((a, n) => a + n, 0)], [59, 49332]);
    assert.deepEqual([4, 112, 249, 212, 156].map((z) => differ.get(z) > 0), [true, true, true, true, true]);
    assert.deepEqual([104, 110, 245].map((z) => differ.has(z)), [false, false, false]);
  });

  // ---- The page's searches with the schedule ----
  retail('zone groups cover every zone once, and each says whether it has exact times or never changes', () => {
    const groups = V.weatherGroups();
    assert.deepEqual(groups.flatMap((g) => g.zones.map((z) => z.id)).sort((a, b) => a - b), [...ZONES].sort((a, b) => a - b));
    for (const g of groups) for (const { id } of g.zones) assert.deepEqual([g.exact, g.fixed], [R.status(id) === 'settled', R.status(id) === 'constant'], `zone ${id}`);
    assert.equal(groups.filter((g) => g.exact).length, 30);
  });
  // The planner against a walk over every minute. A window has to be there for at least 10 s.
  const QUERIES = [[104, [14, 15], { weekdays: [5] }], [100, [3], { from: 4, to: 9 }], [112, [12, 13], { weekdays: [4], maxPercent: 10 }], [125, [8, 9], { from: 20, to: 4 }], [249, [10, 11], { from: 6, to: 18, minPercent: 50 }],
    [50, [10, 11], { weekdays: [0, 7] }], [126, [16, 17], {}], [245, [2], { phases: [4], from: 0, to: 6 }]];
  for (const [zone, weatherIds, q] of QUERIES) {
    retail(`the planner in zone ${zone} for weathers ${weatherIds} with ${JSON.stringify(q)} finds what a walk over every moment finds`, () => {
      const from = V.dayStartOf(V.clock(NOW).dayNumber), days = 170, step = 1200, found = V.findWindows(from, { ...q, zone, weatherIds }, Infinity, days).filter((w) => w.start < from + days * V.DAY);
      const holds = (t) => { const c = V.clock(t), m = V.moon(t); return (!q.weekdays || q.weekdays.includes(c.weekday)) && (!q.phases || q.phases.includes(m.phase)) && m.percent >= (q.minPercent ?? 0) && m.percent <= (q.maxPercent ?? 100)
        && (q.from == null || (q.from < q.to ? c.hour >= q.from && c.hour < q.to : c.hour >= q.from || c.hour < q.to)); };
      const periods = R.periods(zone, from, from + days * V.DAY);
      let i = 0, k = 0, wrong = 0, hits = 0;
      for (let t = from; t < from + days * V.DAY; t += step) {
        while (periods[i].end <= t) i++;
        while (k < found.length && found[k].end <= t) k++;
        const should = weatherIds.includes(periods[i].weather) && holds(t), is = k < found.length && found[k].start <= t;
        if (should) hits++;
        if (should !== is) wrong++;
      }
      assert.ok(hits > 0);
      assert.ok(wrong * step < 10000 * 8, `${wrong} of ${hits} moments differ`); // the parts under 10 s, which are left out
      for (const w of found) assert.ok(w.end - w.start >= 10000 && w.weathers.length && w.weathers.every((x) => weatherIds.includes(x)), JSON.stringify(w));
    });
  }
  retail('a search for a weather alone gives its whole periods, with the start of one already under way, and joins weathers that follow each other', () => {
    const thunder = R.periods(JUGNER, NOW, NOW + 10 * V.DAY).filter((p) => p.weather === 14), found = V.findWindows(NOW, { zone: JUGNER, weatherIds: [14] }, 5);
    assert.deepEqual(found, thunder.slice(0, 5).map((p) => ({ start: p.start, end: p.end, weathers: [14] })));
    assert.ok(found[0].start < NOW && found[0].end > NOW);
    const altepa = V.findWindows(NOW, { zone: 125, weatherIds: [8, 9] }, 400), joined = altepa.find((w) => w.weathers.length > 1);
    assert.ok(joined && R.periods(125, joined.start, joined.end).length > 1);
    assert.ok(R.periods(125, joined.start, joined.end).every((p) => [8, 9].includes(p.weather)));
  });
  retail('"usual weather only" makes no difference where the times are known, and still does where they are not', () => {
    const count = (zone, weatherChance) => JSON.stringify(V.findWindows(NOW, { zone, weatherElements: ['lightning'], weatherChance }, 8));
    assert.equal(count(104, 'usual'), count(104, 'any'));
    assert.notEqual(count(85, 'usual'), count(85, 'any'));
  });
  retail('a zone without exact times is searched by its daily names, in whole days, and its windows carry no weathers', () => {
    for (const z of OPEN.slice(0, 8)) {
      const w = V.weatherOf(z, V.clock(NOW).dayNumber), [first] = V.findWindows(NOW, { zone: z, weatherIds: [w.normal] }, 1);
      assert.ok(first && !first.weathers && first.start <= NOW && (first.end - first.start) % V.DAY === 0, `zone ${z}`);
    }
  });
  retail('a weather a zone never has gives no window at all, over the full 15,120 days', () => {
    const none = V.WEATHERS.findIndex((_, w) => !schedule(JUGNER).is.includes(w));
    assert.deepEqual(V.findWindows(NOW, { zone: JUGNER, weatherIds: [none] }, 1), []);
  });
  retail('the finder, the planner, elemental magic and the NMs all say the same as the Weather panel', () => {
    for (const z of LISTS) for (let i = 0; i < 6; i++) {
      const t = NOW + random(400) * V.DAY + random(V.DAY), { current } = R.now(z, t), name = `zone ${z} at ${new Date(t).toISOString()}`;
      const found = V.findWeather(t, [current.weather], 8).find((f) => f.group.zones.some((x) => x.id === z));
      assert.deepEqual([found.exact, found.start, found.end], [true, current.start, current.end], name);
      const [w] = V.findWindows(t, { zone: z, weatherIds: [current.weather] }, 1);
      assert.deepEqual([w.start, w.end], [current.start, current.end], name);
      const slot = V.magicDay('fire', z, V.clock(t).dayNumber).slots.find((s) => s.start <= t && t < s.end);
      assert.ok((slot && slot.id === current.weather && slot.start === Math.max(current.start, V.clock(t).dayStart)) || Math.min(current.end, V.clock(t).dayStart + V.DAY) - Math.max(current.start, V.clock(t).dayStart) < 10000, name);
    }
    for (const nm of V.nmList().filter((n) => n.weather)) for (const w of V.findWindows(NOW, V.nmQuery(nm), 5)) {
      for (const p of R.periods(nm.zoneId, w.start, w.end)) assert.ok(nm.weather.includes(p.weather), nm.name);
      if (nm.hours) for (const t of [w.start, w.end - 1]) assert.ok(nm.hours.some(([a, b]) => V.clock(t).hour >= a && V.clock(t).hour < b), nm.name);
    }
  });
  retail("fog NMs wait for retail's own fog, not for the hours LandSandBoat's old rule gave it", () => {
    const hours = new Set();
    for (const nm of V.nmList().filter((n) => n.weather && n.weather.join() === String(V.FOG))) {
      assert.deepEqual([V.isFogOnly(nm), V.nmQuery(nm).weatherIds, V.nmQuery(nm).hours, V.hasMorningFog(nm.zoneId)], [false, [V.FOG], null, false], nm.name);
      for (const w of V.findWindows(NOW, V.nmQuery(nm), 40)) { assert.equal(R.now(nm.zoneId, w.start).current.weather, V.FOG); hours.add(V.clock(w.start).hour); }
    }
    assert.ok([...hours].some((h) => h < 2 || h >= 7));
  });
  retail("elemental magic adds the day to the weathers the day really has, and +35% is the element's double weather on its day", () => {
    const day = V.clock(NOW).dayNumber, m = V.magicDay('lightning', JUGNER, day);
    assert.deepEqual([m.day, m.best, m.worst], [-10, 0, -10]); // Earthsday, with Thunder in it
    assert.deepEqual(m.slots.map((s) => s.id), R.periods(JUGNER, V.dayStartOf(day), V.dayStartOf(day + 1)).filter((p) => Math.min(p.end, V.dayStartOf(day + 1)) - Math.max(p.start, V.dayStartOf(day)) >= 10000).map((p) => p.weather));
    const [w] = V.findWindows(NOW, { zone: 125, weekdays: [1], weatherIds: [9] }, 1);
    assert.deepEqual([V.clock(w.start).weekday, R.now(125, w.start).current.weather, V.magicDay('earth', 125, V.clock(w.start).dayNumber).best], [1, 9, 35]);
  });

  // ---- Files ----
  test('the retail files name LandSandBoat, its license and its commit, and the source they are built from is here', () => {
    const commit = file('third_party/landsandboat-weather/COMMIT').trim();
    assert.match(commit, /^[0-9a-f]{40}$/);
    assert.deepEqual([data.commit, assessed.commit, data.assessed], [commit, commit, assessed.assessed]);
    for (const f of ['retail-weather.js', 'retail-weather-data.js']) {
      const top = file(f).slice(0, 1800).replace(/\n\/\/ /g, ' ');
      for (const re of [/LandSandBoat/, /Copyright \(c\) (2026 )?LandSandBoat Dev Teams/, /GNU General Public License version 3/, /COPYING/, /(Modified|Written in JavaScript) by RadMageIRL on 2026-12-24/, new RegExp(commit)]) assert.match(top, re, f);
    }
    assert.match(file('third_party/landsandboat-weather/LICENSE'), /GNU GENERAL PUBLIC LICENSE\s+Version 3/);
    assert.match(file('third_party/landsandboat-weather/data/weather.yaml'), /^ {2}base_03:$/m);
  });
}
