# Squawk Back

**A "squawk" is an aircraft defect write-up by a pilot or mechanic. Squawk Back catches the same squawk coming back on the same aircraft, even when it's written in different words.**

It's a Forge app for Jira Cloud. It runs entirely on Atlassian: no external services, no AI models inside the app, and Forge storage only.

![Fleet Reliability](marketplace/screenshot-1-fleet.png)

## Why

Airlines have to catch repeat and chronic defects, where one fault keeps returning on one tail. One crew writes `HYD PRESS LO L SYS`, the next writes "left hydraulic pressure low light", and a third writes "L hyd caution illuminated". Each write-up gets closed on its own, the same part is swapped again, and the root cause is never fixed.

## Features

| | |
|---|---|
| **Repeat detection** | When a write-up is created, Squawk Back compares it with the same tail's write-ups in the same ATA chapter over the last 30 days. Matches are linked as *Repeat Defect* and grouped under a **Chronic Defect** work item. |
| **Squawk Trail panel** | On every write-up: the repeat timeline, match scores, fixes tried and open deferrals. Served from a per-aircraft cache, with a live fallback. |
| **Fix effectiveness** | Flags the same part replaced again and again, repeated resets or no-fault-found, and parts swapping. Suggests what to **consider next** and when to escalate to engineering. |
| **Sidebar status** | Repeat badge, deferral countdown and "5 write-ups · 4 fixes failed", one click from the full trail. |
| **MEL deferrals** | Due dates for categories B, C and D are derived automatically (3, 10 and 120 days); A is as entered. Overdue shows in red everywhere. |
| **Fleet Reliability page** | A heat map of tails × ATA chapters, top chronic defects, deferrals overdue or due soon, and the 30-day repeat rate. Every element opens the matching work items. |
| **Squawk Box (Rovo agent)** | `findRepeatDefects`, `getFixHistory`, `deferralsDueSoon` and `fleetHealthSummary`, with conversation starters. |
| **One-click sample fleet** | 154 fictional write-ups across 10 aircraft (N401SB–N410SB), with 8 planted repeat patterns in varied wording. Idempotent, and resettable. |

![Squawk Trail](marketplace/screenshot-2-trail.png)
![Fix effectiveness](marketplace/screenshot-3-fixes.png)
![Squawk Box in Rovo](marketplace/screenshot-4-rovo.png)
![Setup](marketplace/screenshot-5-setup.png)

## For judges: install and test in under 3 minutes

1. **Install** Squawk Back on your Jira Cloud site with the installation link from the submission. Accept the scopes.
2. Open **⚙ Settings → Apps**, then **Squawk Back** under *Apps* in the left menu.
3. Click **Load sample fleet data**. Wait about 2 minutes on a fresh site; Jira takes a minute to publish the app's custom fields, and the page shows progress. When it's done, *Setup status* shows **5 of 5 ready**.
4. Click **Fleet Reliability**. Red cells are chronic defects. Click the **N403SB / 29** cell to open the hydraulic chronic defect.
5. Open any linked write-up, such as *L SYS HYD PRESS LO LT ON DURING TAXI*. In **Apps → Squawk Trail** (or the *Squawk Back* sidebar section) you'll see five differently worded reports linked as one fault, and the pressure switch replaced twice without fixing it.
6. Try live detection: **Create** a *Squawk* in the *Tech Log* project with Tail Number `N407SB`, ATA Chapter `21` and summary `R pack tripped off in climb again`. Within a few seconds it's linked to the existing *Right pack tripping off in climb* chronic defect.
7. **Rovo Chat → Squawk Box**: pick a conversation starter, such as "What's been tried on N403SB's hydraulic problem?"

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
   Squawk Trail panel · sidebar · Fleet Reliability page ◄────┤
   Squawk Box Rovo actions ◄──────────────────────────────────┘
```

- `src/engine/`: pure similarity engine, aviation vocabulary and chronic grouping (union-find).
- `src/domain/`: MEL rules, fix-effectiveness analysis and fleet views. Pure and unit-tested.
- `src/backend/`: Jira REST calls as the app, setup (project, fields, work types, icons), the loader, the cache and the Rovo actions.
- `src/frontend/`: UI Kit (native render) panel, sidebar, admin page and global page.
- Long jobs (load, reset, re-scan) run on a Forge queue consumer with a 15-minute timeout. The admin page polls their progress.

Data stays in your site: Jira work items, plus Forge storage for settings and a per-aircraft cache. Scopes: `read:jira-work`, `write:jira-work`, `manage:jira-configuration`, `manage:jira-project`, `storage:app`.

## Develop

```bash
nvm use 22
npm install
npm test          # vitest: engine + domain
npm run typecheck
forge deploy && forge install   # after `forge login`
```

## Disclaimer

Squawk Back is **decision support** for spotting repeat defects. It is **not a certified maintenance record system**. Always follow your approved maintenance program. All sample data is fictional.
