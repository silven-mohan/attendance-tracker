# Complete Feature Guide

This guide explains every feature in **Attendance Tracker** in plain, simple English, along with how the attendance math works behind the scenes.

---

## 1. Sign-In, Sample Demo Mode & Shared Links

![Landing and sign-in screen](screenshots/landing-desktop.png)

- **Sign in with Google or Email/Password**: Create an account or sign in using Google or your email and password. New email/password accounts automatically receive a verification link and must confirm their email before opening the workspace. If you forget your password for an email/password account, type your email and click **Forgot password?** to receive a reset link (check Spam/Junk too).
- **In-App Browser Warning**: If you open the app inside Instagram, WhatsApp, or another social app's built-in browser, the app warns you to open it in Chrome or Safari so Google sign-in popups work properly.
- **Explore Sample Workspace (Demo Mode)**: Click **Explore B.Tech CSE Sample Workspace →** on the login page (or inside **Settings**) to try out every screen with 7 realistic college subjects, labs, holidays, and attendance history—without creating an account or touching your real data. You can reset the sample data or exit Demo Mode anytime.
- **Open Shared Timetables (`/s/<shareId>`)**: Opening a classmate's share link shows their subjects, minimum targets, weekly timetable, and holidays right away. Sign in and click **Customize & import year** to copy their structure into your own account and edit anything before saving.

---

## 2. Overview Dashboard

![Overview dashboard on desktop](screenshots/overview-desktop.png)

The **Overview** tab is your daily command center:

- **Overall Attendance Ring (`LightDial`)**:
  - Shows your live overall percentage in the center, plus a quick summary line underneath (e.g., _`1 subject low`_, _`can miss 12`_, _`on target`_, or _`unreachable`_).
  - Displays a target flag (e.g., `75%`) around the dial, a green safe zone past the target, and subtle tick marks.
- **Status Badges & Attendance Streak**:
  - Shows your overall status: **On Track**, **Needs Focus**, **Target Unreachable**, or **Awaiting First Log**.
  - Shows your active **full-attendance streak** (for example, `🔥 5-day streak`) whenever you attend all scheduled classes across consecutive active school days.
- **Key Stat Tiles**:
  - **Attended**: Total class hours you attended so far (plus any mid-term opening balance).
  - **Held so far**: Total class hours that have actually happened from term start up to today.
  - **Left in term**: Scheduled class hours remaining from today through the end of the term.
  - **Term total**: Total scheduled class hours across the entire term (excluding holidays and off days).
- **Unmarked Past Days Banner**:
  - If any past scheduled day has no attendance saved, a warning banner shows how many classes are unmarked and gives you a one-click **Fill YYYY-MM-DD →** button to jump straight to that date in the **Log**.
  - Past unmarked days are **never counted as attended or missed** until you log them, so your percentage is never artificially inflated or dropped.
- **Today's Classes (One-Tap Check-In)**:
  - On days with scheduled classes, a **Today's classes** card appears on Overview so you can mark each subject **✓ Present** or **✕ Absent** in a single tap.

### How the Attendance Math Works

- **Live percentage**: `Attended ÷ Held so far × 100`
- **Minimum classes required by term end**: `ceil((Target % × (Held so far + Remaining)) ÷ 100) − Attended`
- **Safe skip buffer (`spare`)**: `Remaining − Minimum classes required`
- **Overall safe skip buffer**: Takes the **strictest** buffer across your overall target and every active subject's own minimum target, so skipping a class never accidentally pushes an individual subject below its minimum.

---

## 3. Subject Cards, Filters & Quick Simulation

- **Filter Pills**: Filter your subjects by **All**, **Below target**, **Theory**, or **Laboratory**. If no subjects are below target, **Below target** shows a friendly empty-state message.
- **At-a-Glance Card Info**:
  - Course name, optional course code (`CS401`), and type (`Theory` / `Laboratory`).
  - Live percentage (`Attended / Held · min % · Remaining left · Unmarked`).
  - **Progress Bar (`AttBar`)**: Shows filled progress up to the target flag, striped surplus above target, or hatched shortfall below target.
  - **Trend Sparkline**: Small line chart showing how your subject percentage moved over time relative to the dashed target line.
  - **Upcoming Buffer / Needed Dots (`BunkPips`)**: Labeled **Upcoming** — green dots show how many classes you can still skip; red outlined dots show how many consecutive classes you need to attend.
- **Expandable Card Drawer**: Tap any subject card to open quick actions:
  - **Recovery Estimate**: If a subject is below target and still recoverable, shows how many consecutive classes are needed and the exact calendar date you will recover.
  - **Quick Simulate (`+1 Attend` / `+1 Miss` / `Reset`)**: Test attending or missing future classes for just that subject without saving anything.
  - **Open Log →**: Jump straight to the Log tab.

---

## 4. What-If Simulator & Leave Planner

![What-if simulator and leave planner](screenshots/overview-tools-desktop.png)

