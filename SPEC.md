# Screen time app: research and requirements

Researched 27 Dec 2026. Goal: an open source app, for other people as well as us, that does what BePresent does.

## 0. Decisions

- **Stack:** React Native with Expo, plus our own native module.
- **V1:** Android only. **V2:** iPhone.
- **In V1:** blocking, goals, streaks, XP, reports, accounts, groups and a weekly leaderboard.
- **Skipped for now:** subscriptions, money stakes, real rewards, partner texts.
- **Name and look:** Habits, in a bold and playful style: bright pages, the Rubik font and one mascot, Biscuit the capybara, who reacts to what you do (ready, focusing, on a break, finished, opening a paused app, streak lost). App ID `app.habits.focus`.
- **Our wording:** what this document calls Beast Mode is named **Locked** in the app.
- **Backend:** a Supabase project, with Google sign-in. Emailed codes were dropped because they need an email service and a domain.

### Status, 27 Dec 2026
- **Confirmed on a Samsung M35 (Android 17):** starting a session, blocking a chosen app, a schedule starting on time with the app's process gone, and a running session resuming after a restart (nearly 3 minutes after power-on).
- **Confirmed on a phone:** app limits (every visit counts as an open, and the app closes when its time is up), sign-in, creating a group, weekly leaderboard, XP for a finished session.
- **Confirmed on a phone, 27 Dec 2026:** the start countdown (FR-3), breaks (FR-8), daily minutes per app (FR-13), schedule reminders (part of FR-22), widget (FR-23), daily tip (FR-24), and, with one account, group sessions (FR-28) and creating challenges (FR-29). Export opens the share sheet.
- **Built, not yet confirmed on a phone:** history on a new phone, Locked sessions, scroll reminders, the 8 PM goal reminder, apps left out of the goal (FR-14), daily goal results, streaks, cheers and anything else that needs a second account, blocking and reporting people, account deletion.
- **XP comes only from finished sessions.** The leaderboard counts session XP only, because the server cannot check goals or limits.
- **Not built:** importing exported data (half of NFR-12). Sessions come back by signing in.
- **FR-10 needs no code:** a session keeps its own copy of the app list, so changing the list never loosens a running session.


**Scope of "clone":** match the functionality and mechanics. Use our own name, icon, mascot, wording, screen designs and reward art. Code is written from scratch, or reused from projects whose licence allows it.

**Evidence tags**
- **[C]** Confirmed by the vendor's site, store listing or policy, or by a hands-on review
- **[R]** Reported only by users or second-hand sources
- **[P]** Our proposal, because the real value is not public

I did not use the app itself. All findings come from public pages.

---

## 1. What BePresent is

A phone app by Screen Detox Inc. that blocks distracting apps and rewards time off the phone with streaks, XP, leagues and partner perks. Its makers launched it as "Duolingo for reducing screen time".

- **iOS:** released, iOS 16+, 4.8 stars from about 74K ratings.
- **Android:** a Play data-safety page and an Android privacy policy (updated 30 Nov 2026) exist for `com.bepresent.android`. Several 2026 reviews still say "waitlist". I could not load the Play listing, so release status is unconfirmed.
- **Price:** inconsistent. The App Store lists annual plans from $24.99 to $59.99, monthly from $3.99 to $14.99, and family at $99.99.

## 2. Does it use AI?

**No evidence that it does.** The App Store listing, website, iOS policy and Android policy describe no AI feature and name no AI vendor. The one contrary signal is a search summary quoting an App Store user who liked "the AI part". I could not find that review on the listing page or link it to a feature.

Named services are Firebase (login, crash logs), Supabase (backend), RevenueCat (subscriptions), Mixpanel (analytics), and Singular and TikTok (ad attribution). We need none of the last four.

## 3. Feature inventory

