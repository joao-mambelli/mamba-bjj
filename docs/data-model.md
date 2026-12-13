# Data model and security rules

Firestore collections, the rules that protect them (`firestore.rules`) and why. Tested in `tests/firestore.test.mjs`.

## Decided with the user (2026-12-13)

- Teachers create accounts with a **Google email** and register their **CPF**.
- A teacher registers **their own gyms** or the **gyms they work for**.
- Teachers register students **by CPF**, and **the CPF is unique**.
- A student who trains in several gyms, with different teachers, is **one shared record** used by all of them.
- **For now, usage is locked to specific emails** the user will provide later.

## Collections

| Path | Content | Who |
|---|---|---|
| `access/{email}` | Allowlist: the document existing lets that Google account in. `{ note, addedAt }` | Written only by the admin (console or `tools/allow-email.mjs`). An account reads only its own entry. |
| `users/{uid}` | Teacher account: `{ name, cpf, createdAt }` | Created once by the account itself, together with the CPF claim. CPF never changes. |
| `people/{cpf}` | **The registry of people** (students and teachers), document ID = CPF digits: `{ cpf, name, birthDate, belt, stripes, lastGraduation, userUid, createdBy, createdAt }` | Any allowed account **gets by exact CPF**; nobody can list it. |
| `people/{cpf}/graduations/{id}` | Graduation history (belongs to the person, follows them between gyms): `{ belt, stripes, date, from, gymId, gymName, teacherUid, teacherName, createdAt }` | Created by a member of a gym where the person is enrolled, together with the rank change. Never edited or deleted. |
| `gyms/{gymId}` | `{ name, city, members: { uid: 'owner' \| 'teacher' }, memberUids: [uid], createdBy, createdAt }` | Read by members (queries must filter `memberUids array-contains uid`). Created with the creator as the only owner; edited by owners. |
| `gyms/{gymId}/enrollments/{cpf}` | The student in this gym: `{ cpf, name, belt, stripes, search, since, active, addedBy, leftAt? }` | Read and written by the gym's members. Never deleted (`active: false`). |

## Key decisions

- **CPF as document ID** makes uniqueness free: two "creates" of the same CPF cannot both succeed. Validation of the check digits is done in the app (`validCpf`); the rules check the format (11 digits).
- **Account ↔ CPF claim**: `users/{uid}.cpf` and `people/{cpf}.userUid` are written in the same batch, and each rule checks the other with `getAfter`. A CPF already linked to an account cannot be claimed by another one. A teacher previously registered as a student (by their own teacher) links to the existing record and keeps their history.
- **Belt changes only with a graduation record**: updating `belt`/`stripes` on a person requires a new `lastGraduation` id whose document is created in the same batch (`existsAfter` and not `exists`). The history can be trusted. On creation the current belt is free, since students arrive already graduated elsewhere.
- **Copies for lists**: the enrollment keeps a copy of name and rank (`name`, `belt`, `stripes`, `search`) so a gym's list can be sorted, searched and paged without reading every person. The person document is the truth. A change made in one gym updates that gym's copy only; **other gyms' copies get stale** until refreshed. Options for later: refresh the copy when a student screen is opened, or keep `people/{cpf}.gyms` to update all copies in the batch.
- **Nothing is deleted**: leaving a gym is `active: false`; graduations are immutable. Corrections (a graduation recorded by mistake) are an open question.

## LGPD (Brazil's data protection law): points to settle

CPF, name and birth date (often of **minors**) are personal data. Before real use, decide with the user:
- **Legal basis and consent**: who agrees to the registration (the student, or a guardian for minors), and how it is recorded.
- **Lookup by CPF**: today any allowed teacher who knows a CPF can read that person (name, birth date, rank). That is what makes the shared registry work, but it is also a disclosure. Alternatives: require the student's consent/approval to join a gym; return only a minimal "exists" until enrolled; move lookup to a server function (needs the paid plan).
- **Who may edit shared data** (name, birth date): any teacher of any gym where the person is enrolled? Only the creator? The person themself (if they get an account)?
- **Right to deletion/portability**: a way to export and to remove a person's data on request.
- Never show the CPF whole (`hideCpf`), never in URLs that leave the app, never in logs or analytics.

## Open questions about the model

- How a teacher **joins an existing gym**: invite by the owner (by the teacher's CPF or email), request + approval, invite link/code? The rules already allow an owner to add members.
- Roles inside a gym beyond owner/teacher (assistant, front desk)? Several owners?
- Do **students** get accounts (see their own history, certificates, sign up for tournaments)?
- Tournaments, attendance, payments, schedules: to be modeled after the research.
- Belt system details (kids belts, age rules, minimum time per belt, black belt degrees, coral belts): `js/model.js` has a placeholder list.

## Indexes

`firestore.indexes.json` has the composite indexes for the students list (`active` + `name`, and `active` + `search` + `name`). The emulator does not need them; production does (`npx firebase deploy --only firestore:indexes`). A query without its index fails in production with a link to create it.
