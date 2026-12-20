# Events & Notifications Guide

Attendance Tracker includes a built-in **event engine** (`src/domain/events.js`) and **foreground reminder system** (`src/hooks/useNotifications.js`). Whenever you save attendance or have the app open, it checks for milestones, warnings, and helpful reminders—showing toast popups, updating your **Notification centre**, and optionally playing confetti or browser alerts.

![Notification centre showing active suggestions and recent alerts](screenshots/notifications-modal.png)

---

## How Events Work (At a Glance)

1. **Recorded Once (`shownEvents`)**: Every milestone and warning has a unique event key so you are never spammed twice for the same achievement or alert.
2. **Notification Centre**: Stores your **last 30 events** with severity styling (`good`, `warn`, `bad`, `info`), timestamps, **Mark all read**, **Clear**, and **Open** buttons that jump straight to the relevant date in **Log**.
3. **Unread Badge**: The bell icon in the header shows how many unread notifications you have (up to `9+`).
4. **Live Active Suggestions**: Inside the Notification Centre, **Active suggestions** always shows live warnings for unmarked past days and active recovery plans—even if you cleared old alert history.
5. **Mute Option**: Checking **Mute celebrations & confetti** (in **Settings** or **Notification centre**) silences celebratory popups and confetti while keeping warning alerts active.
6. **Background Web Push (GitHub Actions)**: When you click **Enable push alerts** in **Settings** (with `VITE_VAPID_PUBLIC_KEY` configured), your browser/PWA saves a push subscription in your account. A scheduled GitHub Actions workflow ([`.github/workflows/notifications.yml`](../.github/workflows/notifications.yml)) runs daily at **13:00 UTC (`18:30 IST`)** and sends real Web Push alerts to opted-in users—even when the app is closed! _(If push is not enabled or `VITE_VAPID_PUBLIC_KEY` is omitted, local reminders still run every 60 seconds while the app is open.)_

---

## Part 1: Events Triggered When You Save Attendance

