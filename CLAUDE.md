# Squawk Back — project brief

Forge app for Jira Cloud, built for **Atlassian Codegeist 2026**.
Repo: https://github.com/vlww/Squawk-Back

- **Hard deadline: Dec 22, 2026, 12:00pm PT.** No changes allowed after that.
- **Judging: Jan 5 – Feb 3, 2027.** Everything (deployed app, demo site, install) must keep working until then. Don't break production after the deadline.
- Judges' app runs branch judges-live (28d6883 + tour fix). Never deploy main to the judges' app.

## Category and bonus targets
- Category: **Apps for Specialized Industries**.
- Bonus target: **Best Marketplace published app** only (decided Dec 2026). Teamwork Graph and Atlassian MCP are out of scope.
- The Rovo agent ships as a core feature, not as a bonus entry.
- A submission can win only one Grand Prize + one bonus, so **bonus work must never put the core app at risk**.

## The problem
In aviation, a "squawk" is a defect write-up logged by pilots or mechanics. Airlines must catch repeat/chronic defects (the same fault recurring on the same aircraft), but people describe the same fault in different words ("HYD PRESS LO L SYS", "left hydraulic pressure low light", "L hyd caution illuminated"), so patterns get missed and root causes go unfixed.

## The app
Runs on Atlassian: **no external egress, Forge storage only, no Forge LLMs.**

1. **Jira project "Tech Log"**: each squawk is a work item with custom fields: Tail Number, ATA Chapter (2-digit), Station (airport code), Deferral Category (MEL A/B/C/D or none), Deferral Due Date.
2. **Repeat detection**: on work item created, compare against the same tail's squawks from the last 30 days in the same ATA chapter, using text similarity in our own code (tokenize, expand aviation abbreviations like HYD→hydraulic, PRESS→pressure, LO→low, INOP→inoperative, L/R→left/right, LT→light, CB→circuit breaker, then TF-IDF cosine). Above threshold → link the work items and create/update a "Chronic Defect" parent. Thresholds configurable.
3. **Issue panel "Squawk Trail"**: timeline of this tail's related squawks, fixes previously attempted, repeat status.
4. **Admin/global page** with a "Load sample fleet data" button that creates ~150 realistic squawks across 10 tails (N401SB–N410SB) with deliberately planted repeat patterns in varied wording. Judges install on an empty site, so this must work in **one click and be idempotent**.
5. **Rovo agent "Squawk Box"** with `rovo:action` modules: `findRepeatDefects(tailNumber)`, `getFixHistory(ataChapter, tailNumber?)`, `deferralsDueSoon(days)`. (Later session.)

Position it as **decision support, not a certified maintenance record system**. All data is fictional — never real airline data.

Design is 20% of judging: keep the UI clean and polished.

## Working rules
- Ask the user before any decision that's hard to reverse.
- Forge needs Node LTS 22.x (22.23.4+) or 24.x (24.22.1+). Node is managed with nvm (`nvm use 22`). Never use sudo for npm/forge.
- Never ask for, store, or commit the Forge API token. The user runs `forge login` themselves.

## Git rules (apply to every session)
- Commit at each working milestone, roughly every meaningful step.
- Commit messages: ~3 words, all lowercase, no period (e.g. "add similarity engine", "scaffold forge app").
- **NEVER add a Co-Authored-By trailer or any Claude/AI attribution** to commits, PRs or files. The user is the sole author.
- Push to main after each commit.
