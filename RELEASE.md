# How to release Manna

Do these steps in order for every release. Do not skip the checks at the end.

## 1. Bump the version in every place

The build number goes up by one. The version name goes up by one in the last part (for example 1.1.67 to 1.1.68).

- `version.json`: set `v` (the build number) and `name` (the version name).
- `index.html`:
  - Set `APPV='<build>'` and `APPNAME='<version>'` (near `var heroLast`).
  - Change every `?v=<build>` link to the new build number.
  - Add a new first entry to `CHANGES`: `{v:<build>,name:'<version>',d:'Mon DD, YYYY',t:'<one line title>',s:['<plain sentence>', ...]}`.
- `manifest.webmanifest`, `privacy.html`, `sw.js`: change every `?v=<build>` link to the new build number.
- `sw.js`: change `const CACHE = 'manna-vNN'` to the next number. This makes phones throw away the old saved files.
- Do not edit a release that is already live. Make a new build number instead.

## 2. Run the checks

```sh
npm test
```

This runs the API tests, `tests/version.test.mjs` (every version string and file name matches, and every inline script parses) and `tests/phone-layout.test.mjs` (the bottom tab bar covers nothing, Faith fits, the bar is easy to use, it hides while the keyboard is open, and pop-ups keep keyboard focus inside).

The phone layout tests need Playwright. If `npm test` says they were skipped, point the tests at a browser and run them again:

```sh
MANNA_PLAYWRIGHT=/path/to/playwright-core/index.mjs MANNA_CHROME=/path/to/chrome npm run check:phone
```

## 3. Look on a real phone

Do this on one iPhone (Safari and the Home Screen app) and one Android phone (Chrome). A desktop browser cannot show these:

1. Open Coach, food search and a Faith note. Tap each text box. The keyboard opens. The bottom tab bar must not sit on top of the text box or the keyboard. Tap outside. The tab bar must come back.
2. Turn the phone sideways. With a notch or a home indicator, nothing may sit under the cutout, and the bottom bar must stay clear of the home indicator. Check Faith (verse and all five buttons) and Home.
3. Add Manna to the Home Screen, open it, type in a text box, close the keyboard. The bottom bar must not float or stay stuck in the middle of the screen.
4. In Safari and Chrome, scroll down until the address bar hides and shows again. Check that the bottom bar and the last card on a page do not overlap.
5. Use VoiceOver (iPhone) or TalkBack (Android) on the bottom bar. You must hear each tab name (Home, Fitness, Fuel, Friends, Faith), the current page must be announced as selected/current, and the order must match the screen left to right. Drag a finger over each tab; each one must be easy to hit and must not need a long press.

## 4. Deploy, then check what is live

Push to `main`. Vercel deploys the site. Then run:

```sh
npm run check:live
```

It checks that the live `version.json`, the app's `APPV`/`APPNAME`, the newest update note, the service worker cache name, the manifest and the privacy page all match this folder. If a check fails, wait a minute and run it again. If it still fails, the deploy is not done or an old file is still being served.

Then open the live site, open Settings and check the version at the bottom. Open What's new once on a device that had the old version.
