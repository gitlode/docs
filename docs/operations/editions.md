# Update an edition

Edit `config/editions.json` for the public path and label. Edit `config/<edition>/source.json` for the ref and pinned commit. The keys `stable` and `next` are edition IDs used in translation paths, staging and verification reports.
The header dropdown uses the configured labels, paths, and edition order in both languages.
The names `stable` and `next` describe release and development roles in this workflow. Every
registered edition uses the same build and transfer rules.

| Field              | Effect                                                                                                                                                              |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `path`             | One unique lowercase URL segment under `/docs/`, for example `latest`. Use letters, digits and hyphens between words. Changing this field moves the entire edition. |
| `label`            | Reader-facing text on the landing pages, navigation and attribution. A label-only edit preserves URLs. Use plain text such as `Latest Release`.                     |
| `ref` and `commit` | The upstream ref to fetch and exact commit to publish. Resolve and review both when updating the source.                                                            |

For example, set the next label to `Develop` and retain path `next` to keep existing
links. Set its path to `develop` to move those pages under `/docs/develop/`. Both
editions are assembled into a fresh artifact. Changing paths creates no redirect from the old path.

1. Edit only the fields needed. For a source update follow the [pin procedure](../contributing/development.md#updating-inputs)
   and review selected files, changed links and translation hashes.
2. Run `npm run check`. Acquire the pins with `npm run source:acquire` if needed. For a new stable
   release, prepare the publication, navigation and translation changes in the source update PR.
3. Run `npm run site:build`, `npm run site:verify` and `npm run search:verify`.
   Review the homepage links and version switch in both locales before release. For changes to
   edition paths or labels, follow the [homepage publication order](deployment.md#set-up-and-publish-the-homepage).

Individual document routes follow the selected source paths. On an upstream move or rename,
review selection, sidebar references and translation file paths together. Old document URLs may
stop resolving after publication. Revisit redirects if a concrete compatibility need arises.

## Review a source update PR

Use a regular pull request in `gitlode/docs` for each source update.

- **Stable:** The gitlode release maintainer opens the PR when publishing the upstream
  package. The docs update can proceed with English fallback while translations are pending.
- **Next:** The developer who integrated upstream documentation changes opens the PR when
  those changes are ready for readers. One PR can include several related changes.

The maintainer selects the pin and opens the PR manually. The existing read-only
[validation workflow](../../.github/workflows/ci.yml) checks the proposed revision,
builds the site and verifies HTTP responses and search. Revisit automated PR creation or
cross-repository triggers if experience with this workflow shows a need.

1. Start from a clean docs checkout. Record the edition's current ref and commit, the intended
   upstream ref and its resolved commit. For an annotated release tag, use its peeled commit.
   Compare the two upstream trees before editing the pin.
2. Review the target edition's selected paths, sidebar entries and links against its new pin.
   For a normal stable release, use a `next` revision suitable for the release as the starting
   point for the publication list, sidebar and translations. For a maintenance release, consider
   the previous stable revision on that release line. Record the chosen basis in the PR. When
   the source edition in the PR checkout supplies the translation baseline, use
   [translation transfer](translations.md#transfer-between-editions) to replace the destination's
   translations. Include the reviewed publication, navigation and translation diff with the pin.
3. Commit the candidate inputs, then acquire, check, build and verify using the commands above.
   In the staging manifest, check the docs revision and dirty flag, each requested ref and
   resolved commit, and the canonical file hashes. In the combined build report, inspect the
   Japanese page statuses and verify both editions. Report any new fallbacks or source-change
   notices so the maintainer can follow up using the [translation review procedure](translations.md#add-or-correct-a-translation).
4. Record the tested docs revision and validation run in the PR. If validation fails,
   correct it and rebuild the complete site. The local preview pointer can still identify an
   earlier successful build. Successful HTTP or search checks against that preview do not
   validate the failed revision.

## Register an edition

Add its ID, unique public path and display label to `config/editions.json`. Set
`defaultEdition` to choose the default preview. Provide the same source, publication and
navigation files under `config/<id>/` as for the other editions. Acquire the pins, then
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
