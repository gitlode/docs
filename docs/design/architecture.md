# Architecture

## Developer overview

The publishing system runs at build time. Its unit of document input is a selected file at an edition's pinned Git commit. GitHub Pages serves the homepage at `/` from the `gitlode/gitlode.github.io` organization site and all configured editions at `/docs/` from the `gitlode/docs` project site. Navigation and local search in each edition run in the browser using assets built for that edition.

For example, a selected `packages/gitlode/docs/usage.md` produces both `/docs/stable/en/usage/` and `/docs/stable/ja/usage/` when the edition path is `stable`. Both pages refer to the same upstream blob. The Japanese route exists even when its body comes from the English original. To trace that page through the code, start at [`buildSite`](../../src/ssg/vitepress/build.ts), then follow [`prepareContent`](../../src/publishing/content.ts) for the choice of body and route.

The [shared overview](../overview.md) covers the repository layout and local preview. The sections below describe the implementation of a complete build and the contracts that changes must preserve.

## Design principles

**Keep publishing as simple as possible.** This site helps people adopt, use and contribute to
gitlode. Limit the system to gitlode's publishing needs so that developers can spend more time
improving gitlode itself.

Start with the capabilities of existing software. For example, configure VitePress to render
pages, display the sidebar and provide local search. Write only the code needed to connect
these components and meet requirements they leave open, such as reading selected files at a
pinned commit and detecting changes to a translation's English source.

### Publishing and maintenance rules

- **Explicit publication.** Each edition publishes exactly the upstream documents listed in its [navigation groups](#document-selection-and-navigation). Following a Markdown link never adds a document.
- **Edition-independent processing.** The edition ID selects configuration. The public path, display label and upstream revision are separate fields. Keeping a released edition's navigation fixed is an [operating policy](../operations/README.md). All editions use the same build and translation rules.
- **Traceable inputs.** The gitlode project owns the English source. This repository owns configuration, translations and renderer code. Transformations apply to generated copies. The staging manifest and per-edition reports identify the inputs used for each page.
- **Predictable operation.** A maintainer chooses the revision to publish and the source and destination of a translation transfer. The build can detect that English text changed. A reviewer decides whether the translation conveys its meaning.
- **Familiar maintenance tools.** Use Git history for earlier release inputs and pull requests to review promotion from a development edition or apply a correction across editions.

## Component responsibilities

| Component                                                                            | Responsibility and interface                                                                                                                                                          |
| ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Publication services](../../src/publishing/)                                        | Acquire Git objects, stage selected files, prepare pages and navigation. Also provide static serving and HTML reference validation. These modules have no VitePress dependency.       |
| [VitePress adapter](../../src/ssg/vitepress/)                                        | Consume prepared pages, generate renderer inputs, invoke VitePress and assemble edition outputs. Own checks that depend on theme markup, version controls or the search index format. |
| [Site configuration](../../site/vitepress/)                                          | Configures the VitePress default theme, including language controls, translation notices and edition navigation. The adapter copies these trusted files into each build root.         |
| [Publication CLI](../../src/publishing/cli.ts) and [site CLI](../../src/cli/site.ts) | Dispatch source acquisition and review, staging and translation transfer to publication services, and preparation, build, preview and HTTP verification to the adapter.               |
| [Validation workflow](../../.github/workflows/ci.yml)                                | Run automated checks and verify a complete site build on branch pushes and pull requests targeting `main`.                                                                            |
| [Deployment workflow](../../.github/workflows/deploy.yml)                            | Check the approved revision, build and verify the site, and publish that run's artifact. The deploy job holds Pages and OIDC write permissions.                                       |

## Build execution

### One staging run feeds all edition builds

The diagram follows `npm run site:build` with no edition argument. Before it starts, `source:acquire` fetches the configured refs into `.generated/source`. If a ref moved, acquisition fetches the configured commit and retains that pin. The build reads local Git objects. Running `content:stage` separately produces an inspection run; the complete build creates its own staging run.

