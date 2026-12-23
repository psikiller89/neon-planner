# Neon Planner

A daily planner and reminder app for Linux in the Neon Odyssey style.

- **Today:** tasks with time, priority, category, notes; quick add; progress bar; notes for the day.
- **Reminders:** desktop notifications at the time or 5 min to 1 day before; repeat once, daily, weekdays, weekly or monthly. The app keeps running in the system tray when you close the window so reminders still fire.
- **Meals:** weekly meal plan (breakfast, lunch, dinner, snack), a recipe library with ingredients, and an automatic shopping list for the week. Today shows the day's meals.
- **Next 7 Days** and a **month calendar**.
- Optional start at login, export/import. Data is saved in `~/.config/Neon Planner/planner.json`.

## Install (Nobara / Fedora / any Linux)

1. Download `Neon-Planner-<version>.AppImage` from the [latest release](https://github.com/psikiller89/neon-planner/releases/latest).
2. `chmod +x Neon-Planner-*.AppImage` (or right-click → Properties → allow executing).
3. Double-click it. If it doesn't start: `sudo dnf install fuse fuse-libs`.

## Fitness and Google Health

- **Fitness → Week plan:** plan workouts per day (type, time, duration, reminder, exercises). **Copy last week** repeats a week.
- **Fitness → Routines:** reusable workouts to drop into the plan.
- **Fitness → Health:** the last 14 days of calories burned and eaten, steps, active minutes and logged exercises.
- **Today** shows the day's calories, steps and workouts. A planned workout ticks itself off when Google Health logs an exercise of the same type that day ("Any exercise" matches any type).

### Connect Google Health (one time, about 10 minutes)

Neon Planner reads your data from the Google Health app through Google's Google Health API (read-only). Google requires a free Client ID of your own:

1. In Neon Planner, open **Settings → Google Health** and click **1. Turn on the API**. Sign in to Google Cloud with the same Google account you use in the Google Health app, accept the terms, create a project if asked (any name), and click **Enable**.
2. Click **2. Create Client ID**. This opens Google's *Personal mode* setup with **Desktop app** selected. Choose the project from step 1, give the client any name (e.g. Neon Planner) and click **Create**.
3. Copy the **Client ID** and **Client secret** into Neon Planner and click **Connect Google Health**.
4. Your browser opens Google's sign-in page. Pick your account and allow access. When the page says "Google Health is connected", go back to Neon Planner.

Personal mode means only your own Google account can use this Client ID, and Google doesn't ask you to sign in again every week. Neon Planner syncs every 30 minutes while it's running, or click **⟳ Sync**. Calories eaten only show if you log food in the Google Health app (or an app that sends food to it).

The Client ID, secret and sign-in token are kept in `~/.config/Neon Planner/google-health.json`, encrypted with your desktop keyring when one is available. **Disconnect** in Settings removes the sign-in and the synced data.
