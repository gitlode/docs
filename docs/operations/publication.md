# Change the publication scope

Edit `config/<edition>/navigation.json` for the target edition. **Each sidebar entry selects
one document for both locales. Deleting an entry drops both pages from the next build.**
For a released edition, follow the [stable release policy](editions.md#stable-release-policy).

## Review the document inventory

Use the [upstream comparison](editions.md#compare-the-upstream-revisions) and the candidate
tree together. A successful build can miss an unlisted guide, even when every link works.

1. **Start with the current selection.** Read every group's `files` array. Find each path
   in the candidate revision. The diff identifies modified (`M`), renamed (`R`) and deleted
   (`D`) files. Check for a replacement when a path disappears. Git may show a rename as a
   deletion and an addition (`A`).
2. **Look beyond the selection.** Compare the candidate's CLI guides and plugin packages
   with the selected paths. Review additions and any existing guides missing from the sidebar.
   Use the repository README to identify official plugins. Check each plugin's
   `packages/plugin-*/README.md` even if no selected page links to it. The design index
   suggests a reading order for related guides.

Replace `NEW` with the same full commit SHA used for the candidate in the comparison.

```sh
git -C .generated/source show NEW:README.md
git -C .generated/source show NEW:packages/gitlode/docs/design/README.md
```

For example, when `plugin-file-category` appears in the package list, confirm its role
in the repository README. Run `git -C .generated/source ls-tree NEW -- packages/plugin-file-category/README.md`
to verify that the guide exists as a regular file (mode `100644` or `100755`).

Consider documents that help people use the CLI, use an official plugin or contribute to
gitlode. The [publication policy](../../src/publishing/pipeline.ts) accepts the CLI and plugin
package READMEs, the usage and profiling guides, and Markdown under the CLI design and
contributing directories. Keep the repository README, the package documentation index
(`packages/gitlode/docs/README.md`), internal package material, changelogs, agent instructions
and handoff notes on GitHub.

- **Added or previously unlisted.** Check the audience, purpose and place in the reading
  order. Select each guide explicitly. A link alone never selects a document.
- **Modified.** Inspect the changes with `git -C .generated/source diff OLD NEW -- PATH`,
  replacing `PATH` with the upstream path. Check changed links, headings and the
  [Japanese translation](translations.md#add-or-correct-a-translation).
  Only update its checked source hash after comparing the translation with the new English text.
- **Moved or deleted.** Verify any successor by reading both versions. Update or remove the
  old path and review incoming links. For a rename, check whether the Japanese file should
  move to the corresponding path under `translations/ja/<edition>/`. The old public URL can
  stop resolving. Explain the replacement or withdrawal in the PR.

## Edit the groups

Find the intended entry in `groups`. Each group needs a nonempty `label` and a `files`
array. For example, this group selects two guides in reading order.

```json
{
  "label": "Using gitlode",
  "files": ["packages/gitlode/docs/usage.md", "packages/gitlode/docs/profiling.md"]
}
```

- To publish a guide, add its exact upstream path to `files`. Check that it exists as a
  regular file at the commit in `config/<edition>/source.json`. List each path once across
  the edition. Paths that differ only in case count as duplicates.
- To reorder guides, move paths or whole groups. Both the sidebar and the list on each
  language's landing page follow group order, then file order. Changing a group label or
  moving a path preserves the document URL.
- To withdraw a guide, remove its path. Review incoming links and the corresponding Japanese
  translation. Building leaves translation files on disk. A later
  [transfer into this edition](translations.md#transfer-between-editions) replaces the
  translation directory using only the remaining paths.

Each edition must have at least one selected document. Package READMEs appear
at `packages/<package-name>/` under each locale. The section README and a link to its
directory resolve to the same route. Other selected guides use their source-relative route.

## Verify the change

Relative links to selected documents become site links. Links to other existing upstream
files and directories point to the pinned revision on GitHub. Links never expand the
selection. A missing upstream target fails the build. Imported images remain unsupported.
If a link opens the wrong page or section, [trace its path and fragment](../design/links.md#diagnose-a-broken-link).

After a [successful combined build](editions.md#build-and-verify), compare the result with your selection.
Check both locales for the expected pages, sidebar groups, landing page order and link targets,
including section fragments. Confirm that other editions retain their approved selection.
