![Squawk Back](devpost/banners/hero.gif)

<p align="center">
  <b>Catch the same aircraft defect coming back, even when it's written in different words.</b><br>
  A Forge app for Jira Cloud, with a Rovo agent. Runs entirely on Atlassian.
</p>

| 🛫 Install | 🛒 Marketplace | 🎬 Demo |
|:---:|:---:|:---:|
| [developer.atlassian.com](https://squawkback.github.io) | [marketplace.atlassian.com](https://marketplace.atlassian.com/apps/4015715860) | [Watch on YouTube](https://www.youtube.com/watch?v=V4wMdKmCKuo) |

---

## ✈️ What it is

In aviation, a **squawk** is a defect write-up logged by a pilot or mechanic. When a fault keeps coming back on the same aircraft, each person describes it differently: `HYD PRESS LO L SYS`, then "left hydraulic pressure low light", then "L hyd caution illuminated". To a keyword search those are three unrelated problems, so the same part gets swapped again and the real cause stays hidden.

Squawk Back reads every new write-up in Jira, expands aviation shorthand, and links repeats of the same fault on the same aircraft into one **Chronic Defect**. It shows which fixes have already failed, suggests what to try next, and answers fleet questions through **Squawk Box**, its Rovo agent.

![Eagle Eye](devpost/gallery/03-eagle-eye.png)

## 🧰 Features

| | Feature | What you get |
|:---:|---|---|
| 🔍 | **Repeat detection** | Every new write-up is compared with the same tail's write-ups in the same ATA chapter from the last 30 days. Matches are linked and grouped under a Chronic Defect, usually within seconds. |
| 🧾 | **Squawk Trail panel** | On every write-up: a 30-day recurrence strip, the full trail of repeats with match scores, fixes tried and open deferrals. |
| 🔧 | **Fix effectiveness** | Spots the same part replaced again and again, repeated resets and no-fault-found, then suggests what to **consider next** or when to escalate to engineering. |
| 🦅 | **Squawk Back home** | **Eagle Eye**, a heat map of every aircraft × ATA chapter, plus Chronic Defects, Deferrals and Setup tabs. |
| ⏳ | **MEL deferrals** | Category B, C and D due dates are worked out automatically (3, 10 and 120 days), with countdown rings that turn crimson when overdue. |
| 🏷️ | **Sidebar status** | Repeat badge, deferral countdown and failed-fix count at a glance. |
| 💬 | **Squawk Box (Rovo)** | Four actions: `findRepeatDefects`, `getFixHistory`, `deferralsDueSoon` and `fleetHealthSummary`. **Ask Squawk Box** buttons open it with the right question. |
| 🧪 | **One-click sample fleet** | 154 fictional write-ups across 10 aircraft (N401SB–N410SB), with 8 hidden repeat patterns. Safe to run twice, and resettable. |

<table>
  <tr>
    <td><img src="devpost/gallery/04-squawk-trail.png" alt="Squawk Trail panel"></td>
    <td><img src="devpost/gallery/07-squawk-box.png" alt="Squawk Box in Rovo"></td>
  </tr>
  <tr>
    <td><img src="devpost/gallery/05-fix-effectiveness.png" alt="Fix effectiveness"></td>
    <td><img src="devpost/gallery/06-chronic-defects.png" alt="Chronic defects"></td>
  </tr>
</table>

---

## 🚀 Quick start

**You need:** a Jira Cloud site where you're an admin (a [free developer site](https://go.atlassian.com/cloud-dev) works). For Squawk Box, Rovo must be turned on for the site. No other setup, accounts or integrations are needed.

### 1. Install

Open **[squawkback.github.io](https://squawkback.github.io)**. It forwards to Atlassian's install page. Click **Get app**, choose your Jira site, and accept the permissions.

### 2. Load the sample fleet

In Jira, go to **⚙ Settings → Apps**, then **Squawk Back** in the left menu, and click **Load sample data**.

It takes about 2 minutes. The setup checklist shows **5 of 5 ready** when it's done. This creates:
- a **Tech Log** project with Squawk Back's custom fields and two work types (**Squawk** and **Chronic Defect**)
- 154 fictional write-ups, which the matching engine then scans to find the repeats

**Reset sample data** on the same page puts the demo back in its original state at any time.

### 3. Try it

| Step | Do this | You'll see |
|:---:|---|---|
| 1 | Click **Open Squawk Back** | A 3-step tour on your first visit. Reopen it any time with **?** |
| 2 | In **Eagle Eye**, click the crimson **N403SB / 29** cell | The hydraulic Chronic Defect and its five write-ups |
| 3 | Open any of those write-ups | The **Squawk Trail**: five wordings of one fault, and a pressure switch replaced twice for nothing |
| 4 | **Create** a squawk in the Tech Log: tail `N407SB`, ATA `21`, summary `R pack tripped off in climb again` | Refresh after about 10 seconds: it has joined the existing pack Chronic Defect |
| 5 | Click **Ask Squawk Box** and try a conversation starter | Answers built from your Tech Log, citing real work item keys |

> 💡 Try step 4 with your own wording of a fault. Nothing is scripted: the engine decides.

---

## 🧠 How matching works

The matching engine is plain TypeScript with no AI model behind it, so every match can be explained and checked by hand.

1. **Tokenize** the write-up and split joined tokens like `HYD/PRESS`.
2. **Expand** shorthand with an aviation dictionary of 124 abbreviations and 105 synonyms (`HYD` → hydraulic, `LO` → low, `caution` → alert).
3. **Scope** the comparison to the same tail, the same ATA chapter and the last 30 days.
4. **Score** with TF-IDF vectors and cosine similarity. Generic words like *left* or *taxi* count half, so the words that name the fault carry the match.
5. **Link** anything scoring 0.45 or more into a Chronic Defect. Groups are merged with union-find, so a fault that drifts in wording over time stays one defect.

The threshold and the time window can be changed on the admin page.

![The math behind a match](devpost/gallery/10-math.png)

---

## 🏗️ Architecture

```
Jira work item created / updated / deleted
        │  Forge trigger
        ▼
 normalize fields ─► candidates: same tail + ATA chapter, last 30 days
        │
        ▼
 matching engine: tokenize → expand → TF-IDF → cosine
        │  score ≥ threshold
        ▼
 issue links + Chronic Defect ─► per-aircraft cache in Forge storage
                                        │
   Home page · Squawk Trail · sidebar ◄─┤
   Squawk Box (Rovo actions)        ◄───┘
```

| Piece | Forge module | Built with |
|---|---|---|
| Squawk Back home | `jira:globalPage` + `jira:projectPage` | Custom UI (React), bundled fonts |
| Squawk Trail | `jira:issuePanel` | Custom UI (React) |
| Sidebar status | `jira:issueContext` | UI Kit |
| Setup & sample fleet | `jira:adminPage` | UI Kit |
| Detection | Triggers on work item created, updated, deleted | TypeScript engine |
| Long jobs | Forge queue consumer | Load, reset and full re-scans |
| Squawk Box | `rovo:agent` + 4 × `rovo:action` | Rovo |

**Privacy and security.** Everything stays in your Jira site: work items, plus Forge storage for settings and the per-aircraft cache. No calls outside Atlassian, no LLM calls, and no personal data stored. In the Marketplace version, every screen and Rovo action checks the user's Jira permissions before showing data, reads Jira as the user, and admin actions require *Administer Jira*.

Scopes: `read:jira-work`, `write:jira-work`, `manage:jira-configuration`, `manage:jira-project`, `storage:app`.

---

## 🛠️ Develop

Requires Node 22 (`nvm use 22`) and the [Forge CLI](https://developer.atlassian.com/platform/forge/getting-started/).

```bash
npm install
npm test            # unit tests (vitest)
npm run typecheck   # backend + UI
npm run contrast    # WCAG AA contrast check for the UI colors
npm run build:ui    # Custom UI bundles → static/
forge login         # once, with your own Atlassian API token
forge deploy && forge install
```

### Project layout

| Path | What's inside |
|---|---|
| `src/engine/` | Matching engine: tokenizer, aviation vocabulary, TF-IDF, cosine, union-find grouping |
| `src/domain/` | MEL rules, fix-effectiveness analysis and fleet views |
| `src/backend/` | Jira calls, setup (project, fields, work types), sample loader, cache, Rovo actions |
| `src/frontend/` | UI Kit sidebar and admin page |
| `ui/` | Custom UI for the home page and the Squawk Trail panel, bundled with esbuild, no CDNs |
| `assets/brand/` | Eagle logo, app and agent icons, work type icons |
| `test/` | Unit tests |

The same code ships as two Forge apps: the shared-link copy (app ID in `manifest.yml`) and the Marketplace listing (app ID in `scripts/marketplace-app-id`). `scripts/forge-app.sh marketplace deploy` deploys the Marketplace copy.

---

## ⚠️ Disclaimer

Squawk Back is **decision support** for spotting repeat defects. It is **not a certified maintenance record system**. Always follow your approved maintenance program. All sample data is fictional.
