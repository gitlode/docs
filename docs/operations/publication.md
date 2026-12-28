# Change the publication scope

Edit `config/<edition>/navigation.json` for the target edition. **Each sidebar entry selects
one document for both locales. Deleting an entry drops both pages from the next build.**
For a released edition, follow the [stable release policy](editions.md#stable-release-policy).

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

Each edition must have at least one selected document. The supported sources are the CLI
and plugin package READMEs, usage and profiling guides, and Markdown under the CLI design
and contributing directories. Agent and handoff material is excluded. Package READMEs appear
at `packages/<package-name>/` under each locale. The section README and a link to its
directory resolve to the same route. Other selected guides use their source-relative route.

## Verify the change

Relative links to selected documents become site links. Links to other existing upstream
files and directories point to the pinned revision on GitHub. Links never expand the
selection. A missing upstream target fails the build. Imported images remain unsupported.

Run `npm run check`, then follow the [edition build and verification procedure](editions.md).
Check both locales for the expected pages, sidebar groups, landing page order and link targets,
including section fragments. Confirm that other editions retain their approved selection.
