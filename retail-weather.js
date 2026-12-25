// Retail's weather as a schedule: which weather a zone has, from when to when. Experimental.
// Every retail zone follows one of a few dozen lists of weathers that repeat every 2,160 Vana'diel days. This file
// works a list out from its odds and a fixed sequence of random numbers, and answers for any Earth time in
// milliseconds. The data is retail-weather-data.js; build it with tools/build-retail-weather.mjs.
//
// The method was read in LandSandBoat's src/map/weather/ (https://github.com/LandSandBoat/server, commit
// 7d61e2cbd90b76c3535a59a848aadb60115e6b39), Copyright (c) 2026 LandSandBoat Dev Teams, so this file is under the
// GNU General Public License version 3 as well (see COPYING). Written in JavaScript by RadMageIRL on 2026-12-24.
(function (root) {
  'use strict';
  const EPOCH = 1009810800000, MIN = 2400, DAY = 1440 * MIN, DAYS = 2160, CYCLE = DAYS * 1440;

  // How much later retail shows a change than the schedule says, in milliseconds. It applies to retail's weather and
  // nothing else: the clock, the moon and the ships don't have it, and neither does the forecast for other servers.
  // Measured on 2026-12-24 in Jugner Forest: seven changes came 32.37 s after the schedule on average, and 1.04 s
  // after it with this delay. It may be a fixed 13 Vana'diel minutes (31.2 s) or a rounding error that grows by
  // 1.25 s a year and stood at 31.327 s that evening; one evening can't tell which. This number assumes neither.
  const DELAY = 31327;

  const mod = (a, n) => ((a % n) + n) % n;
  let data = null, delay = DELAY, numbers = null, made = [], dayNames = [];

  function useData(d) { data = d; numbers = null; made = []; dayNames = []; }
  function useDelay(ms = DELAY) { delay = ms; } // for tests, and for trying another value
  const load = () => { if (!data && root.RetailWeatherData) useData(root.RetailWeatherData); return !!data; };
  const ready = () => load(); // false when the data file didn't load

  // 'settled': exact times. 'constant': one weather for ever. 'unresolved': only the names of each day. null: unknown.
  function status(zone) {
    if (!load()) return null;
    return zone in data.zones ? 'settled' : zone in data.constant ? 'constant' : zone in data.unresolved ? 'unresolved' : null;
  }
  // Zones with the same key always have the same weather.
  function key(zone) {
    const kind = status(zone);
    return kind === 'settled' ? `s${data.zones[zone]}` : kind === 'constant' ? `c${data.constant[zone]}` : kind ? `u${data.unresolved[zone]}` : null;
  }

  // The Mersenne Twister with its 1999 seeding, seed 4357.
  function randomNumbers(count) {
    const s = new Uint32Array(624), out = new Uint32Array(count);
    for (let i = 0, v = 4357; i < 624; i++) { const hi = v & 0xffff0000; v = (Math.imul(69069, v) + 1) >>> 0; s[i] = (hi | (v >>> 16)) >>> 0; v = (Math.imul(69069, v) + 1) >>> 0; }
    for (let i = 0, j = 624; i < count; i++) {
      if (j === 624) {
        for (let k = 0; k < 624; k++) { const y = (s[k] & 0x80000000) | (s[(k + 1) % 624] & 0x7fffffff); s[k] = s[(k + 397) % 624] ^ (y >>> 1) ^ (y & 1 ? 0x9908b0df : 0); }
        j = 0;
      }
      let y = s[j++]; y ^= y >>> 11; y ^= (y << 7) & 0x9d2c5680; y ^= (y << 15) & 0xefc60000; out[i] = (y ^ (y >>> 18)) >>> 0;
    }
    return out;
  }

  // One cycle of a settled list: the minutes at which the weather changes, and to what. Each roll takes three random
  // numbers: which weather, how long, and how it fades. The odds are blended between the four nearest entries for the
  // day of the year and the time of day; a weather under 10 in 256 or one that can't follow the last is left out.
  function schedule(list) {
    if (made[list]) return made[list];
    numbers = numbers || randomNumbers(3 * (Math.max(...data.settled.map((p) => p[0])) + 40000));
    const [first, start, days, times, ids, lengths, after, text] = data.settled[list];
    const raw = Uint8Array.from(root.atob(text), (c) => c.charCodeAt(0)), K = ids.length, cells = days * times;
    for (let i = 0; i < raw.length; i++) if (i % cells >= times) raw[i] += raw[i - times];
    const hd = 360 / days, hm = 1440 / times, w = new Float64Array(K), at = [0], is = [start];
    let k = ids.indexOf(start), t = lengths[k][0] + numbers[first * 3 + 1] % lengths[k][1];
    for (let i = first + 1; t < CYCLE; i++) {
      const d = Math.floor(t / 1440) % 360, m = t % 1440, d0 = Math.floor(d / hd), m0 = Math.floor(m / hm), fd = d % hd, fm = m % hm;
      const a = d0 * times, b = ((d0 + 1) % days) * times, m1 = (m0 + 1) % times, before = 1 << ids[k];
      let sum = 0, left = 0;
      for (let j = 0; j < K; j++) { const o = j * cells; w[j] = (hd - fd) * ((hm - fm) * raw[o + a + m0] + fm * raw[o + a + m1]) + fd * ((hm - fm) * raw[o + b + m0] + fm * raw[o + b + m1]); sum += w[j]; }
      for (let j = 0; j < K; j++) { if (w[j] * 256 < sum * 10 || (after[j] && !(after[j] & before))) w[j] = 0; left += w[j]; }
      const share = numbers[i * 3] % 100000 * left;
      k = K - 1;
      for (let j = 0, acc = 0; j < K; j++) { acc += w[j]; if (share < acc * 100000) { k = j; break; } }
      if (ids[k] !== is[is.length - 1]) { at.push(t); is.push(ids[k]); }
      t += lengths[k][0] + numbers[i * 3 + 1] % lengths[k][1];
    }
    const last = at.length > 1 ? [at.pop(), is.pop()] : null; // retail never shows the last change of a cycle
    return (made[list] = { at: Int32Array.from(at), is: Uint8Array.from(is), last });
  }

  // The schedule counts Vana'diel minutes from the epoch; both ways include the delay.
  const minuteOf = (ms) => Math.floor((ms - EPOCH - delay) / MIN);
  const timeOf = (minute) => EPOCH + delay + minute * MIN;

  // The weather periods of a zone that touch [from, to), oldest first: { weather, start, end }. A weather that goes on
  // over the reset of the cycle is one period. null for an unresolved or unknown zone, so that "not known" can't pass
  // for "never"; a constant zone has one period without a start or an end.
  function periods(zone, from, to) {
    const kind = status(zone);
    if (kind === 'constant') return [{ weather: data.constant[zone], start: -Infinity, end: Infinity }];
    if (kind !== 'settled') return null;
    const s = schedule(data.zones[zone]), n = s.at.length, out = [], x = mod(minuteOf(from), CYCLE);
    let c = Math.floor(minuteOf(from) / CYCLE), i = 0;
    for (let hi = n; hi - i > 1;) { const mid = (i + hi) >> 1; if (s.at[mid] <= x) i = mid; else hi = mid; }
    const step = (c, i, d) => (i + d < 0 ? [c - 1, n - 1] : i + d >= n ? [c + 1, 0] : [c, i + d]), abs = (c, i) => c * CYCLE + s.at[i];
    for (let [a, b] = step(c, i, -1); s.is[b] === s.is[i]; [a, b] = step(c, i, -1)) [c, i] = [a, b];
    for (;;) {
      const start = abs(c, i), weather = s.is[i];
      if (timeOf(start) >= to) return out;
      let e = step(c, i, 1);
      while (s.is[e[1]] === weather) e = step(...e, 1);
      out.push({ weather, start: timeOf(start), end: timeOf(abs(...e)) });
      [c, i] = e;
    }
  }

  // The weather at a time and the one after it: { current, next }. next is null where nothing ever changes.
  function now(zone, ms) {
    const p = periods(zone, ms, ms + 1);
    if (!p) return null;
    return { current: p[0], next: p[0].end === Infinity ? null : periods(zone, p[0].end, p[0].end + 1)[0] };
  }

  // How much of the cycle a zone has one of the weathers, from 0 to 1, and how many times it starts in a cycle.
  // null for an unresolved zone.
  function share(zone, weathers) {
    const kind = status(zone);
    if (kind === 'constant') return weathers.includes(data.constant[zone]) ? { share: 1, times: 0 } : { share: 0, times: 0 };
    if (kind !== 'settled') return null;
    const s = schedule(data.zones[zone]), n = s.at.length;
    let sum = 0, times = 0;
    for (let i = 0; i < n; i++) {
      if (!weathers.includes(s.is[i])) continue;
      sum += (i + 1 < n ? s.at[i + 1] : CYCLE) - s.at[i];
      if (!weathers.includes(s.is[(i + n - 1) % n])) times++;
    }
    return { share: sum / CYCLE, times };
  }

  // The usual, common and rare weather that retail's forecast names for a Vana'diel day. A slot it leaves out repeats
  // the one before it, like weatherOf in vana.js. Works for unresolved zones too.
  function day(zone, dayNumber) {
    const kind = status(zone), d = mod(dayNumber, DAYS);
    if (!kind) return null;
    if (kind === 'constant') return { normal: data.constant[zone], common: data.constant[zone], rare: data.constant[zone] };
    let v;
    if (kind === 'unresolved') { const [palette, text] = data.names[data.unresolved[zone]]; v = palette[data.alphabet.indexOf(text[d])]; }
    else v = namesOf(data.zones[zone])[d];
    return { normal: v >> 10, common: (v >> 5) & 31, rare: v & 31 };
  }
  // The forecast adds up the minutes of each kind of weather that day. Elemental weather counts 5/4, the second kind
  // needs 300 minutes, and double weather is named as rare from 60 minutes on. It counts the last change of the
  // cycle, which retail doesn't show.
  function namesOf(list) {
    if (dayNames[list]) return dayNames[list];
    const s = schedule(list), sum = new Uint16Array(DAYS * 20), out = new Uint16Array(DAYS);
    const add = (t, e, w) => { while (t < e) { const b = Math.min(e, (Math.floor(t / 1440) + 1) * 1440); sum[Math.floor(t / 1440) * 20 + w] += b - t; t = b; } };
    const end = s.last ? s.last[0] : CYCLE;
    for (let i = 0; i < s.at.length; i++) add(s.at[i], i + 1 < s.at.length ? s.at[i + 1] : end, s.is[i]);
    if (s.last) add(s.last[0], CYCLE, s.last[1]);
    for (let d = 0; d < DAYS; d++) {
      const m = sum.subarray(d * 20, d * 20 + 20), score = [[1, m[0] + m[1]], [2, m[2] + m[3]]];
      for (let k = 4; k < 20; k += 2) score.push([k, Math.floor(5 * (m[k] + m[k + 1]) / 4)]);
      score.sort((a, b) => b[1] - a[1] || a[0] - b[0]);
      let rare = -1;
      for (let k = 5; k < 20; k += 2) if (m[k] >= 60 && (rare < 0 || m[k] > m[rare])) rare = k;
      const a = score[0][0], b = score[1][1] >= 300 ? score[1][0] : a;
      out[d] = (a << 10) | (b << 5) | (rare < 0 ? b : rare);
    }
    return (dayNames[list] = out);
  }

  // Works out one list ahead of time, so that a page can spread the work: prepare(0), prepare(1) and so on until it
  // says there is nothing left.
  function prepare(list) {
    if (!load() || list >= data.settled.length) return false;
    namesOf(list);
    return true;
  }

  const RetailWeather = { EPOCH, DAY, CYCLE, DELAY, useData, useDelay, ready, status, key, schedule, periods, now, share, day, prepare, minuteOf, timeOf };
  if (typeof module === 'object' && module.exports) module.exports = RetailWeather;
  else root.RetailWeather = RetailWeather;
})(typeof globalThis !== 'undefined' ? globalThis : this);
