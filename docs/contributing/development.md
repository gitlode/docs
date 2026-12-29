# Development

## Environment and commands

Use Node.js 22.23.4, npm 11 (verified with 11.11.0), and Git on Windows or Linux. Node runs the
erasable TypeScript scripts directly; TypeScript 5.9.3 checks types separately. Build and preview
dependencies are local to this repository; no upstream package installation occurs.
`package-lock.json` is checked in.
With Volta, `volta run --node 22.23.4 npm run check` uses the selected runtime without changing
the global default; the same prefix works for installation, build, and preview commands.

```sh
npm ci --ignore-scripts
npm run source:acquire
npm run check:site
```

`source:acquire` needs outbound HTTPS to GitHub. Once the pins are available, `check:site`
runs offline. It follows gitlode's convention of composing validation with npm scripts.
It runs `check`, `site:build`, `site:verify` and `search:verify` in order, stopping on failure
so an older preview cannot pass for a failed build. CI keeps these steps separate for diagnostics.

For the English source paths, revisions and hashes alone, run `npm run content:stage`
and inspect `manifest.json` in the printed directory. The combined build stages its own inputs.

## Debug npm scripts in VS Code

Open this repository as a workspace and ensure its integrated terminal can run the supported
Node.js and npm versions. In **Run and Debug**, select **npm: site:build** for the combined build,
**npm: Select script** for acquisition, staging, preparation, preview, verification or tests,
or **npm: translations:transfer (replace destination)** to enter the source and destination edition
IDs for a complete translation replacement. Read the transfer instructions in the
[operations guide](../operations/README.md) before replacing a destination.
Press F5 to start. These launches adapt gitlode's integrated-terminal debugger settings to run the
existing npm scripts directly, with automatic attachment to Node.js child processes.

To trace edition paths, set a breakpoint in `prepareSite` in
[`src/ssg/vitepress/build.ts`](../../src/ssg/vitepress/build.ts). VitePress loads a generated copy of
the config for each edition. To debug that copy, pause in `buildEdition` before it launches
VitePress, then use `report.root` to locate `.vitepress/config.ts` in the generated site.
**preview** serves the latest successful build. Stop any existing preview on port 4173 before
starting it, and use Ctrl+C in its terminal when finished.

## Site builds and preview

`npm run site:prepare` creates trusted VitePress inputs for the default edition (currently `next`) without building a site.
`npm run site:build` builds the homepage and all configured editions, then prints a unique
`.generated/previews/combined-*/dist` preview directory mounted at `/`. Its `docs/` subtree is the
artifact published to the `/docs/` project site. The edition builds share one upstream staging
manifest. Each edition retains its own report. `inputs.json` records source and translation
provenance. `build.json` adds output checks and measurements. A failed build does
not replace the `.generated/preview.json` pointer to the last successful build.

