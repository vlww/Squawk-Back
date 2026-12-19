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

## What It Does

Every squawk is a work item in a Jira project called the **Tech Log**. When a new one is logged, Squawk Back takes action:

| | Step | What happens |
|:---:|---|---|
| 1 | **Reads it** | Normalizes the tail number (`n407sb` → `N407SB`) and expands aviation shorthand (`HYD PRESS LO` → *hydraulic pressure low*) |
| 2 | **Compares it** | Checks it against that aircraft's squawks from the last 30 days in the same ATA chapter, so a hydraulic fault is only compared with other hydraulic faults |
| 3 | **Connects it** | If it matches, it links the squawk to a **Chronic Defect** for that fault and updates the trail, usually within about 10 seconds |
| 4 | **Remembers** | Records which fixes were attempted and whether the fault came back afterwards |
| 5 | **Advises** | Flags fixes that keep failing and suggests a next step, such as troubleshooting upstream or sending it for engineering review |

None of this asks the mechanic to change how they work. They keep writing squawks the way they always have, in their own shorthand, and Squawk Back does the cross-referencing that would otherwise take a reliability engineer hours of reading.

Here's where it all shows up:

| Where | What you get |
|---|---|
| 🦅 **Squawk Back home** | **Eagle Eye**, a heat map of every aircraft × ATA chapter where chronic defects glow crimson, plus the Chronic Defects list, the Deferrals list and Setup |
| 🧾 **Squawk Trail** (on each work item) | The recurrence strip, a timeline of every occurrence, which fixes failed, and a **Consider next** recommendation |
| 🏷️ **Sidebar** (on each work item) | A status at a glance: *Chronic defect · 5 in 26 days*, the deferral countdown and the failed-fix count |
| ⏳ **Deferrals** | MEL deferral deadlines worked out from their category, with countdown rings that turn crimson when overdue |
| 💬 **Squawk Box** (in Rovo) | Plain-English answers built from live Tech Log data, each one citing real work item keys |

The home page is for the people who look across the fleet, like controllers and reliability engineers. The trail and sidebar are for the mechanic standing next to the aircraft, who needs the history of *this* fault before touching anything. Squawk Box is for anyone who would rather ask a question than read a report.

