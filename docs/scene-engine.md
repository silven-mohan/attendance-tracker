# Living-Diorama Scene Engine

The background scene renders India's four-season calendar (`Summer`, `Monsoon`, `Autumn`, `Winter`) synchronized to real wall-clock time via continuous OKLCH color interpolation.

## Season & Time Behavior

- **Season selection**: `Auto` maps months in [`src/domain/theme.js`](../src/domain/theme.js) (`seasonFor`):
  - `summer`: Mar–May
  - `monsoon`: Jun–Sep
  - `autumn`: Oct–Nov
  - `winter`: Dec–Feb
- **Continuous sky clock**: [`src/scene/core/useSkyClock.js`](../src/scene/core/useSkyClock.js) computes `sunPos`, `moonPos`, `lightPos`, `isNight`, and `starAlpha` across 24 hours (updating every 20 seconds and on `visibilitychange`).
- **OKLCH interpolation**: [`src/scene/core/palettes.js`](../src/scene/core/palettes.js) interpolates `SEASON_KEYFRAMES` (`night`, `dawn`, `day`, `dusk`) in OKLCH space, computes `sceneLum`, and dynamically scales frosted-glass `--card` / `--card-2` opacity so text contrast stays `>= 4.5:1`.
- **900ms crossfade & festival accents**: [`src/scene/core/Season.jsx`](../src/scene/core/Season.jsx) crossfades `CloudLayer` and `Ridges` over `900ms` (disabled under `prefers-reduced-motion: reduce`), and adds subtle accents on `01-26`, `08-15`, and `12-25`.

## Module Structure

- `src/scene/core/`:
  - `Season.jsx`: Scene orchestrator and CSS custom property hydrator (`applySceneVars`).
  - `WeatherFooter.jsx`: Foreground ground-plane `<canvas>` matching `ridge3`/`ground` contours (`generateSeasonRidges`).
  - `SceneCanvas.jsx`: Single `requestAnimationFrame` canvas loop with a 220-slot particle pool, DPR capped at `2`, and pointer/scroll/gyroscope parallax (`--px`, `--py`).
  - `palettes.js`, `useSkyClock.js`, `ridges.js`, `effects.js`.
- `src/scene/components/`: `SkyGradient.jsx`, `Celestials.jsx`, `CloudLayer.jsx`, `Ridges.jsx`.
- `src/scene/seasons/`: `summer.js`, `monsoon.js`, `autumn.js`, `winter.js`.

## Interactive Controls

Scene layers keep `pointer-events: none` and `aria-hidden="true"` so UI controls remain unobstructed; viewport listeners drive interactions:

| Season      | Pointer Move / Sweep                                        | Click / Press                                              |
| :---------- | :---------------------------------------------------------- | :--------------------------------------------------------- |
| **Summer**  | Ripples foreground dry grass blades                         | Scatters dust motes/fireflies, pushes grass, nudges clouds |
| **Monsoon** | Adjusts storm wind angle across rain & palms                | Triggers a branching lightning bolt near the pointer       |
| **Autumn**  | Stirs falling petals/leaves and paddy grain                 | Scatters a burst of amaltas, gulmohar, and peepal petals   |
| **Winter**  | Locally parts valley fog, swirls snow, brushes `.card` snow | Footer press kicks up snow puffs and parts mist            |

## Performance & Accessibility

- **Effects mode (`Full` / `Lite` / `Off`)**: `resolveEffectsMode` (`effects.js`) auto-selects `lite` on constrained or coarse-pointer devices (`hardwareConcurrency <= 4`, `deviceMemory <= 4`, `prefers-reduced-motion: reduce`, or measured slow frames in `SceneCanvas`). `Off` unmounts `<Season />` and `<WeatherFooter />` while applying static scene CSS tokens.
- **Pause handling**: Tab visibility (`document.hidden`), offscreen `IntersectionObserver` (`useInViewPause`), and mobile scroll idle pause loops and CSS animations (`data-paused="true"` / `data-offscreen="true"`).
- **WCAG AA contrast audit**: [`scripts/contrast-audit.mjs`](../scripts/contrast-audit.mjs) checks all 4 seasons × 2 tones × 4 times (`06:00`, `13:00`, `18:30`, `23:00`) against both live sky midtones and worst-case `#ffffff`/`#000000` backdrops (`>= 4.5:1`).

## URL Testing Query Flags

Append these query flags in dev or preview to inspect specific states:

```text
/?t=06:00        # Dawn (06:00)
/?t=13:00        # Midday (13:00)
/?t=18:30        # Golden hour / dusk
/?t=23:00        # Midnight (Milky Way, fireflies, night lightning)
/?rainbow=1      # Monsoon sunbreak + rainbow window
/?frost=0        # Disable Winter snowfall & .card snow accumulation
```