```mermaid
sequenceDiagram
    participant B as buildSite
    participant S as stage
    participant E as buildEdition
    participant P as prepareSite
    participant C as prepareContent
    participant V as VitePress CLI
    B->>S: Stage all selected English files
    S-->>B: Directory containing manifest.json
    B->>V: Build the homepage with links from the edition registry
    loop Each configured edition in sequence
        B->>E: Edition ID and shared staging directory
        E->>P: Prepare this edition for a combined build
        P->>C: Resolve routes, translations and navigation
        C-->>P: Prepared pages and metadata
        P-->>E: Generated site root and inputs report
        E->>V: Build the edition, including both locales
        V-->>E: Static output in site/dist
        E->>E: Check localization and rendering
        E-->>B: Edition build report
    end
    B->>B: Copy edition outputs under docs/ and check version navigation
    B->>B: Write the documentation index, 404 and .nojekyll under docs/
    B->>B: Validate combined output and write build.json
    B->>B: Update preview.json
```

`site:prepare` stops after generating one edition's inputs. A single-edition diagnostic build
runs VitePress and validates its own output without cross-edition controls. It can become the
local preview. Documentation publication requires a combined build.

`cover:build` builds the homepage independently from its Markdown and the validated edition
registry. Its links to the editions are checked against the configured destinations. The
combined preview mounts the homepage at `/` and the documentation project site at `/docs/`.
Only then can the build check links between these sites and across editions against actual files.

### Verification and publication follow the build

