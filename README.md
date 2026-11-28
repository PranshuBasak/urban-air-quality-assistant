# ClearDay

ClearDay is a mobile-first, installable **Urban Air Quality Assistant** for Challenge 6. It helps households in smog-prone cities choose when to go outside, reduce indoor smoke sources, and plan trips that use fewer private-car kilometres.

**Live site** · [air.pranshubasak.site](https://air.pranshubasak.site)

## How it works

- **Air quality near you.** Choose one of five Indian cities or grant one-time location access. The browser rounds coordinates to two decimal places. The server queries WAQI for stations within 50 km, ranks them by great-circle distance, and checks up to three feeds for a reading at most three hours old. The reading is representative of that station. The response credits WAQI and the station’s data providers.
- **Forecast and fallback.** Open-Meteo/CAMS provides the 12-hour model forecast and a current estimate when a recent station reading is unavailable. WAQI particulate sub-indices and model concentrations in µg/m³ are labeled independently. The app uses the US AQI scale throughout. India’s CPCB station index uses different breakpoints.
- **Personalized routine.** Household sensitivity, school runs, exercise, commute mode, and distance influence morning, afternoon, and evening cards. The rules favor lower-exposure options during smog. Quantified examples use a 30-minute exercise session and the user’s round-trip car distance. The numbers describe time and distance, with no modeled dose, carbon savings, or guaranteed health outcome.
- **Ask ClearDay.** Suggested topics and typed questions use the planner’s built-in rules and the selected air-quality context. OpenAI Codex supported development and testing. The deployed guide runs locally in the browser and uses no runtime GenAI service. Check local guidance when deciding how to respond to a pollution event.
- **Offline.** The installed app can reopen after a successful online visit and service-worker setup. It uses a clearly labeled, fictional Delhi smog scenario while offline. Only the public shell and static assets are cached by the service worker. Live WAQI data is neither persisted nor cached. The browser stores preferences locally and uses session memory for chat.

## Run locally

Use Node.js 24 and npm. For development with live WAQI station readings, put your personal WAQI token in an untracked `.env` file. The model estimate, sample day, and planner work without a token. For Vercel, set `WAQI_TOKEN` as a server-only Production environment variable.

```sh
npm ci
npx playwright install chromium
npm run verify
```

Run `npm run dev` and open [localhost:3000](http://localhost:3000) for development. Run `npm run preview` after building to try the service worker locally. Verification runs type-aware ESLint, TypeScript, unit tests, the production build, and Playwright. Playwright starts the built server with synthetic WAQI and Open-Meteo responses, so verification requires no provider credentials.

## Implementation

TanStack Start and Redact render the UI, and Nitro packages the app for Vercel. The AQI server handles requests and timeouts. Pure provider decoders validate timestamps, readings, and source links. The routine module drives both plan cards and guide replies, while browser hooks handle location, storage, and installation. The dashboard uses native controls and a CSS gradient. [TanStack Redact integration](https://tanstack.com/redact/latest/docs/start)

The separation follows Google’s guidance on keeping business logic independent of network and browser effects. The structural refactor and accessibility fixes are separate commits for easier review. [Google Testing Blog on functional cores](https://testing.googleblog.com/2025/10/simplify-your-code-functional-core.html) · [Google Testing Blog on preparatory refactoring](https://testing.googleblog.com/2026/07/prefactoring-clear-way-for-your-new.html)

## Sources

- [World Air Quality Index Project and its data-use terms](https://aqicn.org/api/)
- [Open-Meteo/CAMS Air Quality API](https://open-meteo.com/en/docs/air-quality-api)
- [CPCB station readings](https://app.cpcbccr.com/)
- [AirNow US AQI guidance](https://www.airnow.gov/aqi/aqi-basics/)
- [EPA guide to air cleaners](https://www.epa.gov/indoor-air-quality-iaq/guide-air-cleaners-home)
