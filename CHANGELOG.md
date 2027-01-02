# Changelog

Every version of ffxi-timer and what changed in it, newest first. Dates are the day I released each one.

## Since v1.2.1

- A link to [Streamer Tools](https://radmagelabs.com/streamer-tools/), the page with the overlays of all my trackers, in the footer. The title and description for search results are shorter. No timer changed.

## v1.2.1 (2027-01-01)

Fixed
- **Streamer Mode:** a live preview taller than its box got a scroll bar at the bottom as well as the one at the side, and could be moved about 10 pixels sideways. It now takes the room that is really left and only scrolls up and down. Going from a tall overlay to a short one shows the short one as large as it fits.
- Only the preview in the dialog changed. Overlays, their sizes and their addresses are as in v1.2.0, and so are the timers, alarms, settings and data.

## v1.2.0 (2027-01-01)

Added
- **Streamer Mode**: overlays of these timers for OBS. Its dialog opens from the top or the bottom of the page. Pick timers and a look, watch the overlay live, and copy its address for a browser source.
  - Timers: the Vana'diel clock, day and moon, JP midnight, the conquest tally, RSE now, next and for each race, every ship and airship route or the next departures of each kind, every guild and shop, and the weather of 218 zones. Retail, HorizonXI and LSB rules, and guild holidays, can be chosen for each overlay.
  - Look: three layouts, a transparent, see-through or solid background, text size, colors, a shadow or outline, and names, details, icons and a heading to turn on or off. The dialog also says what size the browser source should have.
  - Everything is in the address: no account, and nothing is saved. Each source can have its own, and the README lists every setting. Addresses of this version will keep working.
  - An overlay says how sure the weather is, as the page does: Experimental for Retail's worked-out times, Likely for a day's forecast.
  - It keeps counting when the connection drops, and picks up a new version of the page by itself.
  - A small radmagelabs.com line is on by default and can be turned off.
- Streamer Mode's files load only when you open it. The page's layout, settings, alarms and addresses are unchanged.

## v1.1.1 (2026-12-25)

Added
- **Combined** in the Calendars panel, beside Days, Moon and RSE: every Vana'diel day in one list with its moon phase, its RSE week and the conquest tally when it falls in that day, and a mark where a phase or an RSE week begins. Days is still what opens first, and every tab keeps its filters. **Add to calendar** saves everything in the list, and an event saved from another tab isn't added twice.
- With Retail picked, the page says what an alarm with a weather condition is timed to: the start of the weather, or when the other conditions are met if that is later. In zones with only a daily forecast it is timed to days that can have the weather. It says so in the planner, in the Notorious monsters panel and under the alarm in the list. The alarms themselves work as in v1.1.0.

Fixed
- An NM whose window is already open showed the time its row was drawn as the start of the window. It now shows when the window opened, or when the NM's timer ran out if that was later. The planner also gives the real start of a daily forecast that has named a weather for more than 84 days in a row.
- Alarms after the computer slept or the browser suspended the page:
  - Every alarm is set from the present at once. An alarm used to go through each event it had slept through, one at a time, and could miss the next one meanwhile.
  - An alarm whose event is still ahead goes off as soon as the page runs again. It could be lost when the page was opened or reloaded inside its warning, or before its tab was delivering alarms again, or when another tab had changed any timer or kill time.
  - A timer that got ready in the meantime is announced once, with how long ago, for up to a day. It used to be dropped.
  - When the tab that delivers alarms is suspended without notice, another open tab delivers an alarm 15 seconds after it is due.
  - A Discord post waits up to a minute for the computer to have a network, and is dropped if the event is over by then.
- After the computer's clock is set back, alarms are set again from the present. They used to stay on the event they had reached.
- An alarm made inside its own warning still skips that event, now after a reload too, and rings for it after all if you give it a shorter warning.

Maintenance
- The GitHub Actions workflows use `actions/checkout` and `actions/setup-node` v7, which run on Node 24, in place of v4 on Node 20. The tests still run on Node 22 and 24, and the workflows have the same permissions.
- The News workflow's comment says how often GitHub really starts it, about three times a day.

Tests
- `tests/app.mjs` has four new parts: `windows` (NM windows), `wake` (sleep, restarts, clock changes and suspended tabs, on all three servers), `timing` (the notes on weather alarms) and `calendars`.

## v1.1.0 (2026-12-25)

Added
- Retail weather times, experimental. With Retail picked, 149 of the 218 zones show the weather now, a countdown to the next change, and the changes after it, to the second. They are worked out in the browser from the schedule retail's weather follows, which repeats every 2,160 Vana'diel days, as LandSandBoat's December 2026 weather update describes it.
- 28 zones never change and say so. For the other 41 the odds in LandSandBoat's data aren't final, so they keep the daily forecast and show no times.
- The times are 31.3 seconds later than the schedule alone gives, because retail's weather was. I timed seven changes in a recording of the game in Jugner Forest: they came 32.37 seconds after the schedule on average, and 1.04 seconds after the times the page now shows. No other zone has been timed in the game. The README has the measurements and what they leave open. Only retail's weather uses this delay; the clock, the moon, ships and everything else are unchanged.
- The same times are used all over the page when Retail is picked: starred zones, the weather finder, the planner and its alarms, Elemental magic, Fishing, Notorious monsters, the converter, the mini clock and calendar files. An Experimental label marks them. The Simple view's table of the next eight days keeps each day's usual weather.
- Clear can be picked in the weather finder with Retail, since the schedule has it.

Changed
- With Retail picked, the daily forecast is retail's own. It differs from the table the page used before in 58 zones, most of all in places such as Mhaura, Bibiki Bay, Tavnazian Safehold and Aht Urhgan Whitegate, and Throne Room [S] now changes. I checked each of them against retail players' reports; for 11 of the zones there is only the daily forecast.
- With HorizonXI or LSB picked, the weather is exactly what it was in v1.0.3.
- With Retail picked, planner and NM alarms with a weather condition ring for the time the weather starts, in zones where it is known. They used to ring for the start of a day that names it.
- With Retail picked, an NM that needs Fog waits for retail's own fog instead of the hours from 02:00 to 07:00 that older LandSandBoat servers use.

Fixed
- A shared planner link that named no weekday or moon opened with Firesday and New Moon picked.
- After the computer's clock is set back, lists are made again for the new time.

Tests
- `tests/retail-weather.mjs` is new: the seven timed changes, every zone against a second program written in Python, the ends of days and cycles, and that HorizonXI and LSB give the answers v1.0.3 gave.
- The browser tests cover the new panels, switching servers with alarms set, and the page without the new data file.

## v1.0.3 (2026-12-24)

Fixed
- Typing a date into an NM's kill time or a timer's start saved the wrong one. The box was rebuilt after the first digits, so typing 12 for December left January saved. A date now counts when you press Enter, leave the box or close the page, whether you typed it or picked it from the calendar, and the list isn't rebuilt while you type.
- When the browser can't save, because its storage is full or blocked, alarms and other changes no longer disappear. They keep working while the tab is open, a notice says they aren't saved, the alarm list says so too, and the page tries again until a save works.
- Using a button in a list with the keyboard no longer sends you back to the top of the page. You stay on the button; when its row goes away you are on the row that takes its place, or in the panel when nothing is left.
- The planner's moon percent boxes show the number the search uses, so 250 becomes 100.

Changed
- The weather text says what the forecast is: the weathers the game's forecast NPCs name for a day. They are likely that day, not certain, and other weather can come up too. A note under the forecast says how far to trust it on Retail, HorizonXI and LSB, and the morning fog notes say which LandSandBoat servers they are about. The forecast itself is the same.
- The planner says that no day in the forecast has a combination, rather than that it never happens, when the search has a weather in it.
- The news bar, the About dialog and the README say the headlines are checked several times a day, which is how often GitHub really runs the check.
- The HorizonXI note on Dynamis adds its limit of three entries a week for an account.
- The README's License section names the LandSandBoat data in `vana.js` and `app.js`, and the v1.0 entry below has a note on the data in v0.2 to v0.8.

Tests
- The browser tests can't reach Discord or any other site. `tests/browser.mjs` starts Chrome for all of them, holds every request a page makes and refuses any that isn't for the test server, and starts Chrome so that no other site's name resolves. Before this, `tests/smoke.mjs` could post to the made-up webhook in its saved test data.
- `tests/app.mjs` is new: dates typed on the keyboard, keyboard focus, storage that fails, alarms from making one to it firing, notifications, Discord posts answered by the test, and several tabs open at once.
- The Tests workflow (`.github/workflows/test.yml`) runs `tests/app.mjs` too, and stops its browser job after 20 minutes.

## v1.0.2 (2026-10-26)

Added
- Three links at the right end of the section links under the header: share, feedback and buy me a coffee. On narrower screens they go on their own line below the section links.
- A line of links in the footer: Source on GitHub, Share, Feedback and Buy me a coffee.
- A Source and feedback section in the About dialog, and a Share button next to Close.
- Share always passes https://radmagelabs.com/ffxi/, whichever address the page was opened at. Where the device has a share sheet it opens that; otherwise, or if the sheet fails, it copies the link. Share in the About dialog also closes the dialog.
- Feedback opens the GitHub Issues page. The new links open in a new tab, so alarms keep running in this one.
- A test that the header, footer and About dialog have these links, and smoke checks that Share passes https://radmagelabs.com/ffxi/ with and without a share sheet and that the page loads nothing from another site.

Changed
- The README has a Feedback section.

## v1.0.1 (2026-10-25)

Added
- A Latest news bar at the top of the page with the newest headlines from the official FINAL FANTASY XI site: Topics (updates, events and campaigns) and Notices and maintenance, up to six from each, with its date and a link to its page there. It starts closed and loads nothing until you open it; whether it is open is remembered for that tab.
- The official site's feeds can't be read by a page on another site, so the News workflow (`.github/workflows/news.yml`) runs `tools/fetch-news.mjs` every hour and commits `news.json` next to the page when the headlines changed. A feed that can't be read keeps its last headlines.
- `news.js` reads the feeds and checks `news.json` again in the page: only titles, dates and links, as plain text, and only https links to the official site, its link shortener and the forum.
- Tests for reading the feeds, for `news.json` and for the workflow, and a smoke check that the bar starts closed, asks for nothing until it is opened, and then shows the headlines.

Changed
- The About dialog and the README say the news bar's headlines are the one thing the page fetches, from its own site and only while the bar is open.

## v1.0 (2026-10-23)

Added
- Section links under the header. Ships, trips, guilds, weather, weather finder, magic, calendars, converter, planner, fishing, NMs, timers and alarms each jump to their panel. In the Simple view, ships and guilds go to its own departures and guilds; the others open the full view first.
- Open tabs share their settings. Starred routes and zones, NM kill times, timers, saved searches, alarms, 12/24h, sound, guild holidays, the alarm warning, the walk between docks and the Discord webhook change in every open tab as soon as one changes them, without a reload. What each tab is looking at (the zone, the tab picked, the planner search being built) stays its own.
- A server pill next to Full and Simple: Retail, HorizonXI or LSB (another LandSandBoat server). It is Retail unless you pick another, it is remembered, and every open tab follows it. It changes what is confirmed to differ between them:
  - Retail has no guild holidays, so the Guild holidays switch only shows for the other two, where it stays off until you turn it on.
  - On HorizonXI the Dynamis timer waits for the conquest tally, since HorizonXI allows two entries a week, and the Fields and Grounds of Valor, Hunt Registry and ACP, AMK and ASA key timers aren't offered.
  - Hachirin-no-Obi isn't named in the Elemental magic panel on HorizonXI.
  - With Retail or HorizonXI picked, the NM and Fishing panels say their conditions, levels, drops and fishing rules are LandSandBoat's, and that the server differs.
- A card for each NM. Point at, tap or focus an NM's name to see its level, the monster it rolls off if it has one, where BG Wiki places it on the map with a link to the page version checked, what it needs, how it pops, and its drops at LandSandBoat's base rates. Grids BG Wiki hedges are left out, and a quest NM's card places the ??? that pops it.
- `nm-cards.js`, built by `tools/build-nm-cards.mjs` from LandSandBoat's mob data and the BG Wiki citations in `tools/nm-maps.json` and `tools/item-names.json`. `tools/check-nms.mjs` checks the cards' LandSandBoat lines too.
- With several tabs open, one of them delivers each alarm, so it shows, chimes, notifies and posts to Discord once. The tab you last clicked or typed in delivers them, the others say so in their alarm panel, and when that tab closes another open tab takes over.
- A browser smoke test, `tests/smoke.mjs`, and a GitHub Actions workflow that runs it and the unit tests on every push and pull request.
- `COPYING`, the GNU GPL version 3. The four data files that come from LandSandBoat (`weather-data.js`, `fishing-data.js`, `nm-cards.js` and `nm-data.js`) now say at the top that they are derived from LandSandBoat and licensed under GPL-3.0, and when I modified them.
- `third_party/landsandboat/`: the 255 LandSandBoat files the data files are built from, at commit `ed34371`, with LandSandBoat's license and a `COMMIT` file naming the commit. The build tools rebuild the shipped files from them byte for byte, and `tools/build-nm-cards.mjs` reads the commit from `COMMIT` when the folder isn't a git checkout.

Changed
- The weather forecast shows 8 days unless you pick more. It was 16.
- Guilds and shops are open every day unless **Guild holidays** is on. Retail dropped guild holidays in the June 2014 version update, and LandSandBoat servers close guilds on their holidays only when the server turns that on. With it on, each one closes all day on its holiday as before, and the Holiday column shows.
- Discord posts no longer ping anyone. An @everyone, @here, role or user mention in a timer note posts as plain text.
- A custom timer takes from 0.1 to 8,760 hours (a year).
- The weather panel says the forecast uses a 2,160-day weather table for each zone.
- The About dialog and the README say the times come from your device's clock.
- All text in the light and Vana'diel themes now has at least WCAG AA contrast (4.5:1), as the dark theme had.
  - Light theme: the element, gold, green, red, gray and accent colors are a shade darker.
  - Vana'diel theme: the gray text and the fire, water, dark and red colors are a shade lighter, and the highlight on rows that are happening now is fainter.
  - Vana'diel theme: each window's bright top band ends within 160px, so a tall panel's rows sit on the darker blue. A picked element chip sits in the same dark well as the text boxes.
- Bells, stars, weather chips, zone names, the section links, the RSE details link and a saved search's × are at least 24px tall and wide.
- On phones the toolbar fits on two rows from 375px wide (three at 320px), so the header is about 50px shorter (30px at 320px).
- The keyboard focus ring is 2px wide. In the Full and Simple pill and the server pill it is drawn inside the button, where it used to be cut off. A control focused at the edge of a table that scrolls sideways is scrolled fully into view.
- Weathers not picked in the weather finder show without their tint instead of faded, so their names stay readable.
- Tab from an NM's name with its card open goes into the card, to its BG Wiki link and weather chips. Tab past the card's last control goes on along the row, and Shift+Tab goes back to the name.
- A tab back from being frozen, from the back-forward cache or from the background reads the shared settings, alarms and theme again, so it shows other tabs' changes before anything is edited in it. It only reads, and an idle tab still reads nothing.
- The NM panel says its lottery chances, timers, levels and drop rates are LandSandBoat's. The Fishing panel says its fish, spots, bait strengths, rarity and harder zones come from LandSandBoat's fishing tables, and a bait's tooltip calls its strength LandSandBoat's.
- `nm-data.js` and `nm-cards.js` no longer quote LandSandBoat's lines. Each citation gives the file, the line and a fingerprint of the line at a pinned LandSandBoat commit, and `tools/check-nms.mjs` compares the fingerprints with a checkout (`tools/lsb-lines.mjs`).
- The fishing moon is worked out from a table of my own, with the same result for every percent and direction. `tools/build-fishing.mjs` describes the columns it reads in its own words, and builds the same `fishing-data.js`.
- Every script and the stylesheet carry the version in their address (`?v=1.0`), so after a release a browser fetches the new files instead of pairing the new page with scripts it had cached.
- The About dialog lists every Copy link, the section links, the 12 or 24 hour clock, the themes and how several tabs share alarms, and says the planner takes weather too.
- The README says which browsers the page needs and where v1.0 was tested, and which LandSandBoat commit the data comes from.
- A `.gitattributes` keeps every text file's line endings LF.
- The README's License section says which files are mine under MIT and which are derived from LandSandBoat under GPL-3.0, and that the site as a whole is offered under GPL-3.0. Each MIT file can still be used under MIT on its own.
- Versions v0.2 through v0.8 included weather, fishing and NM data derived from LandSandBoat while distributing only the MIT license text. The applicable upstream GPL-3.0 licensing requirements remain in effect. From v1.0 onward, the affected data files carry explicit GPL-3.0 licensing and attribution.
- The README screenshot shows v1.0.

Fixed
- Two open tabs no longer overwrite each other's changes. Before, a change in one tab could undo a timer or setting saved in the other.
- One alarm open in two tabs no longer fires twice, and an alarm turned off or removed in one tab no longer fires from another.
- Saved settings, timers and alarms are checked when the page loads. A damaged or unexpected value is repaired or put back to its default on its own, and a list keeps every entry it can use, so one bad timer or alarm no longer costs the rest. Before, ten kinds of damaged data left the page blank on every load. When something is repaired, a note says what, the repaired copy is saved, and the data as it was stays in the browser's storage under the same name with `_backup` after it.
- A panel that fails no longer stops the clock, the alarms or the other panels.
- A kill time or timer start outside 2000 to 2200 is marked invalid instead of saved.
- After picking a fish or a zone, clicking the box again or pressing Down showed only that name. It now empties the box and shows the whole list, as the first click does.
- A custom timer of billions of hours made the Timers and Alarms panels stop updating, even after a reload.
- The About dialog said nothing leaves the browser. It now says alarm posts go to a Discord webhook if you set one, as the README did.
- In a 320px window with a scrollbar, the page scrolled sideways by 10px.
- Escape inside an NM card closed it and opened it again at once.
- The converter's Earth date and time box showed no focus ring.
- A Vana'diel year far out of range in the converter, such as 99,999,999, made it fail every second until it was changed. Both sides of the converter now take moments from 2000 to 2200 and mark anything else invalid, as the page's other date boxes do.
- Jugner Forest [S] showed Vunkerl Inlet [S]'s weather. In retail it has the same weather as La Vaule [S], and it now shows that.

## v0.8 (2026-10-22)

Added
- Kill times for NMs. **Killed** on an NM with a timer records its time of death, and its next chance then waits for its respawn timer or lockout before its conditions count. The time can be edited, × clears it, and **Clear kill times** clears them all. NM alarms follow the timer too.
- An Elemental magic panel. Pick an element and a zone to see what the day and the weather do to that element's magic today and for the next 16 days, with each weather's effect, and when the element's day and its double weather next line up for +35%. Where that can't happen, it shows the best the zone can do and when.
- A Timers panel for lockouts, with LandSandBoat's default waits: Dynamis, ENM key items, Assault ID tags, the Hunt Registry, Fields and Grounds of Valor pages, ISNM orders, ACP, AMK and ASA keys, Garrison, the conquest EXP ring, weekly quests, and custom timers in hours. Each can have an alarm; its start time can be edited, × removes one, and **Clear all** removes them all.

## v0.7 (2026-10-22)

Added
- A Notorious monsters panel with 41 NMs that can only appear at certain hours, under a certain moon or in certain weather. Each row shows what the NM needs, how it pops (a lottery off its placeholder, a timer, a ??? or a weather change) and when its conditions next line up, soonest first. Weather conditions show how likely that weather is that day.
- A bell on each NM, which sets an alarm for when it can next appear.
- `nm-data.js`, where every NM cites the LandSandBoat lines its conditions come from, and `tools/check-nms.mjs`, which checks those lines against a LandSandBoat checkout.
- Planner searches can now use several hour spans and exact weathers, which some NMs need (Silk Caterpillar's four one-hour chances a day, King Vinegarroon's Dust Storm or Sand Storm).

## v0.6 (2026-10-22)

Added
- A Fishing panel for the 100 fish a LandSandBoat server lets you hook. Picking a fish shows its skill level, size, rarity and any key item it needs, and the baits and lures that hook it, strongest first.
- Every spot where that fish bites, soonest first, with the next time the best fishing moon (Waxing Gibbous and Full Moon) comes together with rain or a squall in that zone. Where it never rains, the row shows the best moon alone. Zones that are cities, or that LandSandBoat makes harder, say so.
- The fishing moon now, when the best moon next starts, and the next 05:00 or 17:00.
- **Plan** on each spot, which opens that search in the planner, where it can have an alarm.
- **Copy link** for a fish.
- `tools/build-fishing.mjs`, which builds `fishing-data.js` from LandSandBoat's fishing tables.

Changed
- The zone name code moved from `tools/build-weather.mjs` to `tools/zone-names.mjs`, which both build tools use. `weather-data.js` comes out the same.

## v0.5 (2026-10-22)

Added
- Trips. Pick two ports and the page lists the next five trips between them by boat and airship, changing where one lands and the next leaves. Each trip shows every leg, where to change, how long the wait is, when you land and how long it all takes. A setting covers the walk between docks (1 minute unless you change it). Walking between towns and teleports aren't counted, so To only offers ports a boat or airship can reach.
- A bell on each trip, which sets an alarm on its first leg.
- A Simple view. The **Simple** pill in the toolbar keeps the clock, moon and resets cards, and shows every departure soonest first, the 22 guilds, and the next eight days with your starred zones' usual weather. The other panels hide. `S` switches between the views, and `?simple` at the end of the address opens it directly.
- This changelog, going back to v0.1.

Changed
- Links into a panel the Simple view hides (a weather chip, a starred zone's name, RSE details, a shared link) switch back to the full view first.

## v0.4 (2026-10-22)

Added
- Starred zones. **Star zone** in the Weather panel keeps a zone's weather for today and tomorrow at the top of the page, in the converter and in the mini clock.
- A converter between Earth and Vana'diel dates and times. Changing either side updates the other, and it shows that moment's weekday, moon and starred zones' weather.
- Saved planner searches. **Save** keeps a search beside the presets, and each saved search can have its own alarm. Before this there could be only one planner alarm.
- **Add to calendar**. The planner's next eight windows, or the days, moon phases or RSE weeks a calendar tab lists, download as an .ics file for Google Calendar, Outlook or Apple Calendar, each with a reminder at the default alarm warning.
- A Discord switch on each alarm once a webhook is saved. Alarms saved before v0.4 keep posting.
- A morning fog note. Outside cities, LandSandBoat servers turn Clear, Sunshine and Clouds into Fog from 02:00 to 07:00. The forecast and the weather finder now say so for the 188 zones it applies to.

Changed
- Clicking into a zone box empties it so the whole zone list shows. Leaving without picking a zone puts the old one back.
- The mini clock shows up to four lines: starred routes first, then starred zones.
- `tools/build-weather.mjs` takes LandSandBoat's `data/zones` folder as a third argument and records which zones are cities.

Fixed
- The bells built into the page (full moon, new moon, JP midnight, conquest tally, planner) show a saved alarm as soon as the page loads. Before, they looked off until something else was clicked.
- The page no longer scrolls sideways on phones. Hidden screen-reader labels in table headers sat outside their tables and widened the page by about 55px.

## v0.3 (2026-10-21)

Added
- A weather finder. Clicking any weather on the page, or picking several, lists where and when it is most likely: soonest chances first, then the zones where it is most common across the 2,160-day cycle.
- 29 zones whose weather never changes: 14 Dynamis areas, Apollyon, Temenos, Nyzul Isle, The Ashu Talif, Hazhalm Testing Grounds, both Walk of Echoes areas, Throne Room [S], Alzadaal Undersea Ruins and the six cloisters. The forecast covers 218 zones. I left out the 82 zones fixed on Sunshine, since many of them (Abyssea, for one) look like missing data.
- Zones that always share their weather are listed together in the finder.
- **Copy link** for a weather finder search.

Changed
- The README screenshot file no longer has a version in its name.

## v0.2 (2026-10-21)

Added
- A weather forecast for 189 zones: the usual, common and rare weather for each Vana'diel day from LandSandBoat's 2,160-day weather cycle, with double weather in bold.
- Weather as a planner condition: a zone, one or more elements, double weather only, and usual weather only or any chance.
- Hours for 10 more shops: the Tenshodo in Norg, Port Bastok and Nashmau, the linkshell and chip vendors, and the ferry fishing merchants. Every shop row names its NPCs and shows the next open stretch in local time.
- **Copy link** for a planner search or a zone's forecast.
- Discord alerts. Alarms can post to a channel through a webhook.
- The site on GitHub Pages at [radmageirl.github.io/ffxi-timer](https://radmageirl.github.io/ffxi-timer/), and a screenshot in the README.

Changed
- The planner searches 15,120 Vana'diel days, the span in which weekdays, the moon and weather all repeat, so "never line up" means never.

## v0.1 (2026-10-21)

First release.
- Vana'diel time and date, the weekday's day bonus and penalty elements, day or night, and a countdown to the next day.
- The moon's percent and phase, drawn, with the next phase change and the next full and new moons.
- JP midnight, the weekly conquest tally (Monday 00:00 JST), and this week's RSE race and dungeon.
- All 8 airships (Kazham included), the Selbina, Mhaura, Aht Urhgan Whitegate and Nashmau boats, the Manaclipper and the Phanauet barge, with boarding status, departure and landing times, and departures timed to when the door shuts, from LandSandBoat's retail captures.
- 22 guild shops with hours, holidays and open, closed or holiday status.
- Day, moon and RSE calendars, and RSE details for any week: the chest key, every monster that drops it, the set pieces and the sachet NM.
- A planner for weekdays, hour ranges and moon phases or percent, with presets.
- Alarms with a toast, a chime and a browser notification, and a mini clock that stays on top of the game window in Chrome and Edge.
- System, light, dark and Vana'diel themes.
- Tests against Pyogenes' reference dates, BG Wiki's moon table and the in-game ferry timekeeper schedules.
