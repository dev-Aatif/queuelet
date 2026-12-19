# Queuelet

**Zero-install digital queue for cafés, clinics, salons, and retail counters — built for Pakistan.**

Small businesses still manage waitlists through clipboards, shouted names, WhatsApp threads, and crowded lobbies. **Queuelet** replaces paper tickets with a live counter dashboard on your laptop and an instant web ticket on the customer's phone — no app download, no account required to wait in line.

---

## 30-Second Judge Demo Flow

1. **Create a workspace** on `/` (e.g., *Chai Khana*, category *Café / Chai*) — or launch the built-in sample flow.
2. **Populate or scan:**
   - Click **`Load 3 Demo Guests`** in the empty waiting queue to simulate instant arrivals, **or**
   - Scan the **Counter QR** (or visit `/join` and enter the 6-character counter code like `CHAI-KHANA`).
3. **Call the next guest:** Press **`Space`** (or click **`Call Next`**) on `/dashboard/[slug]`.
4. **Watch the customer's phone react live:** The pocket ticket (`/t/[ticketId]`) switches to the inverted **Called** screen, chimes via Web Audio, and lets the guest tap **`I'm heading over →`**.
5. **Two-way confirmation:** The host's **Now Serving** faceplate immediately lights up with **`On the way ✓`**.

---

## Key Features

### Business Desk (`/dashboard/[slug]`)
- **Live Instrument Strip:** Waiting count, longest waiting time, rolling median ETA (`~Xm / guest`), served today, skipped/left count, and peak wait.
- **Serving Faceplate:** Active ticket number, party size, source badge (`QR` / `Manual` / `Walk-in`), live `mm:ss` counter timer, **`On the way ✓`** acknowledgement badge, plus **`Done`**, **`Recall`**, and **`Skip`**.
- **Granular Controls:** Up/down priority reordering (`↑` / `↓`), tab filters (`Waiting`, `Served`, `Skipped / Left`), search filter, walk-in modal, pause/resume gate, sound toggle, and a **5-second Undo toast** for accidental state changes.
- **Share & Kiosk:** 1-click **`Share`** (Web Share API with clipboard fallback), copyable `/j/[slug]` invite link with dynamic OpenGraph/WhatsApp previews, and fullscreen **`Print Standee`** mode (`/kiosk/[slug]`).

### Customer Pocket Ticket (`/j/[slug]`, `/join`, `/t/[ticketId]`)
- **Zero-Install Onboarding:** Join via QR scan or short manual counter code — no app store, no customer signup.
- **Live Position & Progress Meter:** Real-time position updates, 5-segment progress indicator, rolling ETA, and one-tap **Leave Queue** (`localStorage` resumes an active ticket automatically).
- **Clear Called State:** High-contrast inverted matte-charcoal screen, synthesized chime on call/recall, and one-tap **`I'm heading over →`** broadcast back to the counter.

### Keyboard Shortcuts
| Key | Action |
| --- | --- |
| `Space` | Call next waiting guest (marks current serving guest done) |
| `P` | Pause or resume new check-ins |
| `Q` | Open Counter QR Kiosk (`/kiosk/[slug]`) |
| `N` | Open Walk-in Guest modal |
| `Esc` | Close active modal |

---

## Design Philosophy

Queuelet is styled in the spirit of **Dieter Rams / Braun hardware** (*"less, but better"*):
- **Light Chassis (`#ECEBE6` / `#F7F6F2`) & Atelier Dark (`#141413` / `#1D1D1B`)** with Braun orange (`#E25822` / `#EA622B`) reserved strictly for primary actions.
- **Precision Typography:** `IBM Plex Sans` paired with tabular `JetBrains Mono` for ticket numbers, join codes, and elapsed timers.
- **Tactile Instrument Details:** Perforated speaker-grille accents, hairline 4-column telemetry strip, custom party-size selector, and print-clean counter standee layout.

---

## Tech Stack

- **Framework:** Next.js 16 (App Router) + React 19 + TypeScript
- **Styling:** Tailwind CSS v4 + CSS custom properties (Light & Dark themes)
- **Backend & Realtime:** Supabase Postgres, `SECURITY INVOKER` RPC (`create_queuelet_ticket`), Postgres Changes, and Supabase Realtime Broadcast
- **QR & Audio:** `qrcode.react` + dependency-free Web Audio API chimes

---

## Local Setup

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Create a Supabase project and run the schema migration:**
   Execute [`supabase/migrations/001_queuelet_schema.sql`](supabase/migrations/001_queuelet_schema.sql) in your Supabase SQL Editor. This creates `queuelet_businesses`, `queuelet_tickets`, RLS policies, Realtime publication entries, and the atomic `create_queuelet_ticket` RPC.

3. **Configure environment variables:**
   Copy `.env.example` to `.env.local` and fill in your Supabase credentials:
   ```bash
   cp .env.example .env.local
   ```
   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=sb_publishable_your_key_here
   ```

4. **Run the dev server & tests:**
   ```bash
   npm run dev
   node --test --experimental-strip-types lib/queue.test.ts
   ```

---

## Deploy to Vercel

1. Import this repository in [Vercel](https://vercel.com/new).
2. Add the two environment variables from `.env.example`:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
3. Deploy — Next.js App Router builds out of the box with `npm run build`.

---

Made in Pakistan with ❤️
