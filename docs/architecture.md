# Architecture and technical solutions

This is the playbook of the technical solutions. They come from **mambelli-odontec** (public repo: https://github.com/joao-mambelli/mambelli-odontec), where each one was paid for with a bug on a real Android phone. The "Origin" column points to the odontec file, which is the most complete reference implementation.

## Overview

```
Phone (installed PWA, served by GitHub Pages)
   ├─ Firebase Authentication: Google sign-in (once per device)
   ├─ Cloud Firestore: all data, with a copy on the device (offline reads and queued writes)
   └─ pdfmake / pdf.js: PDFs generated and shown on the device (nothing stored on a file server)
```

| Decision | Why |
|---|---|
| **No build step**: plain HTML, CSS and JS ES modules served as they are | Nothing to install to publish; GitHub Pages serves the repo root; the code that runs is the code you read. Third-party code is copied into `js/vendor/`. |
| **No backend of our own** | The free Firebase plan (Spark) gives Authentication + Firestore. All server-side protection is in `firestore.rules`. Cloud Functions need the paid plan: avoid designs that need them (see "When the free plan is not enough"). |
| **GitHub Pages** | Free static hosting with HTTPS (required for PWA and service worker). Publishing = pushing to `main`. |
| **Firestore persistent cache** | The app works offline: reads come from the device, writes are queued and sent later. |
| **PDFs on the device** (pdfmake to create, pdf.js to show) | No storage costs, no server; the file goes straight to the Android share sheet (WhatsApp, Drive, print). |

## Files

| File | Role | Origin (odontec) |
|---|---|---|
| `index.html` | Page shell: `#banner` (offline) and `#screen`; swaps the manifest on localhost | `index.html` |
| `js/app.js` | Router, history, animations, gestures (pull-to-refresh, swipe tabs), sign-in, start | `js/app.js` |
| `js/ui.js` | Escaping, icons, header, bottom bar, sheets, "Loading", status bar color, popups in the history, unsaved-changes guard, required fields | `js/ui.js` |
| `js/firebase.js` | Firebase init: auth persistence, Firestore cache, emulators | `js/banco.js` |
| `js/config.js` | Public Firebase config; emulators on localhost | `js/config.js` |
| `js/data.js` | Reads: per-route loaders, live listeners, paging, offline fallbacks | `js/dados.js` |
| `js/actions.js` | Writes: one batch per action, commit with a server wait, late errors | `js/acoes.js` |
| `js/model.js` | Domain validation and derived fields (pure) | `js/modelo.js` |
| `js/rules.js` | Pure helpers: masks, CPF, dates, search terms, colors | `js/regras.js` |
| `js/keyboard.js` | Phone keyboard that closes easily; upper-case fields | `js/teclado.js` |
| `js/numeric-keyboard.js` | The app's own numeric keyboard | `js/teclado-valor.js` |
| `js/pdf.js` | pdfmake loader, fonts, template filler, certificate | `js/gerar-pdf.js`, `js/pdf-certificado.js` |
| `js/pdf-viewer.js` | pdf.js viewer and Web Share | `js/telas/arquivos.js` |
| `js/screens/*.js` | One screen (or group) per file | `js/telas/*.js` |
| `sw.js` | Service worker, network-first | `sw.js` |
| `firestore.rules` | All server-side protection | `firestore.rules` |
| `tools/` | Vendor bundle, emulator seed, allowlist, icons, fake CPFs | `ferramentas/` |
| `tests/` | `node:test`, with the Firebase bundle swapped for the Node SDK | `testes/` |

## Screens and routing

- Routes are the URL hash (`#/students`, `#/student/<cpf>`): Android back and the browser history work with no extra code, and the installed app reopens where it was.
- `ROUTES` in `app.js` maps a regex to a screen function `screen({ id, params, root })`. It draws into `root` and returns `{ parent, changed }`:
  - `parent`: where the header back button goes when there is no app history behind (e.g. the app opened on a deep link).
  - `changed()`: true when the form has unsaved changes. The router then guards Android back and the header back with "Discard changes?".
- Before drawing, `draw()` calls `data.loadRoute(path, params)` so screens read synchronously from memory. If loading takes over 250 ms, "Loading" covers the screen.
- **Main tabs** (`TABS` in `ui.js`): screens with the bottom bar. Changing tabs slides sideways in bar order, with the bar standing still and its highlight moving. Each tab remembers its route and scroll (`tabMemory`), and tapping the current tab resets it.
- Screens are re-rendered with `innerHTML` + listeners (no framework). Always `esc()` data from the database.

## Android back and the history

This is the most delicate part. Read before changing `go()`, `back()`, `onPopState()` or `registerPopup()`.

1. **Each history entry has a position** (`history.state.pos`). Comparing positions in `popstate` tells back from forward (back = slide to the right) and restores that entry's scroll.
2. **Popups** (sheets, app keyboard, PDF viewer, "Loading", the unsaved-changes guard) must close on Android back instead of leaving the screen:
   - With **CloseWatcher** (Chrome for Android) the popup gets a watcher and **no history entry**: back becomes a "close" request, and Chrome shows no page-change animation.
   - Without it, the popup gets an extra history entry at the same URL; closing it by itself (button, tap outside) undoes the entry with `history.back()`, counted in `pendingBacks` so the resulting `popstate` is ignored.
3. **Chrome's "skip on back" rule**: entries created by `pushState` **without a user tap since the previous entry** are skipped by back. Since the app is one document, back would close the whole app. So `ui.js` tracks real taps (`hasActivation`). Without a tap (e.g. swiping between tabs), the app **reuses the entry ahead** (`forwardReusing`) or replaces the current one. Swipes do not count as taps (and the Android back gesture reaches the page as an edge swipe).
4. **"Loading" blocks back**: CloseWatcher with `cancel` prevented, plus a Navigation API `navigate` listener that cancels user-initiated traversals, plus a `popstate` lock as the last fallback. Only **user** traversals are canceled: the app's own `history.back()` must go through, or the app waits forever.
5. **go(route, { replace })** replacing with a screen already right behind in the history goes **back** to it instead (avoids "the same screen twice" needing two backs).
6. **Main tabs and back**: on a main screen with an app screen behind, a CloseWatcher catches back and the app changes the screen itself, sliding in bar order (Chrome's own back animation would always go left). Tabs changed by swiping keep a per-entry stack (`swipedTabs`) so back returns to them.
7. Never call `history.pushState` directly from a screen: use `go()`, `back()` and `registerPopup()`.

## Gestures

- **The document never scrolls** (`body { position: fixed }`, `#app { overflow: clip }`, plus `undoScroll()`): only inner areas (`main`, `.sheet`) scroll. That keeps the header and bar stable with the keyboard open. It also means Chrome's pull-to-refresh does not exist, so the app has its own.
- **Pull-to-refresh**: only on main screens with changing data, only when the touched scroller is at the top. Exponential resistance (~290 px of finger), the symbol jumps to the center like a magnet when ready (with a light vibration), and "Loading" takes over in the same spot.
- **Swipe between tabs**: decides sideways vs scroll after 10 px; the neighbor tab is rendered as a preview (`.tab-preview`) as it was left; 1/4 of the width or a flick changes tabs. It is ignored near the screen edges (Android back gesture), over inputs, over horizontal scrollers, and with unsaved changes.
- **Long press** opens no browser menu, except in text fields (copy/paste).

## Keyboards

- `keyboard.js`: Enter closes the keyboard in single-line fields; tapping outside, swiping or Android back blur the field. Android closes its keyboard on back without telling the page, so the visual viewport growing back is the signal.
- Upper-case fields (`class="upper"`) convert while typing, **but not during IME composition** (Gboard suggestions): converting mid-composition duplicates letters. It converts on `compositionend`.
- `numeric-keyboard.js`: fields with `data-keypad="<mask>"` use the app's keypad (big keys, Clear, Done, value preview). Pitfalls:
  - Use `type="text" inputmode="none"`. **`type="tel"` makes Android open its numeric keyboard together with ours.**
  - Android does not hide an open phone keyboard when focus moves to an `inputmode="none"` field. Coming from a text field, the app blurs, waits for the phone keyboard to go down (viewport grows, max 400 ms), then focuses again.
  - Keys never take focus (`preventDefault` on pointerdown), so the caret stays in the field. A key goes in at the caret and the mask is redone keeping the caret after the same digit (`typeDigit` + `caretPosition`, unit-tested).
  - The keypad is a popup: Android back closes it.

## Reads (`data.js`)

- `readDoc` / `readQuery`: from the server when online, falling back to the device copy on error; offline only from the copy (an `Offline` error when not cached). `permission-denied` is never swallowed: it means "not allowed", and the app shows the sign-in screen with the account.
- Live listeners (`onSnapshot`) only for small, always-needed data (profile, gyms). Lists are read on demand and **paged** (20, `startAfter`, infinite scroll with IntersectionObserver).
- **Search by prefix of any word**: each document stores `search` (all prefixes of all words, accent-free) and the query uses `array-contains`. It needs a composite index per filter combination (`firestore.indexes.json`; odontec generates them with a script once the combinations multiply).
- `version` / `markForReload()`: writes and pull-to-refresh invalidate the cached list.

## Writes (`actions.js`)

- **One batch per action** with everything that changes together (e.g. graduation record + person's rank + gym's copy). Batches work offline. **Transactions do not**, so avoid them in user flows.
- `commit()` waits up to 4 s for the server: an error shows on the spot. After that, or offline, the screen moves on and a later refusal is reported through `onLateError` ("a change made offline was refused and undone").
- Actions run through `run(name, params)`. The app wraps them to show "Loading" for at least 500 ms (there are no "saved" messages: "Loading" is the feedback).
- Invariants that matter are **re-checked by the rules** using `getAfter`/`existsAfter` (state after the batch). Examples: the CPF claimed together with the profile, and the belt changing only with a new graduation record. In odontec the same technique guarantees sequential order numbers without a server.
- Validation errors are `ValidationError` with a user-facing message; screens call `attempt(() => run(...))`, which shows any error in a sheet.

## Service worker and versions

- **Network first** with `cache: 'no-cache'`: GitHub Pages sends `max-age=600`, and without revalidation the phone could mix new and old files right after a publish.
- Pre-cache list `FILES` in `sw.js`: **every new file in `js/` must be added**. The big, rarely used libraries (pdfmake, pdf.js, PDF fonts) are cached on first use instead.
- `VERSION` in `sw.js` and `APP_VERSION` in `ui.js` go up together on every publish. When a new worker takes over, the page reloads once (`controllerchange`).
- `manifest-test.webmanifest` on localhost: the test app installs as "Mamba BJJ TEST", apart from the real one.

## PDFs

- **pdfmake** creates the PDF on the device. It is loaded on demand (~900 KB). The Inter font goes in as `.woff` (pdfmake does not read `.woff2`). Characters the font lacks (e.g. superscript `⁰` from the phone keyboard) are swapped by `textForPdf`, or they print as boxes.
- **Template-driven certificates**: a template is `{ page, font, art (SVG with {{placeholders}}), fields: [{ text, x, y, width, size, bold, align, color }] }`. `certificateDefinition()` places each field as a 1-cell table at an absolute position. The default template is generic and lives in the code. Gym-specific art, logos and signatures must live **in Firestore**, never in the public repo. In odontec, images are stored as `imagens/{sha256}` documents (content-addressed, create-only, data URL under the 1 MiB doc limit), and templates point to them by hash.
- PNG quirk: pdfmake garbles some PNGs (e.g. 2-bit palette). Redraw uploaded images on a canvas into a plain RGBA PNG (`pngComum` in odontec's `gerar-pdf.js`).
- **pdf.js viewer**: loaded on demand, renders pages to canvas at 2× density (sharp pinch-zoom), and is a popup (Android back closes it).
- **Sharing**: Web Share API with files. Android opens the share sheet only right after a tap. If generation took too long, a "File ready → Share" sheet asks for a new tap. Pre-generate when possible. Browsers without file sharing download the file.
- odontec also keeps a **snapshot of every shared document** (the printed data + image versions), so an old version can be regenerated and the app can warn when the data changed after sharing. Reuse that design if certificates need an audit trail.

## Android status bar

`theme-color` is recomputed by a MutationObserver whenever sheets, "Loading", the viewer or the offline banner come or go: base color (header, offline banner, plain background) blended with each dark layer's opacity (`blendColor`). It looks like part of the app instead of a fixed bar.

## Tests

- `node:test`, no framework. `tests/register.mjs` installs a module hook that swaps `js/vendor/firebase.js` (the browser bundle) for `tests/firebase-node.mjs` (same exports from the Node SDK). So **the app's own `data.js` and `actions.js` run in the tests** against the emulator.
- `@firebase/rules-unit-testing` for rules: `assertSucceeds` / `assertFails` per user context, `withSecurityRulesDisabled` to arrange data.
- Pure modules (`rules.js`, `model.js`, the pure part of `pdf.js`) must not touch the DOM at import time.
- Keep `tools/firebase-vendor.mjs` and `tests/firebase-node.mjs` export lists identical. After changing them: `npm run vendor`.

## Emulators

- Project id `demo-mamba-bjj` (the `demo-` prefix means no real project is ever touched). On localhost the app always uses the emulators; `?production` forces the real project (never write to it without permission).
- `window.signInOnEmulator(uid, email)` signs in without the Google popup (the emulator accepts unsigned tokens): used to check the app in the browser.
- `npm run seed` writes fictitious data and accounts (teacher with gym, new teacher, blocked account).

## When the free plan is not enough

Spark has no Cloud Functions, no Storage (new projects), and daily quotas (50k reads, 20k writes). Designs to prefer:
- Derived data written in the same batch by the client and enforced by rules (instead of triggers).
- Counters/aggregates incremented with `increment()` in the batch (odontec's yearly statistics).
- Images as small data-URL documents (instead of Storage).
- If something truly needs a server (sending emails, payments, cross-gym aggregation, CPF lookup with stronger privacy), that is a decision for the user: Blaze plan + Functions, or another backend.
