# Business rules

Domain rules **decided with the user**. Anything not here is not decided: ask before building on it. The research with the user is recorded below in rounds; a later round wins over an earlier one.

## Decided (2026-12-13)

- The app is for **BJJ teachers**, to organize their students, gyms, graduations, tournaments and more.
- **Accounts**: teachers sign in with a Google account and register their CPF (unique: one account per CPF).
- **Gyms**: a teacher registers their own gyms or the gyms they work for.
- **Students**: registered by CPF (unique). A student in several gyms, with different teachers, is the same record, shared by those teachers.
- **Access**: for now, only specific emails (allowlist) can use the app. The user will provide the list.
- **Graduation certificates**: the app generates a PDF certificate when a student graduates, to be printed.

## Research, round 1 (2026-12-13)

### First users
- **Two teachers** (fictitious labels here: teacher A and teacher B) and the **app owner**.
- The app owner **does not teach**: they train at a gym where A and B teach. They need access to the app **as a teacher, for debugging**, without being a real teacher of a real gym.
- **Gym X** (where the owner trains): A and B both teach there; **the gym's owner is not an app user**. So a gym can exist in the app with no owner using it.
- **Gym Y**: owned by teacher A, who also teaches at X.

### Priorities
- The most painful problem is **attendance and payments**. Today the teachers **do not track either** (nothing to migrate or imitate).
- Graduations and certificates stay, but come after attendance and payments.

### Attendance
- The **teacher marks** who came, on the phone. Students have no account.
- Attendance is **per class** of a **fixed weekly schedule** (e.g. Mon/Wed 19h Adults).

### Payments
- The app **only records** payments (by hand); it shows who is late. **No money moves through the app.**
- Students pay through **plans** (e.g. monthly, quarterly, yearly, discounts).
- Payments go in **two directions**:
  - **Student → the one who receives**: a teacher who owns the gym sees its payments; a teacher who works at a gym manages **the payments they receive** at that gym.
  - **Gym owner → teachers**: an owner manages what they **pay the teachers** who work at their gym.

### Belts
- ~~Chosen per gym~~: corrected in round 2, the system is **chosen per teacher**.

### Students
- **Teachers only**: students have no access for now.

## Research, round 2 (2026-12-13)

### Gyms whose owner is not in the app (like gym X)
- **Any teacher who works there** can create the gym in the app; its teachers manage its schedule and plans **together**.
- Students pay **the gym's owner**, outside the app. Teachers there **do not record student payments**: only attendance and **their own pay**.

### Plans
- Each **gym** defines its plans (name, price, period).
- A plan covers **specific classes** (e.g. kids only, 2x a week), not necessarily all of them.

### Student payments
- Each student has their **own due day** (e.g. the 10th); after it the payment is late (grace days: not decided).

### Paying teachers
- Any arrangement can happen, and **several per deal**: fixed per month, per class taught, a share of the fees.
- **Each side keeps its own records**: the owner records what they pay (when they are in the app); the teacher records what they receive. The two records are not linked.

### Attendance
- A class records **who taught it** (needed for pay per class) besides the students present.
- **Extra classes** outside the weekly schedule (open mat, seminar, makeup) can be recorded.
- Visitors / trial classes: **not recorded**.

