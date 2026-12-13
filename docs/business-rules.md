# Business rules

Domain rules **decided with the user**. Anything not here is not decided: ask before building on it. The research step (problems BJJ teachers have, what to build first) has not happened yet; its findings and decisions go here.

## Decided (2026-12-13)

- The app is for **BJJ teachers**, to organize their students, gyms, graduations, tournaments and more.
- **Accounts**: teachers sign in with a Google account and register their CPF (unique: one account per CPF).
- **Gyms**: a teacher registers their own gyms or the gyms they work for.
- **Students**: registered by CPF (unique). A student in several gyms, with different teachers, is the same record, shared by those teachers.
- **Access**: for now, only specific emails (allowlist) can use the app. The user will provide the list.
- **Graduation certificates**: the app generates a PDF certificate when a student graduates, to be printed.

## Placeholders in the code (NOT decided)

- Belt list and maximum stripes per belt (`BELTS` in `js/model.js`).
- Certificate layout and texts (`DEFAULT_TEMPLATE` in `js/pdf.js`), and whether gyms use their own art/logo/signature.
- Who may edit a shared student's data; who may graduate a student; correcting a wrong graduation.
- How a teacher joins an existing gym.
- App language(s): code and current texts are in English; Portuguese UI is likely needed.
- Visual identity (colors, logo, icons are placeholders).

## To research

See `docs/data-model.md`, "Open questions" and "LGPD".
