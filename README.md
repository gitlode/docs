# gitlode documentation system

This repository builds and publishes the documentation site for gitlode. The English source documents live in the [gitlode repository](https://github.com/gitlode/gitlode). This repository maintains the Japanese translations and determines which documents appear on the site.

## For gitlode users and developers

Read the [gitlode documentation](https://gitlode.github.io/docs/) on GitHub Pages. Choose **stable** for the released version or **next** for the development version. Both editions are available in English and Japanese.

## For documentation maintainers

Start with the [system overview and local preview](docs/overview.md) to see where the published content comes from.

- [Update an edition](docs/operations/editions.md) when promoting a release or updating the development version.
- [Edit the sidebar groups](docs/operations/publication.md) to choose which documents to publish and in what order.
- [Maintain translations](docs/operations/translations.md) to add, review or carry Japanese translations between editions.
- [Publish and recover the site](docs/operations/deployment.md) to deploy a reviewed revision, verify it on GitHub Pages or restore a previous release.

## For documentation system developers

The [system overview](docs/overview.md) introduces the publishing flow and repository layout. For implementation details, see the [architecture](docs/design/architecture.md) and [development guide](docs/contributing/development.md).

The [documentation index](docs/README.md) also links to operating procedures and the production launch record.