HTTP and search verification run after each CI and deployment build. HTTP probes serve the
static files on loopback and check document, landing and missing-page responses. Search
verification serves the built index assets, queries the indexes and checks result paths and
fragments. Developers inspect rendered pages using the
[local preview](../contributing/development.md#site-builds-and-preview).

The manual deployment workflow requires the approved SHA to match its `main` revision. After
building and verifying the site, the [candidate selector](../../src/cli/pages-candidate.ts)
checks the combined report, base path and staging manifest, including the clean docs revision
against the workflow SHA. The workflow uploads the `dist/docs/` subtree and publishes that run's artifact.
The organization site workflow builds and publishes only the homepage artifact from a reviewed `gitlode/docs` revision.
See the [operations guide](../operations/README.md) for deployment and recovery.

## Content model

### Document selection and navigation

Every published guide belongs in the sidebar. Keeping a second list of paths would require
maintainers to keep both lists in sync. Each edition therefore defines its selection and
reading order once in `config/<edition>/navigation.json`. Revisit this choice if a specific
guide needs a public URL without a sidebar entry.

[`loadNavigation`](../../src/publishing/pipeline.ts) reads the groups in order, concatenates
their `files` arrays and validates the selection across all groups. Staging reads the pinned
files in that order and records the groups in the same manifest (schema version 2).
The configuration hash covers the source settings and the ordered groups, including their
labels. Content preparation uses this snapshot for both the pages and the sidebar. A navigation
change made after staging takes effect on the next run. Each locale's landing page lists the
documents in staging order.

The snapshot covers the English files and configuration. [Content preparation](../../src/publishing/content.ts)
reads Japanese translations from the working tree when it prepares each edition. Reusing a
staging directory fixes the English inputs while still allowing a different translation to be read.

[Source review](../../src/publishing/source-review.ts) compares this selection against regular
files in the candidate tree using the same path policy. It reports unlisted candidates and
missing or non-regular selections without changing the pin or the navigation.
Translation transfer uses the same loader to select the destination edition's files.

### Document identity and links

The source path determines the route within each locale. Relative links resolve against the
canonical source path and pinned Git tree, including links written in Japanese translations.
The [publication selection](#document-selection-and-navigation) determines whether a link stays
on the site or points to the pinned revision on GitHub.

[How publishing resolves Markdown links](links.md) traces the path and fragment through
preparation, rendering and validation. The [slugification example](links.md#slugification-of-a-numbered-heading)
explains why a GitHub section link can require a second ID on the VitePress permalink.

### Translation state and page behavior

For each selected English file, [translation loading](../../src/publishing/translations.ts)
looks for `translations/ja/<edition>/<sourcePath>`. The path identifies the locale, edition and
canonical source. Translation frontmatter stores the checked English `sourceSha256`, which the
loader compares with the **selected file's** SHA-256. Each translation carries its own metadata
in Git.

| Japanese input                             | Generated page                                                                                                                |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| No translation file                        | English body marked with `lang="en"` and a fallback notice. Body links follow the English locale. The sidebar stays Japanese. |
| Translation and matching hash              | Japanese body. The match identifies the reviewed source bytes.                                                                |
| Translation and different hash             | Japanese body with a source-change notice.                                                                                    |
| Missing or invalid translation frontmatter | Build error.                                                                                                                  |

The [adapter](../../src/ssg/vitepress/build.ts) writes each document's status to
`translationStatus` in the generated Markdown frontmatter. The
[notice renderer](../../site/vitepress/translation-notices.ts) owns the Japanese wording and
renders a single warning block before the document heading for `missing` and `source-changed`.
Only `missing` wraps the following English body in `<div lang="en">`. The notice stays in Japanese.

Three hashes in a page's input record answer different questions.

| Field                 | What it identifies                                                                                                                                        |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `sha256`              | The exact bytes of the selected English Git blob, also recorded in the staging manifest.                                                                  |
| `checkedSourceSha256` | The English bytes last reviewed for this translation, copied from its `sourceSha256` frontmatter. Absent on canonical and fallback pages.                 |
| `contentSha256`       | The chosen Markdown text saved in the page snapshot, after removing translation frontmatter and before rewriting links or adding notices and attribution. |

Only the first two hashes determine whether an available translation is current. A copy made by
[translation transfer](../../src/publishing/translation-transfer.ts) retains its checked hash
even when [links change during transfer](links.md#links-during-translation-transfer).
This lets the destination compare the translation with its own English file.

Transfer prepares a complete replacement in `.generated/` from the destination's selection.
An empty replacement clears the destination. A shared lock serializes transfers. If installation
fails, the command attempts to restore the previous directory and keeps the backup if restoration
also fails. See the [recovery steps](../operations/translation-transfer.md#一括置換が中断した場合).

Language switching targets the same document in the other locale. The
[translation procedure in the operations guide](../operations/README.md) preserves
source headings in new and revised translations for matching section anchors. Earlier
translations can have localized heading IDs.

Translations can lag behind their English sources independently. A translated body can link to
a section that the target translation lacks, or retain a reference to a removed section.
The build preserves the link and [warns about the missing fragment](links.md#translation-link-warnings)
when either Japanese page in the same edition has a changed source. The warning describes a
reader-visible problem and leaves the translation status of each document unchanged.

The VitePress default theme's `nav` menu lists the configured editions for the current locale. Edition links use `target="_self"` for a full navigation to the selected edition's home because each edition has its own built client. VitePress adds the current edition base to sibling links, and the browser resolves their parent path segment on the same host. Each edition also has separate locale search indexes. An English fallback body is searchable in the Japanese index at its Japanese URL.

## Trust boundaries

[Staging](../../src/publishing/pipeline.ts) reads regular blobs using Git tree and object commands, preserving their bytes. It rejects unsupported paths and entries, including traversal, symlinks and submodules. Generated directory checks reject symlinks and junctions. Concurrent hostile mutation of the local filesystem is outside this model.

The translation loader extracts the single validated `sourceSha256` field before returning the
Markdown body. Preparation rechecks the staged English hash and treats either body as
untrusted under the [Markdown policy](../../src/publishing/markdown.ts). The policy rejects raw
HTML, imported frontmatter, Vue expressions outside code, unsafe URLs, imported images and
include directives. Include comments are rejected even inside code fences because the renderer
expands them before Markdown parsing. Serialization and link rewriting affect generated
Markdown only.

VitePress passes `mermaid` fences to Pele at build time and embeds the resulting SVG. The
renderer treats the fence as diagram text and disables diagram links and images. The SVG
is kept outside Vue template evaluation. The original code stays in a collapsible source
block and is included in the rendering checks. If Pele cannot render a fence, the build
logs the affected page and displays the original code block. Pele uses its own layout and
its supported Mermaid syntax can differ from Mermaid.js.

The initial diagram fits within the article width and 75% of the small viewport height.
The theme loads Pele's zoom controls on pages with diagrams and enables them for diagrams
that shrink to fit. Readers can zoom, pan, and return to the full diagram within the same frame.

The adapter adds trusted frontmatter, attribution, landing pages and VitePress configuration
after content preparation.

## What the static checks establish

- [Rendering checks](../../src/ssg/vitepress/validate-rendering.ts) look for each expected sidebar
  link. An H2 or H3 in the snapshot requires the theme's outline container. The check does not
  compare individual heading texts, levels or outline entries. Each source code block must have
  a rendered match after normalizing CRLF and trimming outer whitespace. The rendered table count
  must be at least the number of source tables.
- [Localization checks](../../src/ssg/vitepress/validate-localization.ts) inspect the document
  language, same-page language switch and English fallback markup. They compare the number
  and kind of `data-translation-notice` blocks with the prepared page status and check each
  block's styling classes, accessible label, language and nonempty title and message.
  [Version checks](../../src/ssg/vitepress/validate-version.ts) inspect the homepage actions and
  the edition menu on each locale's landing page and documents in the combined site.
- [Output validation](../../src/publishing/validate-output.ts) requires one H1 on the mounted
  root and each expected page. It rejects excluded output and checks local references across
  the artifact, including [fragment checks and translation warnings](links.md#translation-link-warnings).
  External HTTP links are not fetched.

See the [VitePress upgrade checks](../contributing/development.md#vitepress-upgrades) for
browser checks and renderer-specific assumptions.

## Build artifacts and failure behavior

All paths below are relative to `.generated/`. Inspect the files from the failing run.
The preview pointer can still refer to an earlier successful build.

| Artifact                                                           | Writer          | Use and completion boundary                                                                                                                                                                                                 |
| ------------------------------------------------------------------ | --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `staging/run-*/manifest.json`                                      | `stage`         | Written last. `prepareContent` reads the pins, groups, blob IDs and file hashes. The deployment candidate check also reads the docs revision and dirty state. An interrupted copy can leave a directory without a manifest. |
| `previews/run-*/site/site.json`                                    | `prepareSite`   | The copied VitePress config reads the edition, base, versions, navigation and combined flag using the shared [PreviewSite](../../site/vitepress/site.ts) type.                                                              |
| `previews/run-*/inputs.json` and `site/snapshots/` in the same run | `prepareSite`   | Inspect page routes, input hashes and translation status before rendering. Rendering checks read the chosen Markdown from each snapshot.                                                                                    |
| `previews/run-*/build.json`                                        | `buildEdition`  | Rendering and localization passed for one edition. A standalone build includes output validation here. A combined build records it once in the combined report.                                                             |
| `previews/combined-*/build.json` and `dist/` in the same run       | `buildSite`     | The assembled site passed static checks. Search verification and deployment selection use this report. Only `dist/docs/` goes to the documentation project site.                                                            |
| `previews/cover-*/dist/`                                           | `buildCover`    | The standalone homepage workflow publishes this directory with its own assets.                                                                                                                                              |
| `preview.json`                                                     | `selectPreview` | Selects a successful single-edition or combined build for preview and HTTP checks. Search verification and documentation deployment require a combined build.                                                               |

A failure in the later HTTP or search checks blocks the workflow upload or deployment. It does not roll back the local preview pointer, which was already written by the build. For [recovery](../operations/README.md), use a publish run and source pins that passed hosted verification.
