# F.U.A. / The User's Room — Tagging and ingestion standard

Version: 1.0.0 (proposed, owner review)

The tagging registry lives in `js/tag-routing.js`. It is shared by the browser and offline preparation tool. No model, API key, connected notebook, or internet service is required to classify records. This is a proposed operational convention, not an assertion that a tag authorizes publication.

## Tag namespaces

- **Routing:** exactly one `ur:` tag on every record prepared by the tagged importer. Unknown routes, absent routes, multiple routes, conflicting explicit types and malformed records are held for review. Existing unprefixed tags are not changed.
- **Descriptive:** ordinary tags or new namespaces, e.g. `fua:division-13`, `project:ddc`, `epoch:postoli`, `topic:color-science`. Suggested conventions, not required routes. Use lowercase kebab-case, stable identifiers, no spaces in new namespaced tags, and max 80 characters per tag. Several descriptive tags may coexist.
- **Publication:** separate from tags. Tags are not permissions. Journal imports are private, even if the source says public. Glossary, stats and genealogy are local owner-staged content, not automatic publication. Do not apply a route to personal or confidential materials; review export scope first. `privacy:personal`, `privacy:private`, `privacy:confidential`, `privacy:locked`, simple tags `personal`, `private`, `confidential`, and JSON `locked: true` are hard holds. This is an explicit denylist, not a classifier capable of recognizing every sensitive note. Untagged content is held too.

| Routing tag | Destination | Required fields |
| --- | --- | --- |
| ur:milestone | Progress Log | title/name |
| ur:prompt | Prompt Library | title/name |
| ur:research | References | title/name |
| ur:conversation | Conversations | title/name |
| ur:music | Music | title/name |
| ur:writing | Writing | title/name |
| ur:glossary | Glossary | term/name/title, definition/body |
| ur:genealogy | Genealogy | name/title, year, family |
| ur:stats | Stats | title/name, columns, rows (JSON) |

Journal date is ISO YYYY-MM-DD; absent date defaults to the day of preparation (UTC). Journal tags are preserved and normalized; structured destinations do not have tag fields, so the local manifest records their routing tag. Explicit type, if provided, must agree with the route. Supply a stable ID where possible. Generated IDs are deterministic within destination; IDs are collision checked in each batch and the browser will not replace existing structured IDs through tagged staging. Field Log, Photography, TV, forum and Darkroom are not routed by this version: their distinct schemas and disclosure requirements must be reviewed before enabling routes. Nothing is moved or deleted.

## Notion without AI

Export a selected page or database in **Markdown & CSV** format. Extract the export ZIP with your device's normal ZIP utility. Do not export an entire private workspace just to populate this public site. For database CSV, use a Tags property with one routing tag per row plus descriptive tags. The standard accepts Name or Title, Tags or Labels, Date (ISO), Type (optional; must agree), Body/Content/Notes and other scalar columns. Additional CSV properties are appended to the private journal body, so inspect them carefully. A CSV exports database properties, not necessarily page bodies; Markdown files are separate records, not automatically joined to CSV rows. For Markdown, use YAML-style one-line properties or explicit Tags: metadata, and a title heading. Unrecognized Notion metadata/date formats must be corrected, not guessed. Attachments and ZIP archives are not imported directly.

Example:

```csv
Name,Tags,Date,Body
Example milestone,"ur:milestone, project:ddc",2027-01-01,Public-safe technical milestone
```

```markdown
---
title: Example research reference
tags: [ur:research, topic:color-science]
date: 2027-01-01
---
# Example research reference
Technical notes suitable for a public audience after review.
```

For JSON use an array of records or an object with a records array, each with tags. CSV and Markdown are suitable for journal and simple glossary/lineage records; use JSON for tabular stats. Existing backup/chat imports remain separate, unchanged.

## Browser workflow

Import / Export → Tagged import → choose source files → Preview routing → inspect destinations and held records. Stage journal records (private) and structured records separately. Existing structured IDs are skipped, not overwritten. Download the owner backup before major work. Publication remains the existing explicit Owner Mode review; for journal records, individually change visibility from private to public only when appropriate.

## Bulk offline preparation

From a checkout with Node.js:

```sh
node scripts/prepare-tagged-import.js ~/Downloads/selected-notion-export --out ~/Documents/ur-review-001
```

The tool recursively reads supported extracted files (no symlinks or attachments), supports JSON, JSONL/NDJSON, CSV and Markdown, and creates new private 512 KiB-or-smaller batches plus a source/record/route manifest. The output directory must be new and outside the repository. Nothing connects to Notion, writes the repo, commits, or publishes. Inspect held and oversized records, redact personal information, then import the approved batches through **Tagged import** (not the legacy generic importer). Prepared batches preserve routing tags and stable IDs; the tagged browser staging path skips collisions. Total browser storage still has a shared quota; batching cannot overcome that. Larger datasets should be reviewed as schema-validated repository data changes via a separate branch, not by disabling the browser limit.

### Reviewed repository candidates (larger than browser capacity)

After separately inspecting and redacting a source set intended for public disclosure, run:

```sh
node scripts/prepare-tagged-import.js ~/Documents/approved-records.json --out ~/Documents/ur-review-002 --base-data ./data --reviewed-public-candidates
```

This produces append-only, schema-validated candidate copies of journal/glossary/genealogy/stats JSON under the private output directory. Existing IDs are skipped; journal candidates are marked public **only in the candidate copy**. Review diffs, check sensitive information and run repository validation before manually committing candidates on a review branch. The script never writes the repository or publishes. Re-run against current main before merging to avoid stale snapshots. Large published datasets may still affect client load and storage; this mode is not a storage migration.

## Governance

One owner-approved registry for the agency; one new identifier per meaning. Propose additions by PR with a destination schema, example, unit tests and migration/compatibility note. Never repurpose old IDs. Preserve ordinary tags; do not infer publication consent from a routing tag. Keep private Notion URLs, credentials, personal notes, private exports, attachments and review manifests out of the public repo. No automatic synchronization with Notion or Obsidian.
