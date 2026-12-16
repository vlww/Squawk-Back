![Squawk Back](https://raw.githubusercontent.com/vlww/Squawk-Back/main/devpost/banners/hero.gif)

> **Squawk Back** is a Forge app for Jira that recognizes when the same aircraft defect is written up in different words. 
> It shows fixes that have already failed, recommends actions, and answers questions through **Squawk Box**, its Rovo agent.

| ✈️ Built for | 🔍 Catches | 🧰 Remembers | 💬 Answers | 🔒 Keeps |
|:---:|:---:|:---:|:---:|:---:|
| Aviation maintenance teams in Jira | The same fault, however it's worded | Every fix that didn't hold | Fleet questions through Rovo | All data on Atlassian |

---

![Inspiration](https://raw.githubusercontent.com/vlww/Squawk-Back/main/devpost/banners/inspiration.gif)

## Inspiration

In aviation, a **squawk** is a defect write-up. When a pilot or mechanic notices something wrong with an aircraft, they log a squawk, a mechanic fixes it, and the aircraft goes back into service. Most of the time that's the end of it.

Sometimes, though, the fault comes back. Since a different person writes it up each time, it never looks the same twice:

| Write-up | Written as |
|:---:|---|
| 1st | `HYD PRESS LO L SYS` |
| 2nd | `Left hydraulic pressure low light` |
| 3rd | `L hyd caution illuminated on taxi` |
| 4th | `LH HYD LO PRESS caution, ground run normal` |

To a keyword search, a spreadsheet or a tired maintenance controller, that's four unrelated problems. So the quick fix gets done again, the aircraft flies, and the real cause goes undiagnosed. Mechanics also [apply ATA chapter codes inconsistently](https://veryon.com/effectively-managing-chronic-faults-to-reduce-maintenance-costs-and-frequency), which makes repeats even harder to catch automatically.

This isn't just wasted parts and labor. An [EASA safety note on recurrent defects](https://www.easa.europa.eu/community/topics/recurrent-defects) links a number of accidents and high-risk occurrences to faults that kept coming back. Unresolved repeats raise the risk of a failure at a critical phase of flight.

This is the main idea behind Squawk Back: **the moment a fault repeats, the people fixing it should know, along with everything that has already been tried.** Most maintenance teams already track their work in tools like Jira, so that's where the answer should appear.

---

![What it does](https://raw.githubusercontent.com/vlww/Squawk-Back/main/devpost/banners/what-it-does.gif)

## What it does

Every squawk is a work item in a Jira project called the **Tech Log**. When a new one is logged, Squawk Back takes action:

| | Step | What happens |
|:---:|---|---|
| 1 | **Reads it** | Normalizes the tail number (`n407sb` → `N407SB`) and expands aviation shorthand (`HYD PRESS LO` → *hydraulic pressure low*) |
| 2 | **Compares it** | Checks it against that aircraft's squawks from the last 30 days in the same ATA chapter, so a hydraulic fault is only compared with other hydraulic faults |
| 3 | **Connects it** | If it matches, it links the squawk to a **Chronic Defect** for that fault and updates the trail, usually within about 10 seconds |
| 4 | **Remembers** | Records which fixes were attempted and whether the fault came back afterwards |
| 5 | **Advises** | Flags fixes that keep failing and suggests a next step, such as troubleshooting upstream or sending it for engineering review |

Here's where it all shows up:

| Where | What you get |
|---|---|
| 🦅 **Squawk Back home** | **Eagle Eye**, a heat map of every aircraft × ATA chapter where chronic defects glow crimson, plus the Chronic Defects list, the Deferrals list and Setup |
| 🧾 **Squawk Trail** (on each work item) | The recurrence strip, a timeline of every occurrence, which fixes failed, and a **Consider next** recommendation |
| 🏷️ **Sidebar** (on each work item) | A status at a glance: *Chronic defect · 5 in 26 days*, the deferral countdown and the failed-fix count |
| ⏳ **Deferrals** | MEL deferral deadlines worked out from their category, with countdown rings that turn crimson when overdue |
| 💬 **Squawk Box** (in Rovo) | Plain-English answers built from live Tech Log data, each one citing real work item keys |

![Eagle Eye fleet view](https://raw.githubusercontent.com/vlww/Squawk-Back/main/marketplace/screenshot-1-fleet.png)
*Eagle Eye: every aircraft and ATA chapter at a glance. Crimson cells are chronic defects.*

---

![How I built it](https://raw.githubusercontent.com/vlww/Squawk-Back/main/devpost/banners/how-i-built-it.gif)

## How I built it

Squawk Back is a **Forge app that runs entirely on Atlassian**. It makes no calls outside Atlassian, keeps its data in Forge storage, and makes no LLM calls of its own. Rovo handles the conversations; Squawk Back provides the facts.

```
 New squawk ──▶ Trigger ──▶ Matching engine ──▶ Links + Chronic Defect ──▶ Forge storage cache
                                                                                │
                      ┌──────────────────────┬──────────────────────┬──────────┴──────────┐
                      ▼                      ▼                      ▼                     ▼
               Squawk Back home        Squawk Trail panel       Sidebar status       Squawk Box (Rovo)
               Eagle Eye · lists       recurrence · fixes       badge · countdown    4 actions
```

| Piece | Forge module | Built with |
|---|---|---|
| Squawk Back home | `jira:globalPage` + `jira:projectPage` | Custom UI (React), bundled fonts |
| Squawk Trail | `jira:issuePanel` | Custom UI (React) |
| Sidebar status | `jira:issueContext` | Forge UI |
| Detection | Trigger on work item created | TypeScript matching engine |
| Squawk Box | `rovo:agent` + 4 × `rovo:action` | Rovo |
| Setup & sample fleet | `jira:adminPage` | Forge UI |
| Data model | Custom fields + 2 work types | Jira REST APIs |

**Squawk Box's four actions** give Rovo real data to work with instead of leaving it to search on its own:

| Action | Answers questions like… |
|---|---|
| `findRepeatDefects` | *"Which aircraft have chronic defects right now?"* |
| `getFixHistory` | *"What's been tried on N403SB's hydraulic problem?"* |
| `deferralsDueSoon` | *"Which MEL deferrals are due in the next 3 days?"* |
| `fleetHealthSummary` | *"Give me a fleet health summary."* |

**The data model.** Squawks carry five custom fields (Tail Number, ATA Chapter, Station, Deferral Category and Deferral Due Date) and use two custom work types, **Squawk** and **Chronic Defect**, each with its own eagle icon.

I built it with Claude Code as a pair programmer, working in short cycles: build a feature, deploy it to a development site, test it end to end in Jira, commit, then move on to the next one.

---

![Technology](https://raw.githubusercontent.com/vlww/Squawk-Back/main/devpost/banners/technology.gif)

## Technology

The heart of Squawk Back is a matching engine I wrote myself. It's a pure, unit-tested TypeScript module with no AI model behind it, so every match it makes can be explained.

**How a write-up becomes a match:**

| Stage | What happens | Example |
|---|---|---|
| Tokenize | Split into words, lowercase, strip punctuation | `HYD PRESS LO L SYS` → `hyd · press · lo · l · sys` |
| Expand | Apply an aviation abbreviation dictionary | → `hydraulic · pressure · low · left · system` |
| Scope | Only compare within the same aircraft, ATA chapter and 30-day window | N403SB · ATA 29 · last 30 days |
| Score | Weight words by how rare they are, then measure how alike two write-ups are | Real hydraulic variants scored **0.64–0.89** |
| Decide | Above a configurable threshold → link to the Chronic Defect | ✓ joined *N403SB · ATA 29* |

**Part of the abbreviation dictionary:**

| Shorthand | Means | | Shorthand | Means |
|:---:|---|---|:---:|---|
| `HYD` | hydraulic | | `INOP` | inoperative |
| `PRESS` | pressure | | `L` / `R` | left / right |
| `LO` | low | | `LT` | light |
| `CB` | circuit breaker | | `SYS` | system |

**Built to work on real data, not just a scripted demo path:**

- **Messy input is handled.** Lowercase tail numbers are normalized, an empty reported date defaults to the creation time, and the panel and sidebar only appear on Tech Log work items.
- **It's fast.** Each aircraft's trail is computed when squawks are created and cached in Forge storage. That cut the panel's load time from about 10 seconds to about 1–2 seconds.
- **Safe to run twice.** The sample-data loader can run again and again without creating duplicates, and a reset restores the sample fleet exactly.
- **Everything is a real Jira object.** Chronic defects use real work types, issue links and a `chronic-defect` label, so plain Jira search and general Rovo can find them too.
- **Local time.** Deferral deadlines are shown in each viewer's own time zone.

**MEL deferral rules.** When something on the aircraft is inoperative but it's legal to fly under the Minimum Equipment List, the repair is deferred with a deadline set by its category:

| Category | Repair deadline | How Squawk Back shows it |
|:---:|---|---|
| A | Set per item | Uses the due date entered on the squawk |
| B | 3 calendar days | Gold countdown ring |
| C | 10 calendar days | Gold countdown ring |
| D | 120 calendar days | Gold countdown ring |
| — | Past due | Crimson ring with the number of days overdue |

| By the numbers | |
|---|---|
| Automated tests | **42**, all passing |
| Color pairs checked for contrast | **81**, all passing WCAG AA |
| Sample fleet | **154** write-ups across **10** aircraft |
| Chronic defects found in it | **8**, covering **28** write-ups |
| Panel load time | about **1–2 s** from cache (was about 10 s) |
| Calls outside Atlassian | **0** |
| Personal data stored | **None** |

![Squawk Trail](https://raw.githubusercontent.com/vlww/Squawk-Back/main/marketplace/screenshot-2-trail.png)
*The Squawk Trail: five differently worded write-ups recognized as one fault.*

---

![Design](https://raw.githubusercontent.com/vlww/Squawk-Back/main/devpost/banners/design.gif)

## Design

I wanted Squawk Back to feel like a real aviation product that a maintenance team would be glad to open, not a technical demo.

| Element | Choice | Why |
|---|---|---|
| **Logo** | An original low-poly eagle that I sketched by hand and traced to vector | Sharp-eyed and watchful, the eagle stands for catching what others miss |
| **Palette** | Deep purple, gold, and crimson only for danger | Crimson always means "chronic" or "overdue", so it never gets ignored |
| **Headings** | Barlow Condensed | The condensed style of airport and cockpit signage |
| **Body text** | Inter | Easy to read at small sizes |
| **Data** | JetBrains Mono with tabular numbers | Tail numbers, ATA codes and countdowns read like an instrument panel |
| **Tail numbers** | Styled like registration plates | You can spot `N403SB` instantly in a busy list |
| **Theme** | Dark mode first, still clean in light mode | Matches how ops rooms work, and fits Jira's dark theme |

**The recurrence strip** is the one visual I care about most. It's a 30-day timeline with a dot for each time the fault occurred, wrench marks for each fix, and the gaps labeled in days:

```
  ●──🔧──●──🔧──●──🔧──●──🔧──●
     6d     6d     6d     6d
```

Without reading a word, you can see that the fault was fixed, came back, was fixed and came back again. That's the whole problem in one glance.

**Motion with a purpose.** Rows enter one after another, numbers count up, the heat map reveals in a diagonal sweep, chronic cells pulse gently, and the trail line draws itself in. All of it respects the operating system's reduced-motion setting.

**Easy to find your way.** There's one home page, a **Squawk Back** tab inside the Tech Log, links in both directions between the home page and work items, an **Ask Squawk Box** button wherever you might have a question, and a 3-step first-run tour.

**Less text, more signal.** I followed three rules: a label beats a sentence, a number beats a label, and details go in tooltips. The fonts are bundled with the app (all SIL Open Font License), because an app that runs on Atlassian can't load anything from outside.

![Fix effectiveness](https://raw.githubusercontent.com/vlww/Squawk-Back/main/marketplace/screenshot-3-fixes.png)
*Fix effectiveness: which fixes didn't hold, and what to try next.*

---

![Impact](https://raw.githubusercontent.com/vlww/Squawk-Back/main/devpost/banners/impact.gif)

## Impact

**Who it helps:**

| Role | Their pain today | What Squawk Back gives them |
|---|---|---|
| **Line mechanic** | Fixes the same fault again without knowing it's the fourth time | The full history and what already failed, right on the work item |
| **Maintenance controller** | Has to piece patterns together across shifts, stations and wording | Eagle Eye: every chronic defect in the fleet on one screen |
| **Reliability engineer** | Spends hours digging through logs before the real analysis can start | Chronic defects already grouped and ranked, with fix effectiveness |
| **Director of maintenance** | Needs evidence that repeats are being caught and corrected | A live, auditable record, all inside Jira |

The best fit is smaller operators that track their work in Jira and can't justify an enterprise reliability suite: regional airlines, charter and cargo operators, MROs and flight schools.

**Why it matters:**

| | Evidence |
|---|---|
| ⚖️ **It's required** | US air carriers must run a Continuing Analysis and Surveillance System under [14 CFR 121.373 and 135.431](https://rosap.ntl.bts.gov/view/dot/94492) to evaluate, analyze and correct weaknesses in their maintenance programs. |
| 📉 **Reliability is slipping** | [BCG](https://www.bcg.com/publications/2025/six-strategies-improve-airline-maintenance) reports that since COVID-19, technical dispatch reliability has fallen by as much as 50%, and maintenance-related delays have grown two- to threefold. |
| 💸 **Repeat fixes are costly** | Every repeat means another unplanned removal, and unplanned removals [can cost 30–50% more than planned maintenance](https://aircargoweek.com/the-real-cost-of-aog/). |
| 🛡️ **It's a safety issue** | [EASA](https://www.easa.europa.eu/community/topics/recurrent-defects) links accidents and high-risk occurrences to recurrent defects that weren't controlled. |

**What the demo proves.** On a 10-aircraft sample fleet, Squawk Back finds **8 chronic defects hidden across 154 write-ups**. It shows that a pressure switch was replaced twice without fixing anything, flags **3** of the chronic defects for engineering review, and links a freshly logged squawk to its chronic defect within seconds.

> Squawk Back is decision support, not a certified maintenance record system. All demo data is fictional.

![Chronic Defects](https://raw.githubusercontent.com/vlww/Squawk-Back/main/marketplace/screenshot-6-chronic.png)
*Chronic Defects: every repeat in the fleet, ranked, with its recurrence strip.*

---

![Innovation](https://raw.githubusercontent.com/vlww/Squawk-Back/main/devpost/banners/innovation.gif)

## Innovation

Detecting chronic defects isn't a new idea. Large airlines buy dedicated reliability software, some of which [matches defects across spelling variations and abbreviations](https://atp.com/chronicx). What's new is **where** Squawk Back puts that ability and **who** can use it:

| | Manual review | Separate reliability system | **Squawk Back** |
|---|:---:|:---:|:---:|
| Where it lives | Spreadsheets and memory | Its own application | **On the Jira work item itself** |
| Recognizes different wording | ❌ | ✅ | ✅ |
| Shows which fixes failed | From memory | Varies | ✅ **Recommends what to try next** |
| Plain-English questions | ❌ | Varies | ✅ **Squawk Box in Rovo** |
| Getting started | Nothing to install | Procurement and integration | **One Marketplace install, sample fleet in 2 minutes** |

Three things set it apart:

1. **The answer lives where the work is.** Detection, history and the next step all sit on the same work item the mechanic is already using.
2. **It measures fix effectiveness.** Squawk Back doesn't just say "this repeated". It says *"this fix was tried twice and didn't hold, so try this instead."*
3. **Fleet reliability you can talk to.** Squawk Box turns a report you'd have to read into a question you can simply ask.

![Squawk Box in Rovo](https://raw.githubusercontent.com/vlww/Squawk-Back/main/marketplace/screenshot-4-rovo.png)
*Squawk Box answers with real work item keys, dates and fixes.*

---

![Challenges](https://raw.githubusercontent.com/vlww/Squawk-Back/main/devpost/banners/challenges.gif)

## Challenges I ran into

| Challenge | What happened | How I solved it |
|---|---|---|
| **No parent-level work type** | Jira's API can't create a custom work type at the parent level | Chronic defects connect to their write-ups through issue links and a label, and my own UI shows the grouping |
| **The wrong Rovo** | Early tests asked general Rovo, which keyword-searched for "chronic" and found nothing | **Ask Squawk Box** buttons open Rovo straight on my agent, and chronic items are labeled so even general search finds them |
| **No outside resources** | An app that runs on Atlassian can't load fonts or scripts from a CDN | Bundled every font and asset into the app itself |
| **Off-by-one-day deadlines** | Due dates computed in UTC showed "due today" a day early for US users | All deadlines now use the viewer's local time zone |
| **A panel trapped in a scroll box** | A leftover height setting fixed the panel's height | Removed it, so the panel grows to fit its content |
| **Privacy vs. polish** | Remembering who has seen the tour seemed to need stored account IDs | Kept that flag in the user's own browser, so the app stores no personal data |
| **Looking stock** | Atlassian's built-in components made the first version look like plain Jira | Rebuilt the main screens in Custom UI with their own brand, type and motion |

---

![Accomplishments](https://raw.githubusercontent.com/vlww/Squawk-Back/main/devpost/banners/accomplishments.gif)

## Accomplishments that I'm proud of

- 🛫 **A real product, in production.** Detection, trails, Eagle Eye, deferrals, an agent with four actions, onboarding and setup, all deployed and working end to end.
- 🧠 **A matching engine that speaks mechanic.** It handles real maintenance shorthand, and 42 tests prove it.
- 🦅 **An identity of its own**, from a hand-drawn eagle to cockpit-style type, with every color pair checked for accessibility.
- ⏱️ **About three minutes from install to "aha"** for anyone with a Jira site, thanks to one-click sample data.
- 🔒 **Private by design.** No calls outside Atlassian, and no personal data stored.
- 🏪 **Submitted for listing** on the Atlassian Marketplace ([review ticket](http://go.atlassian.com/marketplace-support/ECOHELP-198954)).

---

![What I learned](https://raw.githubusercontent.com/vlww/Squawk-Back/main/devpost/banners/learned.gif)

## What I learned

- **Domain detail is the feature.** MEL categories, ATA chapters and the word "squawk" itself are what make the app credible to the people who would actually use it. Getting those right mattered more than any visual polish.
- **Forge is a serious product platform.** Custom UI, triggers, storage and Rovo actions together were enough to build something that feels native and self-contained, with no backend of my own.
- **Agents are only as good as their tools.** Squawk Box became reliable once its actions returned clean, structured data instead of leaving Rovo to search.
- **Explainable beats magical.** A matching engine I can trace step by step is easier to test, tune and trust than a black box, and that matters in a safety-critical field.
- **Cutting text is a design skill.** Every sentence I deleted made the app feel more professional.

---

![What's next](https://raw.githubusercontent.com/vlww/Squawk-Back/main/devpost/banners/next.gif)

## What's next for Squawk Back

| Next | Why it matters |
|---|---|
| 🔌 **Connect to existing maintenance systems** through a Teamwork Graph connector | Squawks would flow in automatically from the tools operators already use |
| 🔁 **Rogue part tracking** | Follow individual serial numbers that keep getting removed and reinstalled across aircraft |
| 📊 **Exportable reliability reports** | Ready-made inputs for an operator's regulatory surveillance reviews |
| 🎛️ **Per-operator tuning** | Adjustable match thresholds and abbreviation dictionaries for each fleet's own shorthand |
| 📨 **Jira Service Management intake** | Line stations could raise squawks from a simple request form |

---

![Try it yourself](https://raw.githubusercontent.com/vlww/Squawk-Back/main/devpost/banners/try-it.gif)

## Try it yourself

Install it with **[this installation link](https://developer.atlassian.com/console/install/38a51b2c-bac7-4071-ad5f-7e5ae764c2d0?signature=AYABeEYiZ2uiy8iyvSmRGj%2F6hcYAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucB6GE9VyL1NnUKMUTmGEdFMwAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDE82%2FZRrb9mE2a1PuAIBEIA7p5vx7J5Fknf6TpXkyKIOq%2FGMie91DP4zaLwy3s%2FnXVzCYBI2R85Q9Dj7q3PG5vw1Gm1SGh%2BD8AZ4hzQAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgFhm3GvV1NaMK1l9rBAeYfnAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMd%2BBo7lLbQ1h2jSmvAgEQgDtgQvOA94Ayx%2B4OTx8ihGVadJ19MtrL500v5BY%2FjPc4iUkYuUo7vZ1r%2BGZVMxjkv8kK0S5a9nDB81%2BGXgAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAail73ujBx36HJG%2F0jJnJ%2FoAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAyR8rVv8tufROeEr1cCARCAO0hFWuI4Czqd48NPF8oAJvbYVRIbb8xl7dRP6kTUiwCG0HeX2O%2BRnFI851yEOF5qdPOgC%2Bon8pp40gubAgAAAAAMAAAQAAAAAAAAAAAAAAAAAOMt%2FGtTPJQMR%2FOXOnfOEkf%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADKdU3IsL7LrUgMACjuGoOBrjsxcFi%2Fkzl8YZfCY018IKdZ5kqk2w9CaBBtflYjgn1L2P0OZ46GZ%2Bi1%2B432TzA9TFb4%3D&product=jira)** (Marketplace: submitted for listing, [review ticket ECOHELP-198954](http://go.atlassian.com/marketplace-support/ECOHELP-198954)). It works on any Jira Cloud site you administer.

| Step | Do this | You'll see |
|:---:|---|---|
| 1 | Open the installation link and approve the app | Squawk Back is added to your Jira site |
| 2 | Go to **Jira settings → Apps → Squawk Back** and click **Load sample data** | After about 2 minutes, the checklist shows **5 of 5 ready** |
| 3 | Click **Open Squawk Back** | A 3-step tour of the app |
| 4 | In **Eagle Eye**, click the crimson **N403SB / 29** cell, then open one of its write-ups | The Squawk Trail: five wordings of one fault, and a switch replaced twice for nothing |
| 5 | Create a squawk in the Tech Log: tail **N407SB**, ATA **21**, summary **"R pack tripped off in climb again"** | Refresh after a few seconds: it has joined the pack chronic defect |
| 6 | Click **Ask Squawk Box** and try a conversation starter | Answers that cite real work item keys |

![Setup](https://raw.githubusercontent.com/vlww/Squawk-Back/main/marketplace/screenshot-5-setup.png)
*Setup: a live checklist and a one-click sample fleet.*

---