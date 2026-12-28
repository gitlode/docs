# Update an edition

To advance `next` or publish a new release, start with the [source update procedure](#review-a-source-update-pr).
For a path or label change, edit `config/editions.json` and [build and verify](#build-and-verify).

The edition IDs `stable` and `next` identify the release and development editions in configuration,
translation paths, staging and verification reports. Every registered edition uses the same build
and transfer rules. The header dropdown follows the registry order in both languages.

| Field              | Effect                                                                                                                                                              |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `path`             | One unique lowercase URL segment under `/docs/`, for example `latest`. Use letters, digits and hyphens between words. Changing this field moves the entire edition. |
| `label`            | Reader-facing text on the landing pages, navigation and attribution. A label-only edit preserves URLs. Use plain text such as `Latest Release`.                     |
| `ref` and `commit` | The upstream ref to fetch and exact commit to publish. Resolve and review both when updating the source.                                                            |

For example, set the next label to `Develop` and retain path `next` to keep existing
links. Set its path to `develop` to move those pages under `/docs/develop/`. Both
editions are assembled into a fresh artifact. Changing paths creates no redirect from the old path.

## Review a source update PR

For each source update, a maintainer chooses the pin, prepares a topic branch and opens a
pull request in `gitlode/docs`. The read-only [validation workflow](../../.github/workflows/ci.yml)
checks the proposed revision, builds the site and verifies HTTP responses and search.

- **Stable:** The gitlode release maintainer opens the PR when publishing the upstream
  package. The docs update can proceed with English fallback while translations are pending.
- **Next:** The developer who integrated upstream documentation changes opens the PR when
  those changes are ready for readers. One PR can include several related changes.

### Compare the upstream revisions

Start with a clean checkout and the [development environment](../contributing/development.md#environment-and-commands)
ready. Run the commands from the docs repository root **before editing the pin**.

1. Record the target edition's `ref` and `commit` from `config/<edition>/source.json`.
   The current commit is `OLD`. Run `npm run source:acquire` to make it available in
   `.generated/source`. If the branch has advanced, acquisition still retains the configured pin.
2. Choose the upstream branch or release tag. Find its full ref and commit with
   `git ls-remote --heads --tags https://github.com/gitlode/gitlode.git`. For an annotated tag,
   use the commit on the `^{}` line and keep the tag ref without that suffix. This commit is `NEW`.
3. Replace `OLD` and `NEW` below with the two full Git commit SHAs. Fetch the exact candidate
   and compare the two snapshots. The last two commands list the candidate's CLI documents
   and package directories, including paths that did not change.

```sh
git -C .generated/source fetch --no-tags --depth=1 https://github.com/gitlode/gitlode.git NEW
git -C .generated/source diff --name-status --find-renames OLD NEW -- '*.md'
git -C .generated/source ls-tree -r --name-only NEW -- packages/gitlode/README.md packages/gitlode/docs
git -C .generated/source ls-tree --name-only NEW:packages
```

### Prepare the edition

1. [Review the document inventory](publication.md#review-the-document-inventory) against
   `config/<edition>/navigation.json`. If the selection and document contents are unchanged,
   decide whether to advance the pin. It still determines source attribution and upstream links.
2. For a new stable release, use navigation and translations from a suitable `next` revision
   as a starting point. For a maintenance release, consider the previous stable revision on
   that release line. Check the chosen paths against the release pin.
3. Update `ref` and `commit` together in `config/<edition>/source.json` using the reviewed
   `NEW` commit. Apply the publication decisions in `navigation.json` and check affected
   translations. If another edition in this checkout supplies the translation baseline,
   follow [translation transfer](translations.md#transfer-between-editions) after finalizing
   the destination navigation.
4. Commit the candidate inputs, then [build and verify](#build-and-verify) from a clean tree.

In the PR, record the old and new refs and commits. Summarize which selected documents changed,
which paths you added, moved or removed, and why you left any likely candidates out. For a
release, identify the baseline. Report new English fallbacks or source-change notices for
[translation review](translations.md#add-or-correct-a-translation). Include the tested docs
revision and a link to its validation run.

## Build and verify

Run these commands in order. You can skip acquisition when the configured pins are already
available locally. Stop at the first failure. A failed build can leave `.generated/preview.json`
pointing to an earlier success. Rebuild before retrying the checks.

```sh
npm run check
npm run source:acquire
npm run site:build
npm run site:verify
npm run search:verify
```

Open `build.json` beside the combined `dist/` directory printed by `site:build`. Follow
its `staging` path to `manifest.json` for that build. For a source update PR, confirm that
`docsRevision` matches the tested commit and `docsDirty` is `false`. Compare each edition's
`requestedRef`, `resolvedCommit`, document paths and hashes with the intended inputs.
In `build.json`, check each edition's Japanese pages for `missing` or `source-changed` status and
[verify the publication changes](publication.md#verify-the-change) in both locales.

Review the homepage links and version switch before release. For changes to edition paths
or labels, follow the [homepage publication order](deployment.md#set-up-and-publish-the-homepage).

## Register an edition

Add its ID, unique public path and display label to `config/editions.json`. Set
`defaultEdition` to choose the default preview. Create `source.json` and
[`navigation.json`](publication.md) under `config/<id>/`. Acquire the pins, then
transfer translations into the new edition if available. Documents without translation files
use English fallback. The combined build, language-specific edition links and search
checks cover every registered edition.

## Stable release policy

The following rules apply while stable points to one particular gitlode release.

- The upstream release tag and commit fix the canonical English text. Every upstream correction,
  including a typo, arrives through a new gitlode release. Keep the original commit pin.
- Keep the release's approved document list, navigation structure and ordering. Correct a
  configuration defect in an explicit stable change and record the reason. For example, restore
  a guide accidentally omitted from the approved list. Schedule newly proposed additions,
  removals and navigation improvements for a future release.
- Publish stable near the package release even when translations are missing. Translators may
  subsequently add a translation or improve its fidelity to the pinned original. Review each
  translation against the stable source and store it under stable. Check whether the change
  applies to next during [translation review](translations.md#apply-a-correction-across-editions).
  A translated page title can change with its translation.
- Rebuild the complete site on republication. Shared renderer, theme and search implementation
  updates may change the generated site for a released edition.
