# Mamba BJJ

PWA for Brazilian jiu-jitsu teachers: students, gyms, graduations (belts and stripes) and graduation certificates in PDF, with tournaments and more to come.

**Status:** technical shell. It runs and has working examples (sign-in with an allowlist, teacher onboarding with CPF, gyms, students shared between gyms by CPF, graduations, certificate PDF), but the product research has not happened yet. See `docs/business-rules.md`.

## How it works

```
Phone (installed PWA on GitHub Pages)
   ├─ Firebase Authentication: Google sign-in
   ├─ Cloud Firestore: all data, with a copy on the device (works offline)
   └─ pdfmake / pdf.js: certificates generated and shown on the device
```

- No backend of our own and no build step: plain HTML, CSS and JavaScript modules, served as they are.
- Free Firebase plan (Spark): only Authentication and Firestore. All protection is in `firestore.rules`.
- Installable (manifest + service worker) and usable offline.

Details: `docs/architecture.md` (technical solutions), `docs/data-model.md` (collections and rules).

## Structure

| Path | Content |
|---|---|
| `index.html`, `css/`, `icons/`, `fonts/` | Page, styles, app icons (placeholders) and the Inter font |
| `js/app.js` | Routes, history, gestures, sign-in and start |
| `js/ui.js` | Shared screen pieces, sheets, "Loading", popups in the history |
| `js/firebase.js`, `js/config.js` | Firebase setup; emulators on localhost |
| `js/data.js` / `js/actions.js` | Reads / writes (one batch per action) |
| `js/model.js`, `js/rules.js` | Pure domain rules and helpers |
| `js/keyboard.js`, `js/numeric-keyboard.js` | Phone keyboard behavior and the app's numeric keypad |
| `js/pdf.js`, `js/pdf-viewer.js` | Certificate PDF, viewer and sharing |
| `js/screens/` | One screen (or group) per file |
| `js/vendor/` | Firebase (bundled with esbuild), pdfmake and pdf.js |
| `firestore.rules`, `firestore.indexes.json` | Security rules and composite indexes |
| `tests/` | Pure tests and rules/actions tests on the emulator |
| `tools/` | Firebase bundle entry, emulator seed, allowlist, icons, fictitious CPFs |

## Run on the computer

Needs Node 20+ and Java (for the Firebase emulators).

```
npm install
npm run emulators   # Firestore and Authentication locally (project demo-mamba-bjj)
npm run seed        # in another terminal: fictitious data and test accounts
npm run serve       # in another terminal: http://localhost:5500/
```

Sign in with one of the test accounts in the emulator's Google window ("Teacher (test)" has a gym with students; "New teacher (test)" shows the onboarding; "Blocked (test)" is not allowlisted). In the browser console, `signInOnEmulator('uid-teacher', 'teacher.test@example.com')` signs in without the window.

On localhost the app always uses the emulators. `?production` in the address uses the real project (do not write to it without permission).

## Tests

```
npm test           # starts the emulators and runs every test
npm run test:pure  # pure tests only, no emulator
```

## First setup of the real project (not done yet)

1. Create a Firebase project (Spark plan) in the Firebase console. Enable **Authentication → Google** and **Firestore** (production mode).
2. Add a **web app** and paste its config into `js/config.js`. It is not a secret.
3. In Authentication → Settings → Authorized domains, add `joao-mambelli.github.io`.
4. Set the project id in `.firebaserc` (`default`), then deploy the rules and indexes: `npx firebase deploy --only firestore:rules,firestore:indexes`.
5. Allowlist the accounts: in Firestore, create `access/{email}` documents (lower case), or put a service account key in `secrets/firebase-admin.json` and run `node tools/allow-email.mjs someone@gmail.com`.
6. Enable GitHub Pages (Settings → Pages → branch `main`, root).

## Publish

- GitHub Pages serves the `main` branch (root).
- On each version, change `VERSION` in `sw.js` together with `APP_VERSION` in `js/ui.js`, so phones download the new files.
- Rules and indexes: `npx firebase deploy --only firestore:rules` / `--only firestore:indexes`.
- Update the Firebase bundle only when the SDK version or the export list changes: `npm run vendor`.

## Credits

- [Inter](https://github.com/rsms/inter) font (SIL Open Font License 1.1, `fonts/LICENSE-Inter-OFL.txt`).
- [pdfmake](http://pdfmake.org/) (MIT), [pdf.js](https://mozilla.github.io/pdf.js/) (Apache-2.0) and the [Firebase](https://firebase.google.com/) SDK (Apache-2.0), in `js/vendor/`.
- Technical base from [mambelli-odontec](https://github.com/joao-mambelli/mambelli-odontec).
