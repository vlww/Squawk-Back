# Squawk Back: Marketplace listing kit

Everything here is ready to paste into the Marketplace Partner portal. All screenshots use fictional sample data.

## Assets

| Asset | File | Spec |
|---|---|---|
| App logo | `icon-144.png` | 144 × 144 PNG, bounded chiclet, no Atlassian logos |
| Banner | `banner-1120x548.png` | 1120 × 548 PNG (source: `banner.html`) |
| Screenshots | `screenshot-1-fleet.png` … `screenshot-6-chronic.png` | 1840 × 900 PNG, app shown inside Jira |
| Highlight crops | `highlights/*-580x330.png` | 580 × 330 PNG |

Screenshots are rebuilt with `compose.sh` and highlights with `highlight.sh`, from raw captures. The raw captures are git-ignored because they show the site owner's avatar; the composed versions mask it.

## Name and tagline

- **Name** (60 max): Squawk Back
- **Tagline** (130 max): Catch repeat aircraft defects written in different words, group them as chronic, and see which fixes never held.

## Summary (short description)

Squawk Back reads every new aircraft defect write-up ("squawk") in Jira, links repeats of the same fault on the same tail even when they are worded differently, groups them as a Chronic Defect, and shows which fixes did not hold. Runs entirely on Atlassian.

## Highlights (exactly 3; title ≤ 50, summary ≤ 220)

1. **Same fault, different words, caught**
   HYD PRESS LO L SYS and "left hydraulic pressure low light" are the same squawk. Squawk Back expands shorthand, compares write-ups on each tail and links repeats into one Chronic Defect.
   Image: `screenshot-2-trail.png` / `highlights/trail-580x330.png`

2. **See where the fleet keeps breaking**
   A heat map of every aircraft and ATA chapter, the top chronic defects, and MEL deferrals that are overdue or due within 3 days. Every cell and tile opens the matching work items.
   Image: `screenshot-1-fleet.png` / `highlights/fleet-580x330.png`

3. **Ask Squawk Box in Rovo**
   A Rovo agent that answers "what's been tried on N403SB's hydraulic problem?" with dates, work item keys and a suggested next step, straight from your Tech Log.
   Image: `screenshot-4-rovo.png` / `highlights/rovo-580x330.png`

## Screenshot captions (≤ 220)

1. Eagle Eye on the Squawk Back home page: write-ups per aircraft and ATA chapter. Crimson cells are open chronic defects; tiles count the repeat rate and MEL deferrals coming due.
2. Squawk Trail on a write-up: five reports of the same hydraulic fault in 24 days, linked automatically although each was worded differently.
3. Fix effectiveness: the pressure switch was replaced twice and the fault came back within 6 days each time, so Squawk Back suggests looking upstream.
4. Ask Squawk Box opens Rovo Chat on the agent: fix history for a tail and chapter, with dates and work item keys, from data in your own Jira site.
5. One-click setup: creates the Tech Log project, fields and work types, and loads a fictional 10-aircraft fleet with planted repeat defects.
6. Chronic defects: a recurrence strip, failed fixes and what to consider next; three or more failed fixes flag it for engineering review.

## Long description

**The problem.** In aviation, a squawk is a defect write-up by a pilot or mechanic. Operators must catch repeat and chronic defects, the same fault coming back on the same aircraft. But people describe the same fault in different words, so repeats slip through and the same part gets swapped again.

**What Squawk Back does**

- **Repeat detection on create.** Each new write-up is compared with the same tail's write-ups in the same ATA chapter over the last 30 days. Aviation shorthand is expanded (HYD → hydraulic, INOP → inoperative, L/R → left/right) and TF-IDF similarity finds matches. Matches are linked and grouped under a Chronic Defect work item.
- **Squawk Trail panel** on every write-up: the repeat timeline, fixes tried, match scores and open deferrals.
- **Fix effectiveness.** Spots the same part replaced repeatedly, repeated resets or no-fault-found, and parts swapping, then suggests what to consider next.
- **MEL deferral tracking.** Category B, C and D due dates are derived automatically (3, 10 and 120 days). Overdue deferrals show in crimson everywhere.
- **Squawk Back home.** Eagle Eye heat map, chronic defects, deferrals due and the 30-day repeat rate. Everything is clickable.
- **Squawk Box Rovo agent.** Find repeat defects, get fix history, list deferrals due and summarize fleet health. Ask Squawk Box buttons open it with the right question.
- **One-click sample fleet.** Lets you evaluate it on an empty site in two minutes.

