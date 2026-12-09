# AREA mobile client

Android client built with React Native and Expo (Expo Router). The screens are still the Expo template.

Run these commands from the **root of the repository**, after `npm install`:

| Command | What it does |
| --- | --- |
| `npm run mobile` | Expo development server |
| `npm run mobile:prod` | same code, minified and without development checks |

- **On a phone**: scan the QR code with Expo Go, on the same network as the computer.
- **On an Android emulator**: press `a` in the Expo terminal.

Add a dependency with `npx expo install <package>` from `app/mobile`, so its version matches the Expo SDK.

## Scope

The app will list workflows, enable and disable them, and show what they did. Creating workflows is web only. The server address must be configurable by the user in the app. None of this is implemented yet.