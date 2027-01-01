# AREA mobile client

Android client, React Native with Expo Router. Registration, login, then three tabs at the bottom of the screen: the home with the latest executions, the list of workflows with a switch to enable or disable each one and their history, and the settings: theme, text size, language, username, email, password, connected services and server address. Building workflows is web only.

The server must be running: `npm start`.

| Command (from the root) | What it does |
| --- | --- |
| `npm run mobile` | Expo development server: scan the QR code with Expo Go, or press `a` for the emulator |
| `npm run mobile:prod` | same code, minified |

## Texts, theme and text size

| Rule | Where |
| --- | --- |
| Every text goes through `t('key')`, in English and French. A key missing in one language fails the type check | `src/lib/i18n.ts` |
| Use `Text` and `TextInput` from `@/components/text`, not the ones of React Native: they follow the text size | `src/components/text.tsx` |
| Colors come from `AuthColors`: the indigo and greys of the web dashboard, readable in both themes (WCAG AA) | `src/constants/theme.ts` |
| Titles use Oswald (`TitleFont`), the title font of the web client. Its license is next to it | `assets/fonts/` |
| Show an error with `errorText()`: it translates the messages of the server that it knows | `src/lib/i18n.ts` |

The preferences belong to the account (`/api/auth/me`), so every device gets them after the login. A copy stays on the phone for the next start.

## Server address

Server address: `http://10.0.2.2:8000` on the emulator, `http://<computer IP>:8000` on a phone (add that IP to `DJANGO_ALLOWED_HOSTS` in `.env`, after `10.0.2.2` and a comma, then run `npm start`). Add dependencies with `npx expo install <package>` from `app/mobile`.

## Google and GitHub

Log in and connect a service with the built app, not Expo Go, which cannot open `mobile://`. The provider returns to `http://localhost:4000`, which is the computer: forward that port to the emulator or the USB phone with `adb reverse tcp:4000 tcp:4000`, again after each start of the device.
