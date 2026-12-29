---
sourceSha256: "25609b822ad0253c3b04e856f36442dc9822c9d343cf0a29d5fdc27fc62cb53b"
---

# gitlode

> Git のコミット履歴を JSON Lines で抽出し、データウェアハウス、ダッシュボード、メトリクスパイプラインで利用できます。

**gitlode** は、Git リポジトリと分析システムをつなぐ ETL ツールです。ローカルの Git リポジトリを読み取り、1 行につき 1 コミットを [JSON Lines](https://jsonlines.org/)（`.jsonl`）で出力するので、後続システムは Git の内部構造を理解していなくてもコミット履歴を取り込めます。

gitlode は Git オブジェクトに保存されたデータを忠実に抽出し、解釈、集約、レポート作成は後続のツールに委ねます。

_鉱業用語の lode（有用な鉱石の鉱脈）にちなみ、load にもかけた名前です。表記は gitlode（gitload ではありません）です。_

## Use cases

- **データウェアハウスへの継続的な取り込み** — リポジトリを定期的に fetch し、増分モードで新しいコミットだけを BigQuery、Snowflake、Redshift、DuckDB などへ取り込みます。
- **開発活動のダッシュボード** — コミット頻度、コントリビューターの増加、チームのベロシティの推移を計測します。
- **リリースと変更速度のメトリクス** — コミットの間隔、リリース間の期間、コードベースの領域ごとの変更量を追跡します。
- **リポジトリ横断の集約** — 複数のリポジトリで gitlode を実行し、JSONL の出力を 1 つのデータセットにまとめます。
- **DuckDB や pandas を使ったアドホック分析** — 一度抽出したら、`duckdb.read_json()` や `pandas.read_json(..., lines=True)` で `.jsonl` を直接クエリします。

> gitlode は対話的な履歴調査を **目的としていません**。「この行を変更したのは誰か」「どのコミットがこのファイルを変更したか」といった疑問には、Git クライアントや IDE が適しています。gitlode の対象は分析システムへの一括抽出です。

## Features

- [isomorphic-git](https://isomorphic-git.org/) 経由でローカルの `.git` ディレクトリを直接読み取るため、実行時に `git` CLI は不要です。
- JSON Lines 形式で 1 行に 1 レコードを出力します（デフォルトはコミット単位）。
- スナップショット（毎回全件を抽出）と `--incremental`（状態ファイルを使って差分を抽出）の 2 つの抽出モードがあります。
- 複数ブランチの抽出を扱い、ブランチ間の重複を除きます。
- 汎用の `--config` ファイルで、抽出、出力、リポジトリ、ランタイムのデフォルトを設定できます。
- プラグインシステムで `extensions.<namespace>` を通じて出力レコードを拡張できます。

## Requirements

- Node.js ≥ 22.0.0
- ローカルの Git リポジトリ（任意の方法で clone と fetch を行います。gitlode は `.git` データを直接読み取るため、`git` CLI は不要です）

## Installation

```bash
npm install -g gitlode
```

## Quick Start

```bash
# One-time extraction from a local clone
gitlode -r main ./my-repo

# Continuous extraction — fetch remote changes, then extract new commits
git -C ./my-repo fetch origin
gitlode --incremental -r origin/main -s ./gitlode-state.json --missing-state snapshot ./my-repo
```

増分抽出の初期設定、リリースタグを使った抽出、CI の設定など、詳しいワークフローについては[ユーザーガイド](docs/usage.md)を参照してください。

## CLI Reference

```bash
gitlode [options] <repository-path>
```

| パラメーター               | 別名 | 型                       | 必須 | デフォルト | 説明                                                                                                                                                                                                                       |
| -------------------------- | ---- | ------------------------ | ---- | ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `<repository-path>`        |      | 位置引数                 | ✅   | —          | Git リポジトリへのローカルパスです。                                                                                                                                                                                       |
| `--incremental`            |      | boolean                  |      | `false`    | 指定すると状態を読み取り、新しいコミットだけを抽出します。省略すると、完全なスナップショットを抽出します。                                                                                                                 |
| `--ref <ref>`              | `-r` | string（繰り返し指定可） | ✅   | —          | 走査の起点となる ref です。ブランチ名、タグ、生のコミット OID を指定できます。1 回以上指定します。                                                                                                                         |
| `--output-dir <path>`      | `-o` | string                   |      | `./`       | 出力する `.jsonl` ファイルのディレクトリです。                                                                                                                                                                             |
| `--output-prefix <string>` |      | string                   |      | 自動導出   | ファイル名のプレフィックスです（省略時はリモート `origin` から導出）。                                                                                                                                                     |
| `--state <path>`           | `-s` | string                   |      | —          | 状態ファイルのパスです。`--incremental` を指定する場合は必須です。                                                                                                                                                         |
| `--missing-state`          |      | `error \| snapshot`      |      | `error`    | 状態ファイルがないときの動作です。`--incremental` を指定した場合にのみ有効です。                                                                                                                                           |
| `--since-ref <ref>`        |      | string                   |      | —          | この ref（タグ、ブランチ、コミットオブジェクト ID）から到達可能なコミットを除外します。スナップショットモード専用です。                                                                                                    |
| `--since-date <ISO8601>`   |      | string                   |      | —          | この日時より後のコミットのみを含めます。スナップショットモード専用です。                                                                                                                                                   |
| `--per-file`               |      | boolean                  |      | `false`    | 指定するとコミットごとに変更ファイル 1 件につき 1 レコード、省略するとコミット 1 件につき 1 レコードを出力します（デフォルト）。                                                                                           |
| `--max-diff-size <value>`  |      | string                   |      | —          | このサイズを超えるファイルでは行単位の差分計算をスキップします（接尾辞 `K`、`M`、`G` に対応）。スキップした差分では、追加行数と削除行数に `null` を出力します。`--per-file` を指定した場合にのみ適用します。               |
| `--repo-name <string>`     |      | string                   |      | —          | すべての出力レコードの `repository.name` を上書きします。状態ファイルでのリポジトリの識別や増分抽出の動作には影響しません。                                                                                                |
| `--repo-url <string>`      |      | string                   |      | —          | すべての出力レコードの `repository.url` を上書きします。状態ファイルでのリポジトリの識別や増分抽出の動作には影響しません。                                                                                                 |
| `--rotate-lines <n>`       |      | number                   |      | —          | `n` 行を書き込んだ後に新しいファイルを開きます。                                                                                                                                                                           |
| `--rotate-size <bytes>`    |      | string                   |      | —          | しきい値に達した後に新しいファイルを開きます（バイト数をそのまま指定するか、大小文字を区別しない接尾辞 `K`、`M`、`G` を使用。範囲は `1M` から `64G`）。                                                                    |
| `--quiet`                  | `-q` | boolean                  |      | `false`    | 標準エラー出力への進捗、概要、プロファイルの出力を抑制します。警告とエラーは引き続き表示されます。                                                                                                                         |
| `--profile`                |      | boolean                  |      | `false`    | 抽出に成功した後、ローカルのパフォーマンスプロファイルを標準エラー出力に表示します。`--quiet` で抑制されます。                                                                                                             |
| `--config <path>`          | `-c` | string                   |      | —          | gitlode の設定ファイルへのパスです。ref、範囲、出力、リポジトリ、プロファイルのデフォルトを設定でき、`extensions` にプラグインの項目を宣言できます。[ユーザーガイド](docs/usage.md#configuration-file)を参照してください。 |

進捗、概要、プロファイルの出力は **標準エラー出力** に書き込まれ、`--quiet` で抑制できます。任意で利用できるパフォーマンス診断とその読み方については、[プロファイリング](docs/usage.md#profiling)を参照してください。検証エラーでは終了コード `1`、実行時エラーでは終了コード `2` で終了します。併用できないオプションの一覧は[ユーザーガイド](docs/usage.md#cli-reference)を参照してください。

## Output

デフォルトのコミット単位モードでは、出力される `.jsonl` ファイルの各行は 1 つのコミットを表す JSON オブジェクトです。`--per-file` を指定すると、各行はコミット内で変更されたファイル 1 件を表し、各レコードには非正規化された完全なコミットメタデータと、`path`、`status`、`additions`、`deletions` を含む `file` オブジェクトが入ります。

コミット単位モードでのレコードの例を示します。

```json
{
  "oid": "a1b2c3d4...",
  "message": "Fix null pointer in auth module",
  "author": {
    "name": "Jane Doe",
    "email": "jane@example.com",
    "timestamp": "2024-01-15T09:00:00+09:00"
  },
  "committer": {
    "name": "Jane Doe",
    "email": "jane@example.com",
    "timestamp": "2024-01-15T09:05:00+09:00"
  },
  "parents": ["parenthash1"],
  "repository": { "name": "my-repo", "url": "https://github.com/org/my-repo" }
}
```

| フィールド                                 | 説明                                                                                  |
| ------------------------------------------ | ------------------------------------------------------------------------------------- |
| `oid`                                      | 完全なコミットオブジェクト ID（OID）                                                  |
| `message`                                  | コミットメッセージの全文                                                              |
| `author`                                   | 元の変更を書いた人                                                                    |
| `committer`                                | コミットした人（リベースやチェリーピック後には作者と異なる場合があります）            |
| `author.timestamp` / `committer.timestamp` | コミットオブジェクトに埋め込まれたオフセットを使った ISO 8601 の日時                  |
| `parents`                                  | 親コミットの OID の配列（初回コミットは空、マージコミットは 2 件）                    |
| `repository.name`                          | リモート `origin` の URL から導出したリポジトリ名（取得できない場合はディレクトリ名） |
| `repository.url`                           | リモート `origin` の URL。リモートが未設定なら `null`                                 |

gitlode が利用する操作での `isomorphic-git` の動作により、現在のランタイムでサポートするのは、オブジェクト形式に `sha1` を使うリポジトリに限られます。サポート外のオブジェクト形式のリポジトリは、次のエラーで直ちに失敗します。
`Unsupported repository object format: <format>. Supported formats: sha1.`

出力ファイルの名前は `<prefix>-<timestamp>-000001.jsonl`、`<prefix>-<timestamp>-000002.jsonl` のようになります。プレフィックスはリポジトリのリモート `origin` の URL から導出され、`--output-prefix` で上書きできます。タイムスタンプ部分（`YYYYMMDDTHHmmssZ`）はセッションごとに一度取得するため、同じ実行で作られたすべてのファイルは同じタイムスタンプを共有し、以前の実行で作られたファイルを上書きしません。出力を複数ファイルに分けるには、`--rotate-lines` または `--rotate-size` を使用します。

> **注記:** 出力行が時系列順になる保証はありません。後続システムで `committer.timestamp` によって並べ替えてください。

## Documentation

- [ユーザーガイド](docs/usage.md) — 詳しいワークフロー、モードの解説、CLI リファレンスの全項目
- [アーキテクチャ](docs/design/architecture.md) — レイヤーの責務、処理全体の流れ、主要な設計判断
- [Git の走査](docs/design/git-traversal.md) — DAG の走査、差分抽出モード、重複除去の戦略
- [出力スキーマ](docs/design/schema.md) — JSONL 形式、フィールド定義、タイムスタンプ変換、ファイルローテーション
- [設定ファイル](docs/design/configuration.md) — 設定スキーマ、優先順位、パス解決、競合時のルール
- [プラグインシステム](docs/design/plugins.md) — プラグインの契約、設定ファイルの形式、ライフサイクル、公式プラグインパッケージの方針

## Project

`gitlode` は [gitlode のモノレポ](https://github.com/gitlode/gitlode)で開発されており、CLI と公式プラグインは同じリポジトリで管理されています。ソースコード、Issue トラッカー、コントリビューションガイドラインについては、リポジトリのホームページを参照してください。

## License

[MIT](LICENSE)

## Changelog

[変更履歴](CHANGELOG.md)
