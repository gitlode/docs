# How publishing resolves Markdown links

To check a link such as `../design/domain-design.md#43-enforcement`, follow both parts.
The path selects a page. The fragment (the text after `#`) selects a position on that page.
The publishing code resolves the path against Git. VitePress renders the link and the target
heading separately. The final check compares the rendered link with the target HTML.

## From a source path to a public URL

[`prepareContent`](../../src/publishing/content.ts) builds a map from the
[staged selection](architecture.md#document-selection-and-navigation) to routes within a locale.
For example, `packages/gitlode/docs/design/README.md` maps to `design/` and
`packages/gitlode/README.md` maps to `packages/gitlode/`. Routes must be unique even when
compared without regard to case.

[`prepareMarkdown` and `rewriteLink`](../../src/publishing/markdown.ts) process inline links
and reference definitions in the chosen body. Code examples stay literal. Relative paths
start at the canonical English file's directory, including links in Japanese translations.
The resolver separates the query and fragment before decoding and normalizing the path.
It checks the target in the edition's pinned Git tree.

| Source link                                                                                    | Result in the generated Markdown                                                              |
| ---------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Selected file or directory with a selected `README.md`                                         | Use the internal route with the body language prefix. Append the original query and fragment. |
| Other regular file or directory in the tree                                                    | Link to GitHub at the pinned commit using `blob` or `tree`. Preserve the query and fragment.  |
| Fragment alone, such as `#43-enforcement`                                                      | Leave it on the current page for VitePress to render.                                         |
| Explicit `https:`, `http:` or `mailto:` link                                                   | Pass the URL through.                                                                         |
| Missing file, symlink, path escaping the repository, root-relative input or unsupported scheme | Stop preparation. Review the source link and the pin.                                         |

Only upstream documents listed in the edition's navigation become pages. Adding a guide
can turn a GitHub link into an internal link. A fragment that previously worked on GitHub
now has to match an ID in the site's HTML, even if the source link has never changed.

An English body links to `/en/` routes. A translated body links to `/ja/` routes. On a
[Japanese fallback page](architecture.md#translation-state-and-page-behavior), the page URL
stays Japanese and links from its English body to other documents use `/en/`. A fragment
alone stays on that Japanese page. VitePress adds the configured edition base, such as
`/docs/next/`, to internal paths during rendering.

## Links during translation transfer

The [transfer command](../../src/publishing/translation-transfer.ts) writes translations that
can be built again after a navigation change. The destination's navigation selects **which
translations to copy**. Its entire pinned Git tree determines **which links can stay relative**.

[Page preparation and transfer](../../src/publishing/markdown.ts) resolve relative paths from
the English source directory in the same way. For both inline links and reference definitions,
`prepareTransferLinks` then applies these rules.

| Target of a relative link                                               | Link saved in the destination translation                                                                                  |
| ----------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Regular file or directory in the destination tree                       | Keep the relative link. A later build uses the destination's selection to choose an internal route or a pinned GitHub URL. |
| Absent at the destination but a regular file or directory at the origin | Use the origin's pinned GitHub `blob` or `tree` URL with the original query and fragment.                                  |
| Absent from both trees or unsafe                                        | Fail the transfer before replacing the destination directory.                                                              |

For example, `[Profile](profiling.md#example)` in a translation of `usage.md` remains relative
when the destination has `profiling.md`, even if that file is absent from its sidebar. If only
the origin has the file, pinning the link preserves a destination for readers.

Fragment-only and supported external links pass through. If no link changes, the original
Markdown body is retained. Rewriting a link reserializes the body, so surrounding formatting
can change. The command validates the result against the destination tree before installation,
including rejecting symlink targets. It preserves the [checked English hash](architecture.md#translation-state-and-page-behavior)
for human review. See the [transfer procedure](../operations/translation-transfer.md).

## Slugification of a numbered heading

A **slug** is the identifier derived from a heading. **Slugification** is the transformation
that produces it. In the [upstream contributor guide](https://github.com/gitlode/gitlode/blob/1b260f04d04bd73ba33e6d5060f26ce960595960/packages/gitlode/docs/contributing/build-test-release.md#L279),
the link to [4.3 Enforcement](https://github.com/gitlode/gitlode/blob/1b260f04d04bd73ba33e6d5060f26ce960595960/packages/gitlode/docs/design/domain-design.md#43-enforcement)
already contains a slug. [GitHub's section link rules](https://docs.github.com/en/get-started/writing-on-github/getting-started-with-writing-and-formatting-on-github/basic-writing-and-formatting-syntax#section-links)
remove the period between `4` and `3`.

| Stage                      | Link in the contributor guide                                | Target in the design guide   |
| -------------------------- | ------------------------------------------------------------ | ---------------------------- |
| Upstream Markdown          | `../design/domain-design.md#43-enforcement`                  | `### 4.3 Enforcement`        |
| Generated English Markdown | `/en/design/domain-design/#43-enforcement`                   | `### 4.3 Enforcement`        |
| Rendered HTML in next      | `href="/docs/next/en/design/domain-design/#_43-enforcement"` | `<h3 id="_4-3-enforcement">` |

VitePress 2.0.0-alpha.21 supplies the [same slug function](https://github.com/vuejs/vitepress/blob/v2.0.0-alpha.21/src/node/markdown/markdown.ts#L416-L446)
to its [link renderer](https://github.com/vuejs/vitepress/blob/v2.0.0-alpha.21/src/node/markdown/plugins/link.ts#L132-L153)
and [heading renderer](https://github.com/vuejs/vitepress/blob/v2.0.0-alpha.21/src/node/markdown/markdown.ts#L488-L513).
They receive different inputs.

- The link renderer sees `43-enforcement`. It prefixes the leading digit with `_`.
- The heading renderer sees `4.3 Enforcement`. It turns the period and space into hyphens,
  lowercases the text and adds the same prefix.

The link therefore asks for `_43-enforcement` while the heading owns `_4-3-enforcement`.
Without an alias, the build reports `Missing fragment #_43-enforcement`. A path rewrite
cannot recover the missing dot. The incoming fragment alone cannot tell us whether `43`
meant `43` or `4.3`.

## Why the permalink carries a second ID

The [site configuration](../../site/vitepress/config.ts) registers
[`addNumberedHeadingAliases`](../../site/vitepress/numbered-headings.ts) to run after
VitePress creates the [heading anchors](https://vitepress.dev/guide/markdown#header-anchors).
At this point the renderer has the heading text, its ID and its permalink.
It can attach the alternative ID to the existing permalink at the heading position.
The relevant HTML attributes are shown below.

```html
<h3 id="_4-3-enforcement">
  4.3 Enforcement
  <a class="header-anchor" href="#_4-3-enforcement" id="_43-enforcement">&#8203;</a>
</h3>
```

Following the contributor guide link targets the `a` element. Clicking the heading's own
permalink targets the `h3`. Existing heading URLs keep working. The upstream Markdown and
VitePress's default slug function stay unchanged.

The rule handles a leading dotted number followed by whitespace, such as `4.3` or `4.3.12`.
It checks for the expected ID prefix (such as `_4-3-`) and a `header-anchor` link. It joins
only the digits of the number and keeps the rest of the generated ID. It decides which
aliases to install after examining all headings on that page.

- **A heading ID takes precedence.** If `43 Checks` already owns `_43-checks`, `4.3 Checks`
  cannot claim it, regardless of heading order.
- **An ambiguous alias is omitted.** Both `1.23 Usage` and `12.3 Usage` suggest `_123-usage`.
  Neither receives it.

The alias matches the rendered link. Pasting the raw GitHub fragment `#43-enforcement`
into a published URL skips VitePress's link rendering step and matches neither ID.

## Translation link warnings

An unresolved fragment usually fails the build. [Output validation](../../src/publishing/validate-output.ts)
reports a warning instead when all of the following hold.

- The link comes from a Japanese translation. English fallback bodies remain subject to strict checks.
- The destination exists and is a Japanese document in the same edition.
- The referring page or the target page has status `source-changed`.

The validator matches output paths to the edition base and page routes in the build reports.
It recognizes authored links as classless `a[href]` elements inside `main`, outside `nav`
and `aside`. This keeps generated heading permalinks and navigation under strict validation.
Missing files and unsafe URLs still fail. The original link stays in the output, so a reader
can open the page but cannot jump to that section. [Check both documents](../operations/translation-status.md#リンクの警告を確認する)
to establish the cause. A source change alone cannot establish why a fragment is missing.

## Diagnose a broken link

1. **Check the source.** For `Missing or unsafe target`, inspect the source path and target
   at the pinned commit. Confirm the edition, the chosen body language and the target's
   selection. For a link that stays on GitHub, check the rendered section there. The build
   does not fetch external pages.
2. **Check the generated Markdown.** Run `npm run site:prepare -- next` with the pins available,
   substituting the affected edition. In the printed directory, open `inputs.json`. Under
   its `root`, compare `snapshots/<route>/source.md` with `content/<route>/index.md`.
   Use the route including its locale, for example `en/contributing/build-test-release`.
   This step stops before rendering.
3. **Compare both HTML files.** In a [combined build](../operations/README.md#変更を検証する),
   inspect the source page's `href` and the target page's IDs under
   `dist/docs/<edition-path>/<locale>/`. Use the locale in the rendered link for the target.
   For a failed run, inspect that run's output if available. The preview pointer can still
   refer to an older successful build.
4. **Check the intended section.** [Output validation](../../src/publishing/validate-output.ts)
   reports `Missing local target` for an absent file and `Missing fragment` for a decoded
   fragment that matches neither an ID nor a named anchor in the target HTML.
   An ID can exist on the wrong heading. Follow the link in the
   [local preview](../contributing/development.md#site-builds-and-preview),
   reload the destination and click the heading permalink. Check the visible section each time.

## Recheck after a dependency or GitHub change

Compare a section link copied from the rendered GitHub file with the pinned source link.
Reproduce the link and heading together using the installed VitePress version. Check the
generated ID prefix, the `anchor` rule and the permalink markup before changing the alias rule.
The [renderer tests](../../test/numbered-headings.test.ts) cover dotted numbers and collisions.
The [Markdown tests](../../test/markdown.test.ts), [output tests](../../test/output.test.ts)
and [translation link tests](../../test/translation-links.test.ts) cover path selection,
missing fragments and warning scope.

```sh
node --experimental-strip-types --test test/markdown.test.ts test/numbered-headings.test.ts test/output.test.ts test/translation-links.test.ts
```

Correct a broken original in gitlode or a broken translation in its edition. For a renderer
mismatch, add a regression case before adjusting the adapter.
[Build and verify](../operations/README.md#変更を検証する)
both locales. Confirm links to both the original heading ID and the alias in a browser.