- **Global What-If Simulator**: Use the **Attend** (`−` / `+`) and **Miss** (`−` / `+`) steppers in the hero card to test how future classes change your overall percentage. A striped wedge on the attendance ring shows the simulated gain or drop, and the status badge updates to **Simulated Safe**, **Simulated Needs Focus**, or **Simulated Below Target**. Click **Reset** anytime to clear the simulation.
- **Multi-Day Leave Planner**:
  1. Click **Leave planner** in the hero card.
  2. Pick one or more future dates and click **Add leave date** (holidays and off days automatically contribute `0` missed classes).
  3. Immediately see your **Projected overall %**, total scheduled classes missed, and every subject's projected percentage and remaining spare/short count.

---

## 5. Attendance Log (Calendar & Day Editor)

<p float="left">
  <img src="screenshots/log-desktop.png" width="66%" alt="Log calendar and day editor on desktop" />
  <img src="screenshots/log-mobile.png" width="30%" alt="Log day editor bottom sheet on mobile" />
</p>

- **Interactive Monthly Calendar**:
  - Color-coded cells show **Logged** (shaded by how much of the day you attended), **Needs log** (red outline for unlogged past/today class days), **Holiday / Off** (muted gray), and **Today** (underlined).
  - Colored dots under each date show which subjects are scheduled that day.
  - Use `‹` / `›` to switch months, or click **Today** to jump back to today.
- **Recent Activity List**: Shows the last 14 past/today scheduled or holiday dates in the selected month with quick status chips (`3/4 attended`, `3 unmarked`, `Marked holiday`). Click any item to load it in the editor.
- **Day Editor** _(side panel on desktop, slide-up bottom sheet on mobile)_:
  - **Day Type Toggle**: Switch between **Regular day**, **Holiday** (counts `0` classes for that date), and **Working day** (lets you log makeup classes on a weekend or holiday).
  - **Per-Subject Steppers, Quick Buttons & Class Removal**: Adjust **Held** and **Attended** hours using `−` / `+`, tap **✓ Full** (all attended) or **✕ 0** (absent), or click **Remove** on any scheduled class if the teacher was absent or a lecture was cancelled (`0` classes held). Removed classes appear as quick **↺** restore chips below the rows in case you change your mind.
  - **Add Extra Class / Hour**: Use **+ Add extra class / hour…** to log extra lectures, labs, or makeup sessions on any day.
  - **Enter % for classes (`% Classes`)**: Expand **Enter % for classes** inside Log to choose a **From** / **To** date range (with quick **Term to date**, **This month**, **Last month** presets and a **Skip days already logged** toggle), type target percentages per subject (or use **Fill all**), optionally adjust total **Classes held**, preview the exact attended/held breakdown, and click **Apply to classes** (complete with 1-click **Undo**).
  - **Save Day, All Attended & Clear**: Click **All attended** to mark every subject present with sparkle feedback, **Save day** to save (with a 1-click **Undo** toast), or **Clear** to reset the date back to unmarked.
- **Schedule Edit Snapshot Protection**: Whenever you save a day, the app snapshots that day's held class counts (`condSnapshot`). If you later change your weekly timetable in Setup, past logged days keep their real historical counts.

---

## 6. Monthly & Full-Term Reports

![Reports and recovery planner](screenshots/reports-desktop.png)

- **Class Range Selector**: View **All Term** or switch to any individual month in your academic calendar.
- **KPI Summary Chips**: Displays **Held**, **Attended**, **Rate %**, and **On target** (`compliant / active` subjects).
- **Subject Breakdown Table**:
  - Lists every subject's **Min %**, **Held**, **Attended**, **Progress** bar, **Percent**, and **Status** (`On track`, `Below X%`, `Unreachable`, or `No logs`).
  - Automatically switches from a 7-column table on desktop/tablet to stacked subject cards on mobile screens.
- **Recovery Planner (Full Term)**: Automatically appears below the table whenever any subject is below its minimum target, showing either the exact date you recover if you attend consecutive upcoming classes, or a clear notice if the target is mathematically out of reach.
- **Exports & Printing**:
  - **Download CSV**: Downloads a spreadsheet-safe `.csv` report (automatically neutralizes formula-injection characters like `=`, `+`, `-`, `@`).
  - **Print / PDF**: Clean `@media print` layout hides navigation, backgrounds, and modals so you can print or save a crisp PDF report.
  - **Preview summary alert**: Triggers a toast showing the selected class range's attendance summary.

---

## 7. 4-Step Academic Setup Wizard

![Academic Setup Wizard step 03 Schedule](screenshots/setup-wizard-desktop.png)

Click **+ New year** or **Edit year** in the top bar to open the 4-step wizard:

1. **01 Term dates**:
   - Set your term name (e.g., `2026–27, Semester 4`), default minimum attendance target (`1%–100%`, default `75%`), start date, and end date.
   - When editing an existing year, you can also **Archive / Unarchive year** or **Delete year** (with inline confirmation).
