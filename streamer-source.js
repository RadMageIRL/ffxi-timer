// The timers Streamer Mode offers in FFXI Timer, and what each one says at a moment. Every time comes from vana.js
// and retail-weather.js, as on the page; nothing is worked out a second time here.
//
// The ids are part of overlay addresses people keep in OBS: add to them, never rename one.
(function (root) {
  'use strict';

  const node = typeof module === 'object' && module.exports;
  const V = node ? require('./vana.js') : root.Vana;
  const Exact = node ? require('./retail-weather.js') : root.RetailWeather;
  if (node) { V.useWeatherData(require('./weather-data.js')); Exact.useData(require('./retail-weather-data.js')); }

  const slug = (s) => s.toLowerCase().replace(/['\u2019]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const pad = (n) => String(n).padStart(2, '0');
  const KINDS = { airship: ['Airship', 'Airships'], ferry: ['Ferry', 'Ferries'], manaclipper: ['Manaclipper', 'Manaclipper'], barge: ['Barge', 'Phanauet barge'] };
  const port = (place) => place.replace(/^Port /, '').replace('Aht Urhgan Whitegate', 'Whitegate');

  // ---- The timers ----

  const RACES = new Map(V.RSE_RACES.map((name, race) => [`rse-${slug(name)}`, race]));
  const ROUTES = new Map(V.ROUTES.map((r) => [r.id, r]));
  const SHOPS = new Map(V.SHOPS.map((g) => [`${g.kind}-${slug(`${g.craft} ${g.place}`)}`, g]));
  const ZONES = new Map(V.weatherZones().map((z) => [`weather-${slug(z.name)}`, z]));
  const shopName = (g) => (g.kind === 'guild' ? `${g.craft} guild` : `${g.craft} shop`);
  const routeName = (r) => `${port(r.from)} to ${port(r.to)}`;

  const groups = [
    { id: 'vanadiel', name: "Vana'diel", items: [
      { id: 'vana-clock', name: "Vana'diel time", icon: 'clock', live: true }, { id: 'vana-day', name: "Vana'diel day", icon: 'sun' }, { id: 'moon', name: 'Moon phase', icon: 'moon' } ] },
    { id: 'resets', name: 'Resets', items: [{ id: 'jp-midnight', name: 'JP midnight', icon: 'reset' }, { id: 'conquest-tally', name: 'Conquest tally', icon: 'flag' }] },
    { id: 'rse', name: 'RSE (race-specific equipment)', items: [{ id: 'rse', name: 'RSE now', icon: 'shirt' }, { id: 'rse-next', name: 'RSE next', icon: 'shirt' },
      ...[...RACES].map(([id, race]) => ({ id, name: `RSE: ${V.RSE_RACES[race]}`, icon: 'shirt' }))] },
    { id: 'ships', name: 'Airships, ferries and boats', items: [
      ...Object.entries(KINDS).map(([kind, [, many]]) => ({ id: `all-${kind}`, name: `${many}: next departures`, icon: kind === 'airship' ? 'airship' : 'ship', list: true })),
      ...V.ROUTES.map((r) => ({ id: r.id, name: routeName(r), note: KINDS[r.group][0], icon: r.group === 'airship' ? 'airship' : 'ship' })) ] },
    { id: 'guilds', name: 'Guilds and shops', items: [{ id: 'all-guilds', name: 'Guilds: open now, then opening next', icon: 'shop', list: true },
      ...[...SHOPS].map(([id, g]) => ({ id, name: shopName(g), note: g.place, icon: 'shop' }))] },
    { id: 'weather', name: 'Weather', note: 'Retail has exact change times in most zones. Elsewhere it is a forecast for the day.', items: [...ZONES].map(([id, z]) => ({ id, name: z.name, icon: 'weather' })) },
  ];

  // ---- What they say ----

  function rse(r, now) {
    const on = r.start <= now;
    return { name: `RSE: ${V.RSE_RACES[r.race]}`, detail: V.RSE_PLACES[r.place], icon: 'shirt', state: on ? 'on' : 'next', until: on ? r.end : r.start };
  }
  function ship(r, now) {
    const s = V.routeStatus(r, now), boarding = s.state === 'boarding';
    return {
      name: routeName(r), detail: boarding ? 'Boarding now' : s.state === 'arriving' ? `${KINDS[r.group][0]}, arriving` : KINDS[r.group][0], icon: r.group === 'airship' ? 'airship' : 'ship',
      state: boarding ? 'on' : 'next', word: 'departs in', until: s.departs, change: boarding ? s.departs : s.state === 'arriving' ? s.opens : s.opens - r.arrivingMs,
    };
  }
  function shop(g, now, holidays) {
    const s = V.guildStatus(g, now, holidays);
    return { name: shopName(g), detail: s.holiday ? `${g.place}, holiday` : g.place, icon: 'shop', state: s.open ? 'on' : 'next', word: s.open ? 'closes in' : 'opens in', until: s.until };
  }
  function weather(z, now, server) {
    const W = V.WEATHERS, c = V.clock(now), kind = server === 'retail' ? Exact.status(z.id) : null;
    if (kind === 'constant') return { name: `${z.name}: ${W[Exact.now(z.id, now).current.weather]}`, state: 'info', text: 'Always' };
    if (kind === 'settled') {
      const { current, next } = Exact.now(z.id, now);
      return { name: `${z.name}: ${W[current.weather]}`, detail: `Then ${W[next.weather]}`, tag: 'Experimental', state: 'info', word: 'changes in', until: current.end };
    }
    // No known times: the day's likely weathers, the usual one first. Never one certain weather.
    const day = kind ? Exact.day(z.id, c.dayNumber) : V.tableWeatherOf(z.id, c.dayNumber);
    if (!day) return { state: 'none', text: 'Not known' };
    const rest = [...new Set([day.common, day.rare])].filter((w) => w !== day.normal);
    if (!rest.length && z.fixed) return { name: `${z.name}: ${W[day.normal]}`, state: 'info', text: 'Always' };
    return { name: `${z.name}: ${W[day.normal]}`, detail: rest.length ? `Or ${rest.map((w) => W[w]).join(', ')}` : 'All day', tag: 'Likely', state: 'info', word: 'day ends in', until: c.dayStart + V.DAY };
  }

  function rows(id, now, { options, count }) {
    const c = V.clock(now), holidays = V.SERVERS[options.server].holidays && options.holidays === 'yes';
    if (id === 'vana-clock') return [{ detail: `${V.DAYS[c.weekday].name}, ${c.year}-${pad(c.month)}-${pad(c.date)}`, icon: V.isDaytime(now) ? 'sun' : 'moon', state: 'info', text: `${pad(c.hour)}:${pad(c.minute)}` }];
    if (id === 'vana-day') return [{ name: V.DAYS[c.weekday].name, detail: `Then ${V.DAYS[(c.weekday + 1) % 8].name}`, state: 'info', word: 'ends in', until: c.dayStart + V.DAY }];
    if (id === 'moon') {
      const m = V.moon(now), next = V.nextPhaseChange(now);
      return [{ name: `Moon: ${m.percent}%`, detail: `${V.MOON_PHASES[m.phase]}, then ${V.MOON_PHASES[next.phase]}`, state: 'info', word: 'changes in', until: next.at, change: Math.min(next.at, c.dayStart + V.DAY) }];
    }
    if (id === 'jp-midnight') return [{ state: 'next', until: V.nextJpMidnight(now) }];
    if (id === 'conquest-tally') return [{ state: 'next', until: V.nextConquestTally(now) }];
    if (id === 'rse') return [rse(V.rse(now), now)];
    if (id === 'rse-next') return [rse(V.rseWeeks(now, 2)[1], now)];
    if (RACES.has(id)) return [rse(V.rseWeeks(now, 1, RACES.get(id))[0], now)];
    if (ROUTES.has(id)) return [ship(ROUTES.get(id), now)];
    if (SHOPS.has(id)) return [shop(SHOPS.get(id), now, holidays)];
    if (ZONES.has(id)) return [weather(ZONES.get(id), now, options.server)];
    if (id === 'all-guilds') return V.GUILDS.map((g) => shop(g, now, holidays)).sort((a, b) => (a.state === 'on' ? 0 : 1) - (b.state === 'on' ? 0 : 1) || a.until - b.until).slice(0, count);
    return V.ROUTES.filter((r) => `all-${r.group}` === id).map((r) => ship(r, now)).sort((a, b) => a.until - b.until).slice(0, count);
  }

  const Source = {
    id: 'ffxi', name: 'FFXI Timer', accent: '8fd0ff',
    defaults: ['vana-clock', 'vana-day', 'moon', 'jp-midnight'],
    options: [
      { id: 'server', name: 'Server', values: Object.values(V.SERVERS).map((s) => ({ id: s.id, name: s.name })), def: 'retail' },
      { id: 'holidays', name: 'Guild holidays (not on Retail)', values: [{ id: 'no', name: 'No' }, { id: 'yes', name: 'Yes' }], def: 'no' },
    ],
    groups, rows,
    theme: { surface: 'var(--surface)', raised: 'var(--surface-raised)', line: 'var(--border)', text: 'var(--text)', dim: 'var(--muted)', accent: 'var(--accent)', ink: 'var(--accent-ink)', focus: 'var(--accent)' },
  };
  if (node) module.exports = Source;
  else root.StreamerSource = Source;
})(typeof globalThis !== 'undefined' ? globalThis : this);
