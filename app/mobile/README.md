# AREA mobile client

Android client, React Native with Expo Router. Registration, login, then three tabs at the bottom of the screen: the home with the latest executions, the list of workflows with a switch to enable or disable each one, their history and their deletion, and the settings: theme, text size, language, username, email, password, connected services, server address, export of the data and deletion of the account. Building workflows is web only.

The server must be running: `npm start`.

| Command (from the root) | What it does |
| --- | --- |
| `npm run mobile` | Expo development server: scan the QR code with Expo Go. On an emulator, open `exp://10.0.2.2:8081` in Expo Go |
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

## Expo Go or APK

| | Expo Go | APK |
| --- | --- | --- |
| Use it for | screens, texts, workflows | Google and GitHub, final check |
| A change in the code | shown at once | needs a new build |
| `mobile://` links | no | yes |

```bash
# Emulator only, faster
docker compose build --build-arg ANDROID_ABIS=x86_64 mobile
docker compose up mobile          # wait for "APK ready"
# Emulators and phones: the version to deliver
docker compose up --build mobile
```

Then download `http://localhost:4000/client.apk` and install it with `adb install -r client.apk`.

The provider returns to `http://localhost:4000`, which is the computer. After each start of the emulator or connection of a USB phone, forward the port:

```bash
adb reverse tcp:4000 tcp:4000
```

With an emulator on Windows and the project in WSL, run `adb` in PowerShell: `& "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe" reverse tcp:4000 tcp:4000`.

## When it does not work

| What you see | Why | What to do |
| --- | --- | --- |
| The app closes at once, `couldn't find DSO to load: libreactnative.so` in `adb logcat -b crash` | the APK was built for another processor | build for `x86_64` (emulator) or `arm64-v8a` (phone) |
| "The redirect_uri is not associated with this application" on GitHub | address not registered | add it, see the [server README](../server/README.md#provider-setup) |
| "This redirect address is not allowed." in the app | Expo Go, or `OAUTH_ALLOWED_REDIRECT_URIS` is not up to date | use the APK, compare `.env` with `.env.example`, then `npm start` |
| "localhost refused to connect" after Google or GitHub | port not forwarded | `adb reverse tcp:4000 tcp:4000` |
| "Open AREA" does nothing | Expo Go, or the APK is not installed | install the APK |

How the connection works: [mobile.md](../../docs/architecture/mobile.md).