![Eagle Eye fleet view](https://raw.githubusercontent.com/vlww/Squawk-Back/main/marketplace/screenshot-1-fleet.png)
*Eagle Eye: every aircraft and ATA chapter at a glance. Crimson cells are chronic defects.*

---

![Demo](https://raw.githubusercontent.com/vlww/Squawk-Back/main/devpost/banners/demo.gif)

## Demo

▶ **[Watch the demo on YouTube](https://www.youtube.com/watch?v=V4wMdKmCKuo)** (4:57, captioned)

The video follows a single story: three write-ups of one hydraulic fault, the money and risk behind it, then the app catching it in Jira. Every screen in it is the real app running on a Jira Cloud site with the one-click sample fleet loaded.

Here's where to find each judging criterion. Every timestamp links straight to that moment in the video:

| Judging criterion | Where | What you'll see |
|---|---|---|
| 🎤 **Presentation** | [0:00](https://www.youtube.com/watch?v=V4wMdKmCKuo&t=0s) – [0:31](https://www.youtube.com/watch?v=V4wMdKmCKuo&t=31s) | The problem in 30 seconds: three write-ups of one defect, the $100B+ industry behind it, and what Squawk Back does about it |
| | [0:40](https://www.youtube.com/watch?v=V4wMdKmCKuo&t=40s) | Who it's for: what a squawk is, and how maintenance teams log them in Jira |
| 🎨 **Design** | [0:56](https://www.youtube.com/watch?v=V4wMdKmCKuo&t=56s) | The home page and the Eagle Eye heat map, where repeats glow crimson |
| | [1:12](https://www.youtube.com/watch?v=V4wMdKmCKuo&t=72s) | One click on a red cell opens the whole story of a chronic defect |
| | [1:30](https://www.youtube.com/watch?v=V4wMdKmCKuo&t=90s) | The Squawk Trail panel on every write-up |
| | [1:37](https://www.youtube.com/watch?v=V4wMdKmCKuo&t=97s) | MEL deferrals with live countdown rings |
| ⚙️ **Technological Implementation** | [1:50](https://www.youtube.com/watch?v=V4wMdKmCKuo&t=110s) | How matching works: Forge trigger, scoped search, the aviation dictionary |
| | [2:13](https://www.youtube.com/watch?v=V4wMdKmCKuo&t=133s) | TF-IDF and cosine similarity, step by step |
| | [2:41](https://www.youtube.com/watch?v=V4wMdKmCKuo&t=161s) | Tunable thresholds, automated tests, and data that never leaves Jira |
| | [3:09](https://www.youtube.com/watch?v=V4wMdKmCKuo&t=189s) | One click builds 154 write-ups on an empty site, and the engine finds all 8 hidden repeats |
| 💡 **Innovation** | [1:19](https://www.youtube.com/watch?v=V4wMdKmCKuo&t=79s) | Fix effectiveness: the same part was replaced twice, so it suggests looking upstream instead |
| | [2:32](https://www.youtube.com/watch?v=V4wMdKmCKuo&t=152s) | Why I deliberately didn't use an AI model for matching |
| | [2:51](https://www.youtube.com/watch?v=V4wMdKmCKuo&t=171s) | Squawk Box, the Rovo agent you can ask about any aircraft |
| | [4:11](https://www.youtube.com/watch?v=V4wMdKmCKuo&t=251s) | What makes it different: it reads what people write, not sensor data |
| 🌍 **Potential Impact** | [3:25](https://www.youtube.com/watch?v=V4wMdKmCKuo&t=205s) | What it saves: $136B in maintenance, aircraft-on-ground costs, parts pulled for nothing |
| | [3:52](https://www.youtube.com/watch?v=V4wMdKmCKuo&t=232s) | Why it's a safety issue, not just a cost |
| | [4:24](https://www.youtube.com/watch?v=V4wMdKmCKuo&t=264s) | Why a small maintenance team can actually adopt it |
| 🏪 **Bonus: Marketplace** | [4:30](https://www.youtube.com/watch?v=V4wMdKmCKuo&t=270s) | Squawk Back submitted to the Atlassian Marketplace |

---

![How I built it](https://raw.githubusercontent.com/vlww/Squawk-Back/main/devpost/banners/how-i-built-it.gif)

## How I Built It

Squawk Back is a **Forge app that runs entirely on Atlassian**. It makes no calls outside Atlassian, keeps its data in Forge storage, and makes no LLM calls of its own. Rovo handles the conversations; Squawk Back provides the facts.

```
 New squawk ──▶ Trigger ──▶ Matching engine ──▶ Links + Chronic Defect ──▶ Forge storage cache
                                                                                │
                      ┌──────────────────────┬──────────────────────┬──────────┴──────────┐
                      ▼                      ▼                      ▼                     ▼
               Squawk Back home        Squawk Trail panel       Sidebar status       Squawk Box (Rovo)
               Eagle Eye · lists       recurrence · fixes       badge · countdown    4 actions
```

Everything starts with a Forge trigger. When a work item is created, updated or deleted, Squawk Back re-checks that aircraft's history, links any repeats, and refreshes a per-aircraft cache in Forge storage. Every screen reads from that cache, which is why the panels open in a second or two instead of re-querying Jira each time. Long jobs, like loading the sample fleet, run on a Forge queue in the background so the admin page stays responsive and shows live progress.

| Piece | Forge module | Built with |
|---|---|---|
| Squawk Back home | `jira:globalPage` + `jira:projectPage` | Custom UI (React), bundled fonts |
| Squawk Trail | `jira:issuePanel` | Custom UI (React) |
| Sidebar status | `jira:issueContext` | Forge UI |
| Detection | Triggers on work item created, updated and deleted | TypeScript matching engine |
| Background jobs | Forge queue consumer | Sample fleet load and full re-scans |
| Squawk Box | `rovo:agent` + 4 × `rovo:action` | Rovo |
| Setup & sample fleet | `jira:adminPage` | Forge UI |
| Data model | 7 custom fields + 2 work types | Jira REST APIs |

**Squawk Box's four actions** give Rovo real data to work with instead of leaving it to search on its own:

| Action | Answers questions like… |
|---|---|
| `findRepeatDefects` | *"Which aircraft have chronic defects right now?"* |
| `getFixHistory` | *"What's been tried on N403SB's hydraulic problem?"* |
| `deferralsDueSoon` | *"Which MEL deferrals are due in the next 3 days?"* |
| `fleetHealthSummary` | *"Give me a fleet health summary."* |

**The data model.** Squawks carry custom fields for Tail Number, ATA Chapter, Station, Deferral Category, Deferral Due Date, Reported Date and Corrective Action, and use two custom work types, **Squawk** and **Chronic Defect**, each with its own eagle icon. Because these are ordinary Jira objects, everything Squawk Back produces also works in JQL, dashboards and plain Jira search.

**Two copies of one codebase.** The same code ships as two Forge apps: the Marketplace listing, and a separate copy that judges install from the link below. A deploy script swaps the app id only for the length of a command, so the judges' build can stay frozen while the Marketplace version keeps moving.

I built it with Claude Code as a pair programmer, working in short cycles: build a feature, deploy it to a development site, test it end to end in Jira, commit, then move on to the next one.

---

![Technology](https://raw.githubusercontent.com/vlww/Squawk-Back/main/devpost/banners/technology.gif)

## Technology

The heart of Squawk Back is a matching engine I wrote myself. It's a pure, unit-tested TypeScript module with no AI model behind it, so every match it makes can be explained, and every score can be checked by hand.

### From write-up to tokens

First, each write-up is turned into canonical words. The tokenizer lowercases the text, splits joined tokens like `ENG2` and `HYD/PRESS`, and then runs every word through an aviation dictionary of **124 abbreviations** and **105 synonyms**. Plurals are stemmed, and **86 stopwords** such as *on* and *during* are dropped.

| Stage | What happens | Example |
|---|---|---|
| Tokenize | Split into words, lowercase, strip punctuation | `HYD PRESS LO L SYS` → `hyd · press · lo · l · sys` |
| Expand | Apply the aviation abbreviation dictionary | → `hydraulic · pressure · low · left · system` |
| Canonicalize | Map synonyms to one word | `caution`, `light`, `warning` → `alert` |
| Scope | Only compare within the same aircraft, ATA chapter and 30-day window | N403SB · ATA 29 · last 30 days |
| Score | TF-IDF vectors, compared with cosine similarity | Real hydraulic variants scored **0.63–0.90** |
| Decide | Above a configurable threshold → link to the Chronic Defect | ✓ joined *N403SB · ATA 29* |

**Part of the abbreviation dictionary:**

| Shorthand | Means | | Shorthand | Means |
|:---:|---|---|:---:|---|
| `HYD` | hydraulic | | `INOP` | inoperative |
| `PRESS` | pressure | | `L` / `R` | left / right |
| `LO` | low | | `LT` | light |
| `CB` | circuit breaker | | `SYS` | system |

### Weighting words with TF-IDF

Not every word carries the same meaning. *Hydraulic* tells you a lot about a fault; *left* or *alert* shows up in a quarter of all write-ups and tells you very little. TF-IDF captures this. Each write-up becomes a vector with one weight per word:

$$w_{t,d} = \underbrace{\left(1 + \ln f_{t,d}\right)}_{\text{term frequency}} \cdot \underbrace{\left(\ln\frac{1 + N}{1 + \mathrm{df}(t)} + 1\right)}_{\text{inverse document frequency}} \cdot \gamma_t$$

Here *f* is how often word *t* appears in write-up *d*, *N* is the number of write-ups in the corpus, and *df(t)* is how many of them contain *t*. Three choices make this work on real maintenance data:

- **Sublinear term frequency** (1 + ln *f*) stops a word that's repeated in one write-up from dominating it.
- **Smoothed IDF** (the +1 terms) keeps weights positive and stable, even when an aircraft only has two or three write-ups to compare.
- **A domain weight** γ halves the weight of 46 words that appear in almost every write-up, like positions (*left*, *aft*), phases of flight (*taxi*, *climb*) and generic states (*inoperative*, *normal*):

$$\gamma_t = \begin{cases} 0.5 & \text{if } t \text{ is a generic term} \\ 1 & \text{otherwise} \end{cases}$$

A new Jira site has no history to learn from, so the corpus always includes a built-in reference set of 80 write-ups, plus the operator's own fleet once there is one. That way word weights make sense from the very first squawk.

### Comparing write-ups with cosine similarity

Two write-ups are then compared by the angle between their vectors. The result runs from 0 (nothing in common) to 1 (the same words with the same weights):

$$\mathrm{sim}(a, b) = \cos\theta = \frac{\sum_t a_t\, b_t}{\sqrt{\sum_t a_t^2}\,\sqrt{\sum_t b_t^2}}$$

A new squawk *s* is linked to an earlier squawk *h* only if every condition holds:

$$\text{tail}(s) = \text{tail}(h) \;\wedge\; \text{ATA}(s) = \text{ATA}(h) \;\wedge\; 0 \le t_s - t_h \le 30\text{ days} \;\wedge\; \mathrm{sim}(s, h) \ge \tau, \quad \tau = 0.45$$

Both the window and the threshold τ can be changed on the admin page. Links are then merged with a union-find, so if A matches B and B matches C, all three join one Chronic Defect even if A and C never matched directly. That mirrors how a fault really drifts in wording over time.

### A worked example

Here are two real write-ups from the demo, scored by the engine:

- **d** = `L SYS HYD PRESS LO LT ON DURING TAXI` → *left system hydraulic pressure low alert illuminated taxi*
- **c** = `L hyd caution illuminated` → *left hydraulic alert illuminated*

| Word | In how many of 82 write-ups | IDF | Weight in **d** | Weight in **c** |
|---|:---:|:---:|:---:|:---:|
| hydraulic | 8 | 3.22 | 3.22 | 3.22 |
| pressure | 7 | 3.34 | 3.34 | — |
| low | 6 | 3.47 | 1.74 *(generic)* | — |
| system | 3 | 4.03 | 2.02 *(generic)* | — |
| taxi | 3 | 4.03 | 2.02 *(generic)* | — |
| left | 14 | 2.71 | 1.36 *(generic)* | 1.36 *(generic)* |
| illuminated | 21 | 2.33 | 1.16 *(generic)* | 1.16 *(generic)* |
| alert | 25 | 2.16 | 1.08 *(generic)* | 1.08 *(generic)* |

Only the four shared words add to the top of the fraction:

$$\mathrm{sim}(d, c) = \frac{3.22^2 + 1.36^2 + 1.16^2 + 1.08^2}{\sqrt{37.1}\,\sqrt{14.7}} \approx \frac{14.7}{6.09 \times 3.84} \approx 0.63 \;\ge\; 0.45 \;\Rightarrow\; \text{linked}$$

The two write-ups share only one meaningful word, *hydraulic*, but it carries the highest weight, so they still match. Meanwhile `R pack tripped off in climb again` scores **0.00** against the hydraulic write-ups, and the two closer variants in that chronic defect score **0.85** and **0.90**.

### Built to work on real data, not a scripted demo path

- **Nothing is hardcoded.** The sample loader creates plain write-ups. Then it runs the same engine over them, comparing each one only with the write-ups that came before it, exactly as the live trigger would. All 8 chronic defects are found by the engine, not planted.
- **Messy input is handled.** Lowercase tail numbers are normalized, ATA chapters are padded (`5` → `05`), an empty reported date defaults to the creation time, and the panel and sidebar only appear on Tech Log work items.
- **Edits count too.** Changing a tail number or deleting a write-up re-scans both aircraft involved, so a chronic defect never points at stale data.
- **It's fast.** Each aircraft's trail is computed when squawks change and cached in Forge storage. That cut the panel's load time from about 10 seconds to about 1–2 seconds.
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
| Automated tests | **71**, all passing |
| Color pairs checked for contrast | **81**, all passing WCAG AA |
| Aviation dictionary | **124** abbreviations, **105** synonyms |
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

I wanted Squawk Back to feel like a real aviation product that a maintenance team would be glad to open, not a technical demo. Every screen answers one question for one person, and the visual language comes from the places these people already work: hangars, ramps and ops rooms.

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

**A complete product, not a single screen.** A first-time admin gets a live setup checklist and a one-click sample fleet. A first-time user gets a 3-step tour. From there, there's one home page, a **Squawk Back** tab inside the Tech Log, links in both directions between the home page and work items, and an **Ask Squawk Box** button wherever you might have a question. Empty states, loading states and permission errors all have designed screens, not blank panels.

**Less text, more signal.** I followed three rules: a label beats a sentence, a number beats a label, and details go in tooltips. The fonts are bundled with the app (all SIL Open Font License), because an app that runs on Atlassian can't load anything from outside.

The same identity carries through the demo video, the Marketplace listing and this page, so the product feels like one thing everywhere a person meets it.

![Fix effectiveness](https://raw.githubusercontent.com/vlww/Squawk-Back/main/marketplace/screenshot-3-fixes.png)
*Fix effectiveness: which fixes didn't hold, and what to try next.*

---

![Impact](https://raw.githubusercontent.com/vlww/Squawk-Back/main/devpost/banners/impact.gif)

## Impact

Repeat defects are a problem every operator has and few can afford to solve properly. Large airlines buy dedicated reliability suites and staff reliability engineers. Most of the industry is smaller than that, and it relies on someone reading write-ups by hand.

**Who it helps:**

| Role | Their pain today | What Squawk Back gives them |
|---|---|---|
| **Line mechanic** | Fixes the same fault again without knowing it's the fourth time | The full history and what already failed, right on the work item |
| **Maintenance controller** | Has to piece patterns together across shifts, stations and wording | Eagle Eye: every chronic defect in the fleet on one screen |
| **Reliability engineer** | Spends hours digging through logs before the real analysis can start | Chronic defects already grouped and ranked, with fix effectiveness |
| **Director of maintenance** | Needs evidence that repeats are being caught and corrected | A live, auditable record, all inside Jira |

The best fit is smaller operators that track their work in Jira and can't justify an enterprise reliability suite: regional airlines, charter and cargo operators, MROs and flight schools. For them, the alternative to Squawk Back isn't a better tool. It's nobody noticing.

**Why it matters:**

| | Evidence |
|---|---|
| 💰 **The spend is huge** | Global airline maintenance spending [passed $136 billion in 2025](https://www.oliverwyman.com/our-expertise/insights/2026/feb/global-fleet-and-mro-market-forecast-2026-2036.html), up 8% in a year. |
| ⏱️ **Downtime is expensive** | Boeing has estimated that an [aircraft stuck on the ground](https://en.wikipedia.org/wiki/Aircraft_on_ground) costs $10,000–$20,000 for an hour or two, and can reach $150,000 an hour. |
| 🔩 **Good parts get pulled** | Some airlines estimate that [no-fault-found and could-not-duplicate removals](https://aviationtoday.com/2005/08/01/special-report-avoiding-nff) make up 40–60% of all reported component failures. |
| 💸 **Repeat fixes cost more** | Every repeat means another unplanned removal, and unplanned removals [can cost 30–50% more than planned maintenance](https://aircargoweek.com/the-real-cost-of-aog/). |
| 📉 **Reliability is slipping** | [BCG](https://www.bcg.com/publications/2025/six-strategies-improve-airline-maintenance) reports that since COVID-19, technical dispatch reliability has fallen by as much as 50%, and maintenance-related delays have grown two- to threefold. |
| ⚖️ **It's required** | US air carriers must run a Continuing Analysis and Surveillance System under [14 CFR 121.373 and 135.431](https://rosap.ntl.bts.gov/view/dot/94492) to evaluate, analyze and correct weaknesses in their maintenance programs. |
| 🛡️ **It's a safety issue** | [EASA](https://www.easa.europa.eu/community/topics/recurrent-defects) links accidents and high-risk occurrences to recurrent defects that weren't controlled. |

Squawk Back goes straight at the mechanism behind those numbers. Catching a repeat early stops the next blind part swap, cuts the chance that a serviceable part gets pulled again, and gets the fault to someone who can find the root cause before it grounds the aircraft.

**What the demo proves.** On a 10-aircraft sample fleet, Squawk Back finds **8 chronic defects hidden across 154 write-ups**. It shows that a pressure switch was replaced twice without fixing anything, flags **3** of the chronic defects for engineering review, and links a freshly logged squawk to its chronic defect within seconds.

**It's realistic to adopt.** There's no server to run, no data to migrate and no integration project. A team that already uses Jira installs one app and sees results on its own data the same day.

> Squawk Back is decision support, not a certified maintenance record system. All demo data is fictional.

![Chronic Defects](https://raw.githubusercontent.com/vlww/Squawk-Back/main/marketplace/screenshot-6-chronic.png)
*Chronic Defects: every repeat in the fleet, ranked, with its recurrence strip.*

---

![Innovation](https://raw.githubusercontent.com/vlww/Squawk-Back/main/devpost/banners/innovation.gif)

## Innovation

Detecting chronic defects isn't a new idea. Large airlines buy dedicated reliability software, some of which [matches defects across spelling variations and abbreviations](https://atp.com/chronicx). Most other maintenance tools work from sensor and flight data. What's new is **what** Squawk Back reads, **where** it puts the answer, and **who** can use it:

| | Manual review | Separate reliability system | **Squawk Back** |
|---|:---:|:---:|:---:|
| Where it lives | Spreadsheets and memory | Its own application | **On the Jira work item itself** |
| Recognizes different wording | ❌ | ✅ | ✅ |
| Shows which fixes failed | From memory | Varies | ✅ **Recommends what to try next** |
| Plain-English questions | ❌ | Varies | ✅ **Squawk Box in Rovo** |
| Explains every match | Not applicable | Varies | ✅ **A score you can check by hand** |
| Getting started | Nothing to install | Procurement and integration | **One install, sample fleet in 2 minutes** |

Four things set it apart:

1. **It reads what people write, not what sensors record.** The human write-up is the richest and messiest record of a fault, and it's usually ignored by software because it's inconsistent. Squawk Back treats that messiness as the problem to solve.
2. **The answer lives where the work is.** Detection, history and the next step all sit on the same work item the mechanic is already using.
3. **It measures fix effectiveness.** Squawk Back doesn't just say "this repeated". It says *"this fix was tried twice and didn't hold, so try this instead."*
4. **Explainable on purpose, conversational on top.** The matching uses transparent math instead of an AI model, because in aviation you have to justify why something was flagged. Rovo then sits on top as the interface, so you get the trust of a checkable score and the ease of just asking a question.

![Squawk Box in Rovo](https://raw.githubusercontent.com/vlww/Squawk-Back/main/marketplace/screenshot-4-rovo.png)
*Squawk Box answers with real work item keys, dates and fixes.*

---

![Challenges](https://raw.githubusercontent.com/vlww/Squawk-Back/main/devpost/banners/challenges.gif)

## Challenges I Ran Into

The hardest challenge came after I thought I was done. My first Marketplace submission was **rejected by Atlassian's automated security scan**. The scanner flagged that some of my resolvers and Rovo actions served Tech Log data from the app's own cache without first checking that the person asking was allowed to see it. In a single-team demo that never shows up. On a real customer site, where not everyone can see every project, it would have been a genuine data leak.

I treated it as a design flaw, not a checkbox, and rebuilt how the app accesses data:

- **A permission check before every read.** Every user-facing entry point, including all four Rovo actions, now confirms that the user can browse the Tech Log project before returning anything, even data that comes from the cache.
- **Jira reads as the user, not the app.** Requests that show data to a person now run with that person's own Jira permissions, so the app can never show more than Jira itself would.
- **Fail closed.** If a permission check errors for any reason, the answer is "no access", never "allow".
- **Admin actions need admin rights.** Loading or resetting sample data requires the *Administer Jira* permission.
- **Patched dependencies.** I updated every package with a known vulnerability.
- **Tests for all of it.** 29 new tests cover the permission gates, which brought the suite from 42 to **71** tests.

The scanner's ticket is now marked **Patched**, and version 2.4.0 with these fixes is back in review for the Marketplace. The judges' installation link deliberately stays on a separate, frozen build, so nothing changes under you during judging.

Here are the other challenges along the way:

| Challenge | What happened | How I solved it |
|---|---|---|
| **Marketplace security scan** | The first submission failed an automated authorization check | Permission checks before every read, Jira reads as the user, fail-closed checks and 29 new tests (see above) |
| **No parent-level work type** | Jira's API can't create a custom work type at the parent level | Chronic defects connect to their write-ups through issue links and a label, and my own UI shows the grouping |
| **The wrong Rovo** | Early tests asked general Rovo, which keyword-searched for "chronic" and found nothing | **Ask Squawk Box** buttons open Rovo straight on my agent, and chronic items are labeled so even general search finds them |
| **No outside resources** | An app that runs on Atlassian can't load fonts or scripts from a CDN | Bundled every font and asset into the app itself |
| **Off-by-one-day deadlines** | Due dates computed in UTC showed "due today" a day early for US users | All deadlines now use the viewer's local time zone |
| **A panel trapped in a scroll box** | A leftover height setting fixed the panel's height | Removed it, so the panel grows to fit its content |
| **Privacy vs. polish** | Remembering who has seen the tour seemed to need stored account IDs | Kept that flag in the user's own browser, so the app stores no personal data |
| **Looking stock** | Atlassian's built-in components made the first version look like plain Jira | Rebuilt the main screens in Custom UI with their own brand, type and motion |

---

![Accomplishments](https://raw.githubusercontent.com/vlww/Squawk-Back/main/devpost/banners/accomplishments.gif)

## Accomplishments That I'm Proud Of

- 🛫 **A real product, in production.** Detection, trails, Eagle Eye, deferrals, an agent with four actions, onboarding and setup, all deployed and working end to end.
- 🧠 **A matching engine that speaks mechanic.** It handles real maintenance shorthand, every match comes with a score you can verify by hand, and 71 tests back it up.
- 🔐 **Security I can stand behind.** I turned a failed security scan into permission checks on every read and a patched, re-reviewed release.
- 🦅 **An identity of its own**, from a hand-drawn eagle to cockpit-style type, with every color pair checked for accessibility.
- ⏱️ **About three minutes from install to "aha"** for anyone with a Jira site, thanks to one-click sample data.
- 🔒 **Private by design.** No calls outside Atlassian, and no personal data stored.
- 🏪 **Submitted for listing** on the Atlassian Marketplace ([review ticket](http://go.atlassian.com/marketplace-support/ECOHELP-198954)).

---

![What I learned](https://raw.githubusercontent.com/vlww/Squawk-Back/main/devpost/banners/learned.gif)

## What I Learned

- **Domain detail is the feature.** MEL categories, ATA chapters and the word "squawk" itself are what make the app credible to the people who would actually use it. Getting those right mattered more than any visual polish.
- **Forge is a serious product platform.** Custom UI, triggers, queues, storage and Rovo actions together were enough to build something that feels native and self-contained, with no backend of my own.
- **Agents are only as good as their tools.** Squawk Box became reliable once its actions returned clean, structured data instead of leaving Rovo to search.
- **Explainable beats magical.** A matching engine I can trace step by step is easier to test, tune and trust than a black box, and that matters in a safety-critical field.
- **Security is part of the product.** A demo with one user hides permission bugs that a real customer would hit on day one. Shipping to the Marketplace forced me to think about every person who might open the app, not just me.
- **Cutting text is a design skill.** Every sentence I deleted made the app feel more professional.

---

![What's next](https://raw.githubusercontent.com/vlww/Squawk-Back/main/devpost/banners/next.gif)

## What's Next for Squawk Back

The first goal is getting Squawk Back approved on the Marketplace and into the hands of a real maintenance team. Then:

| Next | Why it matters |
|---|---|
| 🔌 **Connect to existing maintenance systems** through a Teamwork Graph connector | Squawks would flow in automatically from the tools operators already use |
| 🔁 **Rogue part tracking** | Follow individual serial numbers that keep getting removed and reinstalled across aircraft |
| 📊 **Exportable reliability reports** | Ready-made inputs for an operator's regulatory surveillance reviews |
| 🎛️ **Per-operator tuning** | Custom abbreviation dictionaries for each fleet's own shorthand |
| 📨 **Jira Service Management intake** | Line stations could raise squawks from a simple request form |

---

![Try it yourself](https://raw.githubusercontent.com/vlww/Squawk-Back/main/devpost/banners/try-it.gif)

## Try It Yourself

Install it with **[this installation link](https://developer.atlassian.com/console/install/38a51b2c-bac7-4071-ad5f-7e5ae764c2d0?signature=AYABeEYiZ2uiy8iyvSmRGj%2F6hcYAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucB6GE9VyL1NnUKMUTmGEdFMwAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDE82%2FZRrb9mE2a1PuAIBEIA7p5vx7J5Fknf6TpXkyKIOq%2FGMie91DP4zaLwy3s%2FnXVzCYBI2R85Q9Dj7q3PG5vw1Gm1SGh%2BD8AZ4hzQAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgFhm3GvV1NaMK1l9rBAeYfnAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMd%2BBo7lLbQ1h2jSmvAgEQgDtgQvOA94Ayx%2B4OTx8ihGVadJ19MtrL500v5BY%2FjPc4iUkYuUo7vZ1r%2BGZVMxjkv8kK0S5a9nDB81%2BGXgAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAail73ujBx36HJG%2F0jJnJ%2FoAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAyR8rVv8tufROeEr1cCARCAO0hFWuI4Czqd48NPF8oAJvbYVRIbb8xl7dRP6kTUiwCG0HeX2O%2BRnFI851yEOF5qdPOgC%2Bon8pp40gubAgAAAAAMAAAQAAAAAAAAAAAAAAAAAOMt%2FGtTPJQMR%2FOXOnfOEkf%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADKdU3IsL7LrUgMACjuGoOBrjsxcFi%2Fkzl8YZfCY018IKdZ5kqk2w9CaBBtflYjgn1L2P0OZ46GZ%2Bi1%2B432TzA9TFb4%3D&product=jira)** (Marketplace: submitted for listing, [review ticket ECOHELP-198954](http://go.atlassian.com/marketplace-support/ECOHELP-198954)). It works on any Jira Cloud site you administer, including a free developer site.

The whole tour takes about five minutes. Step 5 is the one to try if you want to see that nothing is scripted: type your own wording of a fault and watch the engine decide.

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
