---
sourceSha256: "83f463f56efd27cc0466abdb31ee48b790a8c85a4e84c36bbef4e5dfcb181be2"
---

# Configuration File Design

## Purpose

`--config` ファイルは、既定の抽出設定と任意のプラグイン宣言を指定するための、明示的なバージョン付き JSON 文書です。

フェーズ 4 では、既存の `extensions` の契約を維持したまま、ファイルの用途をプラグインの読み込み以外にも広げます。

## Scope (v1)

サポートされるトップレベルのセクションは次のとおりです。

- `extraction`
- `output`
- `repository`
- `runtime`
- `extensions`

ルートオブジェクトは厳格です（`additionalProperties: false`）。未知のトップレベルキーはユーザーエラーになります。指定する各セクションも厳格です。

## Canonical Shape

```json
{
  "version": 1,
  "extraction": {
    "refs": ["main", "develop"],
    "range": { "sinceRef": "origin/main" }
  },
  "output": {
    "directory": "./out",
    "prefix": "gitlode",
    "rotation": {
      "lines": 100000,
      "size": "1G"
    }
  },
  "repository": {
    "name": "my-repo",
    "url": "https://example.com/org/my-repo.git"
  },
  "runtime": {
    "profile": true,
    "gitAdapter": "isomorphic-git"
  },
  "extensions": {
    "my-plugin": {
      "entrypoint": "./my-plugin.js",
      "config": { "threshold": 10 },
      "failurePolicy": "skip-fact"
    }
  }
}
```

## Section Rules

### extraction

- `refs` は任意の空でない文字列配列です。
- `range` は任意のオブジェクトで、`sinceRef` または `sinceDate` のちょうど一方のキーを含みます。
- `sinceDate` は [`--since-date` と同じ ISO 8601 の検証ルール](cli.md#range-filter-snapshot-mode-only)を使います。
- `range` はスナップショット専用です（設定ファイルではインクリメンタルモードを指定できません）。

### output

- `directory` は任意のパス文字列です。
- `prefix` は任意の空でない文字列です。
- `rotation.lines` は任意の正の整数です。
- `rotation.size` は任意のサイズ文字列で、`--rotate-size` と同じ文法を使います。

### repository

- `name` は `--repo-name` の任意の既定値です。
- `url` は `--repo-url` の任意の既定値です。
- これらのフィールドは出力メタデータにのみ影響します。

### runtime

- `profile` は `--profile` の任意の既定値です。
- `gitAdapter` は、使用する Git 実装を選ぶ任意の項目です。サポートされる値は `isomorphic-git` と `git-cli` で、既定値は `isomorphic-git` です。`git-cli` アダプターは、コミットのトラバーサル、ファイル blob の変更の検出、blob の読み取りに Git の実行ファイルを使います。両方の実装で、Extraction のファイル変更と行差分に関する方針は共通です。

### extensions

- ファイル内で指定を省略できます。
- 指定する場合は空でないオブジェクトである必要があります。
- プラグインエントリ内部のスキーマとランタイムの動作は従来どおりです。

## Path Resolution

設定ファイルでパスを値に取るフィールドは、設定ファイルのディレクトリを基準に解決します。

現在の v1 のパスフィールドは次のとおりです。

- `output.directory`
- `extensions.<namespace>.entrypoint`（相対パスのエントリーポイントの場合）

## Precedence Model

### Scalar/path settings

`CLI explicit value > config value > built-in default`

次の項目に適用します。

- 出力ディレクトリとプレフィックス
- リポジトリ名と URL

### refs

- CLI の `--ref` を指定すると、その実行では `extraction.refs` が置き換わります。
- それ以外の場合は `extraction.refs` を使用します。
- どちらでも ref を指定しない場合は検証に失敗します。

### snapshot range

- CLI の `--since-ref` または `--since-date` を指定すると、設定ファイルの `extraction.range` 全体が置き換わります。
- CLI の `--since-ref` と `--since-date` は引き続き同時には指定できません。

### rotation thresholds

`lines` と `size` はそれぞれ独立に解決します。

- `--rotate-lines` は `output.rotation.lines` のみを上書きします。
- `--rotate-size` は `output.rotation.size` のみを上書きします。

### profile

プロファイリングの有効値は次のとおりです。

`CLI --profile OR config runtime.profile OR false`

### git adapter

使用する Git アダプターは次のとおりです。

`config runtime.gitAdapter OR "isomorphic-git"`

この設定を上書きする CLI オプションは、意図的に設けていません。

## Conflict Rule

`--incremental` を使用し、設定ファイルに `extraction.range` が含まれている場合、gitlode は Git のトラバーサルを始める前にユーザーエラーとして処理を打ち切ります。

## Validation Pipeline

1. CLI のみのパースと形式チェック
2. 設定ファイルの読み取りと JSON およびスキーマの検証（`--config` 指定時のみ）
3. CLI と設定ファイルのマージおよび競合のチェック
4. 有効な設定を使ったファイルシステムの検証
5. 有効な ref と範囲を使った Git の検証

設定ローダーは、設定側が所有する結果として、検証済みの `ProjectConfigurationV1`、または `not-found`、`read-failed`、`invalid-json`、`invalid-schema` のいずれかを含む診断結果を返します。CLI の終了型は返しません。CLI は呼び出し境界で設定の診断結果を既存のユーザーエラーの結果に変換します。

共有する日時とバイトサイズの表記の文法と、ローテーションサイズの下限 1 MiB、上限 64 GiB は、バージョン付きの設定スキーマの一部であるため、設定ドメインが所有します。CLI オプションの検証はこれらのエクスポートを再利用するため、設定ファイルと CLI の値にずれが生じません。

## Out of Scope (v1)

- `extends`
- 環境変数の展開
- 設定ファイルの自動検出
- YAML/TOML 形式
- `--incremental`、`--state`、`--missing-state`、`--quiet`、`--per-file`、`--max-diff-size` の設定ファイルでの既定値
