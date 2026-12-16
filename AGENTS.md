# Redah

Redah is a browser-only React and Vite weather PWA for hiking, camping, and fishing in Malaysia. For discovery, start with `git ls-files` or `rg <pattern> src`. Open `package-lock.json` for dependency work. Skip generated output and local tool state in broad searches.

## Start with the relevant code

| Task | Entry point |
| --- | --- |
| Dashboard, location, refresh, preferences | `src/App.tsx`, `src/hooks/useWeather.ts` |
| Weather and MET Malaysia warnings | `src/api/weatherClient.ts`, `src/data/malaysiaLocations.ts` |
| Forecast consensus and trip verdicts | `src/engine/consensus.ts`, `src/engine/windowFinder.ts` |
| Sea conditions | `src/api/marineClient.ts` |
| Radar and offline map caching | `src/components/LiveRadarMap.tsx`, `src/api/radarClient.ts`, `vite.config.ts` |

## Preserve these behaviors

- Parse offset-free forecast times as Malaysia time with `src/utils/malaysiaTime.ts`.
- Trip verdicts depend on warning overlap and data freshness. Stale or incomplete required coverage cannot produce a Go verdict.
- Preferences and radar still read legacy `cekhujan:` keys. Preserve those fallbacks when changing storage.

## Validate

- `npm ci` installs dependencies. `npm run dev` starts Vite.
- `npm test -- src/engine/__tests__/windowFinder.test.ts` shows the targeted test pattern. Tests live in `src/api/__tests__` and `src/engine/__tests__`.
- `npm test` runs the full suite. `npm run build` checks TypeScript and builds the PWA.
