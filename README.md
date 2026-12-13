<div align="center">

# Attendance Tracker

**Academic class schedule, target buffer planner, and living-diorama weather UI built with React 18, Vite, and Firebase.**

[![CI — Build, Contrast & SSR Check](https://img.shields.io/badge/CI-Vite%20Build%20%2B%20WCAG%20AA%20%2B%20SSR-0f766e?style=flat-square)](#cicd-pipelines)
[![React 18](https://img.shields.io/badge/React-18.3-149eca?style=flat-square&logo=react&logoColor=white)](https://react.dev/)
[![Vite 5](https://img.shields.io/badge/Vite-5.4-646cff?style=flat-square&logo=vite&logoColor=white)](https://vitejs.dev/)
[![Firebase 11](https://img.shields.io/badge/Firebase-Auth%20%2B%20Firestore-dd2c00?style=flat-square&logo=firebase&logoColor=white)](https://firebase.google.com/)
[![WCAG AA](https://img.shields.io/badge/Contrast-WCAG%20AA%20%E2%89%A5%204.5%3A1-15803d?style=flat-square)](#performance--accessibility)

</div>

---

Students log daily classes, configure multi-hour weekly timetables and custom per-subject minimum targets, and see at a glance **how many classes they can miss** or **must attend** to stay safe.

Wrapped around the planner is a **single-canvas, real-time living-diorama scene engine** tuned to India's four-season calendar (`Summer`, `Monsoon`, `Autumn`, `Winter`) with continuous OKLCH sky interpolation, procedural terrain, frosted-glass surfaces lit by the active sun or moon, and an interactive ground-plane footer.

---

## Table of Contents

- [Core Academic Features](#core-academic-features)
- [Living Diorama Scene Engine](#living-diorama-scene-engine)
- [Interactive Controls & URL Test Hooks](#interactive-controls--url-test-hooks)
- [Architecture](#architecture)
- [Performance & Accessibility](#performance--accessibility)
- [Getting Started](#getting-started)
- [Firebase Setup & Security Rules](#firebase-setup--security-rules)
- [CI/CD Pipelines](#cicd-pipelines)

---

## Core Academic Features

| Screen                      | What It Does                          | Key Highlights                                                                                                                                                                                                                                                                   |
| :-------------------------- | :------------------------------------ | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Login & Live Preview**    | Email/password & Google OAuth sign-in | Full-bleed live scene, frosted glass auth card, 3D parallax preview card (collapsible on mobile `<= 900px`)                                                                                                                                                                      |
| **Overview (12-Col Bento)** | Live target status & what-if planning | **LightDial** sun-dial ring (`240px` desktop / `180px` mobile) with 60-tick bezel, target flag + ripple, what-if delta wedge (`+` green / `-` red), global & per-subject what-if simulators, streak pill, `AttBar` vials, `Sparkline` area trends, and bunk pips                 |
| **Log & Calendar**          | Daily attendance & holiday marking    | Month heatmap tinted by season accent `--acc`, subject indicator dots, `Regular day` / `Holiday` / `Working day` toggle, held/attended steppers, extra-hour injection, and **mobile bottom sheet** (`<= 820px`)                                                                  |
| **Reports**                 | Monthly subject-wise breakdown        | Monthly KPI chips, `AttBar` visual breakdown, full summary table, one-click **CSV export**, and **print-safe** `@media print` stylesheet (solid `#ffffff` paper layout, scene hidden)                                                                                            |
| **Setup (4-Step Wizard)**   | Academic year configuration           | Stepped wizard (`01 Term dates`, `02 Subjects`, `03 Schedule`, `04 Holidays`) with progress bar, custom per-subject min %, `1h–6h` class durations, automatic unscheduled weekday holiday detection, and one-click Indian national holidays (`01-26`, `08-15`, `10-02`, `12-25`) |
| **Reminders**               | Daily & monthly nudges                | In-app toasts & Web Notifications at 6:00 PM when scheduled classes are unlogged, plus automatic previous-month summaries while the app is open                                                                                                                                  |

<details>
<summary><strong>How the LightDial Ring &amp; AttBar Gauge Vials Work</strong></summary>

1. **LightDial (`Overview`)**:
   - **60-tick bezel**: Every 5th tick is elongated; ticks inside the safe zone (`target%` to `100%`) glow in `--good`.
   - **True angular gradient**: Uses CSS `@property --p` + `conic-gradient` + `closest-side` radial masking (with an SVG `<circle>` fallback) and a glowing comet head bead.
   - **Semantic states**: Warm `--light-color` at/above target, cooling toward `--bad` with a pulsing head below target, and dashed + desaturated when the target is mathematically unreachable.
   - **Target ripple**: Passing the target threshold triggers a one-shot expanding ripple from the bezel flag.
2. **AttBar (`Login`, `Overview`, `Reports`)**:
   - **Glass vial**: `14px` (`md`) / `10px` (`sm`) recessed tube with `10%` graduation marks, GPU-composited `scaleX` spring entrance (`--ease-spring`), and staggered shimmer sweeps.
   - **Split target semantics**: Solid subject fill up to `target%`, bright diagonal-striped surplus buffer above `target%`, and red-hatched shortfall zone between `pct%` and `target%` when behind.

</details>

---

## Living Diorama Scene Engine

India's seasonal calendar drives themes automatically (`Auto`) or via manual override in the header, while **time of day always tracks the real clock** continuously in OKLCH (`dawn`, `day`, `dusk`, `night`) without hard snaps at `5/8/17/20h`.

| Season      | Indian Months | Sky & Light Highlights                                                                                                                                                                                       | Canvas Particles & Phenomena                                                                                                                                                                                                  | Seamless `WeatherFooter` Ground                                                                      |
| :---------- | :------------ | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------- |
| **Summer**  | Mar – May     | Bleached pale-blue-to-cream day; hero **marigold → rose → violet** dusk; gentle daytime horizon heat-shimmer (`feTurbulence`, disabled on low-power); hazy hills + neem/mango orchard with long dusk shadows | White-hot additive-bloom sun, rising sunbeam dust motes, ~90s dusk bird flock, and **46** low-drifting night fireflies + interactive dry grass                                                                                | Wind-synced swaying dry grass responding to pointer sweeps & presses                                 |
| **Monsoon** | Jun – Sep     | 3 pre-rendered offscreen FBM thunderhead layers (slate-blue, bruised-violet underbelly, silver rim); steel-grey day & near-black night                                                                       | 3-depth-plane rain streaks, automatic branching lightning (`10–25s`) illuminating clouds internally (`~600ms`), `~3 min` rain cycle (`~20s` sunbreak + rainbow), coconut/banana palms, and **8** viewport glass lens droplets | Real glossy puddle mirroring flipped `ridge3` silhouette with sine ripple distortion + rain splashes |
| **Autumn**  | Oct – Nov     | Saffron, amber, terracotta & deep teal shadows (warm cream sky in `light` tone); procedural banyan (aerial prop roots) & peepal silhouettes                                                                  | Low golden sun + 6 additive drifting god-rays, mid-ground golden paddy wind waves, **44** fluttering amaltas/gulmohar petals & peepal leaves (`scaleX` 3D flip), roosting dusk birds, and Diwali diya rows                    | Bed of amaltas/gulmohar petals & peepal leaves with flickering dusk/night diya glow pools            |
| **Winter**  | Dec – Feb     | Cold lavender-blue valley by day, deep indigo sky at night; crescent moon, 144 dense stars, and warm flickering distant house windows                                                                        | Pre-rendered **Milky Way** band + rare shooting star (`18–36s`), 3 pre-rendered scrolling valley noise fog layers, low pale-gold sun, dew-sparkle grass, and **118** snowflakes with `.card` top snow accumulation            | Valley mist pool + frosted grass blades + snow drift accumulation (with puff bursts on interaction)  |

> **900ms Crossfade & Festival Accents**: Switching seasons crossfades ridge/cloud silhouettes, particle pools, and OKLCH palette CSS variables (`@property --sky-top`..`--ground`) over `900ms` without unmounting `<Season />`. Republic Day (`01-26`), Independence Day (`08-15`), and Christmas (`12-25`) add subtle seasonal accents.

---

## Interactive Controls & URL Test Hooks

### Pointer, Click & Touch Interactions

Background scene layers keep `pointer-events: none` and `aria-hidden="true"` so UI controls are never blocked; viewport-level listeners drive interactions cleanly:

| Season      | Pointer Move / Sweep                                                           | Click / Press                                                                        |
| :---------- | :----------------------------------------------------------------------------- | :----------------------------------------------------------------------------------- |
| **Summer**  | Ripples foreground tall dry grass blades                                       | Releases wind gust scattering dust motes/fireflies, waving grass, and nudging clouds |
| **Monsoon** | Drags storm wind angle (tilting rain planes & palms together)                  | Triggers an immediate branching lightning bolt near the pointer                      |
| **Autumn**  | Stirs falling petals/leaves and ripples golden paddy grain                     | Scatters a burst of amaltas, gulmohar, and peepal petals                             |
| **Winter**  | Locally parts valley fog, swirls snowflakes, and brushes snow off `.card` tops | Footer press kicks up snow puffs and parts mist                                      |

### URL Testing Query Flags

Append any query parameter in dev or preview to inspect specific times and phenomena immediately:

```text
http://localhost:5173/?t=06:00        # Test dawn (6:00 AM)
http://localhost:5173/?t=13:00        # Test midday (1:00 PM)
http://localhost:5173/?t=18:30        # Test golden hour / dusk (sunset & Diwali diyas)
http://localhost:5173/?t=23:00        # Test midnight (Milky Way, fireflies, night lightning)
http://localhost:5173/?rainbow=1      # Jump straight into Monsoon's 20s sunbreak + rainbow
http://localhost:5173/?frost=0        # Disable Winter snowfall & .card snow accumulation
```

---

## Architecture

```mermaid
flowchart LR
  Main["src/main.jsx"] --> App["src/App.jsx"]
  App --> Calc["src/calc.js<br/>(stats, sparklines, schedules)"]
  App --> FB["src/firebase.js<br/>(Auth + Firestore)"]
  App --> Season["src/Season.jsx<br/>(OKLCH CSS vars + 900ms crossfade)"]
  App --> Footer["src/WeatherFooter.jsx<br/>(Seamless ground contour canvas)"]

  subgraph Engine["src/scene/"]
    Pal["palettes.js<br/>(OKLCH keyframe interpolation)"]
    Clk["useSkyClock.js<br/>(Real-time arcs + ?t= override)"]
    Rdg["ridges.js<br/>(Seeded FBM / ridged noise)"]
    Sky["SkyGradient.jsx"]
    Cel["Celestials.jsx"]
    Cld["CloudLayer.jsx"]
    RdgC["Ridges.jsx"]
    Can["SceneCanvas.jsx<br/>(Single rAF + 220-slot pool)"]
    Mod["summer / monsoon.js / autumn.js / winter.js"]
  end

  Season --> Pal & Clk & Sky & Cel & Cld & RdgC & Can
  RdgC & Footer --> Rdg
  Can --> Mod
```

<details>
<summary><strong>Directory Layout</strong></summary>

```text
attendance-tracker/
├── .github/workflows/
│   ├── ci.yml                # Build, 32-matrix WCAG AA audit, & SSR smoke check
│   └── deploy.yml            # Manual workflow_dispatch fallback deploy to Vercel
├── public/
│   ├── favicon.svg
│   ├── manifest.webmanifest
│   ├── robots.txt
│   └── sitemap.xml
├── src/
│   ├── scene/
│   │   ├── autumn.js         # Volumetric god-rays, paddy waves, botanical petals, diyas
│   │   ├── Celestials.jsx    # Seeded starfield & crescent/warm moon
│   │   ├── CloudLayer.jsx    # Directional-lit SVG clouds & horizon mist
│   │   ├── monsoon.js        # Offscreen thunderheads, lightning, rainbow, palms, droplets
│   │   ├── palettes.js       # OKLCH color math, continuous minute stops, UI tokens
│   │   ├── ridges.js         # Seeded procedural SVG terrain & tree generators
│   │   ├── Ridges.jsx        # 3 atmospheric ridges + ground + dusk shadows
│   │   ├── SceneCanvas.jsx   # Single <canvas> + rAF loop + parallax (--px/--py)
│   │   ├── SkyGradient.jsx   # Sky gradient, scatter, summer heat-shimmer, film grain
│   │   ├── useSkyClock.js    # Real-time sun/moon arcs + ?t=HH:MM test override
│   │   └── winter.js         # Offscreen fog, Milky Way, dew sparkles, card snow/brush
│   ├── App.jsx               # Auth, state sync, LightDial, AttBar, & 5 screens
│   ├── calc.js               # Pure attendance math, streaks, & holiday rules
│   ├── firebase.js           # Firebase Auth & Firestore persistence
│   ├── main.jsx              # React 18 root mount
│   ├── Season.jsx            # Scene composer & CSS custom property hydration
│   ├── styles.css            # Adaptive frosted glass, bento, bottom sheet, print, mobile
│   └── WeatherFooter.jsx     # Seamless foreground ground plane synced to scene CSS vars
├── .env.example
├── .gitignore
├── index.html
├── package.json
├── vercel.json
└── vite.config.js
```

</details>

---

## Performance & Accessibility

- **Single `requestAnimationFrame` & Pooled Particles**: `SceneCanvas` runs one RAF loop with a pre-allocated 220-slot particle pool, DPR capped at `2`, and zero per-frame noise regeneration (thunderheads, valley fog, and Milky Way are pre-rendered once to offscreen canvases).
- **Automatic Throttling & Pauses**:
  - `navigator.hardwareConcurrency <= 4` halves particle counts and disables horizon heat-shimmer, dial 3D tilt, and shimmer sweeps (`data-low-power="true"`).
  - Both `visibilitychange` (`document.hidden`) and `IntersectionObserver` pause canvas loops and CSS animations (`animation-play-state: paused`).
  - `prefers-reduced-motion: reduce` renders one static frame and disables transitions, shimmers, and parallax tilt.
- **WCAG AA Contrast (`>= 4.5:1`)**: Frosted-glass `--card` / `--card-2` opacity scales dynamically with `--scene-lum`, verified in CI across all 4 seasons × `light`/`dark` tones × `06:00`, `13:00`, `18:30`, and `23:00` against both live sky midtones and worst-case `#ffffff`/`#000000` backdrops.
- **Mobile & Print Ready**: Bottom tab bar at `<= 640px`, `44px` minimum touch targets, mobile bottom-sheet `DayEditor`, `360px` zero-overflow layout with `env(safe-area-inset-bottom)`, and print-safe `@media print` reports.

---

## Getting Started

### Prerequisites

- Node.js `>= 20` and `npm`
- A Firebase project with **Authentication** and **Cloud Firestore** enabled

### Local Development

```bash
# 1. Install dependencies
npm install

# 2. Copy the environment template and add your Firebase Web App keys
cp .env.example .env

# 3. Start the Vite dev server
npm run dev
```

### Available Scripts

| Command           | Description                                   |
| :---------------- | :-------------------------------------------- |
| `npm run dev`     | Start Vite development server with HMR        |
| `npm run build`   | Bundle production assets into `dist/`         |
| `npm run preview` | Preview the production `dist/` bundle locally |

---

## Firebase Setup & Security Rules

1. In the [Firebase Console](https://console.firebase.google.com/), create a project and register a **Web App**.
2. Enable **Authentication** sign-in providers: **Google** and **Email/Password**.
3. Create a **Cloud Firestore** database and apply per-user isolation rules:

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{uid} {
      allow read, write: if request.auth != null && request.auth.uid == uid;
    }
  }
}
```

4. Populate `.env` (never commit `.env` — `.gitignore` excludes it automatically):

```env
VITE_FIREBASE_API_KEY=your_api_key
VITE_FIREBASE_AUTH_DOMAIN=your-project.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=your-project-id
VITE_FIREBASE_STORAGE_BUCKET=your-project.firebasestorage.app
VITE_FIREBASE_MESSAGING_SENDER_ID=1234567890
VITE_FIREBASE_APP_ID=1:1234567890:web:abcdef
```

> **Note on Notifications**: Daily 6:00 PM class prompts and monthly report notifications run while the app is open or reopened. Background push notifications while all tabs are closed require adding Firebase Cloud Messaging (FCM) and a scheduled Cloud Function.

---

## CI/CD Pipelines

Two GitHub Actions workflows are included under [`.github/workflows/`](.github/workflows):

1. **[`ci.yml`](.github/workflows/ci.yml)** _(runs on every push & PR to `main`/`master`)_:
   - Installs dependencies with `npm ci` and runs `npm run build`.
   - Executes the **32-matrix WCAG AA (`>= 4.5:1`) contrast audit** across all seasons, tones, and key hours (`06:00`, `13:00`, `18:30`, `23:00`).
   - Runs a **Vite SSR smoke test** rendering `App`, `Season`, and `WeatherFooter` across all four seasons.
   - Uploads `dist/` as a workflow artifact.
2. **[`deploy.yml`](.github/workflows/deploy.yml)** _(manual `workflow_dispatch` trigger)_:
   - Automatic preview and production deployments are handled natively by Vercel's GitHub integration so pushes and PRs never double-deploy.
   - Run **Actions → Manual Deploy to Vercel → Run workflow** whenever you want to deploy `production` or `preview` on demand via the Vercel CLI.
   - If you trigger this manual workflow, configure `VERCEL_TOKEN`, `VERCEL_ORG_ID`, and `VERCEL_PROJECT_ID` in **GitHub Repository Secrets** (and keep all six `VITE_FIREBASE_*` variables in **Vercel Project Settings → Environment Variables**, plus your Vercel domain under **Firebase Console → Authentication → Settings → Authorized domains**).