Every time you save a day (from **Log** or **Today's classes** on **Overview**), `evaluateSaveEvents` compares your attendance before and after the save and can fire the following events:

### Celebrations & Milestones _(at most 1 celebration fires per save)_

| Event Type                           | Plain-English Trigger                                                                                                                                       | Key / Deduplication                                                      | Visual Effect & Message                                                                                                                  |
| :----------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------- |
| **`first_class`**                    | Fires the very first time your attended class count goes from `0` to `> 0`.                                                                                 | `first-class` _(once per academic year)_                                 | **Confetti + Good Toast**: _"First class attended! Welcome to `<Year>`. Your live percentage and missable class buffer are now active."_ |
| **`target_reached`** _(per subject)_ | A subject's percentage rises from **below** its minimum target to **at or above** its minimum target. _(Never double-fires when `first_class` fires.)_      | `target-reached-<subjectId>` _(once per subject)_                        | **Confetti + Good Toast**: _"`<Subject>` reached `<target>%`! `<Subject>` crossed its `<target>%` minimum and is now at `<pct>%`."_      |
| **`target_reached`** _(overall)_     | Your overall attendance rises from **below** your term target to **at or above** target. _(Never double-fires when `first_class` fires.)_                   | `target-reached-overall` _(once per year)_                               | **Confetti + Good Toast**: _"Overall target (`<target>%`) reached! Overall attendance is now `<pct>%`."_                                 |
| **`streak_milestone`**               | Your consecutive full-attendance active-day streak crosses **5**, **10**, **25**, or **50** days.                                                           | `streak-5`, `streak-10`, `streak-25`, `streak-50` _(once per milestone)_ | **Good Toast** (`🔥`): _"`<N>`-day streak! Full attendance for `<N>` active days in a row."_                                             |
| **`perfect_week`**                   | You attended **100%** of scheduled classes in a Monday–Sunday week (requires at least 2 logged active days and zero unlogged past/today days in that week). | `perfect-week-<mondayIso>` _(once per week)_                             | **Good Toast** (`★`): _"Perfect week! Attended all `<att>` of `<cond>` classes in the week of `<YYYY-MM-DD>`."_                          |

> **Celebration Priority Rule:** If multiple celebrations qualify on the same save (for example, completing a 5-day streak also completes a perfect week), only **one** celebration is shown in this priority order: `first_class` → `target_reached` → `streak_milestone` → `perfect_week`.

---

### Warnings & Recovery Plans _(checked per subject after each save)_

| Event Type          | Plain-English Trigger                                                                                                                                  | Key / Deduplication                                               | Visual Effect & Message                                                                                                                                                                     |
| :------------------ | :----------------------------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **`below_target`**  | A subject drops from at/above its minimum target (or unlogged) to **below** its minimum target, while still mathematically recoverable.                | `below-<subjectId>` _(once per subject)_                          | **Danger Toast (`✕`) + Screen-Reader Alert**: _"`<Subject>` dropped below `<target>%` — `<need>` consecutive classes needed."_                                                              |
| **`recovery_plan`** | Whenever a subject is below target and recoverable, computes how many consecutive upcoming classes are needed and the exact calendar date you recover. | `recovery-<subjectId>-<need>` _(updates whenever `need` changes)_ | **Info Notification (`→`)**: _"Recovery plan: `<Subject>` — Attend the next `<need>` `<Subject>` classes (expected by `<YYYY-MM-DD>`)."_                                                    |
| **`low_buffer`**    | A subject is still at or above target with remaining classes left, and its safe skip buffer drops to **`2` or fewer** classes (`0`, `1`, or `2`).      | `low-buffer-<subjectId>` _(once per subject)_                     | **Warning Toast (`!`) + Screen-Reader Alert**: _"Low buffer: `<Subject>` — `0` classes can be missed without falling below `<target>%`"_ (or _"`<spare>` or fewer classes can be missed"_). |
| **`unreachable`**   | A subject crosses into an unrecoverable state where `classes needed > remaining classes` in the term.                                                  | `unreachable-<subjectId>` _(once per subject)_                    | **Info Notification (`ℹ`)**: _"`<Subject>` target out of reach — Best possible finish is `<bestPct>%` (minimum is `<target>%`)."_                                                           |

---

### Bulk Backfill Protection

| Event Type             | Plain-English Trigger                                                                                                                                                                                     | Key / Deduplication                 | Visual Effect & Message                                                                                                           |
| :--------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------- |
| **`backfill_summary`** | Fires instead of individual celebrations/warnings when either **(a)** saving a single update adds **2 or more** newly logged days at once, or **(b)** you log **3 or more past dates within 45 seconds**. | `backfill-<todayIso>-<loggedCount>` | **Info Toast (`✓`)**: _"Backfill summary: Updated logs — overall attendance is `<pct>%` (`<att>/<cond>`)."_ _(No confetti spam.)_ |

---

## Part 2: Scheduled GitHub Actions & Foreground Events

Both the **scheduled GitHub Actions job** (`scripts/send-notifications.mjs`, running daily at `13:00 UTC` / `18:30 IST` for Web Push users) and the **60-second foreground timer** (`useNotifications`) evaluate these reminders:

| Event / Prompt                          | Plain-English Trigger                                                                                                                                                  | Key / Deduplication                                            | Behavior                                                                                                                                                       |
| :-------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **`daily_checkin` (Evening Check-In)**  | Active term includes today, today has scheduled classes (`held > 0`), and today is still unlogged. _(In foreground mode, waits until `reminderHour` `17:00`–`21:00`.)_ | `prefs.lastPrompt === today` _(once per calendar day)_         | **Push / Toast (`ℹ`)**: _"How was today? You had `<N>` classes today. Tap to log attendance or mark a holiday."_ Opens **Log** on today's date.                |
| **`tomorrow_tip`**                      | Tomorrow is inside the term (not marked a holiday) and has scheduled classes for any subject below target or with `<= 2` spare classes.                                | `tomorrow-tip-<tomorrowIso>` _(once per tomorrow date)_        | **Push / Warning Toast (`!`)**: _"Tomorrow tip: Risky to skip tomorrow: `<Subject>` (`must attend` or `<N> spare`)."_ Opens tomorrow in **Log**.               |
| **`unmarked_days`**                     | At least 1 past scheduled class day in the current term has no saved log.                                                                                              | `unmarked-<todayIso>` _(once per calendar day)_                | **Push / Warning Toast (`!`)**: _"`<N>` unmarked days — Past class days are unlogged. Start with `<YYYY-MM-DD>` to keep percentages accurate."_ Opens **Log**. |
| **`recovery_plan` & `low_buffer` Push** | In scheduled GitHub Actions runs, any subject below target (`recovery_plan`) or with `<= 2` spare classes (`low_buffer`) also sends a push once per `need` / buffer.   | `push-recovery-<id>-<need>` / `low-buffer-<id>`                | Opens **Reports** (`recovery_plan`) or **Overview** (`low_buffer`).                                                                                            |
| **`monthly_report`**                    | A new month has started and the previous month fell inside your active academic term.                                                                                  | `prefs.reported[yearId + YYYY-MM]` _(once per month per year)_ | **Push / Info Toast (`▤`)**: _"`<Month Year>` report is ready — You attended `<att>` of `<cond>` classes (`<pct>%`)."_ Opens **Reports**.                      |

> **Push Grouping & Cleanup:** If more than 3 push alerts trigger for one account in a single scheduled run, the runner sends the first 2 notifications plus 1 summary digest so your device isn't flooded, while still recording all entries in **Notification centre**. Expired push endpoints (`404`/`410`) are automatically removed.

---

## Part 3: Instant UI Action Toasts _(Not Stored in History)_

These short-lived toast notifications appear for immediate feedback and auto-dismiss after ~6.2 seconds:

- **Day Saved / Cleared (`✓ Saved YYYY-MM-DD` / `↺ Cleared YYYY-MM-DD`)**: Shown every time you save or clear a day's attendance, complete with a 1-click **Undo** button that restores the previous state of that day.
- **Preview summary alert**: Triggered manually from **Reports → Preview summary alert** to preview the selected class range's attendance summary.
- **Backup restored**: Shown in **Settings** after importing a valid `.json` backup, reporting how many academic years were loaded.

---

## Notification Delivery, GitHub Actions & Troubleshooting

- **Background Web Push**: [`public/sw.js`](../public/sw.js) handles incoming `push` events and deep-links `notificationclick` directly to `/?tab=log&date=...`, `/?tab=reports`, or `/?tab=overview`.
- **Foreground Fallback**: When the app is open, `useNotifications` prefers `ServiceWorkerRegistration.showNotification(...)` and falls back to `new Notification(...)` or the in-app toast stack.
- **Manual Test Run**: In GitHub → **Actions → Daily Attendance Push Notifications → Run workflow**, use `dry_run: true` to preview, or enable `send_test: true` (with `dry_run` unchecked and optional `target_uid`) to send an immediate test push bypassing today's schedule/already-notified checks. Check the `Notification run complete:` summary (`optedInUsers`, `noPushSubUsers`, `alreadyUpToDateUsers`, `pushesSent`, `pushFailures`) in the job log.
- **Setup**: See [Deployment](deployment.md#scheduled-push-notifications-github-actions) for generating VAPID keys and adding the GitHub Secrets (`FIREBASE_SERVICE_ACCOUNT_JSON`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`).
- **If Settings shows `Alerts blocked in browser`**:
  - **Chrome / Edge**: Click the site settings icon next to the URL bar, change **Notifications** from **Block** to **Allow**, and reload.
  - **Brave**: Turn on **Use Google services for push messaging** under `brave://settings/privacy`, then allow Notifications for the site.
  - **Firefox**: Click the lock/permissions icon next to the URL bar, clear the **Blocked** permission under _Send Notifications_, and reload.
  - **iPhone / iPad (iOS 16.4+)**: Add the site to your Home Screen (**Share → Add to Home Screen**) and tap **Enable push alerts** inside the installed Home Screen app.
  - **Incognito / Private windows**: Always block Web Push by design—use a normal browser window.
