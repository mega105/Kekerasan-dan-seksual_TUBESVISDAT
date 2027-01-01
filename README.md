# UnSilenced.

Interactive data story and dashboard about reported sexual violence before age 18, based on UNICEF Child Protection (SDMX) survey data. A group project for CAK4XBB3 — Visualisasi Data, Telkom University.

**Live demo:** Add the group's Vercel deployment URL after deployment.  
**Repository:** https://github.com/mega105/Kekerasan-dan-seksual_TUBESVISDAT

## Run locally

1. Keep the folder structure intact.
2. Open the folder in VS Code.
3. Open `index.html` with Live Server, or run `python3 -m http.server 5500` from the project folder and visit http://localhost:5500.
4. Node.js, npm and a framework are not required.

Do not open the HTML as a `file://` URL: the local JSON and GeoJSON are fetched via HTTP. The included Chart.js, Leaflet, real data snapshot and map boundaries allow the explorer to work even if CDN/API access is unavailable. Google Fonts may fall back to system fonts if the network is unavailable. Refresh Data tries UNICEF's live API; a clearly labelled saved snapshot remains available if it fails.

## Dashboard and interactions

- Blue-and-white editorial landing page with keyboard/touch-operated educational carousel; topic cards open related external reporting, and original fictional child illustrations.
- Scroll-driven story with proportional human pictograms and manual step controls.
- Choropleth world map, country selector / inspector, source and survey notes.
- Chart 1: horizontal bars for up to ten observed country/area prevalence values (current indicator and survey-year filter).
- Chart 2: paired horizontal bars for female and male indicators where both have observations from the same area and year.
- Chart 3: line chart of available country/area observations by survey year, **not a trend in prevalence**.
- Filters, tooltips, legend toggle on grouped/line charts, timeline playback, CSV export and an underlying data table.
- Responsive layout and reduced-motion support.

## Data and processing

Primary source: [UNICEF SDMX Child Protection dataflow](https://sdmx.data.unicef.org/ws/public/sdmxapi/rest/data/UNICEF,PT,1.0/all?format=sdmx-json).  
Indicator metadata: [SDG 16.2.3](https://data.unicef.org/sdgs/goal-16-peace-justice-strong-institutions/) and [female indicator profile](https://data.unicef.org/indicator-profiles/PT_F_18-29_SX-V_AGE-18/).  
Methodology: [When Numbers Demand Action (UNICEF)](https://data.unicef.org/resources/when-numbers-demand-action/).  
Map boundary data: [Natural Earth, 1:110m admin-0 countries](https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_110m_admin_0_countries.geojson) (public domain).

- The explorer uses an integrated local dataset from UNICEF, HBSC, UNODC, WHO GSHS and Indonesia's Kemen PPPA. It contains 7,790 records across 27 indicator codes. The files in `data/data-baru/` were merged into the root dataset: new rows replace matching observations, while 128 observations found only in the previous dataset are retained (including the female/male retrospective sexual-violence series). Three legacy fractional homicide counts were excluded, as directed by the new dataset's interpretation notes. The CSV and JSON contain the same rows; the dashboard reads the JSON.
- The supplied UNICEF snapshot was retrieved on 30 December 2026 (Asia/Jakarta). It is an unmodified response from the public API, not dummy data. Live data may differ as UNICEF updates its database.
- `data/cakupan.csv` summarizes the available indicator, age, unit and year ranges; `data/data_dictionary.csv` describes the integrated fields. Filters are populated from available observations, and newly added indicator codes are read from the dataset metadata.
- The two target indicators are `PT_F_18-29_SX-V_AGE-18` and `PT_M_18-29_SX-V_AGE-18`. Sex is encoded by the indicator codes; the relevant SEX dimension is `_T`. The main explorer uses `AGE=Y18T29` and total breakdowns of education, wealth, residence and living children.
- Country/area explorer excludes regional and global aggregate codes; the global story uses the explicitly designated `UNSDG_REGION_GLOBAL` record instead. The snapshot contains 89 national/territorial observations (74 female and 15 male); latest-matched pairs are 14. The official global estimate in that snapshot is 13.658% for the female indicator, reference year 2022.
- Missing observations are excluded rather than converted to zero. A real numeric zero remains valid.
- Indicators measure retrospective reports from people aged 18–29 about experiences before age 18, not current child prevalence, incident counts, or respondents' exact ages at occurrence.
- Latest mode can combine different survey years. Survey definitions and coverage differ. The unweighted country/area average is not a global estimate. Source/footnote fields are exposed in the inspector and data table.
- The pictograms represent percentage points, not individual children or sample counts.
- The coverage chart counts available areas, not people. Zero coverage means no observations in that year.

## Project structure

```
index.html                    Page and section layout
style.css                     Blue-white design system and responsiveness
app.js                        SDMX parser, storytelling, filters, charts and map
assets/                       Original editorial illustration and cloud assets
data/unicef-pt-snapshot.json    Real UNICEF fallback data
data/global_child_violence.json Integrated dashboard data
data/global_child_violence.csv  CSV copy of the integrated dashboard data
data/cakupan.csv                Indicator coverage summary
data/data_dictionary.csv        Integrated data dictionary
data/BACA_DULU.txt              Notes and interpretation guidance
data/world-countries.geojson    Natural Earth boundaries
vendor/                       Chart.js 4.4.7 and Leaflet 1.9.4 (pinned local copies)
README.md                     Project information
```

## Technologies

- HTML5, CSS3, vanilla JavaScript
- Chart.js 4.4.7, MIT licensed (local distribution sourced from jsDelivr)
- Leaflet 1.9.4, BSD-2-Clause licensed (local distribution sourced from unpkg)
- Vercel static hosting

## Deployment

Import the group GitHub repository into Vercel, choose **Other** as the framework preset, leave build command empty and use the project root as the static output. Deploy a preview from the feature branch if possible; merge the pull request only after team review. Verify the final public URL on desktop and mobile before presentation. Fill in the live demo URL above.

## Team

- M. Faishal Rafid (103012580034) — data collection and cleaning
- Adrian Maulana (103012580060) — original repository, data/map/chart implementation and deployment
- Krisnia Syahwadani (103012580012) — frontend redesign, UI/UX and testing
- Muhammad Bintang Rayhan Fahrezy (103012580052) — documentation and presentation

Add all members' NIMs and full official names before submission.

## AI declaration

AI-assisted frontend redesign, editorial illustrations, code review and debugging. The illustrations are fictional and do not depict identifiable survivors. Complete the course-required individual AI declaration, dependency level and screenshots of prompts/responses separately. All group members should validate and understand the code and interpretations.
