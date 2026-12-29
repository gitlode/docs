# Documentation guide

Maintainers can choose a task in the [operations guide in Japanese](operations/README.md).
The [system overview and local preview](overview.md) traces a document from its upstream source
to the published site and shows where to make changes.

This directory documents the documentation system, not the gitlode product. It is not included
in the product site's publication allowlist. Write the guides under `operations/` in Japanese
for maintainers. Use English for other durable documentation, LLM-oriented working material
and code comments.

## Durable documentation

Documents are organized by subject and purpose, not by a `durable` or `temporary` parent directory.
The following homes contain maintained knowledge for development and operation:

- [Architecture](design/architecture.md): component responsibilities, build execution, trust boundaries and failure behavior.
- [Trace a Markdown link](design/links.md) from the pinned source through VitePress to the published page and section.
- The [operations guide](operations/README.md) covers edition updates, document selection, translations, verification, deployment and recovery.
- The [agent translation instructions](agents/translation.md) explain how to prepare Japanese translation PRs for human review.
- [Development](contributing/development.md): supported workflows, tooling, and maintenance procedures.

Durable documents describe the current system and explicitly distinguish unimplemented proposals.
They are the canonical home for lasting contracts, not session logs or task checklists.

Update the corresponding operating or development guide when changing a maintained procedure.

## Temporary documentation

The following homes contain tracked working material with a limited purpose:

- `handoff/`: [continuation notes](handoff/) for human/LLM and session-to-session transfer,
  including the [publishing maintenance backlog](handoff/maintenance-backlog.md).
  Link to canonical docs instead of restating their contracts.
- `proposals/`: [development environment feedback](proposals/development-environment.md)
  and future suggestions from this project to gitlode itself.

Temporary does not mean disposable before review. Keep active evidence and proposals in Git.
Each working document should identify status, owner or decision authority, next action, and its
closure/review condition.

## Proposal and document lifecycle

Common development experience and maintenance knowledge are the goal of tooling alignment.
Improvements can flow in either direction between gitlode itself and this documentation project.

1. Record a feedback proposal with the problem, evidence, alternatives, current local choice,
   upstream suggestion, trade-offs, and a deferred review point.
2. Continue authorized work using a documented local choice. **Do not wait
   for cross-project adoption or commonization approval.** Recording a proposal neither changes
   gitlode itself nor implies acceptance by either project.
3. Review proposals separately, at the owner's chosen time. Record the outcome for each project
   independently: accepted, rejected, deferred, or superseded. Do not reopen the approval question
   on every task.
4. When a proposal becomes an implemented contract, update the relevant durable documentation
   and link the outcome from the proposal.
5. When a plan or handoff is complete, migrate lasting knowledge and then remove or archive the
   obsolete working material with a clear status. Git history retains prior versions. Keep evidence
   needed by an unresolved decision; create an archive directory only when it is needed.

Changes to ownership or hosting require owner approval.
