# The app

hvaskerder for iPhone and Android ([#614](https://github.com/hoaj/hvaskerder/issues/614)): a native shell (Capacitor) around the website. The page and all it does live in [server/web](../server/web) and are loaded from `https://hvaskerder.dk/`, so a release of the website reaches the app at once; the store gets a new version only when this folder changes. `www/index.html` is what shows when the website does not load. Other sites open outside the app.

## Run it

Needs Node 24 or newer, [Bun](https://bun.sh), full Xcode (iPhone) and Android Studio (Android).

```sh
cd app && bun install
bun run sync      # after a fresh clone, and a change to capacitor.config.ts, www/ or the packages
bun run ios       # opens Xcode: choose a simulator or a phone, and run
bun run android   # opens Android Studio, the same way
```

## A Capacitor package

A plugin that the page uses is added to both `server/` (its JavaScript) and `app/` (its native side), in the same major version ([server/tests/capacitor.test.ts](../server/tests/capacitor.test.ts)), then `bun run sync`.