2. **02 Subjects**:
   - Add subjects with a name, optional course code (e.g., `CS401`), type (**Theory** or **Laboratory**), and optional custom minimum % (e.g., `80%` for labs).
   - **Mid-Term Opening Balance (`Prior attended / held`)**: Already partway through a semester? Enter your prior attended and held classes per subject so you don't have to back-log old weeks manually.
3. **03 Schedule**:
   - Assign subjects to weekdays (`Sun`–`Sat`) with **1 hr to 6 hr** durations (adjust anytime with `−` / `+` up to `8h`, or remove with `×`).
   - Any weekday with zero scheduled subjects is automatically treated as a **Holiday · Off** day.
4. **04 Holidays**:
   - Add individual holidays by date and name, click **Add national holidays** (`Republic Day`, `Independence Day`, `Gandhi Jayanti`, `Christmas` inside your term dates), or click **Import .ics calendar** to load events from any `.ics` institutional calendar file.

- **Sticky Summary Footer**: Always shows the live calculated total classes this year and active vs. holiday days per week, plus **Cancel**, **← Back**, **Next →**, and **Save academic year**.

---

## 8. Timetable Sharing & QR Codes

![Share academic structure modal](screenshots/share-modal.png)

- Click **Share structure** to generate a 22-character share link (`/s/<shareId>`) and a scannable **QR code**.
- **Privacy by Design**: Share links only include your year name, term dates, default target %, subject names/codes/types/colors/minimum %, weekly schedule, and holidays. Your attendance logs, opening balances, email, and preferences are **never** included.
- Copy the link, use your device's native **Share…** sheet (where supported), view/select any of your previously created share links, or delete a link anytime.
- _(Sharing is disabled in Demo Mode so temporary sample links are never published to an account.)_

---

## 9. Settings, Appearance, Backups & Account

![Settings and account modal](screenshots/settings-modal-desktop.png)

Open **⚙ Settings** from the top bar:

- **Academic Year Switcher** _(mobile)_: Switch between active or archived years on small screens (also available in the desktop header).
- **Sample Demo Workspace**: Launch or exit Demo Mode anytime.
- **Appearance & Season**:
  - **Surface theme**: Cycle between **Auto**, **Light**, and **Dark**.
  - **Season diorama**: Choose **Auto**, **Summer**, **Monsoon**, **Autumn**, or **Winter**.
  - **Visual effects**: Choose **Full**, **Lite**, or **Off** (auto-detects low-power or reduced-motion devices).
- **Notifications & Reminders**:
  - **Mute celebrations & confetti**: Turn off confetti bursts and celebratory popups while keeping warnings and logs active.
  - **Daily reminder hour**: Pick the evening hour (`17:00` to `21:00`, default `18:00`) for your daily logging check-in.
  - **Enable push alerts / Pause push alerts**: Grant permission for browser/PWA notifications and subscribe your device for daily background Web Push reminders via GitHub Actions (when `VITE_VAPID_PUBLIC_KEY` is configured), or pause push alerts on the current device anytime. If notifications were previously blocked in your browser, Settings displays **Alerts blocked in browser** with inline instructions to allow them in site settings. _(On iPhone/iPad, install the app via **Share → Add to Home Screen** first to enable iOS Web Push.)_
- **Manage Academic Years**: Archive, unarchive, or delete any saved academic year.
- **Backup & Account**:
  - **Download JSON backup**: Export all years, active selection, and preferences as a `.json` file.
  - **Restore JSON backup**: Import and validate a previously exported `.json` backup.
  - **Send password reset**: Email yourself a password-reset link (shown for email/password accounts; Google Sign-In accounts manage passwords via Google).
  - **Sign out** or **Delete account**: Account deletion requires fresh authentication (password or Google popup), deletes all your shared links, deletes your Firestore `users/{uid}` document, and deletes your Firebase Auth account.

---

## 10. Living 4-Season Diorama & Offline PWA

![Summer light daytime theme](screenshots/seasons-light-summer.png)

- **4-Season Living Sky**: Smoothly transitions between **Summer** (warm sun, dry swaying grass, dust motes), **Monsoon** (thunderclouds, rain streaks, lightning bolts, reflective puddles), **Autumn** (falling petals/leaves, warm god rays, evening diyas), and **Winter** (snowfall, frosty card edges, valley fog, Milky Way night sky).
- **Time-of-Day Adaptation**: Sky colors, sun/moon position, and frosted card readability adjust continuously across dawn, day, dusk, and night, while keeping WCAG AA (`>= 4.5:1`) text contrast across every combination.
- **Offline-Ready PWA & Multi-Device Sync**:
  - Install Attendance Tracker on phone or desktop via your browser's **Install / Add to Home Screen** menu.
  - Offline edits cache locally in IndexedDB and sync automatically when you reconnect (`✓ Saved` / `Saving…` / `Offline` / `Save failed` with **Retry**).
  - Concurrent edits across devices are reconciled using a 3-way merge (`mergeUserData`) so logs aren't overwritten.
