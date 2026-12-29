# Publishing maintenance backlog

Both items are deferred from the December 2026 maintenance review. The documentation
system maintainer decides when to resume them. The [architecture](../design/architecture.md)
describes current behavior. Record any adopted contract in the appropriate design or
development guide, then close the item with a link to its PR or decision.

## Split the publishing integration tests by responsibility

**Status** — Deferred until another change needs to extend the shared Git fixtures or makes
the test file difficult to navigate. The current suite runs successfully with Node's default
test isolation.

[publishing.test.ts](../../test/publishing.test.ts) mixes publication policy, Git acquisition
and review, staging, content preparation, and translation replacement. `fixture`,
`transferFixture` and `writeNavigation` create related state. The rollback test temporarily
replaces Node's `fs.renameSync` and synchronizes built-in ESM exports.

**Next action** — Inventory the test names and fixture users before moving tests. Start with
the transfer cases and the source review fixture. Share only setup needed by multiple files
in a helper outside the `*.test.ts` glob. Keep each Git repository isolated under
`.generated/tests/` and keep the local URL substitution and HTTPS prohibition in source review.
Keep the rollback mock and its cleanup in one test. Avoid changing the test runner or the
[renderer isolation](../contributing/development.md#validation) as part of the split.

**Close when** the moved cases run individually and in the full suite with the same coverage
of local Git objects, navigation order, empty replacements, backup restoration and locking.
Compare the test inventory before and after the move and run `npm run check` on Windows and
in Linux CI. Close as declined if the maintainer decides that separate fixtures would add
more complexity than the split removes.

## Align publication paths with the public route policy

**Status** — Deferred pending a maintainer decision about supported filenames and public URLs.
The example below is synthetic. No currently selected document needs a URL change.

**Reproduce** with `packages/gitlode/docs/design/v1.2.md`.

1. [`validatePublication`](../../src/publishing/pipeline.ts) accepts the path.
   `isPublicationPath` also makes it eligible for source review.
2. [`routeFor`](../../src/publishing/markdown.ts) returns `design/v1.2/`.
3. Use a fresh directory under `.generated/tests/` as in the
   [output tests](../../test/output.test.ts). Write a single H1 to both `index.html`
   and `en/design/v1.2/index.html`. Call `validateOutput(root, "/docs/next/", ["en/design/v1.2/"])`.
   [`validatePages`](../../src/publishing/validate-output.ts) rejects it with
   `Invalid expected route: en/design/v1.2/` before looking for that page.

**Next action** — Review actual upstream filename needs and choose one rule for document
routes. Rejecting unsupported segments during selection gives earlier feedback and keeps
current URLs. Supporting embedded periods preserves more upstream filenames but needs
verification of directory routes with VitePress, static serving and GitHub Pages. Avoid
silently renaming routes or narrowing the general Git path rules used by unselected links.
Keep edition path validation separate.

**Close when** the decision and reader impact are documented in the
[link design](../design/links.md) and [publication guide](../operations/publication.md).
Cover source review, selection and rendered output with regression tests. Include nested
directories, README routes, collisions, case differences, traversal and reserved names.
Run `npm run check:site` and verify direct navigation, reloads and search in both languages
for any newly supported route. If support is declined, verify consistent early rejection.