### Students
- **CPF stays required** for every student, children included (a parent's CPF is not accepted in its place).

### Belts
- **Each teacher builds their own belt system** (not each gym): start from a known ready system (IBJJF, CBJJ...) and edit it, or start from scratch.
- Systems differ only in **extra belt colors** (mostly kids' belts) and **degree colors**. The set of possible belt and degree colors is **finite**: the app ships all of them, and a teacher's system is a choice and order among them.
- A student has **one current belt**, shared by all their teachers. A teacher whose system lacks that color still **sees the student's actual belt color** as it is.

### Debug access
- The app owner has an **admin account that sees (and can fix) every gym's data**. Changes are not logged (round 4).

## Research, round 3 (2026-12-13)

### Late payments
- **Grace days are set by the gym** (0 = late right after the due day).
- The app shows **a list of late students**; the teacher handles it. No reminders, no warnings when marking attendance.

### Plans
- Periods: **monthly, quarterly, yearly**.
- **Discounts per student** (family, siblings, scholarship), **free students** who never owe, and a one-time **enrollment fee**.
- Changing plan: the new plan starts **from the next period**, after the current paid one ends.

### Who receives at a gym owned by a teacher
- **Varies per gym**: the gym chooses whether the owner receives every student fee or each teacher receives from their own students.

### Teacher pay
- The app **computes what a teacher is owed** (classes taught from attendance, share from recorded student payments) and the person **can edit** the amount before recording it.

### Admin
- The admin is **fixed in the security rules**. Since no email may be in the repository, the proposal is to use the admin's **Firebase account id (uid)**, an opaque code, not an email: to confirm when the real project exists.

### Gym membership
- In a gym managed by several teachers with no owner in the app, **a teacher can only leave**; nobody removes another. The admin can fix mistakes.

## Research, round 4 (2026-12-13)

### Whose student
- When a gym lets each teacher receive from their own students, **each enrollment names the teacher who receives** that student's payments. It can be changed.

### Share of fees
- A teacher paid by a share gets a share of the payments of **their students** (the enrollments that name them).

### Graduation across belt systems
- A teacher's belt picker **also shows the student's current color**, even if it is not in that teacher's system, and the teacher graduates from it.

### Admin
- **No log** of admin changes: the admin acts like any other account, with access to every gym.

### Order of building
1. **Attendance**: gyms, weekly schedule, classes (including extra ones and who taught), marking students present.
2. **Student payments**: plans, due days, grace days, payments, late list.
3. **Teacher pay**: arrangements, computed amounts, records on each side.
4. **Belts**: per-teacher systems, graduations, certificates.

## Research, round 5 (2026-12-18)

### Attendance
- Students are **registered in specific classes** of the weekly schedule.
- Marking opens **one list, not paged, in alphabetical order**, with the students **registered in that class**. A button at the top (something like "Mostrar todos") shows **all the gym's students in the same list**.
- A student present in a class **outside their plan** can be marked: it is saved, with a small note beside the student.
- **Any teacher of the gym** can correct the attendance of a past class, with no time limit.
- A class can have **several teachers**, and each one counts it as taught. A substitute can be chosen for one day.
- A scheduled class that does not happen is **marked as cancelled, with an optional note**, so it differs from a class nobody marked.

### Confederation registrations
- **Students and teachers** can have **several** registrations. They belong to the person, so every gym sees the same ones.
- An **add button** opens a dropdown: **"CBJJ/IBJJF"**, **"CBJJE"**, **"Outra"**. With "Outra", the user types the **confederation's name**.
- Each registration has a **number** (letters, numbers and symbols allowed, so it uses the phone's keyboard, not the app's numeric one) and an **optional expiry date**.
- At most **one CBJJ/IBJJF and one CBJJE** per person (a used option leaves the dropdown), and **any number of "Outra"**.
- A student's registrations can be added, edited and removed by **any teacher of a gym where the student is enrolled**.

## Research, round 6 (2026-12-19)

- **Language**: the app's screens are in **Portuguese only**. Code and docs stay in English.
- **Joining a gym**: a teacher of the gym **invites by CPF**; the invited teacher sees the invite in the app and accepts.
- **Tournaments**: **results history** (tournaments and medals per student) and **upcoming tournaments** with who will compete (category and weight). The app does not run tournaments (brackets, scores).
- **Also wanted, maybe later**: **reports** (attendance, income, students who stopped coming), **graduation readiness** (classes attended and time at the belt), **student contacts** (phone, guardian, emergency contact, health notes), **lesson plans** (what was taught in each class).

## Research, round 7 (2026-12-19): foundation and privacy

- **Looking up a CPF** that is already registered shows, before enrolling: **full name, age and belt**. Nothing else.
- **Contacts and health notes** (phone, guardian, emergency contact): **one copy per student**, seen only by the teachers of **gyms that have the student**.
- **Name and birth date** can be edited by **any teacher of a gym where the student is enrolled**; every gym sees the change.
- **Consent**: when enrolling, the teacher ticks that the student (or the guardian, for a minor) agreed. The app saves who confirmed, when, and the guardian's name for minors.
- **Deletion on request**: only the **admin** does it. It erases name, CPF, contacts and graduation history; attendance and payments stay as "removed student", so past totals do not change. The person's data can also be **exported** as a file on request.
- **Owner who joins later**: any teacher of a gym **with no owner** can invite them by CPF **as the owner**.
- **Teachers' own confederation registrations**: each teacher manages their own, in their profile.

Consequences for the data model (not implemented):
- The CPF can no longer be the student's id in enrollments, attendance and payments: those records survive a deletion, so they need an internal id that says nothing about the person.
- Firestore rules allow or deny a whole document, never single fields. What the lookup shows, and the contacts and health notes, must be separate documents.

## Still open

- **Confirm**: a student is registered in classes by **any teacher of the gym** (assumed, like the schedule and plans).
- **Pay per class with several teachers**: does each one get the full amount for the class, or is it split?

## Placeholders in the code (NOT decided)

- Belt list and maximum stripes per belt (`BELTS` in `js/model.js`): to become per teacher, from a fixed set of colors (see round 2).
- Certificate layout and texts (`DEFAULT_TEMPLATE` in `js/pdf.js`), and whether gyms use their own art/logo/signature.
- Who may graduate a student; correcting a wrong graduation.
- App texts are still in English: to be translated (see round 6).
- Visual identity (colors, logo, icons are placeholders).

## To research

See `docs/data-model.md`, "Open questions" and "LGPD".
