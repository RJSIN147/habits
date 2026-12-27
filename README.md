# Habits

An open source Android app that pauses distracting apps so you can spend less time on your phone.

**Status:** early version, tested on one phone (Samsung Galaxy M35, Android 17).

## Features

- **Focus sessions** that cover the apps you choose, started by hand or on a schedule
- **Locked sessions** with no way to end them early in the app
- **App limits** on how many times a day you open an app, and for how long
- **Daily goal, streaks, XP and badges**
- **Weekly screen time chart** and scroll reminders
- **Groups and a weekly leaderboard**, both optional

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

## Run your own server

Groups and the leaderboard use [Supabase](https://supabase.com). Blocking works without it.

1. Create a project and run `supabase/migrations/20261227000000_social.sql` in its SQL editor.
2. Under Authentication > URL Configuration, add `habits://sign-in` as a redirect URL.
3. Set `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_KEY` (the publishable key) in a `.env` file.
4. To email people outside your Supabase team, set up custom SMTP and add `{{ .Token }}` to the "Magic link or OTP" and "Confirm sign up" templates.

The server stores usernames, groups, and session times and XP. It never receives app names or screen time.

## Limits

- Blocking can be turned off by removing the app's permissions or force stopping it in Android settings, even during a Locked session.
- Phone, home screen and Settings are never blocked.
- After a restart, blocking can take a few minutes to come back.
- Apps inside a Secure Folder or work profile are not covered.

## Licence

[MIT](LICENSE)