**Runs on Atlassian.** No external services, no AI models in the app, no data leaves your site. Settings and a per-aircraft cache are kept in Forge storage.

**Decision support only.** Squawk Back is not a certified maintenance record system. Always follow your approved maintenance program.

## App audit (done)

| Check | Result |
|---|---|
| Egress | None. No `permissions.external` in the manifest; eligible for Runs on Atlassian (confirmed by `forge deploy`). |
| Scopes | `read:jira-work`, `write:jira-work`, `manage:jira-configuration` (work types, link type, field screens, work type icons), `manage:jira-project` (creates the Tech Log project), `storage:app`. `read:jira-user` was unused and has been removed. |
| Data stored | Forge KVS only: setup ids, detection settings, job status, and a per-aircraft cache of write-up keys, summaries, ATA, station, dates, status, corrective action and deferral info. Forge deletes it on uninstall. |
| Personal data | None stored by the app. No account ids, names or emails in storage. The job queue passes the installing admin's account id once, to set the project lead. |
| Logs | Warnings log Jira status codes, field keys and work item ids only. No summaries, user data or secrets. |
| Credentials | The app never asks for or stores passwords or API tokens. |
| Errors | User-facing errors are mapped to plain messages. Raw Jira responses are never shown. |
| AI | No Forge LLMs or external models. The Rovo agent is Atlassian's Rovo calling the app's read-only actions. |
| Licensing | Not enabled (`app.licensing` absent). Needed only for a paid listing. |

## Fields the listing form will ask for that I can't fill in

These belong to you as the partner. Most cannot be generated:

1. **Partner (vendor) profile**: legal/display name, contact email, support contact, address. Created once in the Marketplace Partner portal.
2. **Privacy policy URL**. It must be live and hosted on your own domain; Atlassian checks it. A GitHub page is usually not accepted for partner policies.
3. **End-user terms / EULA URL**, unless you choose Atlassian's standard customer agreement.
4. **Support channel**: a URL or email for issues (for example a GitHub Issues page or a help desk).
5. **Documentation URL** (the repo README works).
6. **Pricing model**: free or paid. Paid needs `licensing` in the manifest, a new major version, and a Marketplace pricing tier.
7. **Forge security questionnaire** and the **Privacy & Security tab**: data residency, retention after uninstall, GDPR controller/processor role, CCPA, whether you have a CAIQ Lite. The audit table above has the facts; you must attest to them.
8. **Partner security questionnaire** (one-time, about you as a vendor: vulnerability handling, incident contact).
9. **App key link**: choose this Forge app (`38a51b2c-bac7-4071-ad5f-7e5ae764c2d0`) when you create the listing. Distribution must be enabled first.
10. **Categories and keywords**: suggestion: *IT & helpdesk*, *Project management*; keywords aviation, maintenance, MRO, defects, reliability, MEL.
11. **Optional video** (≤ 30 s): record the fleet heat map and a click into a chronic defect.

## Sources

- Marketplace app listing requirements: https://developer.atlassian.com/platform/marketplace/creating-a-marketplace-listing/
- Listing Forge apps: https://developer.atlassian.com/platform/marketplace/listing-forge-apps/
- App approval guidelines: https://developer.atlassian.com/platform/marketplace/app-approval-guidelines/
- Security questionnaires: https://developer.atlassian.com/platform/marketplace/app-security-questionnaires/
- Privacy and security tab: https://developer.atlassian.com/platform/marketplace/security-privacy-tab/