Both combined and single-edition builds print a **Japanese translation summary**.
The CLI uses the existing npm build step in CI and deployment to append the same counts
and [translation link warnings](../design/links.md#translation-link-warnings) to
`GITHUB_STEP_SUMMARY`. Counts cover Japanese pages only. Each unresolved link that qualifies
for a warning adds one entry to `validation.translationLinkWarnings` in the selected build's
`build.json`. In a combined build, this validation runs once on the assembled site.
Each entry records the edition, decoded fragment and both documents' source paths, pinned
URLs, translation paths when available and translation statuses. Warnings allow preview selection.

```sh
npm run preview
```

Open `http://127.0.0.1:4173/` and follow an edition and language link.
Stop with Ctrl+C. The preview server serves built static files on loopback; it does not run the
VitePress development server or watch files. Rebuild after changes. The preview port is fixed;
stop an existing preview before starting another on port 4173.

The `gitlode` title in the header opens `/` in the combined preview and the published homepage in
a single-edition preview. The GitHub icon opens the gitlode product repository.

The language selector switches the current page. The header dropdown shows the current edition
and lists the editions from `config/editions.json`. Its links preserve the current
locale and open the target edition home with a full reload, without retaining the current document
or fragment. To check fallback and source-change notices, use the
[translation status report](../operations/translation-status.md#版全体を調べる) to find examples
in the current build. The available examples change with the source pins and translations.

`npm run site:build -- stable` or `-- next` creates a single-edition diagnostic build without
version controls. Run the default build again to restore the complete preview.

`npm run cover:build` builds and validates a standalone homepage artifact under
`.generated/previews/cover-*/dist` using the configured edition paths and labels. It can run before
upstream source acquisition. Use `site:build` for same-origin checks of the homepage and edition links.
See the [operations guide](../operations/README.md) for both hosted releases.

## Code organization

Keep SSG-independent acquisition, staging, Markdown processing, translations, static serving, and
HTML reference validation in `src/publishing/`. `content.ts` returns prepared content and metadata
without generating framework files. Keep VitePress build assembly and checks that depend on its
rendered markup or search APIs in `src/ssg/vitepress/`. `src/cli/site.ts` composes that adapter.
Trusted VitePress config and metadata types live in `site/vitepress/` and are
copied into disposable generated roots. All generated inputs and output stay under `.generated/`.
Do not import VitePress into the publication domain. See [architecture](../design/architecture.md).

The [brand kit](../../gitlode-brand-kit/README.md) supplies the site's artwork. The VitePress adapter
copies the homepage illustration, navigation marks, icons, and homepage sharing image from an
explicit file list. Each artifact serves its own copies under its publication base. The `_brand/`
directory stays outside the valid edition path names. The formatter skips the kit to preserve the
supplied assets and examples.

## Verification process lifecycle

For automated HTTP checks, use `npm run site:verify` after building. It starts a static
server inside one Node process on an OS-assigned port, checks the homepage, documentation index
and edition responses with five-second request timeouts, and closes all owned listeners and
connections in `finally`.
It does not compete for the developer's fixed port 4173. The reusable server utility also handles
partial startup failures. Regression tests confirm ports can be rebound after successful
checks, failed checks, and partial startup failures; unrelated listeners are left alone.

The manual `preview` command keeps serving until interrupted. Its CLI handles SIGINT/SIGTERM and
waits for server closure. A forced termination or a terminated shell wrapper is not proof that its
children stopped; signal behavior varies across operating systems and launch tools.

For every agent-owned long-running verification process, including browsers, follow this procedure:

1. Prefer a finite command with timeouts and `try/finally` cleanup. For custom checks, use
   `withPreviews` from `src/publishing/preview-server.ts` and await all work inside its callback.
2. If a separate process is necessary, record its PID, executable/command line, start time, tool
   session, and owned ports. Use an isolated browser profile and wait for browser exit too.
3. On success, failure, interruption, or handoff, close/stop the owned processes and await exit.
   A tool session reporting completion is not sufficient, especially with npm/Volta/shell wrappers.
4. Verify the actual child PID is gone and owned listener ports are free. On Windows, use
   `Get-NetTCPConnection` and `Get-CimInstance Win32_Process` from the host context when the sandbox
   cannot see host processes. Recheck identity before stopping a leftover process; never kill by
   port number alone, and never stop an unrelated developer process.
5. Report any cleanup failure explicitly. Leave a server running only when the user has requested
   it, with its URL and stop instructions. Otherwise complete cleanup before the final response.

This procedure applies beyond preview servers. Do not rely solely on signal handlers: they cannot
run after an uncatchable process kill. Bounded checks minimize the chance of orphaned processes.

## Development tooling conventions

Prefer TypeScript where the framework provides useful type information, including VitePress
configuration, theme entry points, and Vue SFC scripts (`script setup lang="ts"`). Do not force
migration when useful type support is absent. `npm run typecheck` checks the pipeline with `tsc`
and the VitePress configuration/theme/templates with `vue-tsc`. The site uses Bundler module
resolution to match Vite. The publishing scripts retain NodeNext. The adapter and the copied
VitePress config share the [site metadata type](../../site/vitepress/site.ts). The pipeline
also shares a [staging manifest type](../../src/publishing/pipeline.ts) with its readers.
These types check the producers at compile time. The readers trust the generated JSON.
Vue is a direct pinned development dependency because the theme imports it.
The `vue-tsc` command checks SFCs and templates.

Tooling alignment is bidirectional: both projects can benefit from each other's choices. Record
cross-project suggestions in `../proposals/` and continue authorized work using the
current local configuration. See the [documentation lifecycle](../README.md) and the open
[environment feedback](../proposals/development-environment.md). Pending upstream
adoption is not a prerequisite for local development.

The reference is gitlode's development configuration at
[`90512564`](https://github.com/gitlode/gitlode/tree/90512564d76490088ecc99da7596128df1c45a2c):
root `package.json`, `.editorconfig`, `.oxfmtrc.json`, `.oxlintrc.json`, `tsconfig.base.json`,
and the contributor lint policy. Use it as a baseline when evolving this project.

- Use oxfmt for formatting (including import sorting) and oxlint for an explicit subset of
  correctness, ESM, and TypeScript rules. Adopted rules are errors; category presets are disabled.
- Run `npm run format:write` to format, `npm run format:check` to verify, and `npm run lint`
  to lint. `npm run lint:fix` applies supported fixes. Bare `npm run format` deliberately fails
  rather than ambiguously checking or modifying files, matching the upstream convention.
- EditorConfig uses UTF-8, LF, and two spaces, preserving significant Markdown trailing spaces.
  Generated content, dependencies and the lockfile are excluded from formatting.
- `oxlint` uses upstream's 1.77.0 baseline. `oxfmt` uses 0.78.0: upstream's 0.62.0 pulled in
  tinypool versions flagged by npm audit (GHSA-5gmw-xhrv-c9v3 and GHSA-85c8-ppgw-ccpr).
  The newer formatter removes that dependency exposure in this installation.
- TypeScript keeps the validated 5.9.3 pin for this increment, strict NodeNext/no-emit checking,
  and additional upstream-style checks for unused bindings, returns, overrides, switch fallthrough,
  and filename casing. Upstream's declaration emission/project references serve its published
  monorepo; they are unnecessary here. `noUncheckedIndexedAccess` remains a follow-up rather than
  adding non-null assertions to JSON/regex handling solely to match configuration.
- Keep Node's built-in test runner for the small publishing pipeline. Vitest, Changesets,
  syncpack, bundling, package-publication checks, and architecture tooling can be added if a
  concrete need arises; the documentation service is not a published npm monorepo.
- Dependencies remain exact-pinned with a committed lockfile. `npm run lockfile:sync` follows
  the upstream lockfile-refresh convention. CI runs the same `npm run check` used locally.

Use a topic branch and submit changes through a PR.

## Updating inputs

Before changing a pin, start with edition updates in the [operations guide](../operations/README.md).
`npm run source:review -- next` compares the pin with the configured ref. Supply a full
branch or tag ref after the edition ID to review a different candidate. The command fetches
both commits into `.generated/source`, lists Markdown changes and compares the entire
candidate tree with the edition's navigation using the publication policy. It leaves the
configuration and translations unchanged. Review the document inventory even when the
current selection builds cleanly.

## Validation

`npm run search:verify` probes the built native local search indexes after a complete
build. It executes eight queries per edition and locale (32 with the current configuration) using MiniSearch,
VitePress's tokenizer, and default UI query options. It runs in Node, not a browser or simulated
search UI. It checks that the served index assets match the built files, records query results in
the generated run's `search.json`, verifies result scope and destinations/fragments, and closes its
ephemeral static server. Missing matches for Japanese substrings are observations rather than build
failures.

The probe intentionally depends on the pinned VitePress index format and internal tokenizer API.
Revisit it when upgrading. MiniSearch is explicitly pinned to the installed VitePress dependency
version because the probe imports it directly. No external search service, tokenizer customization,
or cross-version index aggregation is configured.

`npm run check` runs formatting validation, linting, type checking, and Node's test runner. Tests create isolated local Git fixtures
under `.generated/tests/`; they do not use the network. They verify immutable blob reads despite
dirty worktrees, provenance hashes, repeatability, excluded paths, missing files, invalid refs,
symlink blobs, output path containment, translation replacement and recovery, Markdown safety,
route/link rewriting, and built HTML validation failures. Generated test fixtures remain ignored
for diagnosis.

Keep Node's default process isolation when running the localization, Mermaid and numbered heading tests.
The pinned VitePress version caches one Markdown renderer per process. Running these files in
one process can silently reuse the first file's plugin configuration.

[Documentation validation](../../.github/workflows/ci.yml) runs on pushes to any branch and on
PRs targeting `main`. Its **Test and Build** job provides the status check to require in the
`main` ruleset. It acquires and stages the upstream inputs, builds all editions, validates the
English and Japanese output, and runs bounded HTTP and search checks. Use the
[local preview](#site-builds-and-preview) for manual inspection of rendered pages during development.

This split follows gitlode's separate workflows for CI and package release. Each workflow
invokes the repository's commands for the checks and build it needs.
([CI](https://github.com/gitlode/gitlode/blob/745d3d553e7ddbea430993602ddaa36fe816dfc4/.github/workflows/ci.yml),
[Release](https://github.com/gitlode/gitlode/blob/745d3d553e7ddbea430993602ddaa36fe816dfc4/.github/workflows/release.yml))

[Deploy documentation](../../.github/workflows/deploy.yml) uses manual dispatch with an approved
`main` SHA. It checks that revision, runs the npm checks and builds and verifies the Pages
artifact within the deployment run.
Publication runs are serialized. See the [operations guide](../operations/README.md)
for publication and recovery.

## Troubleshooting

- Fetch failure: verify outbound HTTPS, the configured ref, and whether the pinned commit is still
  fetchable. The CLI exits nonzero; it does not silently use another branch or stale documents.
- Missing selected file: inspect that exact commit's tree; document a semantic replacement before
  editing selection. Do not silently skip required files.
- For a missing link target or fragment, [trace the link](../design/links.md#diagnose-a-broken-link)
  through the source, generated Markdown and rendered HTML.
- For Git ownership errors during a manual comparison, check who owns `.generated/source`.
  Run Git as the checkout owner or, for a trusted directory, use the scripts' approach of
  adding `-c "safe.directory=ABSOLUTE_PATH"` immediately after `git` for that command only.
  Use the absolute path of the repository being read.
- Unsafe generated directory: remove the symlink/junction manually after checking its target;
  do not bypass the containment check.
- To clear generated files, verify the absolute target is this checkout's `.generated` directory
  before deleting it. Do not delete upstream or user-authored translation files.

No environment secrets, deployment keys, or privileged GitHub credentials are needed locally.

## Translation maintenance

Start with translations in the [operations guide](../operations/README.md).
Record the SHA-256 of the canonical English file from staging in its frontmatter. Relative links
use the canonical document directory. Compare the translation and source before proposing a new hash in the PR.
A human reviews the final diff and decides whether to incorporate the translation change.
Stable translations may be added and improved after release within the stable release policy.

## VitePress upgrades

To review the locked dependencies, start in a clean checkout with the project Node/npm
versions. Run `npm ci --ignore-scripts --no-audit`, `npm ls --all`, then `npm audit --json`
with development dependencies included. Build and type-check tools are development dependencies.
For a finding, use `npm explain <package>` to trace it to a caller and check the advisory
status before choosing an update. Record the revision, date, registry, package versions,
findings and any remaining release decision. Run `npm run check` against the clean install.

The site generator is exact-pinned as `vitepress@2.0.0-alpha.21`.
Recheck [link and heading slugification](../design/links.md#recheck-after-a-dependency-or-github-change)
against the proposed version, including numbered heading aliases and collisions.
When upgrading, rerun type checks, both edition builds, output/localization/version checks,
search probes, and browser checks of fallback notices, navigation, and search. When changing
VitePress or Pele, also check Mermaid fitting and zoom at wide and narrow viewports, source
disclosure, and both color themes.
Verify compatibility against the actual pinned alpha release. The owner's adoption decision
accepts that maintenance responsibility.
