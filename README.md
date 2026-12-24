# Arrival Clock

[Explore Canadian workplace arrivals](https://coolcode.ca/arrivalclock/) · [Halifax](https://coolcode.ca/arrivalclock/#place=205&mode=1&time=7) · [Vancouver](https://coolcode.ca/arrivalclock/#place=933&mode=1&time=8)

By Jeffrey Dyer. An independent, static explorer of the **2021 Census**. The station clock shows the beginning of each arrival window. Its amber wedge spans the window. Play advances one published interval at a time, regardless of interval length. The train and sky are illustrations.

<!-- coolcode:guide -->
Try Halifax at 7:30 am. Of 141,780 commuters with a usual workplace in the region, 22,525 arrived in that half hour. Select a tract on the map, change the travel mode or paste workplace coordinates to explore the local pattern.
<!-- /coolcode:guide -->

## Use and verify

Select a workplace region, the full area or a census tract, and a travel mode. Step through the day, compare equal half hours from 5 to 9 am, see a trip-duration breakdown and find tracts on the zoomable map. Drag to pan or use the searchable list. Paste decimal latitude and longitude in the selected region for an approximate match. The example 44.648, -63.575 falls in Halifax tract 0009.00 in these simplified shapes. Near coasts or boundaries, check the official geography. No street addresses or postcode service is used.

The [Statistics Canada table](https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=9810050401), released November 15, 2023, covers workers aged 15 and over in private households with a usual workplace, based on the 2021 Census 25% sample. The figures are published estimates for that population. The arrival time describes a usual trip during the pandemic. Workplaces determine geography. A commuting trip may have started somewhere other than the home. People who worked from home or had no fixed workplace are outside this table. Mode categories include parent totals and overlap. Small counts are affected by rounding and suppression. Independently rounded cells can differ from totals.

* **Source check.** The [official ZIP](https://www150.statcan.gc.ca/n1/tbl/csv/98100504-eng.zip) contains `98100504.csv` and its metadata. In Halifax, all modes, 7:30–7:59 am, the 22,525 estimate comes from record 357,632 (count the header as 1), DGUID 2021S0503205, coordinate 1065.7.1. Divide by 141,780 from record 357,506, coordinate 1065.1.1, for 15.9%. The source gives a mean one-way commute of 22.9 minutes for those arrivals. Durations and averages are copied from the source. The average cannot be reconstructed exactly from the time bands. The Vancouver 8:00–8:29 am example uses record 1,807,829 for 112,030.
* **Scope.** 2,115,792 records for 50 regions and 6,247 tracts, with 21 modes and 16 time selections including the published full-day total. Region totals use the region’s own record. Tracts can be suppressed. Do not sum the map to obtain a regional total. Morning peaks include tied half hours. Longer intervals later in the day cannot be compared directly with the morning half hours.
* **Geography.** [Statistics Canada 2021 Census cartographic boundaries](https://geo.statcan.gc.ca/geo_wa/rest/services/2021/Cartographic_boundary_files/MapServer/11), file `lct_000b21a_e.zip`, retrieved from the [Data for Canada mirror](https://data.source.coop/dataforcanada/d4c-datapkg-statistical/archive/statcan/boundaries/2021/lct_000b21a_e.zip). The importer verifies the exact CTUID and DGUID pairing. It simplifies each shape in the source projection with a 25 m tolerance, converts to WGS84 and rounds to five decimal places. Small gaps and overlaps are possible. The browser fits a local equirectangular view. The map indicates counts per tract, independent of land area. This view is unsuitable for precision boundaries or address verification.
* **Downloads.** The CSV for the selected area and mode includes all 15 intervals, the published total, source coordinates and CSV record numbers. Unavailable averages marked `...` in the source are not applicable, even when the source numeric cell says zero. Suppressed cells carry `x`. Zero counts remain distinct.
* **Privacy.** CoolCode serves the selected region's file, plus the standard shared site scripts. No API keys or local persistence. Latitude, longitude and typed tract filters stay local. The URL fragment and copied link include the chosen region or tract, mode member and time member. The aggregate counter does not need these inputs.

Adapted from Statistics Canada, 2021 Census of Population and 2021 Census Boundary Files under the [Statistics Canada Open Licence](https://www.statcan.gc.ca/en/reference/licence). This independent adaptation is not endorsed by Statistics Canada. [DM Sans](web/body-OFL.txt) is bundled under the SIL Open Font License.

## Expand or customize

Edit [web/presets.json](web/presets.json) to change the initial selection, quick examples and playback delay. For example, add `{"label":"Winnipeg at 8","place":"602","mode":1,"time":8}`. Use a three-digit region code, or the region plus a seven-character tract suffix such as `2050009.00`. The one-based mode and time IDs come from [the index](web/capture/index.json). Time member 1 is the automatic full-day comparison. Select an arrival window from members 2 through 16. Region and tract selectors derive from the full capture and accept selections outside the presets.

The application uses a reviewed, unscheduled historical snapshot checked December 23, 2026. The offline build needs only Python's standard library. To re-import, first inspect both downloads against [source.json](source.json). Pin any reviewed replacement by updating its hash and edition metadata after checking coverage, labels, footnotes and coordinate semantics. Keep older editions in Git. Never change the check date just for a rebuild. From the repository root, on a Python 3.12 workstation:

```sh
python3 -m venv .venv
. .venv/bin/activate
python -m pip install -r scripts/import-requirements.txt
curl --fail --location -o /tmp/arrival-table.zip https://www150.statcan.gc.ca/n1/tbl/csv/98100504-eng.zip
curl --fail --location -o /tmp/arrival-tracts.zip https://data.source.coop/dataforcanada/d4c-datapkg-statistical/archive/statcan/boundaries/2021/lct_000b21a_e.zip
python scripts/prepare.py /tmp/arrival-table.zip /tmp/arrival-tracts.zip
```

Both input archives are checked before replacing the snapshot. The importer joins records by member coordinate, checks all combinations and tracks source row exceptions for reordered data. It rejects incomplete, duplicate or unknown records. Each regional file has `areas[code] = [geography member, DGUID, label, records, record exceptions]` and `shapes[tract] = [rings]`. Records are time-major then mode-major. Each row stores the total, five duration bands and average. Compact zero represents six zeros and a not-applicable average. Compact x represents seven suppressed cells. Rings store alternating integer longitude and latitude scaled by 100,000.

## Test and publish

```sh
node --test tests/*.test.mjs
python3 -m unittest discover -s tests -v
python3 scripts/build.py
python3 -m pip install -r tests/browser-requirements.txt
python3 -m playwright install chromium
python3 tests/browser_smoke.py
python3 -m http.server 8000 --directory dist
```

Open the local preview, test a phone and desktop, then inspect the diff. Use the GitHub noreply identity for both author and committer. Verify with `git log --format='%h %ae %ce' origin/main..HEAD` before pushing to main. Pages uses GitHub Actions. The workflow also supports manual dispatch. It runs tests, builds only the public site and publishes successful main builds. Verify the live HTML, assets and examples. In the [CoolCode hub](https://github.com/jsdyer/jsdyer.github.io), follow docs/tool-lifecycle.md for registration, guide sync, repository inventory, Worker, sitemap and the reviewed unscheduled source. There is no timer, separate schedule guard or VPS job to install.