| # | Feature | Evidence | What it needs |
|---|---|---|---|
| 1 | Onboarding: goals, permission, first block setup | C | On-device |
| 2 | Focus session, start now | C | On-device |
| 3 | Scheduled sessions (morning, work, before bed) | C | On-device |
| 4 | Beast Mode: no early exit, chosen before start | C | On-device |
| 5 | Early exit from normal sessions, losing credit | C | On-device |
| 6 | Block selection: all, chosen, or all except productive apps | C | On-device |
| 7 | Intentions: limit on opens and minutes, per app or category | C | On-device |
| 8 | Daily app limits with an "are you sure?" override | C | On-device |
| 9 | Daily screen time goal | C | On-device |
| 10 | Streaks | C | On-device |
| 11 | XP and spendable points/coins | C | On-device |
| 12 | Badges and quests | C | On-device |
| 13 | Hourly doomscroll reminders | C | On-device |
| 14 | Custom, session and intention reminders | C | On-device |
| 15 | Screen Time tab: today's total and allowance left | C | On-device |
| 16 | Daily and weekly reports, plus a morning review of yesterday | C | On-device |
| 17 | Tip of the day and wellbeing articles | C | On-device (bundled text) |
| 18 | Home screen widget | R | On-device |
| 19 | Account, sync, account deletion | C | Backend |
| 20 | Weekly leaderboard with leagues (top 10 promoted) | C | Backend |
| 21 | Invite-only friend and family groups | C | Backend |
| 22 | Group sessions | C | Backend + push |
| 23 | Friend challenges, cheering, in-app updates | C | Backend + push |
| 24 | Accountability partner is texted when you miss a goal | C | SMS provider key, or a free substitute |
| 25 | Real-life rewards (Headspace, ClassPass, BetterHelp) | C | Business partnerships |
| 26 | Money stake lost when you overshoot | C | Payment provider |
| 27 | Subscription and paywall | C | Not needed |

**Totals: 18 on-device, 5 need a backend, 4 depend on an outside company, 0 need AI.**

### Possible later substitutes for the last four (all skipped for now)
- **24, partner texts:** push to a partner who has the app, or a pre-filled message you send yourself. iOS does not let an app send texts silently. Automatic SMS needs a provider such as Twilio.
- **25, rewards:** a personal reward shop. You define rewards ("cinema trip = 2,000 points") and spend points on them.
- **26, stake:** stake points, or log a pledge you settle yourself. Real money adds payment, refund and legal work.
- **27, paywall:** omitted.

## 4. Functional requirements

Priority, all within Android V1 unless marked L: **M** = must have, **S** = should have, **L** = later than V1.

### Blocking
- **FR-1 (M)** Select apps, categories and websites, saved as named lists.
- **FR-2 (M)** Support block modes: chosen apps, everything, everything except an allowlist.
- **FR-3 (M)** Start a session now for a chosen duration. Show a cancellable countdown first.
- **FR-4 (M)** Schedule sessions by weekday and time. They must start with the app closed.
- **FR-5 (M)** Show a custom block screen on blocked apps.
- **FR-6 (M)** Allow early exit from a normal session after a confirmation. It earns no credit.
- **FR-7 (M)** Beast Mode has no in-app exit, and its list cannot be loosened mid-session.
- **FR-8 (S)** Offer an optional break allowance set before the session. Users ask BePresent for this.
- **FR-9 (M)** Provide a "clear all blocks" recovery action outside Beast Mode. Users report stuck blocks.
- **FR-10 (S)** In any session, removing apps from the list forfeits credit. BePresent reportedly allows this loophole.

### Intentions, limits and goals
- **FR-11 (M)** Set opens per day and minutes per open for an app or category. Show opens remaining.
- **FR-12 (M)** When opens run out, ask for confirmation. Continuing marks the intention missed.
- **FR-13 (S)** Set a daily time limit per app, with the same confirmation.
- **FR-14 (M)** Set a daily total screen time goal, and optionally exclude individual apps.

### Motivation
- **FR-15 (M)** Track streaks for the daily goal and for each intention.
- **FR-16 (M)** Award XP for completed sessions, met goals and kept intentions.
- **FR-17 (S)** Award badges at milestones, and offer daily and weekly quests.
- **FR-18 (L)** Let the user create and redeem their own rewards.

### Awareness
- **FR-19 (M)** Show today's total, allowance left and top apps.
- **FR-20 (S)** Show daily and weekly reports, plus a morning review.
- **FR-21 (S)** Send doomscroll reminders at a chosen interval of use.
- **FR-22 (S)** Send reminders for sessions, goals and streaks at risk.
- **FR-23 (S)** Provide a widget with streak and session status.
- **FR-24 (L)** Show a daily tip from a bundled list we write ourselves.

### Social (optional for each user, needs the backend)
- **FR-25 (M)** Sign in, choose a username, and delete the account with its data.
- **FR-26 (M)** Create groups by invite link, with a weekly group ranking.
- **FR-27 (M)** Show a weekly public leaderboard by username. Users can opt out.
- **FR-28 (S)** Run group sessions with live status and cheers.
- **FR-29 (S)** Create friend challenges inside a group.
- **FR-30 (L)** Split the leaderboard into leagues with weekly promotion, once there are enough users.
- **FR-31 (M)** The server calculates XP from submitted sessions. It rejects overlapping, future or over-cap sessions. This limits cheating but cannot stop a modified app from sending false sessions.
- **FR-32 (M)** Let users report offensive usernames or group names, and block people.

