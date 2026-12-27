# Habits

An open source Android app that pauses distracting apps so you can spend less time on your phone.

**Status:** early version, tested on one phone (Samsung Galaxy M35, Android 17).

## Features

- **Focus sessions** that cover the apps you choose, started by hand or on a schedule
- **Locked sessions** with no way to end them early in the app
- **App limits** by opens a day or by time a day
- **XP** for finishing sessions that pause apps you really use
- **Daily goal, streaks and badges**
- **One break** per session, if you choose it before you start
- **Weekly screen time chart**, scroll reminders and goal reminders
- **Home screen widget** with your streak or the time left
- **Groups, group sessions, challenges and a weekly leaderboard**, all optional
- **Data export** as JSON, and session history that comes back when you sign in on a new phone

## Install it

Habits needs an Android phone. It is a test version, so expect rough edges.

1. On your phone, open the [releases page](https://github.com/RJSIN147/habits/releases), pick the newest version and download the `.apk` file.
2. Open the file. If Android asks, allow your browser to install apps. Play Protect may warn you because Habits is not from the Play Store.
3. On a Samsung phone, Auto Blocker can stop the install. Turn it off under Settings > Security and privacy.
4. Open Habits and follow the setup steps. If a permission is greyed out, go to Settings > Apps > Habits, tap the three dots and choose "Allow restricted settings".

To update, install the newer file over the old one. Your data stays.

## How it works

- `src/` holds the screens, written in React Native with Expo.
- `modules/habits-blocker/` holds the blocking engine, written in Kotlin. It keeps working when the app is closed.
- Screen time data stays on the phone.

## Run it

You need Node, a JDK, the Android SDK and an Android phone with USB debugging on. Expo Go will not work, because the blocking engine is native code.

```bash
npm install
npx expo run:android --device
```

Then open the app and follow the setup steps to grant usage access and "appear on top".

## Checks

```bash
npm test
npm run test:db
npm run typecheck
npm run lint
npx expo-doctor
cd android && ./gradlew :habits-blocker:testDebugUnitTest
```

## Sign a release

Release builds use the public debug key unless `HABITS_SIGNING` points to a file with `storeFile`, `storePassword`,
`keyAlias` and `keyPassword`. Keep that file and the key out of the repo. Raise `android.versionCode` in `app.json`
for every release.

## Run your own server

Groups and the leaderboard use [Supabase](https://supabase.com). Blocking works without it.

1. Create a project and run each file in `supabase/migrations/` in its SQL editor, oldest first.
2. Under Authentication > URL Configuration, add `habits://sign-in` as a redirect URL.
3. Set `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_KEY` (the publishable key) in a `.env` file.
4. In Google Cloud, create an OAuth client of type "Web application" with the redirect address `https://<your-project>.supabase.co/auth/v1/callback`. Turn on Google under Authentication > Providers in Supabase and enter the client ID and secret.

The server stores usernames, groups, and session times and XP. Supabase also keeps the name, email address and picture link that Google shares at sign-in. Other people only see your username and XP.

Sessions and XP follow the account that was signed in when the session started. Screen time, goals, streaks, limits and schedules belong to the phone. It never receives app names or screen time.

## Limits

- Blocking can be turned off by removing the app's permissions or force stopping it in Android settings, even during a Locked session.
- Phone, home screen and Settings are never blocked.
- After a restart, blocking can take a few minutes to come back.
- Apps inside a Secure Folder or work profile are not covered.

## Biscuit

The mascot is drawn in code. `scripts/draw-biscuit.py` writes every pose, the app icon and the images for the
block page and widget. Edit the shapes there, then run `python3 scripts/draw-biscuit.py`.

## Licence

[MIT](LICENSE). The Rubik font has its own [open licence](assets/RUBIK-LICENSE.txt).
