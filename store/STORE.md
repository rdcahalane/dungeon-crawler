# App Store and Google Play: Dungeon Crawler

The iOS and Android apps are Capacitor shells (same toolchain as DrawWise) around an **offline bundle of the game**,
not a wrapper of the website. That matters for review: Apple rejects "a repackaged website" (guideline 4.2), and a
self-contained game that plays with no network is the clean answer to it. No accounts, no ads, no tracking, no network
calls; saves stay on the device.

| | |
|---|---|
| Name | Dungeon Crawler (Google Play); **Dungeon Crawler: Hollow King** on the App Store (the short name was taken) |
| Subtitle (iOS, 30 chars) | The Tomb of the Hollow King |
| Bundle / application id | `io.civops.dungeoncrawler` |
| Version | 1.3 live (1.4 build 12 on TestFlight; versionCode 12 built, not uploaded to Play, whose draft still holds 7) |
| Category | Games: Role Playing (secondary: Adventure) |
| Price | Free |
| Orientation | Landscape only, iPhone, iPad and Android phones/tablets |
| Privacy policy URL | https://dungeon.civops.io/privacy |
| Support URL | https://dungeon.civops.io/support |
| Marketing URL | https://dungeon.civops.io |

## Build

```bash
npm run native:sync          # vite build of native/ -> native-dist/, then cap sync ios android
npm run native:ios           # same, then opens Xcode
python3 scripts/native-assets.py   # regenerate icons and splash from public/icon.svg
```

- **iOS:** Xcode > App target > Signing & Capabilities: pick the team, then Product > Archive > Distribute > App Store Connect.
  `ITSAppUsesNonExemptEncryption` is already `false` in Info.plist, so there is no export-compliance question.
- **Android:** `cd android && JAVA_HOME=/opt/homebrew/opt/openjdk@21 ./gradlew bundleRelease` writes the signed
  `app/build/outputs/bundle/release/app-release.aab` (built and verified 2026-11-16). The SDK is the one DrawWise
  uses, `/opt/homebrew/share/android-commandlinetools` (`android/local.properties`, gitignored). Release signing reads
  `android/keystore.properties` (gitignored, same as DrawWise); the upload key is
  `~/.android-keystores/dungeon-crawler-upload.jks`, password in OpenBrain. Back that file up, and enrol in Play App
  Signing so a lost upload key can be reset.
