# Trying the TEST app on your phone (not started; you run these)
Option A, Expo Go (quickest, no build):
1. Install "Expo Go" from the App Store or Play Store.
2. On the box: `cd /workspace/booking/mobile && npx expo start --tunnel`, then scan the QR code (use the iPhone camera, or the scanner in Expo Go on Android).
3. To sign in, use Email + test password (the one-tap test users only work on the box).
4. Magic link: in Supabase, under Auth > URL Configuration > Redirect URLs, add `ecbookingtest://auth` and the `exp://...` URL that Expo prints.
Note: in Expo Go, Map uses Apple Maps on iOS. Android Google Maps needs an API key, so Android may show a blank map until a dev build is made.
Option B, EAS build (needs your free Expo account):
1. `npx eas-cli login`, then `npx eas-cli build:configure`.
2. Android: `npx eas-cli build -p android --profile preview` makes an APK to install directly.
3. iOS: `npx eas-cli build -p ios --profile preview` needs an Apple Developer account ($99/yr) and a registered device.

# Viewing on your desktop (running now, on the box only)
- App: http://localhost:8081, with the Expo web build served by `npx serve -s dist-web -l 8081`.
- Phone-frame preview: http://localhost:8090, served from mobile/preview/index.html.
- Rebuild after code changes: `npx expo export -p web --output-dir dist-web`.

# Temporary private link for your computer (prepared, NOT started)
Recommended: a Cloudflare quick tunnel to port 8081 only. It's free, needs no account, and gives a random URL that dies when stopped:
  `npx -y cloudflared tunnel --url http://localhost:8081`   (stop with Ctrl+C)
- Anyone with the URL can open it while it runs, so share it only with yourself. For a login gate, use `ngrok http 8081 --basic-auth "damon:<pass>"` (needs a free ngrok account), or Cloudflare Access with your Cloudflare account.
- Tunnel 8081 directly. The 8090 frame page points at localhost, so it won't work through a tunnel. On a desktop browser, use DevTools device mode (iPhone 14) instead.
- Over a tunnel, the one-tap test logins won't work (they're limited to localhost). Use Email + test password.
- The publishable key and fake data in the bundle are already public by design. Only the test project is reachable.
