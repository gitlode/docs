# Agent instructions

Before changing implementation, read the [documentation guide](docs/README.md),
[architecture](docs/design/architecture.md) and [development workflow](docs/contributing/development.md).
Use the [design principles](docs/design/architecture.md#design-principles) to evaluate proposed changes.

Start with the [operations guide](docs/operations/README.md) for maintenance tasks.
For edition updates, follow both the edition and publication procedures linked there.
For Japanese translations of published content, also follow the [agent translation instructions](docs/agents/translation.md).

- Write the maintainer guides under `docs/operations/` in Japanese.
  Write other durable documentation, LLM-oriented documents, and code comments in English.
- Prefer TypeScript where the framework provides useful type support, including Vue SFC scripts.
  Include migrated code in type checks; do not force TypeScript where usable type information is absent.
- Keep canonical English documentation upstream; transform only generated copies.
- Treat imported Markdown as untrusted input. Do not execute upstream code or enable executable MDX.
- Keep generated sources, test fixtures, and build output under ignored `.generated/`.
- Production launch and changes
  to ownership or hosting require the human owner; ordinary implementation does not.
- Keep evaluation claims tied to tests or observations. A successful staging run is not a site build.
- Commit at working increments on a topic branch and submit changes to `main` through a PR.
- Consult gitlode's development settings when evolving tooling; record relevant adaptations in
  `docs/contributing/development.md` rather than copying product-only infrastructure wholesale.
- Follow the documentation lifecycle in `docs/README.md`. Record cross-project feedback under
  `docs/proposals/` and continue authorized work while proposals are under review.
- Run `npm run format:write`, then `npm run check` after implementation changes and document limitations.
- Own the full lifecycle of verification processes. Follow the process cleanup procedure in
  `docs/contributing/development.md`; prefer bounded `npm run site:verify` for HTTP checks.
  Never infer child-process termination from a tool/session exit. Confirm owned PIDs have exited
  and listeners are released before handoff, unless the user explicitly requested a running preview.