- **Android narrator:** the Android WebView has no speech engine, so `native/main.tsx` hands the narrator the
  `@capacitor-community/text-to-speech` plugin (Google's en-GB voice). iOS uses the WebView's own voices.
- **Emulator check:** `emulator -avd dc_pixel -no-audio` (AVD made from the installed Android 15 image).
- Bump `MARKETING_VERSION`/`CURRENT_PROJECT_VERSION` (Xcode) and `versionName`/`versionCode` (`android/app/build.gradle`) for each upload.

## Listing copy

**Promotional text (iOS, 170):**
A pixel-art tomb crawl with old-school tabletop rules: roll your hero, read the room, mind the traps, and live to spend the gold.

**Description:**

> Somewhere under the tavern cellar, a stair goes down farther than any cellar stair has a right to. At the bottom
> waits the tomb of the Hollow King.
>
> Dungeon Crawler is a pixel-art dungeon crawl built on old-school tabletop rules. Roll four dice and drop the lowest
> for each ability, pick a fighter, thief, wizard or cleric, and go down.
>
> - Real tabletop mechanics: THAC0, saving throws, memorized spells, turning undead, morale and reaction rolls.
> - A narrator reads each room aloud, like a module read at the table, with riddles and hints about what is ahead.
> - Traps you can find before they find you: probe with a ten-foot pole, search the walls, listen at doors.
> - Riddle vaults, hidden doors, closing walls and a tomb that remembers what you did to it.
> - Big monsters, wandering ones, and a king at the bottom who calls his dead to fight for him.
> - Camp to heal and re-memorize, then buy better steel in the tavern.
> - Plays entirely offline. No ads, no accounts, no data collected.
>
> Made for touch: tap to walk, tap to fight, a pad for every action. Music, sound effects and the narrator's voice each
> switch on and off.

**Keywords (iOS, 100 chars):** dungeon,crawler,rpg,roguelike,pixel,retro,tabletop,fantasy,tomb,riddles,traps,offline

**Google Play short description (80):** Pixel-art tomb crawl with old-school tabletop rules, riddles and traps. Offline.

## Questionnaires

- **Apple App Privacy:** Data Not Collected.
- **Google Play Data safety:** no data collected, no data shared.
- **Apple age rating** (answered from the game's content and consistent with what Google was told):
  Cartoon or Fantasy Violence: Frequent (combat is the game, against monsters and human cultists). Guns or Other
  Weapons: Frequent (swords, maces and the like; no guns). Horror/Fear Themes: Frequent (a tomb of the undead).
  Alcohol, Tobacco, or Drug Use or References: Infrequent (the tavern, a few mentions of ale). Everything else None;
  no gambling or loot boxes; no web access inside the app (the privacy and support buttons open the phone's browser),
  user content, chat, ads or location. Expected result **13+** (Apple's table for OS 26 and later, read 2026-11-29).
- **IARC (Google Play), as declared 2026-11-16:** fantasy violence incl. human cultists and giant rats/bats, scary
  elements often, rare alcohol references, no blood, no gambling, no user interaction, no purchases. Target audience
  13+. The certificate in the Play console is the record of the rating issued.
- **Ads:** none. **In-app purchases:** none. **Sign-in:** none (so Apple's account-deletion rule does not apply).

## Screenshots (`store/screenshots/`, landscape, taken in the Simulator)

Retaken 2026-11-29 from commit f051e43, in this order: title, abilities, classes, tavern, dungeon.

- iPhone 6.9" (2868x1320): `iphone-69-*.png`
- iPad 13" (2752x2064): `ipad-13-*.png`
- Google Play phone (2868x1613, 16:9, the iPhone set letterboxed; Play now wants 16:9): `play-16x9-*.png`; icon
  `play-icon-512.png`; feature graphic `play-feature-1024x500.png`. The older 2:1 `play-phone-*.png` are unused.

The live Play listing still shows the older screenshots: replace them when the held release is sent. To retake them
without sound while the switches read ON, build once with `comp.connect(ctx.destination)` removed from `Sfx.ts` and
`window.speechSynthesis.speak` stubbed in `native/main.tsx`, then restore both files; never ship that build.

## Google Play status (2026-11-16)

App `io.civops.dungeoncrawler` (console app id 4976425836482831897) in the DrawWise organization account. Done:
store listing (text, icon, banner, five screenshots, all labelled AI-made because the art was drawn by Claude), category
Role Playing, contact rcahalane@civops.io + https://dungeon.civops.io, every App content declaration (privacy policy,
no ads, no sign-in, target 13+, no data collected, no ad ID, not government/financial/health, trader status as
DrawWise), IARC rating (fantasy violence incl. human cultists and giant rats/bats, scary elements often, rare alcohol
references, no blood). Version 1 (1.0) is live on internal testing for the "DrawWise testers" list; opt-in at
https://play.google.com/apps/testing/io.civops.dungeoncrawler. Production release 1 (1.0), all 177
countries + rest of world, sent for review 2026-11-16 (Ryan's go-ahead). Managed publishing is off, so it goes public
as soon as Google approves (typically within 7 days).

Production release 2 (1.1), 2026-11-16: the six map styles (halls, caverns, ruins, mines, flooded crypts, sunken
temples) and wading. Sending it restarted the review 1.0 had begun the same day, so 1.0 never ships on its own and
1.1 is the first public build. The iOS project is bumped to 1.1 (build 2) too, waiting on the Apple account.

Production release 1.2 (versionCode 5, iOS build 5), 2026-11-17, sent for review the same day (restarting 1.1's):
harder floors 1 to 5, Esc pause menu, softer sound with a one-tap switch, visible chests, found-trap X without its own
tile. It ships WITHOUT the recorded narration: `native-dist/narration` was deleted after `native:build`, so every line
404s and falls back to the device voice (Android TTS plugin). The clips make the bundle 16 MB, over the
Chrome-extension upload limit (about 10 MB); Ryan's call was to ship without the voice rather than wait for a manual
upload. versionCodes 3 and 4 were uploaded to Play and abandoned, so never reuse them. Next: 1.3 (versionCode 6, iOS
build 6) with the clips, uploaded by hand or with the clips made smaller.
Production release 1.3 (versionCode 6, iOS build 6), 2026-11-17, sent the same day at Ryan's request, restarting
1.2's review: the wizard buff (Magic Dart 1d6, d6 hit die). Still no recorded narration (same reason as 1.2), so the
voice moves to 1.4 (versionCode 7).
Production release 1.4 (versionCode 7, iOS build 7), 2026-11-28, uploaded and briefly sent to review, then pulled back the same night on Ryan's word ("not ready for full submission yet"): it sits in Play's Publishing overview under "Changes not yet submitted" (Start full rollout), not in review. Sending it is one click there when Ryan says. Contents: phone saves
(saved on character creation, quest accept, and whenever the app is backgrounded or closed: `pagehide`,
`visibilitychange`, Capacitor `pause`, `freeze`; checked on the emulator through Home plus force-stop) and the quest
board fixed for small screens (paged 3 per page, two CLOSE buttons, tap outside to close; children pinned with
`pinChildrenToScreen`, because `Container.setScrollFactor(0,0,true)` silently skips them). Still no recorded
narration, so the voice moves to 1.5 (versionCode 13, iOS build 13).
1.4 build 8 (versionCode 8), 2026-11-29, built from commit 1f39d20 and NOT uploaded to either store (still held):
pinch and button zoom, the frozen touch MENU fix, and screen buttons no longer walking the hero (stairs DOWN, Marc's
report). Files: `~/projects/.dc-builds/1.4/DungeonCrawler-1.4-8.{aab,apk,ipa}`. The draft in Play's Publishing
overview is still build 7: do NOT press "Start full rollout" on it; upload the build 12 AAB (below) in its place first.
Checked in the browser (touch events) and the iOS Simulator (zoom and held buttons; stairs only in the browser). Not
tried on a physical phone or on Android.
1.4 build 9 (versionCode 9), 2026-11-29, built from commit c9a309c and NOT uploaded to either store (still held):
everything in build 8 plus the thumb joystick, the later narration and trap fixes, and refresh/resume. Files:
`~/projects/.dc-builds/1.4/DungeonCrawler-1.4-9.{aab,apk,ipa}`. Replaced by build 10.
Joystick checked in the browser and the iOS Simulator (a thumb in either black side bar walks the hero). Not tried on
a physical phone or on Android.
1.4 build 10 (versionCode 10), 2026-11-29, built from commit 657df69 and NOT uploaded to either store (still held):
everything in build 9 plus the store-review fixes (a PRIVACY + HELP screen on the title page that opens the privacy and
support pages, whole ability text on the class cards). Files:
`~/projects/.dc-builds/1.4/DungeonCrawler-1.4-10.{aab,apk,ipa}`. Replaced by build 11. Version numbers and signatures checked; the new screen and the cards checked in the iOS Simulator. The release
files themselves were not launched, nothing was tried on a physical phone, and builds 8 to 10 were not run on Android.
1.4 build 11 (versionCode 11), 2026-11-29, built from commit 549165e; iOS uploaded to TestFlight, nothing to Play:
build 10 with the help address changed to `admin@drawwise.ai`. Files:
`~/projects/.dc-builds/1.4/DungeonCrawler-1.4-11.{aab,apk,ipa}`. Replaced by build 12. Version numbers, signatures and the address inside all three files checked.
1.4 build 12 (versionCode 12), 2026-11-29, built from commit dfd7b8e: on touch screens with wide side bars the attack
button is a second stick in the right bar and the room description sits in the left bar; open panels and dialogs pause
play until closed (the small corner map does not). iOS uploaded to TestFlight; nothing uploaded to Play. Files:
`~/projects/.dc-builds/1.4/DungeonCrawler-1.4-12.{aab,apk,ipa}`. This replaces builds 7 to 11: upload the build 12 AAB.
Version numbers and signatures checked. The side stick, side text and pause were checked in the browser, the stick and
text also in the iOS Simulator (debug build). In-world dialogs were covered by unit tests only. The release files were
not launched in a simulator, and nothing was tried on a physical phone by Claude or on Android.
iOS: bundle id `io.civops.dungeoncrawler` registered through the API (3Z3XSQ8HAW, team A9473TZMF6). The signed
1.4 (12) IPA is at `~/projects/.dc-builds/1.4/DungeonCrawler-1.4-12.ipa` (it replaces builds 7 to 11), built with the no-Xcode-window recipe (fourth-pool
memory `reference_ios_build_upload.md`: archive with `CODE_SIGNING_ALLOWED=NO`, `codesign -f -s -` with only
application-identifier and team-identifier, `-exportArchive` under a clean PATH). To upload a later build:
`env PATH=/usr/bin:/bin:/usr/sbin:/sbin xcrun altool --upload-app -f <ipa> -t ios --apiKey 34S5VDDQP5 --apiIssuer 0a351dd0-2565-4af9-8797-06ba0e32f8b1`.
Build releases from a clean worktree at a pushed commit (`git worktree add`, `cp -cR node_modules`, copy
`android/local.properties`, `android/keystore.properties` and `android/capacitor-cordova-android-plugins`):
`deploy-canoe.sh` and `native:sync` both take the working tree as it is, uncommitted edits included.

## App Store status (2026-11-29)

**2026-12-10: submitted for App Review** at Ryan's word ("submit dungeon crawler to the app store"). App Privacy
(Data Not Collected) published first, which was the only blocker; version 1.4 build 12, review submission
d079e4c9-ff1a-40ae-9457-d1e5950f8827, state WAITING_FOR_REVIEW. Release type is manual: once Apple approves, someone
presses Release in App Store Connect (or PATCH the version's release request). EU trader status is still not given, so
the 27 EU storefronts will not carry it until it is.

App Store Connect app id `6840803629`, SKU `dungeon-crawler-ios-1`, in the DrawWise LLC account. Version 1.4 is
**Prepare for Submission and has not been submitted**. Filled in: subtitle, categories, description, keywords,
promotional text, the three links, copyright "2026 DrawWise LLC", content rights (no third-party content), age rating
(13+ in 172 countries, 16+ Vietnam, Brazil A14, Korea 12+; 12+ before OS 26), free price, 174 countries (China
mainland off: it asks games for local filings), manual release after approval, review contact (the DrawWise one) and
notes, five iPhone 6.9" and five iPad 13" screenshots, build 12 attached. App Privacy is saved as Data Not Collected
but **not yet published** (button top right of App Privacy). The EU Digital Services Act trader status is not provided
for this app (27 EU storefronts report `TRADER_STATUS_NOT_PROVIDED`).
TestFlight: internal group "Team" (all builds), tester rdcahalane@gmail.com invited 2026-11-29; builds 11 and 12 are
`IN_BETA_TESTING` there. New uploads reach the group automatically.
Outside testers: group "Family and friends" (id 3f479c97-c18d-4b94-9880-143c0ef9ac0a). Marc Cahalane added 2026-11-29
with build 11, which was sent to Beta App Review the same day (Ryan approved) and is `WAITING_FOR_REVIEW`; his email
invite goes out when Apple approves it. Build 12 is `READY_FOR_BETA_SUBMISSION`: once build 11 clears, add it to this
group and send it to Beta App Review (Apple takes one build per version at a time; leave build 11's review in place).

## What only Ryan can do (hard gates)

1. **Apple Developer Program**, $99 a year, enrolled under the account that should publish the app.
2. **Google Play Console**: the existing DrawWise organization account (ID 7283189958397625731) hosts this as a
   second app. No new fee, and organization accounts skip the 12-tester, 14-day closed test. Its public developer
   name is "DrawWise" unless renamed.
3. Nothing for mail: the privacy page, the support page and the app name `admin@drawwise.ai` (DrawWise's store
   contact; its mail lands in Ryan's Gmail), and both pages say DrawWise LLC publishes the game (Ryan, 2026-11-29).
   The Play listing's own contact is still `rcahalane@civops.io`.
4. Try the app on a real phone, give the EU trader declaration, and say when to submit (both app records exist).

TestFlight public link (2026-11-30): https://testflight.apple.com/join/77eUu2qq on group "Family and friends", capped at 25 testers, build 11. Shared with the Ectobox team.

2026-12-11: 1.4 (12) rejected (Guideline 2.1, information needed, not a defect). Reply text in `store/app-review-reply-1.4.md`; waits on a physical-device screen recording.

1.4 build 13 (versionCode 13), 2026-12-11: Ryan's phone showed the room card stuck up and the hero not moving. The card (a page element) no longer takes touches, so the stick and taps reach the game under it; MENU > ROOM TEXT turns the written card off (voice unaffected; saved as `dc-story-text`). Checked in the iOS Simulator (card gone, hero walks); the stuck-hero cause on the phone was not reproduced. The card is also held to the top half so it no longer hides the thumb stick. Uploaded to App Store Connect 2026-12-11 12:10 (archive unsigned with `DEVELOPMENT_TEAM=A9473TZMF6 CODE_SIGNING_ALLOWED=NO`, then `xcodebuild -exportArchive` with destination upload, the API key, and `PATH=/usr/bin:/bin:...` so Homebrew's rsync does not break the export).

### Build 14 (2026-12-11)
Uploaded to App Store Connect 17:31 (same export recipe as build 13). Room card: tap to hide and stop the voice; removed after the finger lifts (a stuck thumb stick otherwise); faint resting ring at the bottom left for the thumb. Still open: the freeze that follows the room voice on a phone (not reproduced in the Simulator); left thumb gave no stick in the tavern on a phone (works in the Simulator). The App Review reply for 1.4 still needs the build 14 recording and the build number changed from 13.

## Build 15 (2026-12-11)
Uploaded 21:18. Adds SAVE GAME to the pause menu and refuses native page pinch zoom (a page zoom cropped the whole screen on Ryan's phone). Build 14 tested: no freeze with sound on or off, left thumb works. Apple reply still unsent; record the review video on build 15.

2026-12-12: Apple approved 1.4 (build 15); released manually via API, state READY_FOR_SALE. Google Play still holds the old 1.4 (7) draft: do not roll it out; upload a current AAB first.

2026-12-12: Google Play 1.4 (versionCode 15) submitted to production review ("Start full rollout"; managed publishing off, so it goes public on approval). It is the "small" AAB (`~/projects/.dc-builds/1.4/DungeonCrawler-1.4-15-small.aab`, 8.7 MB): narration clips re-encoded to 16 kbps mono 16 kHz so the file fits the browser upload limit; thinner voice than iOS. The full-quality build is `DungeonCrawler-1.4-15.aab` (16 MB); ship it in 1.5 via a manual upload. Build 7 deactivated.