## 5. Proposed game rules [P]

BePresent's point rates, reward costs and streak-reset rules are not published. These are starting values, kept in one config file.

| Rule | Value |
|---|---|
| Completed session | 1 XP per minute |
| Beast Mode | 1.5x |
| Session ended early | 0 |
| Session where no paused app had an hour of use in the past week | 0 |
| Daily goal met | 0, it builds the streak |
| Each intention kept | 0, or people could farm XP by limiting apps they never open |
| Break time inside a session | 0. One break, up to a third of the session |
| Daily session cap | 480 minutes |
| Streak | +1 per day the goal is met, resets on a miss |
| Streak freeze | 1 earned per 7-day streak, hold up to 2 |
| Level | total XP / 500, rounded down |

XP never decreases. The hour-of-use check runs on the phone, so app names never reach the server, and a modified app could skip it. Spendable points wait until there is something to spend them on.

Sessions, XP and level belong to the account that was signed in when the session started. Sessions done while signed out are never added to an account later. Screen time, the daily goal, streaks, limits and schedules belong to the phone and do not change with the account.

## 6. Non-functional requirements

- **NFR-1 Privacy:** everything works with no account. No analytics, ads or tracking SDKs.
- **NFR-2 Data minimisation:** with social features on, upload only username, XP, streak and session status. Never upload app names.
- **NFR-3 Offline:** all M features work without a network.
- **NFR-4 Reliability:** blocks survive the app being swiped away and reboot. State is reconciled on every launch.
- **NFR-5 Fail-safe:** every session has a hard end time, so no block can last forever.
- **NFR-6 Safety:** calls and emergency functions are never blocked. The app warns before blocking banking, maps, authenticator or health apps.
- **NFR-7 Battery:** use system events, not polling, on iOS. Target under 2% daily use on Android.
- **NFR-8 Performance:** cold start under 1 second. The block screen appears without visible delay.
- **NFR-9 Accessibility:** VoiceOver/TalkBack labels, dynamic text, reduced motion.
- **NFR-10 Time handling:** streaks are correct across time zones, daylight saving and manual clock changes.
- **NFR-11 Testability:** streak, XP and schedule logic is pure code with unit tests.
- **NFR-12 Portability:** export and import all data as JSON.
- **NFR-13 Licence:** open source. MIT proposed.

## 7. Platform constraints

### iPhone (V2)
- Blocking must use Apple's Screen Time API: FamilyControls, ManagedSettings and DeviceActivity.
- **A paid Apple Developer membership ($99/year) is required.** Free personal teams are refused the Family Controls capability, according to developers and Apple staff on the forums.
- Installing on your own phone from Xcode needs no special approval. TestFlight and the App Store need Apple's distribution approval, with reported waits from days to over a month.
- **The app cannot read your usage minutes.** Usage appears only inside a sandboxed report extension that cannot use the network or pass the data out. The app can learn that a threshold was crossed. So goals work as pass/fail, while totals and top apps are display-only.
- At most 20 monitored activities at once, each at least 15 minutes long. Shorter access windows need a workaround that we must prototype.
- Opens are counted at our block screen, not by the system.
- Beast Mode cannot be absolute. You can always revoke Screen Time access in Settings.
- Developers report missed threshold events, so reliability needs testing on a real phone.

### Android (V1)
- Uses usage access, display-over-apps, a foreground service, exact alarms and start-on-boot. BePresent's own policy lists the same set.
- The app can read per-app minutes and opens directly.
- You can install it on your own phone with no paid account or approval.
- Google Play's rules for these permissions still need checking. Until then, plan to ship APKs through GitHub Releases.
- Manufacturer battery savers may kill the service, and overlay blocking can be bypassed by revoking permissions.

## 8. Architecture

React Native draws the app. Kotlin does the enforcing. JavaScript cannot be relied on when the app is closed, so nothing needed for a block may live there.

| Layer | Technology | Owns |
|---|---|---|
| Screens | React Native, Expo, TypeScript | Onboarding, home, setup, reports, groups, leaderboard |
| Rules | Plain TypeScript, unit tested | Streaks, XP display, badges, report maths |
| Native module | Kotlin, Expo Modules API | Usage stats, foreground service, overlay block screen, exact alarms, restart on boot, open counting |
| Local data | Native store for active blocks, SQLite for history | Works with no network |
| Backend | Supabase | Accounts, groups, leaderboard, server-side XP, live group sessions |

