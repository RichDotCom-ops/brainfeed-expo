# Brainfeed — native shell (Expo WebView wrapper)

Created 2026-12-23. Mirrors the Beardline Expo setup (Expo SDK 58,
React Native 0.88.2, EAS production profile with autoIncrement).

## What this is
A thin native shell: one full-screen `react-native-webview` (13.16.0)
loading the live web app https://richdotcom-ops.github.io/brainfeed-app/.
All content and state live in the web app (its localStorage persists in
the WebView); the shell adds the App Store presence, icon, splash, and
native chrome. No tab bar, no navigation UI.

- Bundle ID / package: com.hassan.brainfeed
- Version 1.0.0, buildNumber 1, portrait only, iPhone only
- Splash: cream #FBF7EF + splash-icon.png (icon artwork centered on cream)
- Icon: assets/icon.png — 1024×1024 RGB, white background, no alpha,
  no rounded corners (rasterized from ~/workspace/brainfeed-app/icons/icon.svg
  with resvg, composited on white with PIL)
- Loading: cream screen with icon + spinner (renderLoading)
- Offline/error: "You're offline" screen with Retry (reload). onHttpError
  only fails the app for the main page, not subresources.
- Links off the Brainfeed host open in the system browser.
- Status bar: dark content on cream.

## Verified locally (2026-12-23)
- app.json / package.json / eas.json parse as valid JSON
- `npx expo config --type public` succeeds; resolved config shows the
  right name/slug/bundleIdentifier/splash plugin, SDK 58.0.0
- npm install completed; react-native-webview 13.16.0 installed
- App.js and index.js parse cleanly (Babel parser, JSX)
- Icon PNG is exactly 1024×1024, RGB, white corners; splash PNG is
  1024×1024 with cream corners

## Local notifications (added 2026-12-23)
- expo-notifications ~58.1.12 (the SDK 58 bundled version) added to
  package.json/package-lock.json; app.json registers the plugin with
  `enableRemoteNotifications: false` — local notifications only, so no
  aps-environment entitlement and no push capability needed on the
  App ID / provisioning profile.
- The WebView has an onMessage bridge for the web app. Contract:
  `{type:"notifications", action:"request"}` → request permission, if
  granted schedule the reminder. `{type:"notifications",
  action:"set", enabled:true}` → ensure permission + schedule.
  `{type:"notifications", action:"set", enabled:false}` → cancel all
  scheduled notifications. Malformed/other messages ignored silently.
- The reminder is one repeating local notification: DAILY trigger at
  09:00 local, title "Brainfeed", body "Your daily scroll is ready —
  learn something new in under a minute." Scheduling always cancels
  all existing scheduled notifications first, so it never duplicates.
- Foreground handler: no banner, no list entry, no sound, no badge
  while the app is open.
- Verified locally: App.js parses (Babel parser + babel-preset-expo
  transform), eslint 0 errors, `npx expo config --type public`
  resolves with the plugin listed. NOT device-tested — permission
  prompt and the 9 AM delivery need a real build on Hassan's iPhone.

## NOT verified
- No EAS build run from the sandbox (sandbox eas-cli no-ops — builds go
  through the expo.dev website "Build from GitHub" flow, like Beardline).
- Nothing device-tested. The WebView behavior (scroll-snap feed feel,
  localStorage persistence across app restarts, share sheet) needs a
  real iPhone TestFlight check before anyone calls it working.
- app.json has no extra.eas.projectId yet — EAS adds it when the
  project is first linked/built. eas.json submit has the Apple team ID
  (RVKNJ3ZT4A) but no ascAppId until the App Store Connect record exists.

## This build needs internet
The WebView loads the hosted web app. Offline, the user gets the Retry
screen. Accepted for the TestFlight round; bundling the web app into
the binary is a possible later step.
