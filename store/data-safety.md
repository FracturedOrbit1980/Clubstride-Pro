# Data safety — answers for the Play Console form

Match these to what the app does **today**. If a feature changes, revisit.

## Collection and sharing

| Data type | Collected | Shared | Purpose | Optional |
|---|---|---|---|---|
| Email address | Yes | No | Account management, sign-in | Required |
| Name (account holder) | Yes, if provided | No | Account display | Optional |
| Other user-generated content — squad and player names, shirt numbers, positions | Yes | No | App functionality | Required |
| Other user-generated content — attendance marks per player per session | Yes | No | App functionality | Required |
| Photos — player card photo | Yes | No | App functionality | Optional |
| Files and docs — official registration card, image or PDF | Yes | No | App functionality | Optional |

Not collected: location, contacts, calendar, SMS,
call logs, browsing history, search history, app interactions/analytics,
crash logs, diagnostics, device identifiers for advertising, financial info,
health info, messages, audio, device motion. The player card may tilt with
the phone's motion sensor. That reading stays on the device and is not stored.

## Security and handling

- **Encrypted in transit:** yes (HTTPS/TLS to the backend).
- **Encrypted at rest:** data is stored in a managed Postgres service
  (Supabase) with encryption at rest.
- **Users can request deletion:** yes.
  - Deletion URL: https://fracturedorbit1980.github.io/Clubstride-Pro-Web/delete-account.html
  - In-app path: Settings → Delete account.
  - In-app privacy policy: Settings → Privacy policy. The same link is on Sign in and Create an account.
  - Privacy policy URL: https://fracturedorbit1980.github.io/Clubstride-Pro-Web/privacy-policy.html
- **Data sold:** no.
- **Data used for advertising:** no.
- **Data used for personalisation:** no.
- **Committed to Play Families policy:** no — the app is aimed at adult coaches
  and is not child-directed.

## Children's data

The account holder may be an adult coach, a parent, or a player invited by a
manager or linked parent. Most players are minors. The app stores squad names,
attendance, a player photo, and an official registration card. A photo uploaded
by a player stays hidden until a linked parent or the manager approves it. A
parent can remove the photo. Official cards are uploaded only by a coach or
manager of that team and are visible only to that player, linked parents, and
staff of the same team. Photos and cards are stored in private buckets, not
public URLs.

Declare this honestly if Play asks what the user-generated content is: "club
squad, attendance, player photos and registration cards, including records of
minors, entered by coaches, parents and invited players".

## Account deletion scope (what to say if asked)

Deleting an account removes the login, email, name, team memberships and
guardian links. Records written by that account that belong to the club —
squads, players, attendance, feedback with the author detached — are retained
because they belong to the team, not the individual. Sole managers are refused
deletion until they hand the team over, so a squad is never stranded.
