# Product

<!-- impeccable:product-schema 1 -->

## Platform

android

## Users

Anyone who wants to organize their day: to-dos, appointments, a weekly class
or activity schedule, and notes. Not limited to students; the class schedule
is one of the jobs, not the audience. They open it many times a day, mostly on
the phone, and also sit down with it on a desktop.

## Product Purpose

Planner keeps tasks, the weekly schedule, events with reminders and notes in
one place, so nobody has to jump between a calendar, a to-do app and a notes
app. Success: a person plans and checks their day in Planner alone, online or
offline, on any of their devices.

## Positioning

- **Everything in one place:** tasks (with statuses, subtasks, tags, lists and
  countdown timers), weekly class schedule, calendar events with day-count
  reminders, and notes, in one app.
- **Works without internet:** offline first. Everything is saved on the device
  and syncs when there is a connection. It also works without an account
  (guest mode); signing in later moves the guest data into the account.
- **Built around the weekly class schedule:** the recurring week (classes,
  activities) is a first-class view, not a generic calendar.
- **Cross-platform native apps, Linux included:** Android app, native desktop
  app (Linux, Windows, macOS) and a web app, all with the same screens and
  data.

## Operating Context

- Android phone: quick checks and edits through the day; notifications for
  event reminders (the day before and the same day).
- Desktop app: longer planning sessions in a wide window; screens spread out
  (week timetable, month plus day, task columns).
- Web app (Vercel): access from any browser with an account.
- Spotty or no connectivity is normal; nothing may depend on being online.

## Capabilities and Constraints

- Clients: `native-client/` (React Native, Android), `desktop/` (Tauri 2
  rendering the same React Native code through react-native-web), `web/`
  (SvelteKit). Backend in Go with PostgreSQL; clients sync through an outbox.
- One design language, the same on every platform. No per-OS restyling.
- Plans: a Free plan with storage limits enforced by the server and mirrored
  by the app in guest mode.
- Terminology (Spanish UI): Panel, Tareas, Calendario, Horario, Notas,
  Configuración; "Recordar en inicio" for event reminders.
- Desktop installers are unsigned.

## Brand Commitments

- Name: Planner.
- Language: Spanish by default, English available. Spanish copy addresses the
  person with **tú**, never voseo (no "borrá", "revisá").
- Logo: rounded square with a "P" and a check mark
  (`native-client/src/presentation/components/atoms/Logo.tsx`).

## Evidence on Hand

- Screenshots: `planner-dashboard.png`, `planner-task-detail.png`.
- No testimonials, user counts, pricing pages or press exist. Do not invent
  them.

## Product Principles

1. One place for the whole day: a new feature joins the existing views instead
   of becoming a separate tool.
2. Offline is the normal case: every action works and is kept without a
   connection or an account.
3. The same product everywhere: a person moving between phone, desktop and
   web finds the same screens, words and behavior.
4. Glanceable first: the next thing due, today's classes and days left read at
   a glance before any tapping.

## Accessibility & Inclusion

- Screen reader support (TalkBack): every control has a spoken label and role.
- Touch targets at least 44 dp.
- Selection never shown by color alone.
