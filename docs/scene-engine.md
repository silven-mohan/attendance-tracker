# Living-Diorama Scene Engine

Attendance Tracker's background renders India's four-season calendar (**Summer**, **Monsoon**, **Autumn**, **Winter**) synced to your local wall-clock time with smooth **OKLCH** color transitions.

![Summer daytime light theme](screenshots/seasons-light-summer.png)

---

## Season & Time-of-Day Behavior

- **Automatic Season Mapping** (`seasonFor` in [`src/domain/theme.js`](../src/domain/theme.js)):
  - **Summer**: March – May
  - **Monsoon**: June – September
  - **Autumn**: October – November
  - **Winter**: December – February
  - You can also override the season anytime in **Settings → Appearance & Season**.
- **24-Hour Sky Clock** ([`src/scene/core/useSkyClock.js`](../src/scene/core/useSkyClock.js)): Calculates `sunPos`, `moonPos`, `lightPos`, `isNight`, and `starAlpha` continuously (refreshing every 20 seconds and when returning to the tab).
- **Readable Glass Surfaces** ([`src/scene/core/palettes.js`](../src/scene/core/palettes.js)): Blends `SEASON_KEYFRAMES` (`night`, `dawn`, `day`, `dusk`) in OKLCH color space and scales card opacity dynamically so text contrast stays `>= 4.5:1` (WCAG AA) at every hour.
- **900ms Crossfade & Festival Accents** ([`src/scene/core/Season.jsx`](../src/scene/core/Season.jsx)): Switching seasons crossfades clouds and mountain ridges over `900ms` (instant under `prefers-reduced-motion: reduce`), with subtle seasonal accents on Jan 26 (`01-26`), Aug 15 (`08-15`), and Dec 25 (`12-25`).

---

## Module Structure

- `src/scene/core/`:
  - `Season.jsx`: Scene orchestrator and CSS custom property hydrator (`applySceneVars`).
  - `WeatherFooter.jsx`: Foreground ground `<canvas>` synced to the nearest ridge contour (`generateSeasonRidges`) with `pointer-events: none` on the canvas so mobile bottom navigation taps are never blocked.
  - `SceneCanvas.jsx`: Single `requestAnimationFrame` canvas loop with a 220-slot particle pool, DPR capped at `2`, and pointer/scroll/gyroscope parallax (`--px`, `--py`).
  - `palettes.js`, `useSkyClock.js`, `ridges.js`, `effects.js`.
- `src/scene/components/`: `SkyGradient.jsx`, `Celestials.jsx`, `CloudLayer.jsx`, `Ridges.jsx`.
- `src/scene/seasons/`: `summer.js`, `monsoon.js`, `autumn.js`, `winter.js`.

---

## Interactive Pointer & Tap Effects

| Season      | Moving Pointer Across Screen                                 | Clicking / Tapping Background or Footer                    |
| :---------- | :----------------------------------------------------------- | :--------------------------------------------------------- |
| **Summer**  | Ripples foreground dry grass blades                          | Scatters dust motes/fireflies, pushes grass, nudges clouds |
| **Monsoon** | Tilts rain wind angle across droplets & palms                | Triggers a branching lightning bolt near the pointer       |
| **Autumn**  | Stirs falling petals, peepal leaves, and paddy field         | Scatters a burst of amaltas, gulmohar, and peepal petals   |
| **Winter**  | Parts valley fog, swirls snow, brushes frost off `.card` top | Footer tap kicks up snow puffs and parts mist              |

---

## Performance, Lazy Mounting & Contrast Safety

- **Non-Blocking Frame 1 Paint**: On initial load, CSS sky gradients render on frame 1 immediately while `<Season />` and `<WeatherFooter />` mount lazily after idle (`requestIdleCallback` with a `200ms` fallback).
- **Effects Mode (`Full` / `Lite` / `Off`)**: `resolveEffectsMode` (`effects.js`) automatically picks `lite` on constrained or touch devices (`hardwareConcurrency <= 4`, `deviceMemory <= 4`, `prefers-reduced-motion: reduce`, or slow frame rates). Choosing `Off` in **Settings** unmounts `<Season />` and `<WeatherFooter />` completely while preserving clean static theme colors.
- **Offscreen & Hidden-Tab Pausing**: Background loops pause automatically when switching browser tabs (`document.hidden`) and obey `@media (prefers-reduced-motion: reduce)`.
- **Automated WCAG AA Audit**: [`scripts/contrast-audit.mjs`](../scripts/contrast-audit.mjs) verifies all 4 seasons × 2 surface tones × 4 times of day (`06:00`, `13:00`, `18:30`, `23:00`) against both live sky midtones and worst-case `#ffffff`/`#000000` backdrops (`>= 4.5:1`).

---

## Query Flags for Testing Visual States

Append these query parameters in dev or preview to preview any season, tone, or time of day:

```text
/?season=summer&tone=light&t=13:00   # Summer midday light theme
/?t=06:00                             # Dawn (06:00)
/?t=18:30                             # Golden hour / dusk
/?t=23:00                             # Midnight (Milky Way, fireflies, night lightning)
/?rainbow=1                           # Monsoon sunbreak + rainbow window
/?frost=0                             # Disable Winter snowfall & .card frost accumulation
```
