---
sourceSha256: "d3c16d8d4c4bb01398b6c1c902e0a5eb1cd441b44575f8fc0c182f0a0d3a1471"
---

# gitlode Contributing Documentation

このディレクトリには、gitlode リポジトリに影響する作業のうち、製品の動作や実装設計の契約に当たらないものについて、コントリビューター向けの継続的な方針を収録しています。

gitlode のアーキテクチャ、CLI、トラバーサル、スキーマ、設定、プラグインのランタイム契約については、[設計文書](../design/)を参照してください。このディレクトリは、コントリビューターやコーディングエージェントがコードベースを変更するときに必要なリポジトリの保守方針を扱います。

## Policies

- [ビルド、テスト、リリースの検証](build-test-release.md) — 開発ビルド、ルートでのテスト実行の統括、リリース用バンドル、パッケージの検証、公開前の必須チェックの手順。
- [Lint ルールの採用方針](lint-policy.md) — oxlint ルールの採用方針。ルールカテゴリごとの扱い、LLM が自律的に作業できる範囲、重大度、レビューの頻度を含みます。

通常のテレメトリ検証では、まず [`../design/telemetry-verification.md`](../design/telemetry-verification.md) を読み、[`build-test-release.md`](build-test-release.md) に記載されたリポジトリのチェックのうち該当するものを実行します。実測に基づく受け入れには[実測比較の指針](build-test-release.md#empirical-comparisons)に従います。公開方針の変更ではまず [`build-test-release.md`](build-test-release.md) を読み、移行の受け入れや実測の根拠は `validate:release` による機能とパッケージの検証と区別します。