- The native module owns the active session and schedules. JavaScript sends commands and reads results.
- Expo Go cannot run this. It needs a development build.
- The TypeScript interface to the module stays platform-neutral so iPhone can be added in V2. The iPhone version still needs its own Swift module and extensions, and reports there must be native views.
- `expo-app-blocker` is an existing package using usage stats, a foreground service and an overlay. Review its licence, code and Beast Mode fit before deciding to use it. The default plan is our own module.
- The repository includes database migrations so anyone can host their own backend. Row-level security protects user data, and secret keys are never committed.

### Core data
`BlockList`, `Schedule`, `Session` (start, planned end, actual end, mode, outcome), `Intention`, `IntentionDay`, `DailyGoalResult`, `LedgerEntry` (XP and points, append-only), `Badge`, `Reward`, `Redemption`, `Settings`. Streaks and balances are calculated from the records, not stored separately.

## 9. Open source projects to learn from

| Project | Platform | Licence | Use |
|---|---|---|---|
| [foqos-community/foqos](https://github.com/foqos-community/foqos) | iPhone | MIT | Reusable with its copyright notice. Has blocking, schedules, breaks, widgets and streaks |
| [curbox-app/curbox-android](https://github.com/curbox-app/curbox-android) (formerly DigiPaws) | Android | GPL-3.0 | Copying code makes our app GPL too |

## 10. Build order (Android V1)

1. **Native prototype on a real phone:** detect the open app, cover it, start on schedule with the app closed, survive a reboot.
2. **Blocking:** FR-1 to FR-7, FR-9, FR-11, FR-12.
3. **Motivation and tracking:** FR-14 to FR-16, FR-19.
4. **Social:** FR-25 to FR-27, FR-31, FR-32.
5. **Should-haves:** breaks, app limits, reports, reminders, badges, quests, widget, group sessions, challenges.
6. **Release:** README, licence, contribution guide, signed APK.

### Core is done when
- A scheduled block starts and ends on time with the app swiped away, and after a reboot. Android's Settings "Force stop" halts any app until it is reopened, so that case is excluded.
- Beast Mode offers no exit inside the app.
- Ending early gives 0 XP, and finishing gives the configured amount.
- Going over the daily goal breaks the streak, including across a time zone change.
- With networking disabled, everything except the social features still works.

## 11. Unknowns

- Real point rates, reward costs, streak rules, league names and sizes, quests and badge lists
- Stake amounts and how they are charged
- The exact split between free and paid features
- Full screen-by-screen flow (one teardown counts 44 onboarding steps)
- Current Android release status

Going through the app's free trial and noting the rules would settle most of these. Reviews report surprise annual charges, so cancel the trial early.

## 12. Sources

- App Store: https://apps.apple.com/us/app/bepresent-screen-time-control/id1644737181
- Vendor site: https://www.bepresentapp.com/ and https://go.bepresentapp.com/app-blocker-screen-time-control/
- iOS policy: https://bp-website-omega.vercel.app/privacy-policy
- Android policy: https://bp-website-omega.vercel.app/android/privacy-policy
- Play data safety: https://play.google.com/store/apps/datasafety?id=com.bepresent.android
- Hands-on review: https://www.pluggedin.com/blog/bepresent-screen-time-app-review/
- Screen teardown: https://screensdesign.com/showcase/bepresent-screen-time-control
- Competitor-written review: https://www.tryfoco.com/bepresent-app-review/
- User review listing: https://mwm.ai/apps/bepresent-screen-time-control/1644737181
- Maker comments: https://www.producthunt.com/products/bepresent
- Trustpilot: https://ca.trustpilot.com/review/www.bepresentapp.com
- Apple, Family Controls setup: https://developer.apple.com/documentation/xcode/configuring-family-controls
- Apple, report sandbox: https://developer.apple.com/documentation/deviceactivity/deviceactivityreport
- Apple, 20-activity limit: https://developer.apple.com/documentation/deviceactivity/deviceactivitycenter/monitoringerror/excessiveactivities
- Apple, 15-minute minimum: https://developer.apple.com/documentation/deviceactivity/deviceactivitycenter/monitoringerror/intervaltooshort
- Apple, revoking access (WWDC22): https://developer.apple.com/videos/play/wwdc2022/110336/
- Forum, free accounts refused: https://developer.apple.com/forums/thread/852204 and https://developer.apple.com/forums/thread/803362
- Forum, approval waits: https://developer.apple.com/forums/thread/809190
