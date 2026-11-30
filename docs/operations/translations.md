# Maintain a Japanese translation

Select the edition and canonical path in its publication list. The pinned English Git blob
is the reference for that edition. A release can ship with missing translations.

## Decide whether to publish

When incorporating a new or revised translation, a human checks it against the English
original and decides whether readers should see it. Keep the draft in the proposed change
until that decision. For a human-authored translation, give review feedback and record the
decision on the PR.

An edition transfer can reuse a translation already accepted this way. The checked hash
determines whether the destination displays the source-change notice. A human reviews
subsequent edits when incorporating the revised wording.

## Request an AI-assisted translation

Ask the agent to follow the [agent translation instructions](../agents/translation.md) and give
it an edition ID and a scope. Specify one or more canonical paths, ask for untranslated documents,
or ask it to check all published documents for missing translations and English source changes.
The agent groups related documents into PRs based on what a reviewer can check together.

For Codex Cloud, choose the `gitlode/docs` repository and a base branch that contains the agent
instructions. Use the [project's development environment](../contributing/development.md#environment-and-commands)
and confirm the Cloud environment can install dependencies, acquire the pinned upstream sources,
and create a topic branch and PR.

For example, use this request from `main` to try the workflow with one document:

```text
Follow docs/agents/translation.md. Add the Japanese translation of
packages/plugin-file-type/README.md for the next edition. Commit the translation
and its manifest record on a topic branch and open a PR against main for review.
```

Use the PR's pinned English links to review the Japanese against the original. Check any
exceptions or questions noted by the agent and confirm the validation results. For a PR created
in Codex Cloud, send correction requests in the original Cloud chat. Codex applies the changes
to the existing PR branch and records the reasons in the follow-up commit message. Review the
final diff and merge the accepted change. The merge records the human review decision.

If the pin moves during review, compare the affected English file hashes at the new pin and
recheck any originals that changed. Publish using the
[GitHub Pages procedure](deployment.md#prepare-then-publish).

Use feedback from reviews to refine the agent instructions when a terminology or style decision
recurs.

## Transfer between editions

Use a transfer when preparing a complete replacement for an edition, such as a new stable release.
It replaces every file under `translations/ja/<to>/`, including drafts and unreferenced Markdown.
Git history can restore committed contents. Commit or save any work in the destination directory
before running the transfer on the PR branch.

Acquire the configured pins, then run `npm run translations:transfer -- --from next --to stable`.
Both arguments accept any registered edition ID. The command matches each path in the destination
publication list against the source manifest, copies the matching translation and retains its
checked English SHA-256. Relative links to targets that exist only at the origin become links at
that pinned upstream commit. Readers see a source-change notice when the checked hash differs
from the destination English file. Pages without a matching record use English fallback, including
every page when the result is an empty manifest.

Review the additions, changes and removals under the destination directory in the PR. Use the
`review` and `missing` counts to check source-change notices and fallbacks. Commit the manifest,
added Markdown and removed files together, then validate the edition. Repeating the transfer with
the same inputs produces the same destination files.

The command prepares the replacement before changing the destination. If a transfer is interrupted,
confirm that the process identified by `.generated/translation-transfer.lock` has exited. Inspect
the destination and the `previous` directory in the corresponding `.generated/transfer-<edition>-*`
run before retrying. Restore the saved directory if the destination was left absent, or recover
committed translations from Git. Remove the stale lock after checking the state.

## Add or correct a translation

Use `translations/ja/<edition>/manifest.json`. Store each new or revised translation at
`translations/ja/<edition>/<sourcePath>`, preserving the original directory structure and
filename. For `packages/plugin-file-type/README.md`, use
`translations/ja/<edition>/packages/plugin-file-type/README.md`. Earlier revisions of the
edition's translations are available in Git history.

1. Run `npm run content:stage` after acquiring the configured pins. Open the resulting
   `manifest.json` and locate the document by edition name and `sourcePath`. Use its
   `sourceUrl` to inspect the exact English revision and its `sha256` for the translation record.
2. Add or edit the Markdown at that path. Keep the original English headings as written so
   section links use the same anchors in both locales. Keep commands and output examples
   faithful to the original. Translate link labels in the body and preserve their destinations.
   Relative links resolve from the canonical English document's directory.
3. In the edition's manifest, maintain one record for the edition, locale and canonical
   path. Set `translationPath` to the translation's repository-relative path. When revising a
   translation stored at an older path, move the Markdown and update its manifest record in the
   same change. Set `sourceSha256` to the hash of the English text actually checked. A Japanese-only
   correction against the same original keeps the existing hash.
4. When the original changes, compare its previous and current texts and check the affected
   passages. Include the new checked hash in the proposed change, even when the existing
   Japanese remains accurate. Incorporate it into the publication branch after human review.
   The site displays a source-change notice while the old hash is in use. An unchanged file
   remains current across a commit change.
5. Follow the [edition verification procedure](editions.md) to build the site and verify the
   Japanese route, language switch, matching section anchors, links and examples. A missing
   record produces the English fallback with a Japanese notice. A record pointing to a missing
   file fails validation.

Stable corrections and additions follow the [stable release policy](editions.md#stable-release-policy).

## Handle defects in the original

Translate the pinned English faithfully, including passages with suspected errors or omissions.
You may describe a source defect in the translation PR description and link to the affected
passage in the pinned original. Corrections to the English belong in a separate upstream change.

If following a defective instruction could have serious consequences, describe the risk in
the PR description and ask the human reviewer to decide how to handle the affected translation
before it is merged. Possible responses include adding an explicit warning for readers or
deferring the translation until the edition uses a corrected source.

## Apply a correction across editions

When reviewing a correction to a released translation, check whether the other edition needs it.
A fix that applies to both can edit both Markdown files in one PR. If the development edition's
English has diverged, adapt the translation to that original in the same PR or in a linked PR.
Check each affected edition against its pinned English before changing its recorded hash. An
edition-specific correction can be applied only where it is needed. Review these file edits in
the normal PR flow so corrections needed for the next release are carried forward.
