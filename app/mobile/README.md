# AREA mobile client

Android client, React Native with Expo Router. Login, a configurable server address (Settings), and the list of workflows with a switch to enable or disable each one. Building workflows is web only.

The server must be running: `npm start`.

| Command (from the root) | What it does |
| --- | --- |
| `npm run mobile` | Expo development server: scan the QR code with Expo Go, or press `a` for the emulator |
| `npm run mobile:prod` | same code, minified |

Server address: `http://10.0.2.2:8000` on the emulator, `http://<computer IP>:8000` on a phone (add that IP to `DJANGO_ALLOWED_HOSTS` in `.env`, after `10.0.2.2` and a comma, then run `npm start`). Add dependencies with `npx expo install <package>` from `app/mobile`.