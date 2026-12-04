# Where’z The Vibe

A geosocial events app for South Africa. People find what’s happening near them, get a QR ticket, are scanned in at the door, and rate the vibe afterwards. Hosts create events, sell tickets, boost them to people nearby, run the door with their own team, and see feedback.

The pilot area is **Braamfontein, Johannesburg**. The app is an **MVP**: built with Expo (React Native), running in the browser as a web app on Netlify, with Supabase as the backend.

**Contents**

1. [Status at a glance](#1-status-at-a-glance)
2. [How it fits together](#2-how-it-fits-together)
3. [The layers in detail](#3-the-layers-in-detail)
4. [How each feature works](#4-how-each-feature-works)
5. [Data model](#5-data-model)
6. [Security rules](#6-security-rules)
7. [Setup: Supabase](#7-setup-supabase)
8. [Setup: Netlify](#8-setup-netlify)
9. [Working on the code](#9-working-on-the-code)
10. [Testing](#10-testing)
11. [Configuration reference](#11-configuration-reference)
12. [Outside services and their limits](#12-outside-services-and-their-limits)
13. [Troubleshooting](#13-troubleshooting)
14. [Project layout](#14-project-layout)
15. [What’s next](#15-whats-next)

---

## 1. Status at a glance

| Area | State |
| --- | --- |
| Web app on Netlify (phone browser, Add to Home Screen) | Live |
| Email sign-in with a code | Live |
| Discover: map, list, search, filters, events within 100 km | Live |
| Tickets: get tickets, QR code, capacity limits, sold-out | Live, **no payment yet** (tickets are issued straight away) |
| Host: create, edit, cancel, cover photo, map pin + address search, several ticket types | Live |
| Door: scanner, door-team links for staff, live check-in count | Live |
| Vibe Boost (R50 / R80 / R120 for 3 / 6 / 12 h) | Live, **no payment yet** |
| Rate the vibe + host vibe report | Live |
| Notifications | Sample screen only (demo mode); real push comes later |
| Payments, refunds, payouts | Not built (Phase 2) |
| Native iPhone / Android apps | Code is ready; not built or published |

### Two modes

The same code runs in one of two modes, decided when the site is built:

- **Live mode:** real accounts and data in Supabase. Used when the Supabase URL and publishable key are set (see [Configuration](#11-configuration-reference)).
- **Demo mode:** sample events in the browser only, reset on reload; any email and any 6–8 digit code signs you in. Used when the keys are missing. Handy for showing the app without touching real data.

The Profile tab says which mode you're in.

---

## 2. How it fits together

```mermaid
flowchart TB
  subgraph Phone["Phone or laptop browser"]
    UI["Screens<br/>src/app"]
    C["Shared components<br/>src/components"]
    S["Store hooks<br/>src/lib/store"]
    L["store/live<br/>(Supabase APIs)"]
    D["store/demo<br/>(sample data)"]
    UI --> C
    UI --> S
    S -->|keys set| L
    S -->|no keys| D
  end

  subgraph Supabase
    A["Auth<br/>email code sign-in"]
    DB["Postgres + PostGIS<br/>tables, rules (RLS), functions"]
    ST["Storage<br/>event-photos bucket"]
  end

  L --> A
  L --> DB
  L --> ST

  NET["Netlify<br/>builds and hosts the site"] -.serves.-> Phone
  OSM["OpenStreetMap tiles<br/>(map pictures)"] -.-> C
  PH["Photon<br/>(address search)"] -.-> C
  SMTP["Email sender (SMTP)<br/>sends sign-in codes"] -.-> A
```

In one sentence: **screens** call the **store**, the store talks to **Supabase**, and **the database itself enforces every rule** (who can see, buy, scan, edit, rate). The app is only a window onto those rules, so a tampered app can't break them.

---

## 3. The layers in detail

### 3.1 Screens (`src/app`)

Expo Router turns every file in `src/app` into a page with its own web address.

| Address | File | What it is |
| --- | --- | --- |
| `/onboarding` | `onboarding.tsx` | Email → code → name and interests |
| `/` | `(tabs)/index.tsx` | Discover: map, search, filters, events near you |
| `/tickets` | `(tabs)/tickets.tsx` | Your tickets, upcoming and past |
| `/host` | `(tabs)/host.tsx` | Your events, "You're on the door for", and the create form |
| `/profile` | `(tabs)/profile.tsx` | Name, email, stats, location note, sign out |
| `/event/<id>` | `event/[id].tsx` | Event page: photo, details, ticket types, sold-out/cancelled states |
| `/checkout/<id>?tier=<tierId>` | `checkout/[id].tsx` | Pick how many tickets (1–6), confirm |
| `/ticket/<id>` | `ticket/[id].tsx` | QR ticket, directions, rate button after scan-in |
| `/rate/<eventId>` | `rate/[id].tsx` | Stars, tags, comment |
| `/notifications` | `notifications.tsx` | Notifications (sample in demo mode) |
| `/host/<id>` | `host/[id]/index.tsx` | Host dashboard: sales, edit, cancel, Vibe Boost, door team, guest list |
| `/host/<id>/edit` | `host/[id]/edit.tsx` | Edit an event (same form as create) |
| `/host/<id>/scanner` | `host/[id]/scanner.tsx` | Door scanner (camera + typed code) |
| `/host/<id>/report` | `host/[id]/report.tsx` | Vibe report: ratings, tags, comments |
| `/door/<id>?code=<code>` | `door/[id].tsx` | Join an event's door team from the host's link |

`_layout.tsx` at the top decides what you can open: signed-out people only see onboarding (and door links); signed-in people see everything else. `(tabs)/_layout.tsx` draws the bottom tab bar and, right after sign-in, finishes any link you opened while signed out (for example a door link).

### 3.2 Shared components (`src/components`)

| File | Purpose |
| --- | --- |
| `ui.tsx` | Building blocks: text, screen, header, card, buttons, chips, badges, cover photo, banner, messages, text box, labelled field, search box, list row |
| `ConfirmBox.tsx` | "Are you sure?" inside the page (cancel an event, confirm a boost) |
| `Icon.tsx` | The app's line icons (drawn in code, no icon font) |
| `EventCard.tsx` | Event card on Discover (photo, distance, time, price, rating) |
| `EventRow.tsx` | Event row in the Host and Tickets lists |
| `EventMap.tsx` / `EventMap.web.tsx` | Discover map. Phones use Apple/Google Maps; the browser uses Leaflet |
| `MapTiles.web.tsx` | The map pictures for the browser (OpenStreetMap, darkened) |
| `PinPicker.tsx` / `PinPicker.web.tsx` | Map for placing the event pin (tap or drag) |
| `AddressSearch.tsx` | Venue/address field with suggestions as you type |
| `event-form/` | Create/edit form, one file per part: `EventForm` (puts it together and saves), `PhotoField`, `ScheduleFields`, `LocationFields` (+ the pin warning), `TierEditor`, and `useEventLocation` (keeps address, area and pin in step; checks the pin before saving) |
| `host/` | The host dashboard's cards: `SalesStats`, `BoostCard`, `DoorTeamCard`, `GuestList` |

Files ending in `.web.tsx` are used in the browser; the plain `.tsx` file is used in native phone apps.

### 3.3 The store (`src/lib/store/`)

`types.ts` defines what the app can do, split by job so each screen sees only what it needs:

| Hook | Slice | Used for |
| --- | --- | --- |
| `useAuth()` | `AuthSlice` | Sign-in, profile, demo/live mode |
| `useLocationInfo()` | `LocationSlice` | Where you are, how precise, distance to an event |
| `useEvents()` | `EventsSlice` | Discover, loading events by id |
| `useTickets()` | `TicketsSlice` | Your tickets, buying, rating |
| `useHosting()` | `HostingSlice` | Your events: create, edit, cancel, photo, Vibe Boost, ratings |
| `useDoor()` | `DoorSlice` | Scanning, guest lists, door teams |

Two implementations provide all of it, chosen once at start-up in `index.tsx`:

- `live/` talks to Supabase. `LiveStoreProvider.tsx` holds what the screens show; the calls live in one small API per job (`authApi`, `eventsApi`, `ticketsApi`, `hostingApi`, `doorApi`, `mediaApi`), `mappers.ts` turns database rows into app types, and `result.ts` turns errors into readable messages. It decides no rules itself; the database does.
- `demo/` does the same things in memory with sample data, using the same rules (`lib/domain.ts`), so it can stand in for live mode anywhere.

Screens never import Supabase or an implementation.

### 3.4 Helpers (`src/lib`)

| File | Purpose |
| --- | --- |
| `domain.ts` | The app's rules as plain functions: boosted, cancelled, ended, tickets left, sold out, ticket-type rules, purchase limits, sales and payout, Discover order |
| `eventDraft.ts` | The event form's data: day choices, start and end from the chosen times, ticket types as typed |
| `geocode/` | Address search behind a `Geocoder` interface; `photon.ts` is today's provider |
| `supabase.ts` | Creates the Supabase connection from the two keys; turns technical errors into plain messages |
| `useLocation.ts` | Asks for your location, keeps it up to date, reports how precise it is |
| `useAsyncAction.ts` | Busy flag + error message for any button that calls the server |
| `otp.ts` | The sign-in code: length, finding it in copied text, reading the clipboard |
| `codes.ts` | Random ticket and door codes (demo mode) |
| `geo.ts` | Distance between two points |
| `photo.ts` | Pick, crop and shrink a cover photo |
| `share.ts` | Share sheet, or copy the link where there isn't one |
| `format.ts` | Dates, times, rand amounts, distances |
| `errors.ts` | The message to show for an error |
| `useEvent.ts` | Loads an event that isn't in memory yet (e.g. opened from a link) |
| `pendingRedirect.ts` | Remembers a link to finish after sign-in |

`src/config.ts` holds the settings: default boost prices, the 7% commission, the 100 km radius, Braamfontein's position, rating tags and event types. `src/data/types.ts` holds the shapes of events, tickets, ratings, etc.; `src/data/sample.ts` holds the demo data. `src/theme.ts` holds colours, fonts and spacing.

### 3.5 Backend (`supabase/`)

| Part | What it does |
| --- | --- |
| **Auth** | Email sign-in with a one-time code. A new account gets a profile automatically. |
| **Postgres + PostGIS** | Tables for profiles, events (with a map point), ticket types, tickets, boosts, ratings, door staff. PostGIS finds events within a distance quickly. |
| **Row-level security (RLS)** | Rules on every table saying who may read or change which rows. |
| **Functions** | Anything that must be checked or done in one safe step (buying, scanning, boosting, rating, door team) is a database function the app calls. |
| **Storage** | `event-photos` bucket for cover photos. |

`migrations/0001_init.sql` creates the base; `0002_phase1_finish.sql` adds photos, editing rules and door teams; `0003_boost_options.sql` keeps Vibe Boost prices in a table that the app and the database both read. `seed.sql` adds sample events. `tests/` checks the rules.

### 3.6 Hosting (Netlify)

Netlify builds the site from GitHub (`netlify.toml` runs `scripts/build-web.mjs`: `expo export --platform web` → `dist`, plus `dist/version.json` stamped with the commit) and serves it. `public/_headers` stops the app shell and `version.json` being cached. `public/_redirects` makes every address load the app, so links like `/event/<id>` work when opened directly. `public/index.html` adds the Home Screen icon, theme colour and map styling.

---

## 4. How each feature works

### Sign-in

1. You enter your email; Supabase emails an 8-digit code (the email template shows `{{ .Token }}`) and a sign-in link.
2. The code is checked **as soon as all 8 digits are in**, with no button to press. Ways it gets there:
   - **iPhone/iPad/Mac (Safari):** the keyboard offers the code from the Mail app ("From Mail"); one tap fills it in and signs you in.
   - **Paste code** button: copy the code (or the whole email) and tap it; the app finds the 8 digits.
   - **Coming back with the code copied:** in browsers that already allow the site to read the clipboard (e.g. Chrome after you've allowed it once), the code fills in by itself when you switch back to the app.
   - **Tap the link in the email** on the same phone and browser: the sign-in page that's waiting signs in by itself.

   Browsers can't read your inbox, so a fully hands-free fill isn't possible on the web; the native apps can do more later.
   The code length in the app (`CODE_LENGTH` in `src/lib/otp.ts`) must match Supabase's **Authentication → Providers → Email → Email OTP Length** (8).
3. Supabase signs you in and the session is kept in the browser.
3. First time only: you pick a display name and interests. Hosts see your display name on guest lists, never your email.

### Your location and "Near you"

- The app asks for your location, prefers the most precise fix (GPS on phones), ignores fixes older than 5 minutes, and follows you as you move (it reloads events only after a move of 150 m or more).
- **Near you** shows published, upcoming events within **100 km**, boosted ones first, then nearest first (up to 200).
- If location is off, the app uses Braamfontein and says so on Discover, with a **Try again** button.
- If your location is rough (worse than about 1.5 km, common on laptops), Discover says so, because distances may be off.
- Distances shown: "350 m", "4.2 km", "38 km".

### Getting tickets

1. On an event page you pick a ticket type; sold-out types are marked, and "Only X left" appears when 10 or fewer remain.
2. Checkout lets you take 1–6 tickets (never more than are left).
3. The database function `buy_tickets` locks the ticket type, checks capacity and that the event isn't cancelled or over, and creates one ticket per person with a random code like `WTV-7K2Q-91XZ`.
4. **No money changes hands yet.** The payment options on checkout are placeholders until Phase 2.

### Creating and editing events (hosts)

- **Photo:** pick one; it's cropped wide (16:9 where the device allows), shrunk to at most 1280 px wide as a JPEG, and uploaded to `event-photos/<your user id>/…`.
- **Address and pin:**
  - Type in **Venue or address** to get up to 5 suggestions in South Africa, nearest first. Picking one fills the address and area and moves the pin there.
  - Typing an address and moving on without picking also moves the pin, but only when the match is clearly what you typed or is nearby.
  - Tap or drag the pin to set the spot by hand; the address at the pin fills in. If you typed your own venue name, the app instead offers "At the pin: … · Use this address".
  - **Use my location** puts the pin where you are.
  - **Pin check on save:** if you typed the address yourself, the app looks it up when you save; if the pin is more than 2 km away it shows the distance with **Move pin there** or **Pin is right**.
  - If the app doesn't know where you are and you never placed the pin, it asks you to place it first.
- **Ticket types:** up to 5 (e.g. General, VIP). Price 0 = free RSVP.
- **After tickets are sold:** that type's price is locked, it can't be removed, and its capacity can't go below what's sold. The database enforces this.
- **Cancelling** is final. The event leaves Discover; ticket holders still see it, marked cancelled; scanning stops. Events with tickets can't be deleted, only cancelled.

### Vibe Boost

The host picks 3, 6 or 12 hours (R50 / R80 / R120). While it runs, the event is listed first, gets a bigger labelled map pin and a "Boosted" badge. Only one boost can run at a time. No payment is taken yet.

### The door

- **Scanner:** the camera reads the QR, or staff type the code. Answers: **Valid · let them in**, **Already used** (with the time), **For another event**, or **Not a valid ticket**. Each ticket scans in once (the database function `check_in` does this safely even with several scanners).
- **Door team:**
  - On the dashboard, the host shares a link like `/door/<event id>?code=AB12CD34`.
  - Whoever opens it signs in with their own email and lands on that event's scanner. They can scan and see the guest list for that event only.
  - **New link** stops old links working (people already on the team stay); the host can **Remove** people.
  - Staff see the event under "You're on the door for" on their Host tab.
- The "x / y in" count refreshes every 10 seconds, so everyone at the door sees the same number.

### Rate the vibe

Only people whose ticket was scanned at the door can rate, once per event (they can change it). The host sees the average, tag counts and comments in the vibe report. A host's average across past events shows on their new events.

---

## 5. Data model

| Table | Key columns | Notes |
| --- | --- | --- |
| `profiles` | `id`, `display_name`, `interests` | One per account, created automatically |
| `events` | `host_id`, `title`, `category`, `starts_at`, `ends_at`, `venue_name`, `area`, `latitude`, `longitude`, `location` (PostGIS point, worked out from lat/lng), `cover_color`, `cover_url`, `status` (`published`/`cancelled`) | `host_id` empty = sample event from `seed.sql` |
| `ticket_tiers` | `event_id`, `name`, `price` (rand), `capacity`, `sort` | Ticket types |
| `tickets` | `event_id`, `tier_id`, `holder_id`, `holder_name`, `code` (unique), `price_paid`, `scanned_at`, `scanned_by` | Created only by `buy_tickets` |
| `boosts` | `event_id`, `hours`, `price`, `starts_at`, `ends_at` | Created only by `boost_event` |
| `ratings` | `event_id`, `user_id`, `stars`, `tags`, `comment` | One per person per event |
| `event_staff` | `event_id`, `user_id` | Door team members |
| `event_door_codes` | `event_id`, `code` | Hidden; used only by the door-team functions |

### Database functions the app calls

| Function | Who | What it does |
| --- | --- | --- |
| `list_events(lat, lng, radius_km, ids, mine)` | Anyone | Events with distance, boost, host rating, ticket types and how many are sold. Three uses: nearby, specific events, your own events |
| `buy_tickets(tier, quantity)` | Signed in | Checks and issues 1–6 tickets |
| `check_in(event, code)` | Host or door staff | Scans a ticket once |
| `boost_event(event, hours)` | Host | Starts a boost |
| `rate_event(event, stars, tags, comment)` | Scanned-in guests | Saves or updates a rating |
| `get_door_code(event)` / `reset_door_code(event)` | Host | The door link code / a new one |
| `join_door_team(event, code)` | Signed in | Joins with the right code |
| `door_team(event)` / `remove_door_staff(event, user)` | Host (staff can remove themselves) | See / change the team |

---

## 6. Security rules

Every rule lives in the database, so a modified app can't get around it:

- Anyone can see published events. Hosts see and manage only their own (including cancelled ones).
- Tickets can only be created by `buy_tickets`, which checks capacity, dates and cancellation, and gives each ticket an unguessable code.
- Guests see only their own tickets. Hosts and their door staff see that event's guest list. Profiles are private.
- Only an event's host or door team can scan its tickets; each ticket scans once; cancelled events can't be scanned.
- Sold ticket types: price locked, can't be removed, capacity can't drop below sold. Events with tickets can't be deleted. Cancelled events can't be reopened or edited.
- Cover photos: public to view; each host can only upload into a folder named after their own user id; JPEG/PNG/WebP only, 5 MB max.
- Only scanned-in guests can rate, once each. Hosts read their events' ratings; other guests don't.
- The app only ever uses the **publishable** key. The secret (service_role) key must never go in the app, Netlify or git.

These rules apply to app users. Running SQL yourself in the Supabase dashboard is not limited by them (which is how `seed.sql` can refresh sample events).

---

## 7. Setup: Supabase

Do this once per Supabase project. Until it's done the site stays in demo mode.

1. **Create a project** at supabase.com (free plan). Pick the region closest to South Africa and save the database password somewhere safe.
2. **Create the database.** In **SQL Editor → New query**, paste and **Run** each file once, in this order:
   1. `supabase/migrations/0001_init.sql`
   2. `supabase/migrations/0002_phase1_finish.sql`
   3. `supabase/migrations/0003_boost_options.sql`
   4. `supabase/seed.sql` (optional sample events around Braamfontein; dates are relative to the day you run it, so run it again whenever you want fresh ones)

   Migrations run **once each, in number order**. When a new migration file appears, run just that one.
3. **Show a code in sign-in emails.** **Authentication → Emails → Templates → Magic Link**:

   ```html
   <h2>Your Where’z The Vibe code</h2>
   <p>Enter this code in the app: <strong>{{ .Token }}</strong></p>
   <p>Or tap this link on your phone: <a href="{{ .ConfirmationURL }}">Sign in</a></p>
   ```

4. **Send emails through a real mail server.** Supabase's built-in sender only allows a few emails an hour. In **Authentication → Emails → SMTP Settings**, connect one, for example:
   - **Gmail:** host `smtp.gmail.com`, port `465`, username = the Gmail address, password = a Google **App Password** (needs 2-step verification), sender = the same Gmail address.
   - Or a sending service such as Resend or Brevo (better for larger volumes).
5. **Allow your site address.** **Authentication → URL Configuration**: Site URL = your Netlify address; add `http://localhost:8081` under Redirect URLs.
6. **Copy the keys.** **Project Settings → API keys**: the **Project URL** and the **publishable** key.

### Keep a test database and a live one

Once real people use the site, don't experiment on the same database. Make a second free project (e.g. `wtv-test`) and set it up the same way.

| | Database | Keys go in |
| --- | --- | --- |
| Trying things on your computer | `wtv-test` | `.env` on your computer |
| The Netlify site people use | live project | Netlify environment variables |

Run each new migration on `wtv-test` first, check the app, then on the live project.

---

## 8. Setup: Netlify

1. **Add new site → Import an existing project → GitHub**, pick this repo and the branch to deploy. The build settings come from `netlify.toml`; leave them as they are.
2. **Site configuration → Environment variables**, add:
   - `EXPO_PUBLIC_SUPABASE_URL` = the Project URL
   - `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` = the publishable key
3. **Deploys → Trigger deploy**. Every push to the branch redeploys. The keys are built into the site, so changing them needs a new deploy.

These two values are public by design (every visitor's browser needs them). `netlify.toml` tells Netlify's secret scanner so it doesn't stop the build. Don't mark them secret in Netlify, and don't commit them to git (`.env` files are ignored).

To deploy by hand: `npm run build:web`, then drag the `dist` folder onto the site's **Deploys** page.

### Using it as an app, and getting updates

On a phone, open the site and add it to the home screen (iPhone: **Share → Add to Home Screen**; Android: **⋮ → Add to Home screen / Install app**). It then opens full screen from its own icon, like an app.

Every push to GitHub redeploys the site in a few minutes. The installed app notices by itself (when you open it, when you come back to it, and every 5 minutes) and shows **New version ready · Tap to update** at the top; one tap loads the new version. The Profile tab shows which version you're on, e.g. `Version 76c4940 · Tonight · 21:14`, so you can check an update arrived. This is done by `src/lib/appUpdate.ts` and `src/components/UpdateBanner.tsx`, comparing the build id baked into the app with `/version.json`.

---

## 9. Working on the code

You need Node.js 20+.

```bash
npm install
cp .env.example .env     # then paste your test project's URL and publishable key (or leave empty for demo mode)
npm run web              # opens http://localhost:8081
```

Use the browser's phone view (DevTools → device toolbar) to see it at phone size.

| Command | Does |
| --- | --- |
| `npm run web` | Runs the app in the browser |
| `npm run build:web` | Builds the site into `dist`, like Netlify |
| `npm run typecheck` | Checks types |
| `npx expo install <package>` | Adds a package at a version that fits this Expo SDK (use this instead of `npm install <package>`) |

House rules (the code follows SOLID and DRY):

- **One job per file.** Screens show things; `lib/store` fetches and saves; `lib/domain.ts` holds the rules; components draw one part of a screen. When a file starts doing two jobs, split it.
- **Screens use the narrow hooks** (`useAuth`, `useEvents`, `useTickets`, `useHosting`, `useDoor`, `useLocationInfo`), never Supabase or a store implementation.
- **Outside services go behind an interface** (the store, `Geocoder`), so a provider can change without touching screens. Payments will get a `PaymentProvider` the same way.
- **Say it once.** A rule goes in `lib/domain.ts`, a setting in `src/config.ts`, a repeated piece of screen in `src/components`, a repeated bit of logic in a helper or hook. Before copying code, move it somewhere shared.
- **Add features to both stores** (`store/live` and `store/demo`) so demo mode keeps working.
- **Rules belong in the database**, not only in the app. New database changes go in a new numbered migration (`0004_….sql`), never by editing one that has already been run. Add tests for new rules in `supabase/tests/rules.test.sql`.
- **Expo changes often.** Check the docs for the SDK version in `package.json` (see `AGENTS.md`).

---

## 10. Testing

**Database rules.** `supabase/tests/rules.test.sql` checks every rule above (16 groups: sign-up, discovery, creating events, purchases and capacity, who sees tickets, scanning, ratings, boosts, cancelling, private profiles, photos, locked ticket types, door teams, boost prices). You need PostgreSQL 16 with PostGIS and pgcrypto. Create a database called `wtv`, then run in order: `supabase/tests/supabase_stub.sql` (stands in for Supabase's auth and storage), `0001_init.sql`, `seed.sql`, `0002_phase1_finish.sql`, `0003_boost_options.sql`, `rules.test.sql`. It ends with `ALL TESTS PASSED`.

**By hand, before each release** (two phones, or a phone and a laptop):

1. Sign up with a new email; the code arrives.
2. Create an event: search an address and pick a suggestion; check the pin; add a photo and two ticket types.
3. On the other device: the event appears under Near you with a sensible distance; get a ticket.
4. Share the door link; the second device joins and scans the ticket: **Valid**, then **Already used**.
5. Rate the event from the guest's ticket; the host sees it in the vibe report.
6. Edit the event (price of the sold type is locked), then cancel it; the guest's ticket shows **cancelled**.

---

## 11. Configuration reference

| Setting | Where | Value |
| --- | --- | --- |
| Supabase URL | `EXPO_PUBLIC_SUPABASE_URL` (Netlify / `.env`) | `https://<ref>.supabase.co` |
| Supabase publishable key | `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (or the older name `EXPO_PUBLIC_SUPABASE_KEY`) | `sb_publishable_…` |
| Near-you radius | `NEARBY_RADIUS_KM` in `src/config.ts` | 100 km |
| Commission | `TICKET_COMMISSION` in `src/config.ts` | 7% |
| Boost prices | The `boost_options` table in Supabase (change a price with one `update`); `BOOST_OPTIONS` in `src/config.ts` is only the demo's copy | R50 / R80 / R120 |
| Fallback location | `BRAAMFONTEIN` in `src/config.ts` | -26.1929, 28.0305 |
| Map pictures | `src/components/MapTiles.web.tsx` | OpenStreetMap tiles |
| Address search | `src/lib/geocode/` (`geocoder` at the bottom of `index.ts`) | Photon, limited to South Africa |
| Site build | `netlify.toml` | Node 22, `npx expo export --platform web` → `dist` |
| App name, icons, permissions | `app.json`, `public/` | |

Boost prices are checked by the database, so change them in both places (with a new migration).

---

## 12. Outside services and their limits

| Service | Used for | Cost / limits | When to change |
| --- | --- | --- | --- |
| Supabase (free plan) | Accounts, database, photos | Free tier limits; projects pause after a week with no activity | Paid plan before a public launch |
| Netlify | Hosting | Free tier | Paid plan if both partners deploy from a private organisation repo |
| SMTP (e.g. Gmail) | Sign-in emails | Gmail allows a few hundred emails a day | A sending service (Resend, Brevo) for launch |
| OpenStreetMap tiles | Map pictures | Free for light use with the credit shown | MapTiler or Stadia Maps for a big launch |
| Photon (komoot) | Address search | Free, fair use | Paid geocoder (Google Places, Mapbox) for a big launch |

Earlier the map used CARTO's tiles; they now need an API key, which is why the app switched to OpenStreetMap.

---

## 13. Troubleshooting

| Problem | Cause and fix |
| --- | --- |
| The live site acts like the demo (any code works, sample events) | The Supabase variables are missing or misnamed in Netlify. They must be named exactly as in [section 11](#11-configuration-reference). Redeploy after fixing. |
| Netlify build fails with "Exposed secrets detected" | A `.env` file was committed, or `netlify.toml` lost its `SECRETS_SCAN_OMIT_KEYS` line. Remove the file from git and restore the line. |
| Sign-in code never arrives; requests end in **504** | The SMTP settings are wrong (e.g. the host is the website address instead of the mail server). Use the settings in [section 7](#7-setup-supabase). Also check spam. |
| "This needs the latest database update" | A migration hasn't been run on this Supabase project. Run the missing files from `supabase/migrations`. |
| Map shows grey squares or "API key required" | The map picture provider is refusing. Check `MapTiles.web.tsx`. |
| Discover shows Braamfontein, not where you are | Location is blocked. On iPhone: **Settings → Apps → Safari → Location** → Ask or Allow, then **Try again** on Discover. |
| Distances look wrong on a laptop | Laptops estimate location from Wi-Fi; Discover says when it's approximate. Phones with GPS are precise. |
| An event shows in the wrong city | Its pin is wrong. Edit the event; the pin check offers **Move pin there**. |
| Sample events disappeared | Their dates passed. Run `supabase/seed.sql` again. |
| A door link says it's wrong or reset | The host made a new link. Ask for the latest one. |

---

## 14. Project layout

```
src/
  app/                  Screens (one file per page; see 3.1)
    (tabs)/             Discover, Tickets, Host, Profile + tab bar
    event/ checkout/ ticket/ rate/ door/
    host/[id]/          Dashboard, edit, scanner, vibe report
    onboarding.tsx  notifications.tsx  _layout.tsx  +not-found.tsx
  components/           Shared UI, maps, pin picker, address search (see 3.2)
    event-form/         The create/edit form, one file per part
    host/               The host dashboard's cards
  data/                 types.ts (shapes), sample.ts (demo data)
  lib/                  Rules (domain.ts), helpers and hooks (see 3.4)
    store/              types.ts (slices), index.tsx (hooks), live/ (Supabase APIs), demo/
    geocode/            Geocoder interface + Photon
  config.ts             Settings: prices, commission, radius, pilot area
  theme.ts              Colours, fonts, spacing
supabase/
  migrations/           0001_init.sql, 0002_phase1_finish.sql, 0003_boost_options.sql
  seed.sql              Sample events
  tests/                supabase_stub.sql, rules.test.sql
public/                 index.html, _redirects, icons, manifest (web app)
app.json                App name, icons, permissions, plugins
netlify.toml            Netlify build settings
AGENTS.md               Notes for AI coding assistants
```

---

## 15. What’s next

1. **Payments (Phase 2):** pick Paystack, Yoco or PayFast. Tickets and boosts should be issued by the server only after the provider confirms payment (webhook). Then host payouts minus 7%, refunds for cancelled events, receipts.
2. **Pilot readiness (Phase 3):** privacy policy and terms (POPIA), host verification, reporting and an admin view, push notifications, offline tickets, a custom domain.
3. **Launch and growth (Phase 4):** the Braamfontein pilot with 10–20 organisers, then native apps in the stores.

Later features from the business case (video clips, live footage requests, messages, venue marketplace) are designed but not built yet.
