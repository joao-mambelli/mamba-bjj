# Mamba BJJ

PWA for **Brazilian jiu-jitsu teachers** to organize their students, gyms, graduations (belts and stripes), tournaments and more. Teachers sign in with a Google account and register their CPF; they create the gyms they own or join the gyms they teach at; students are registered by CPF in a **registry shared by every gym** (a student in two gyms is one record).

The product research (what exactly to build and for whom) **has not happened yet**. The code in this repository is a runnable technical shell with examples, so the technical solutions do not have to be rediscovered. Anything in it that looks like a business rule (belt list, who edits what) is a placeholder until `docs/business-rules.md` says otherwise.

The stack and most of the UI mechanics come from the owner's other project, **mambelli-odontec** (public: https://github.com/joao-mambelli/mambelli-odontec), where they were tuned on a real Android phone for an elderly user. When something here is unclear, the odontec file with the same role is the reference implementation.

- Repository (public): https://github.com/joao-mambelli/mamba-bjj
- Hosting (planned): GitHub Pages, branch `main`, root.
- Database: Firebase (free Spark plan: Authentication + Firestore). **The real project does not exist yet** (see README, "First setup"). Until then everything runs on the emulators (project `demo-mamba-bjj`).

## Reference files
- `CLAUDE.md` (this one): fixed context and working rules.
- `docs/architecture.md`: the technical solutions, why each one exists and the pitfalls already paid for. Read before changing navigation, history, keyboards, offline writes, the service worker or PDFs.
- `docs/data-model.md`: collections, security rules and the reasons behind them (allowlist, CPF registry, gyms).
- `docs/business-rules.md`: domain rules decided with the user, and the open questions. Check it before changing behavior.
- `README.md`: how to run, test, seed and publish.
- `secrets/` (outside git): private references (service account key, real project info).

## Working rules (asked by the user)
- **Any change to this CLAUDE.md needs the user's approval first.** Claude may suggest (showing the proposed text) and only edits after an explicit "ok".
- **Do as much as possible**: the user prefers to delegate; Claude implements, tests and presents for approval.
- **Ask whenever context is missing**; never invent data or business decisions.
- Writing in **English** (code, comments, commits, docs and app text). App text may become translatable later (pt-BR is likely needed): keep UI strings simple and in one place per screen.
- **Publish only on the user's "publish"**. Implement, test and show; commit + push to `main` (which publishes on GitHub Pages) only after the explicit order. The same for `firebase deploy` (rules and indexes).
- **Big screen changes: design first on a design canvas** (Design artifact) and implement only after approval. On the canvas a screen shows only the app as it is; explanations, comparisons and options go in **sticky notes** beside it, never inside the screens. Each state that needs showing is its own screen.
- **Browser: use the user's Chrome (Claude in Chrome)**, not the built-in browser, to look at the app and the canvas.

## Privacy and security (public repository)
- **No real personal data in the repository**: no names, CPFs, emails, birth dates, photos, generated PDFs, not even in tests, examples, commits or issues. Sample data only fictitious, and CPFs only from `tools/fake-cpf.mjs`.
- **No email in the repository**: access is an allowlist in Firestore (`access/{email}`), managed in the Firebase console or with `tools/allow-email.mjs`.
- CPF is personal data under Brazil's LGPD: never show it whole on screen (`hideCpf`), never put it in a URL that leaves the app, never log it. See `docs/data-model.md`, "LGPD".
- `js/config.js` (Firebase apiKey) **is not a secret** (GitHub's "Google API Key" alert is expected).
- Secrets and local files go in `secrets/` (outside git). A service account key, when it exists, lives in `secrets/firebase-admin.json`: use it on the real database only with the user's authorization each time.
- **Everything written in the published app (or in `localhost?production`) goes to the real database.** Always test on the emulators. Read the real database only with the user's authorization, and never write to it without an explicit request.

## Flow of a change
1. Understand the request; if it touches a business rule, check `docs/business-rules.md` and ask what is missing. Relevant visual change → canvas first.
2. Implement (plain HTML/CSS/JS, ES modules, no build step). Pure rules in `js/rules.js` and `js/model.js`; writes in `js/actions.js` (one batch per action, works offline); reads in `js/data.js`; screens in `js/screens/`.
3. **Bump the version**: `VERSION` in `sw.js` (`mamba-bjj-vN`) together with `APP_VERSION` in `js/ui.js` (N). A new file in `js/` goes into the `FILES` list in `sw.js`.
4. Tests: `npm test` (starts the emulators; if they are already running the ports are taken, run the tests against the running ones with `npm run test:pure` or by setting `FIRESTORE_EMULATOR_HOST`). New test for each new rule. Changed `firestore.rules` → test in `tests/firestore.test.mjs`.
5. Check in Chrome with the emulators (README: `npm run emulators`, `npm run seed`, `npm run serve`). Use a phone-sized viewport and read the console. Android keyboard behavior, sharing and gestures are only confirmed on the phone: say so clearly.
6. Present to the user what changed and what was not tested.
7. On "publish": commit (message "Version N: …"), push to `main`, check that GitHub Pages already serves `sw.js` with `mamba-bjj-vN`.

## Interface guidelines (placeholder until the user decides)
Inherited from odontec, where the user was elderly; confirm with the user which ones stay for BJJ teachers:
- Big buttons, short and direct texts, confirmation sheets (sliding up) for important actions.
- **No "saved successfully" messages**; the sign that something happened is "Loading", shown for **at least 500 ms** on every write and on pull-to-refresh (`MIN_LOADING` in `js/app.js`).
- Numeric fields (CPF, dates, phones, amounts) use the **app's keyboard** (`js/numeric-keyboard.js`), not the phone's: `type="text"` with `inputmode="none"` and `data-keypad="<mask>"` (`type="tel"` makes Android open its own keyboard too).
- Names and similar fields in **upper case** (class `upper`).
- Android back always works (hash routes; sheets, keyboard and viewer are popups in the history). With unsaved changes, back asks "Discard changes?".
- Animations respect "reduce motion".
- Colors are placeholders (`--primary #1F4E79`, header `#DCE6F2`); the Android status bar (`theme-color`) follows "Loading", sheets and the offline banner.
