<img src="assets/brand/app-icon-144.png" width="96" alt="Squawk Back eagle logo">

# Squawk Back

**A "squawk" is an aircraft defect write-up by a pilot or mechanic. Squawk Back catches the same squawk coming back on the same aircraft, even when it's written in different words.**

It's a Forge app for Jira Cloud. It runs entirely on Atlassian: no external services, no AI models inside the app, and Forge storage only.

![Squawk Back home with the Eagle Eye heat map](marketplace/screenshot-1-fleet.png)

## Why

Airlines have to catch repeat and chronic defects, where one fault keeps returning on one tail. One crew writes `HYD PRESS LO L SYS`, the next writes "left hydraulic pressure low light", and a third writes "L hyd caution illuminated". Each write-up gets closed on its own, the same part is swapped again, and the root cause is never fixed.

## Features

| | |
|---|---|
| **Repeat detection** | When a write-up is created, Squawk Back compares it with the same tail's write-ups in the same ATA chapter over the last 30 days. Matches are linked as *Repeat Defect* and grouped under a **Chronic Defect** work item. |
| **Squawk Trail panel** | On every write-up: a crimson chronic pill, a 30-day recurrence strip (gaps between repeats, wrench marks for fixes), the trail of repeats with match scores, fixes tried and open deferrals with countdown rings. Follows Jira light and dark mode. Served from a per-aircraft cache, with a live fallback. |
| **Fix effectiveness** | Flags the same part replaced again and again, repeated resets or no-fault-found, and parts swapping. Suggests what to **consider next** and when to escalate to engineering. |
| **Sidebar status** | Repeat badge, deferral countdown and "5 write-ups · 4 fixes failed", one click from the full trail. |
| **MEL deferrals** | Due dates for categories B, C and D are derived automatically (3, 10 and 120 days); A is as entered. Overdue shows in crimson everywhere. |
| **Squawk Back home** | Apps → Squawk Back. Stat tiles, plus tabs for **Eagle Eye** (a heat map of tails × ATA chapters), **Chronic Defects**, **Deferrals** and **Setup**. Every element opens the matching work items. Due dates use the viewer's local time zone. |
| **Squawk Box (Rovo agent)** | `findRepeatDefects`, `getFixHistory`, `deferralsDueSoon` and `fleetHealthSummary`, with conversation starters. **Ask Squawk Box** buttons on the home page, panel and sidebar open Rovo Chat straight on the agent with a question about that aircraft. |
| **One-click sample fleet** | 154 fictional write-ups across 10 aircraft (N401SB–N410SB), with 8 planted repeat patterns in varied wording. Idempotent, and resettable. |

![Squawk Trail](marketplace/screenshot-2-trail.png)
![Chronic defects](marketplace/screenshot-6-chronic.png)
![Fix effectiveness](marketplace/screenshot-3-fixes.png)
![Squawk Box in Rovo](marketplace/screenshot-4-rovo.png)
![Setup](marketplace/screenshot-5-setup.png)

## For judges: install and test in under 3 minutes

1. **Install** Squawk Back on your Jira Cloud site with the installation link from the submission. Accept the scopes.
2. Open **⚙ Settings → Apps**, then **Squawk Back** under *Apps* in the left menu.
3. Click **Load sample fleet data**. Wait about 2 minutes on a fresh site; Jira takes a minute to publish the app's custom fields, and the page shows progress. When it's done, *Setup status* shows **5 of 5 ready**.
4. Click **Open Squawk Back home** (or **Apps → Squawk Back** in the top bar). In **Eagle Eye**, crimson cells are chronic defects. Click the **N403SB / 29** cell to open the hydraulic chronic defect.
5. Open any linked write-up, such as *L SYS HYD PRESS LO LT ON DURING TAXI*. In **Apps → Squawk Trail** (or the *Squawk Back* sidebar section) you'll see five differently worded reports linked as one fault, and the pressure switch replaced twice without fixing it.
6. Try live detection: **Create** a *Squawk* in the *Tech Log* project with Tail Number `N407SB`, ATA Chapter `21` and summary `R pack tripped off in climb again`. Within a few seconds it's linked to the existing *Right pack tripping off in climb* chronic defect.
7. Click **Ask Squawk Box** on the home page or in the Squawk Trail panel. Rovo Chat opens on the Squawk Box agent and asks about that aircraft. You can also open **Ask Rovo** in the top bar, click the agent name at the top of the chat and choose **Squawk Box**.

*Reset sample data* on the admin page puts the demo back in its original state at any time.

## Architecture

```
Jira event (work item created/updated/deleted)
        │  Forge trigger
        ▼
 normalize fields ─► candidates: same tail + ATA, last 30 days
        │
        ▼
 similarity engine (src/engine): tokenize → expand abbreviations → fold synonyms
                                → TF-IDF (component words weighted over generic) → cosine
        │  score ≥ threshold
        ▼
 link "Repeat Defect" + create/update "Chronic Defect" ─► refresh per-tail cache (Forge KVS)
                                                              │
   Squawk Trail panel · sidebar · Squawk Back home ◄─────────┤
   Squawk Box Rovo actions ◄──────────────────────────────────┘
```

- `src/engine/`: pure similarity engine, aviation vocabulary and chronic grouping (union-find).
- `src/domain/`: MEL rules, fix-effectiveness analysis and fleet views. Pure and unit-tested.
- `src/backend/`: Jira REST calls as the app, setup (project, fields, work types, icons), the loader, the cache and the Rovo actions.
- `ui/`: Custom UI (React + our own CSS, bundled with esbuild, no CDNs) for the home page and the Squawk Trail panel. `ui/shared/` holds the design tokens, shared components (tail plate, recurrence strip, deferral ring) and the Ask Squawk Box button. `ui/fonts/` bundles Barlow Condensed, Inter and JetBrains Mono as woff2, under the SIL Open Font License (license files included).
- `src/frontend/`: UI Kit sidebar and admin page.
- `assets/brand/`: the Squawk Back eagle logo (`squawk_eagle_shards.svg` for the app icon and agent, `squawk_eagle_transparent.svg` for the UI) and the work type icons (eagle on purple for Squawk, on crimson for Chronic Defect).
- Long jobs (load, reset, re-scan) run on a Forge queue consumer with a 15-minute timeout. The admin page polls their progress.

Data stays in your site: Jira work items, plus Forge storage for settings and a per-aircraft cache. Scopes: `read:jira-work`, `write:jira-work`, `manage:jira-configuration`, `manage:jira-project`, `storage:app`.

## Develop

```bash
nvm use 22
npm install
npm test          # vitest: engine + domain
npm run typecheck
npm run build:ui  # Custom UI bundles → static/
forge deploy && forge install   # after `forge login`
```

## Disclaimer

Squawk Back is **decision support** for spotting repeat defects. It is **not a certified maintenance record system**. Always follow your approved maintenance program. All sample data is fictional.
