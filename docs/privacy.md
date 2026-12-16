---
title: Privacy Policy
permalink: /privacy/
---

# Squawk Back Privacy Policy

**Effective date:** December 16, 2026

Squawk Back is an app for Jira Cloud, built on Atlassian Forge. This policy explains what information the app handles and how. In short: **Squawk Back runs entirely on Atlassian's infrastructure, sends no data anywhere else, and stores no personal data.**

## Who we are

Squawk Back is developed and maintained by an independent developer (the "developer", "we"). You can contact us through the channels listed under [Contact](#contact).

## Where the app runs

Squawk Back is a Forge app that qualifies as **Runs on Atlassian**:

- All of the app's code runs on Atlassian's Forge platform.
- The app makes **no network calls outside Atlassian**. It does not send data to the developer or to any third-party service.
- The app does **not** use any external AI or language model. When you use the Squawk Box agent in Rovo, Rovo is operated by Atlassian under Atlassian's own terms, and it calls the app's read-only actions inside your Jira site.

## What the app reads

To find repeat defects, the app reads work items in your site's **Tech Log** project, including their summaries, descriptions, custom field values (tail number, ATA chapter, station, deferral category and due date), dates, statuses and issue links. It reads only what it needs for these features, using the Jira permissions listed below.

## What the app stores

The app stores a small amount of data in **Forge storage**, which is hosted by Atlassian and isolated to your Jira site:

| Data | Purpose |
|---|---|
| Setup identifiers (project, field, work type and link type IDs) | So the app can find the objects it created |
| Detection settings (for example, match thresholds) | So your configuration is kept |
| Background job status | To show progress when loading or resetting sample data |
| A per-aircraft cache of write-up keys, summaries, ATA chapter, station, dates, status, corrective action and deferral information | To show the Squawk Trail and fleet views quickly |

This stored data describes aircraft maintenance records, not people. The app does **not** store account IDs, names, email addresses or any other personal data in Forge storage.

**Setting the project lead:** when an administrator runs setup, the app uses that administrator's Atlassian account ID once to set them as lead of the Tech Log project it creates. The account ID is passed to Jira for that purpose only and is not stored by the app.

**In your browser:** the app remembers whether you have already seen its 3-step introduction tour by saving a simple "seen" flag in your own browser's local storage, keyed to your Atlassian account ID. This flag never leaves your browser and is not sent to the developer. You can clear it at any time by clearing your browser's site data.

## Data retention and deletion

Data in Forge storage is kept for as long as the app is installed. When you **uninstall** Squawk Back, Atlassian deletes the app's Forge storage for your site. Work items, fields and work types the app created in Jira stay in your Jira site and can be deleted by a site administrator like any other Jira content.

## Permissions the app requests

| Permission | Why |
|---|---|
| `read:jira-work` | Read Tech Log work items to detect repeats and build trails |
| `write:jira-work` | Create links between repeat write-ups, create and update Chronic Defect work items, and load sample data |
| `manage:jira-configuration` | Create the app's work types, icons, issue link type, custom fields and field screens during setup |
| `manage:jira-project` | Create the Tech Log project during setup |
| `storage:app` | Keep settings, job status and the per-aircraft cache in Forge storage |

## Data location and security

All data handled by the app stays within Atlassian's Forge platform and your Jira site, and is subject to Atlassian's security and data-residency controls. Because the app has no external connections, there is no developer-operated server or database that holds your data.

## Sample data

The optional sample fleet that the app can load is entirely fictional. It does not contain real aircraft, operators or people.

## Children

Squawk Back is a business tool and is not directed at children.

## Changes to this policy

If this policy changes, the updated version will be published at this address with a new effective date.

## Contact

Questions about privacy or this policy can be sent through the project's [GitHub issues](https://github.com/vlww/Squawk-Back/issues) or the [support page](../support/).
