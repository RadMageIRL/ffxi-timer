# ffxi-timer v1.2.0

A Vana'diel clock and schedule board for Final Fantasy XI: the time, the moon, every airship and ferry, guild and shop hours, RSE, weather and where to find it, a planner for lining conditions up, and alarms. It follows in the footsteps of Pyogenes' [FFXI Time Information](https://www.pyogenes.com/ffxi/timer/v2.html) page, rebuilt with current schedule data.

**Use it: [radmagelabs.com/ffxi](https://radmagelabs.com/ffxi/)** (also at [radmageirl.github.io/ffxi-timer](https://radmageirl.github.io/ffxi-timer/))

![ffxi-timer v1.2.0 in the Vana'diel theme: streamer mode in the links at the top, the clock on Earthsday 10:50 with a 74% waning moon, and the airship board with Jeuno to Kazham and Windurst to Jeuno boarding](screenshots/ffxi-timer-vana.png)

It is a plain HTML page with no build step and no server. Everything is worked out in the browser from the Earth clock. Nothing is sent anywhere except alarm posts to a Discord webhook if you set one, and the only thing fetched is the news bar's headlines, from the same site, while the bar is open. ([Streamer Mode](#streamer-mode) overlays are a page of their own; what they ask for is described there.) Settings, starred routes and alarms stay in that browser's local storage.

## What it shows

**Latest news**
- A bar at the top, closed until you open it, with the newest headlines from the official FINAL FANTASY XI site: Topics (updates, events and campaigns) and Notices and maintenance
- Each headline has its date and links to the official page; the site checks for new ones several times a day

**Vana'diel now**
- The time and C.E. date, the weekday's day bonus and day penalty elements, daytime or nighttime, and a countdown to the next day
- The moon's percent and phase, drawn, with the next phase change and when the next full and new moons begin
- JP midnight, the weekly conquest tally (Monday 00:00 JST), and this week's RSE race and dungeon

**Ships and airships**
- All 8 airships (Kazham included), the Selbina, Mhaura, Aht Urhgan Whitegate and Nashmau ferries, the Manaclipper and the Phanauet barge
- Boarding status, the departure in Vana'diel and local time with a countdown, and when you land
- Star the routes you use to keep them on their own tab and in the mini clock

**Trips**
- Pick two ports and it lists the next five trips between them by boat and airship, changing where one lands and the next leaves: Port Bastok to Kazham changes airships in Port Jeuno, and Selbina to Nashmau takes three ferries
- Each leg's departure, where to change and how long the wait is, when you land, and how long it all takes, with a setting for how long you need to walk between docks
- Walking between towns and teleports aren't counted, so To only lists ports a boat or airship can reach

**Guilds and shops**
- 22 guild shops, including the ones in Mhaura, Selbina, Al Zahbi, Whitegate, Bibiki Bay and Carpenters' Landing, plus the Tenshodo, linkshell, chip and ferry fishing merchants that keep hours
- Each NPC's name and hours, open or closed right now, and the next open stretch in your local time
- Retail dropped guild holidays in June 2014, and LandSandBoat servers keep them only when the server turns them on, so guilds are open every day unless you press **Guild holidays**; then each one closes all day on its weekly holiday

**Weather**
- A forecast for 218 zones: for each Vana'diel day, the usual, common and rare weather, with double weather in bold
- A named weather is likely that day, not certain, and other weather can come up too
- **Retail weather times (experimental):** with Retail picked, 149 of the zones also show the weather now, when it changes, and what comes next, to the second. 28 zones never change, and the other 41 have only the daily forecast. [How far to trust these times](#retail-weather-times) is below
- With HorizonXI or LSB picked, the forecast is a 2,160-day table for each zone, from LandSandBoat before its December 2026 weather update. Retail's own forecast differs from that table in 58 zones, and Throne Room [S] isn't always Darkness there, so with Retail picked those zones follow retail's
- LandSandBoat servers from before its December 2026 weather update turn Clear, Sunshine and Clouds into Fog from 02:00 to 07:00 outside cities; the forecast says so for each zone it applies to
- Press **Star zone** in the Weather panel to keep a zone's weather at the top of the page, in the converter and in the mini clock

**Weather finder**
- Click any weather anywhere on the page, or pick several, to see which zones have it and when
- With Retail picked, zones with exact times come first, each with the next time it starts there and how long it lasts; the other zones have a table of the days that name it
- With HorizonXI or LSB picked, soonest chances first: zones where it is always on (the cloisters, Dynamis, Temenos), then days where it is the usual weather, then common, then rare, with runs of days merged
- Where it is most common, with each zone a link to its forecast: with HorizonXI or LSB picked, zones ranked by how many days of the 2,160-day cycle name it, usual days counting most; with Retail picked, the zones with exact times ranked by how much of the cycle they have it

**Calendars and RSE**
- Day, moon and RSE calendars, filterable by weekday, phase or race
- **Combined** puts them in one list: every Vana'diel day with its moon phase, its RSE week and the conquest tally when it falls in that day, and a mark where a phase or an RSE week begins. The other tabs keep their filters
- RSE details for any week: the chest key to trade, every monster that drops it, your race's set pieces, and the ??? that pops the sachet NM
- **Add to calendar** downloads the listed days, moon phases or RSE weeks, or with Combined all of them and the conquest tallies, as an .ics file for Google Calendar, Outlook or Apple Calendar, each with a reminder

**Converter**
- One moment in Earth and Vana'diel time: change either side and the other follows
- Shows that moment's weekday, moon and your starred zones' weather, and how long until or since it

**Planner**
- Pick weekdays, an hour range, moon phases or a moon percent, and a zone's weather; it lists when they next line up in Earth time
- Weekdays, the moon and the weather table all repeat within 15,120 Vana'diel days and the planner searches all of them, so for weekdays, hours and the moon "never" means never; with a weather condition it means no day's forecast names that weather, which can still come up
- With Retail picked, a weather condition in a zone with exact times is met only while the zone has that weather, so the windows start and end to the second. An alarm for such a search is timed to the start of the weather, or to when the other conditions are met if that is later; in a zone with only the daily forecast it is timed to days that can have the weather. The page says which beside the alarm
- **Save** keeps a search beside the presets, and each saved search can have its own alarm
- **Add to calendar** downloads the next eight windows as an .ics file
- **Copy link** shares a planner search, a zone's forecast or a weather finder search as a URL

**Elemental magic**
- Pick an element and a zone to see what the day and weather do to that element's magic today and for the next 16 days, and when the element's day and its double weather next line up for +35%
- With Retail picked, a zone with exact times shows the weathers each day really has, with their Vana'diel hours
- The element's weather adds 10%, or 25% if it is double weather, and its day adds 10%; the opposing element's weather and day take the same off, and the total stops at +40%. Without an obi this happens on about a third of casts; the element's obi makes every cast get the bonuses, and Hachirin-no-Obi makes every cast get the bonuses and the penalties

**Timers**
- Start a timer when you do something you can only do again later: Dynamis, an ENM key item, an Assault ID tag, the Hunt Registry, a Fields or Grounds of Valor page, an ISNM order, an ACP, AMK or ASA key, Garrison, the conquest EXP ring, a weekly quest, or a custom number of hours
- Each shows when it is ready and can have an alarm; its start time can be edited, × removes it, and **Clear all** removes them all
- With Retail or LSB picked, Dynamis opens after the next JP midnight; with HorizonXI picked it waits for the conquest tally, since HorizonXI allows two entries a week for each character and three for an account, and the Fields and Grounds of Valor, Hunt Registry and ACP, AMK and ASA key timers aren't offered. The other waits are LandSandBoat's defaults; for a server with other waits, use Custom

**Fishing**
- Pick any of the 100 fish you can catch on a LandSandBoat server to see its skill level, size, rarity and key item, and the baits and lures that hook it, strongest first. The fish, spots, bait strengths, rarity and harder zones come from LandSandBoat's fishing tables
- Every spot where it bites, soonest first: the next best fishing moon (Waxing Gibbous and Full Moon) together with rain or a squall in that zone, or the best moon alone where it never rains
- **Plan** opens that search in the planner, where it can have an alarm
- You hook fish most often from Waxing Gibbous through Full Moon and least at New Moon and Waning Crescent; rain helps a little and a squall a little more; bites come sooner at New Moon and Full Moon, and at 05:00 and 17:00

**Notorious monsters**
- 41 NMs that can only appear at certain hours, under a certain moon or in certain weather, such as Haty (Full Moon, 17:00 to 05:00), King Vinegarroon (Dust Storm or Sand Storm) and the Gusgen Mines ghosts (00:00 to 06:00)
- What each one needs, how it pops (a lottery off its placeholder, a timer, a ??? or a weather change), and when its conditions next line up, soonest first
- A weather condition is the time the zone has that weather, where the exact times are known, and otherwise a day whose forecast names it, with its place in the forecast; then it is likely that day, not certain
- A bell on each NM sets an alarm for when it can next appear
- Point at, tap or focus an NM's name for its card: its level, the monster it rolls off if it has one, where BG Wiki places it on the map (linked to the page version I checked), what it needs, how it pops, and its drops. Drop rates are LandSandBoat's base rates; Treasure Hunter raises them, and retail and HorizonXI can differ
- **Killed** marks an NM's time of death; its next chance then waits for its respawn timer or lockout. The time can be edited, × clears it, and **Clear kill times** clears them all

**Alarms**
- A bell on any departure, shop opening, reset, moon phase or planner window
- A toast, a chime and a browser notification, plus an optional post to a Discord channel through a webhook, switchable per alarm
- With several tabs open, they all show the same alarms and settings, and one tab delivers each alarm: the one you last clicked or typed in. When that tab closes, or doesn't deliver an alarm within 15 seconds, another open tab takes over
- After the computer sleeps, the browser suspends the page or you open it again, every alarm is set from the present at once: one whose event is still ahead goes off late, with the time that is left, and one whose event is over is set for the next. A timer that got ready in the meantime is announced once, up to a day late. Nothing is announced or posted twice
- A **Mini clock** that stays on top of the game window (Chrome and Edge) and shows your starred routes and zones

**Server rules**
- The **Retail**, **HorizonXI** and **LSB** pill next to Full and Simple picks whose rules apply where they are known to differ: guild holidays (retail has none; on the other two **Guild holidays** turns them on), the Dynamis wait, which timers are offered, and the Hachirin-no-Obi note. It is Retail unless you pick another, and every open tab follows it
- The clock, the moon, ships, guild hours and RSE are the same on all three. Weather is not: Retail uses retail's schedule in every panel, HorizonXI and LSB use the daily table in every panel, and a note in the Weather panel says how far to trust it on the one you picked. The NM conditions, levels and drops and the fishing rules are LandSandBoat's whichever you pick, and with Retail or HorizonXI picked those panels say so

**Simple view**
- The **Simple** pill in the toolbar keeps the clock, moon and resets, and puts every departure in the order they leave, the 22 guilds and the next eight days with your starred zones' weather on one screen
- It is remembered in that browser; `?simple` at the end of the address opens it directly

**Themes**: system, light, dark and Vana'diel (the game's blue menu windows) on the **Theme** button. Text in every theme has at least WCAG AA contrast.

## Streamer Mode

Overlays for OBS, or any other program with a browser source: the Vana'diel clock, day and moon, JP midnight and the conquest tally, RSE, every airship, ferry and boat, every guild and shop, and the weather of any zone. Open **streamer mode** at the top of the page (at some window widths only at the bottom), pick timers and a look, watch the live preview, and copy the address. Everything is in that address. There is no account and nothing to install, nothing is saved, and every browser source can have its own.

![Streamer Mode open over the page, in the Vana'diel theme: Vana'diel time, day, moon phase and the next airships picked and in order, for Retail, the layout, background and text size under the live preview of the overlay, the recommended source size, the overlay address, and the Copy OBS URL button](screenshots/streamer-mode.png)

### Add it to OBS

1. In Streamer Mode, press **Copy OBS URL**, and note the recommended width and height shown under the preview.
2. In OBS, under **Sources**, choose **+** and then **Browser**.
3. Paste the address into **URL**, and enter the **Width** and **Height**.
4. Leave **Custom CSS** as OBS fills it in, and confirm.
5. For another set of timers, add another browser source with its own address.

The overlay is transparent unless you choose a background, updates by itself, and keeps counting if the connection drops. It starts again correctly when OBS does, and it works with "Shutdown source when not visible" and "Refresh browser source when scene becomes active" on or off.

### Examples

- The Vana'diel clock, the moon and the next three ferries:  
  <https://radmagelabs.com/ffxi/overlay.html?v=1&events=vana-clock,moon,all-ferry>
- The Jeuno and Kazham airships side by side, on a dark background:  
  <https://radmagelabs.com/ffxi/overlay.html?v=1&events=jeuno-kazham,kazham-jeuno&layout=horizontal&bg=semi>
- The weather in Jugner Forest on a LandSandBoat server, without the branding line:  
  <https://radmagelabs.com/ffxi/overlay.html?v=1&events=weather-jugner-forest&server=lsb&brand=0>

### The address

The dialog writes it for you. By hand, anything left out has its default, a value that isn't allowed falls back to it, and unknown timers are left out. Version 1 addresses keep working: timer ids are never renamed and these defaults never change.

| Setting | Values | Default | What it does |
| --- | --- | --- | --- |
| `v` | `1` | `1` | Version of the address format |
| `events` | timer ids with commas between them, up to 24 | a few to start with | Which timers, in this order |
| `server` | `retail`, `horizon`, `lsb` | `retail` | Whose rules apply, as with the pill on the page |
| `holidays` | `no`, `yes` | `no` | Guild holidays (not on Retail) |
| `layout` | `vertical`, `horizontal`, `compact` | `vertical` | How the timers are arranged |
| `bg` | `transparent`, `semi`, `solid` | `transparent` | Background behind the timers |
| `bgcolor` | 3 or 6 hex digits, without # | `0b0d12` | Background color for semi and solid |
| `opacity` | 0 to 100 | `60` | How solid the semi background is, in percent |
| `font` | 10 to 72 | `20` | Text size in pixels |
| `color` | 3 or 6 hex digits, without # | `ffffff` | Text color |
| `accent` | 3 or 6 hex digits, without # | the tracker's | Color of running timers, icons and the heading |
| `gap` | 0 to 60 | `8` | Space between timers in pixels |
| `pad` | 0 to 60 | `8` | Space around the timers in pixels |
| `labels` | `1`, `0` | `1` | Timer names |
| `details` | `1`, `0` | `1` | The second line: the place, the weather and the like |
| `icons` | `1`, `0` | `1` | Icons |
| `heading` | `1`, `0` | `0` | The tracker's name on top |
| `fx` | `shadow`, `outline`, `none` | `shadow` | Shadow or outline that keeps text readable over a game |
| `rows` | 1 to 10 | `3` | How many entries each list shows |
| `brand` | `1`, `0` | `1` | The small radmagelabs.com line |

The timers, by id:

- **Vana'diel:** `vana-clock`, `vana-day`, `moon`
- **Resets:** `jp-midnight`, `conquest-tally`
- **RSE:** `rse`, `rse-next`, and one for each race, such as `rse-mithra` or `rse-male-hume`
- **Ships:** `all-airship`, `all-ferry`, `all-manaclipper`, `all-barge`, and each route, such as `jeuno-kazham` or `selbina-mhaura`
- **Guilds and shops:** `all-guilds`, and each one, such as `guild-cooking-windurst-waters` or `shop-tenshodo-norg`
- **Weather:** `weather-` and the zone's name, such as `weather-jugner-forest`

To find an id, tick the timer in the dialog and look at the address.

### Good to know

- Retail's worked-out weather times say Experimental in an overlay, and a zone with only a daily forecast says Likely with what else can come up. [How far to trust these times](#retail-weather-times) is below.
- Like the page, an overlay goes by the clock of the computer it runs on.
- Alarms, stars, trips, NMs and the planner stay on the page.
- A small radmagelabs.com line is shown by default. Turn off **Show RadMage Labs branding** (`brand=0`) and it is gone, with no space left in its place.
- An overlay stores nothing and contacts only the site it came from: it loads its files, then asks for its own address every six hours to see whether there is a newer version. It is kept out of search results.

## Accuracy

Every time on the page is worked out from your device's clock, so keep it set to update automatically. One Earth second is 25 Vana'diel seconds: a clock two minutes off puts every Vana'diel time 50 minutes off.

The time math matches the LandSandBoat server: its epoch (886-01-01 00:00 is 2001-12-31 15:00 UTC), its moon cycle and its RSE rotation. The tests check them against Pyogenes' own reference dates, BG Wiki's moon table and the in-game ferry timekeeper schedules.

Departure times are when the boarding door shuts, from the retail packet captures LandSandBoat records for each run. They sit a few Vana'diel minutes after the round numbers older timers list: the Jeuno to San d'Oria airship leaves at 01:14, not 01:10.

### Retail weather times

![The Weather panel with Retail picked, for Jugner Forest: Thunder now, a countdown of five and a half minutes to Sunshine, and a list of the eight changes after it, labeled Experimental](screenshots/ffxi-timer-weather.png)

These times are experimental. Retail's weather isn't random: it follows a schedule that repeats every 2,160 Vana'diel days, which is 86.4 Earth days. LandSandBoat's December 2026 weather update, by sruon, describes it, and this page works out the same schedule in the browser.

**Which zones.** I split the page's 218 zones by how well their part of the schedule is settled. 149 have exact times. 28 never change. For the other 41, LandSandBoat's odds aren't final, so the page shows only the daily forecast there and no times.

**What I measured.** On the evening of December 24, 2026 I recorded the game in Jugner Forest at 60 frames a second, with the computer's clock on screen and checked against internet time. Seven changes of the weather icon could be timed to the frame:

| Change | Seen (US Central) | After the schedule | After the time shown |
| --- | --- | --- | --- |
| Thunder to Fog | 9:59:05.4 PM | 31.77 s | 0.44 s |
| Fog to Thunder | 10:03:39.7 PM | 32.50 s | 1.18 s |
| Thunder to Clouds | 10:08:20.6 PM | 32.55 s | 1.23 s |
| Sunshine to Thunder | 10:19:08.4 PM | 32.43 s | 1.11 s |
| Thunder to Sunshine | 10:25:32.7 PM | 32.66 s | 1.33 s |
| Sunshine to Thunder | 10:28:51.5 PM | 32.28 s | 0.96 s |
| Thunder to Clouds | 10:36:20.4 PM | 32.39 s | 1.06 s |

All seven weathers were the right ones, and each came late by nearly the same amount, 32.37 seconds on average. The page moves retail's weather times by 31.3 seconds for that, and nothing else; the clock, the moon and the ships matched the game without it. The changes then came 1.04 seconds after the time shown, on average. An eighth change in between, Clouds to Sunshine, has no icon, so I couldn't time it.

**What that leaves open.** It is one zone on one evening. No other zone has been timed in the game, I don't know why retail's weather runs late or whether the delay stays the same over the months, and a game update can change the schedule. The other checks are of different kinds: a second program, written separately in Python, gives the same schedule for every zone, which tests my code and not the game; and the 58 zones where retail's forecast differs from the older table were checked one by one against retail players' weather reports, most of which LandSandBoat's data was already built from.

If you see a change come at another time, please [open an issue](https://github.com/RadMageIRL/ffxi-timer/issues) with the zone, the weather and the time.

Fixed compared with the old timer:

- 38% waxing is a Waxing Crescent everywhere; the old page's moon display calls that day a First Quarter while its day calendar calls it a Waxing Crescent
- The old page rebuilds every panel's HTML 20 times a second, and lists flickering in Mozilla as a known issue; this one rewrites only the text that changed
- The Aht Urhgan ferries, the Manaclipper, the barge, the outlying guild shops, weather and the weather finder are all new

## Changes

What changed in each version is in [CHANGELOG.md](CHANGELOG.md).

## Feedback

To report a problem or suggest something, open an issue on [GitHub Issues](https://github.com/RadMageIRL/ffxi-timer/issues). If you'd like to support future projects, you can [buy me a coffee](https://buymeacoffee.com/radmageirl).

## Run it locally

Download or clone this repository and open `index.html` in a modern browser. There is no install step.

Opened straight from the file, the page works the same, except that with several tabs open their saves don't take turns, each alarm is delivered by whichever tab gets to it first, and the news bar links to the official site instead of showing headlines, since a page opened from disk can't read the file next to it. Served from any local web server, it behaves as the published site does.

It needs Chrome or Edge 86, Firefox 98 or Safari 15.4, or newer. In browsers older than Chrome 111, Firefox 113 and Safari 16.2 it still works, but some highlights and borders don't show. I tested v1.0 in Chrome, Edge, Firefox and WebKit (the engine Safari uses) on Windows; it hasn't been tried in Safari itself or on a phone.

Alarms and Discord posts only fire while the page is open. The mini clock uses Document Picture-in-Picture where the browser has it and a small popup window everywhere else.

## Shortcuts

| Key | Action |
| --- | --- |
| `S` | Switch between the simple and full view |
| `T` | Cycle the theme |
| `M` | Open the mini clock |
| `?` | About |

## Tests

```
node tests/run.mjs
node tests/smoke.mjs
node tests/app.mjs
```

No dependencies. The tests cover the clock, moon, RSE, resets, every ship schedule, shop hours, weather, retail's weather schedule, the weather finder, morning fog, trips, fishing, NM conditions, elemental magic, timers, the planner, the converter, calendar files, saved data, and the counts the About dialog states, and that the version and every file the page loads match.

`tests/retail-weather.mjs` holds the tests of retail's weather schedule, which `tests/run.mjs` runs: the seven timed changes with and without the delay, every change and every day's names in every zone against the Python program (`tests/fixtures/retail-weather-reference.json` has its checksums), the ends of days and cycles, and that HorizonXI and LSB still give the answers v1.0.3 gave.

`tests/smoke.mjs` opens the page in headless Chrome over its DevTools protocol (`CHROME=<path>` picks the browser) with empty storage, after a reload, and with saved data from v0.8. It checks that every file loads, nothing comes from another site, nothing logs an error, and the main controls work. `tests/app.mjs` covers what the page does over time and with real input: typed dates, keyboard focus, storage that fails, alarms, Discord posts, several tabs, NM windows, sleep and wake, and the calendars; `node tests/app.mjs alarms` runs one part. Both start Chrome through `tests/browser.mjs`, which holds every request the page makes, so a test can't reach Discord or any other site, and fails if the page tries. GitHub Actions runs all three on every push and pull request (`.github/workflows/test.yml`).

`tests/streamer.mjs` holds the tests of Streamer Mode, which `tests/run.mjs` runs: the address format, that no timer id is ever lost, that an overlay left running and a freshly opened one always agree, and the README's examples and settings table. `streamer-core.js`, `streamer-dialog.js` and `overlay.js` are the same in every RadMage Labs tracker, each with its own copy; `streamer-source.js` is this page's own and takes every answer from `vana.js`.

`store.js` checks saved settings and alarms before the page uses them. Anything it can't use is repaired or reset on its own, and from a list only the bad entries go. The tests run it on damaged data of many kinds and on `tests/fixtures/v0.8-storage.json`, saved data from v0.8, which has to come back unchanged.

`news.json` holds the newest headlines from the official site's Topics and Information feeds. `tools/fetch-news.mjs` writes it, and the News workflow (`.github/workflows/news.yml`) runs it several times a day (it is set to every hour, but GitHub starts it less often) and commits the file only when the headlines changed; a feed that can't be read keeps its last headlines. `news.js` reads the feeds for it and checks the file again in the page: only titles, dates and links, as plain text, and only https links to Square Enix's sites.

`weather-data.js` is generated by `tools/build-weather.mjs` from LandSandBoat's `sql/zone_weather.sql`, `data/enums/zone.yaml` and the `data/zones` folder (for which zones are cities); the script checks every zone and day against its source before it writes.

`retail-weather.js` works out retail's weather schedule, and `retail-weather-data.js` holds its odds; `tools/build-retail-weather.mjs` generates the data from LandSandBoat's `data/weather.yaml`, `data/enums/` and the `data/zones` folder, and from `tools/retail-weather-zones.json`, my list of the zones settled enough to show times for. The delay is one number, `DELAY` in `retail-weather.js`.

`fishing-data.js` is generated by `tools/build-fishing.mjs` from LandSandBoat's fishing tables in `sql/` and the zone and key item names in `data/enums/`; it keeps only fish the server can hook, and checks its output against the tables.

`nm-data.js` lists each NM's conditions and cites the LandSandBoat lines they come from. `nm-cards.js` is generated by `tools/build-nm-cards.mjs` from LandSandBoat's `mobs.yaml` files (levels, placeholders and drops, with `data/enums/drop_rate.yaml` for the rates) and two files of BG Wiki citations: `tools/nm-maps.json` (map grids, each with the page and revision I checked it against) and `tools/item-names.json` (drop names). Neither file copies those lines: each citation is a file, a line number and a fingerprint of the line at a pinned LandSandBoat commit (`tools/lsb-lines.mjs`), and `node tools/check-nms.mjs <server checkout>` checks that every cited line is still there.

The LandSandBoat files these are built from are in `third_party/landsandboat/`, and for retail's schedule in `third_party/landsandboat-weather/`, each with the commit they come from in its `COMMIT` file. The tools rebuild the shipped files from them byte for byte:

```
node tools/build-weather.mjs third_party/landsandboat/sql/zone_weather.sql third_party/landsandboat/data/enums/zone.yaml third_party/landsandboat/data/zones
node tools/build-fishing.mjs third_party/landsandboat/sql third_party/landsandboat/data/enums
node tools/build-nm-cards.mjs third_party/landsandboat
node tools/build-retail-weather.mjs third_party/landsandboat-weather
```

## Data

Ship schedules, shop hours, chest key drops, the RSE quest steps, the weather cycles, the fishing tables, and the NM conditions, levels, placeholders and drops come from [LandSandBoat](https://github.com/LandSandBoat/server)'s data and scripts, at commit `ed34371`. Retail's weather schedule, its odds and the way it is worked out come from LandSandBoat's December 2026 weather update, by sruon, at commit `7d61e2c`. The timing in Jugner Forest is my own. The NM map grids and drop names were checked on BG Wiki; only those facts and the page revisions checked are kept. The code here is my own.

The news bar's headlines come from the official FINAL FANTASY XI site (playonline.com). Only each title, date and link is kept, and every headline links to its page there.

FINAL FANTASY is a registered trademark of Square Enix. This project is not affiliated with Square Enix.

## License

My own code is under the MIT License ([`LICENSE`](LICENSE)): the page (`index.html` and `style.css`), its scripts (`app.js`, `vana.js`, `store.js` and `news.js`), the build tools and their records in `tools/`, and the tests.

Six files are derived from LandSandBoat, which is licensed under the GNU General Public License version 3, and are licensed under GPL-3.0 as well ([`COPYING`](COPYING)): `weather-data.js`, `fishing-data.js`, `nm-cards.js` and `retail-weather-data.js`, which the build tools generate, `nm-data.js`, which I wrote from LandSandBoat's scripts and data, and `retail-weather.js`, which works out the weather the way LandSandBoat's server does. Each says so at the top. `third_party/landsandboat/` and `third_party/landsandboat-weather/` hold the LandSandBoat files they are built from, under LandSandBoat's own license.

The page loads those files, so the site as a whole is offered under the terms of GPL-3.0. Each MIT file can still be used under MIT on its own.

Some tables in `vana.js` and `app.js` contain game and server data sourced from LandSandBoat, including ship and airship timings, shop hours, RSE drops and quest details, default timer waits, and fishing and weather values. These files contain original MIT-licensed application code alongside attributed upstream data. This notice does not supersede any applicable upstream licensing requirements.

`news.json` holds headlines from Square Enix's official site; they are Square Enix's, not mine, and neither license covers them.
