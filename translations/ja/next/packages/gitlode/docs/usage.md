---
sourceSha256: "10151eab6c8ade722bbabe4a9990041f388d6e767631311670cab79cf4280b6a"
---

# gitlode — User Guide

gitlode はローカルリポジトリから Git のコミット履歴を抽出し、1 行につき 1 レコードの [JSON Lines](https://jsonlines.org/)（`.jsonl`）ファイルに書き込むので、データウェアハウス、分析プラットフォーム、改行区切りの JSON を扱う任意のシステムに取り込めます。

---

## Extraction Modes

gitlode には 2 つの抽出モードがあります。

### Snapshot mode (default)

デフォルト（`--incremental` フラグなし）では、gitlode は以前の状態とは独立してコミットを抽出します。常に、指定された各ブランチの現在の先端から履歴をさかのぼります。抽出中に状態ファイルを参照することはありません。

**利用場面**

- 一度限りの抽出やアドホックな抽出
- `--since-ref` で特定のリリースタグ以降のコミットを抽出
- 増分ワークフローのリセットや再初期化

### Incremental mode

`--incremental` は状態ファイルを読んで前回の抽出が終わった位置を特定し、その位置より後に追加されたコミットだけを抽出します。

**利用場面**

- 新しいコミットを定期的にデータウェアハウスや分析パイプラインに取り込む場合
- 長期間運用しており、実行のたびに全件を再抽出するとコストがかかるリポジトリ

増分モードでは `--state` が必要です。

> **注記:** 状態の追跡は現在、対応するすべての ref の種類（ブランチ、タグ、生のコミット OID）を対象とします。
> 静的な ref（注釈付きタグや生のコミット OID）でもチェックポイントは記録しますが、ref の参照先が変わらない限り、その後の増分実行で新しいレコードが出ることは通常ありません。

---

## Typical Workflows

### 1. One-time analysis

ブランチから到達可能なすべてのコミットを抽出します。

```bash
gitlode --ref main ./my-repo
# or with shorthand aliases
gitlode -r main ./my-repo
```

出力は `./my-repo-<timestamp>-000001.jsonl` に書き込まれます（プレフィックスはリモート `origin` の URL から導出し、リモートが未設定ならディレクトリ名を使います）。

---

### 2. Continuous incremental extraction

データウェアハウスに新しいコミットを定期的に取り込むパイプライン向けです。

> gitlode はローカルの `.git` ディレクトリだけを読み取ります。新たにプッシュされたコミットを取り込むには、gitlode を呼び出すたびに、その前に `git fetch` を実行します。`git fetch` が更新するのは、ローカルブランチの ref（`main`）ではなく **リモート追跡 ref**（`origin/main` など）です。`git fetch` だけで済むように、リモート追跡 ref の名前を `--ref` で指定します（例 `-r origin/main`）。ほかに、`git pull` でローカルブランチを進める方法や、`git fetch` が ref を直接更新する **bare clone** を使う方法もあります。

**手順 1 — 状態を初期化します（1 回のみ）**

```bash
gitlode -r main -s ./gitlode-state.json ./my-repo
```

すべてのコミットを抽出し、各ブランチの現在の HEAD を記録した状態ファイルを書き込みます。

**手順 2 — 以後のすべての実行**

```bash
git -C ./my-repo fetch origin
gitlode --incremental -r origin/main -s ./gitlode-state.json ./my-repo
```

前回の実行より後に追加されたコミットだけを抽出します。成功時に状態ファイルを更新します。

**簡略化する方法 — `--missing-state snapshot` による自動初期化**

初回と以後のすべての実行を 1 つのコマンドで処理する場合は、次のようにします。

```bash
gitlode --incremental -r main -s ./gitlode-state.json --missing-state snapshot ./my-repo
```

- 初回（状態ファイルなし）は、標準エラー出力に警告を出し、全件を抽出して状態ファイルを作成します。
- 以後は、通常どおり差分を抽出します。

---

### 3. Extract commits since a release tag

`--since-ref` を使用し、指定した ref より後に現れたコミットだけを抽出します。これは `git log <ref>..<branch>` に相当します。

```bash
# All commits on main that are not reachable from v1.0
gitlode -r main --since-ref v1.0 ./my-repo
```

`--since-ref` にはタグ名、ブランチ名、完全なコミットオブジェクト ID（OID）を指定できます。

**状態を記録する場合**（後続の増分実行に使用）

```bash
gitlode -r main -r develop --since-ref v1.0 -s ./gitlode-state.json ./my-repo
```

> **注記:** 状態ファイルが記録するのは各ブランチの現在の HEAD の OID であり、`--since-ref` の境界は記録しません。その後の増分実行では `v1.0` 以降ではなく、今回の実行で記録した HEAD 以降のコミットを取り込みます。ブランチの HEAD に since-ref から到達できる場合（そのブランチの出力対象のコミットが 0 件になる場合）、gitlode は標準エラー出力に警告を出します。

> **互換性に関する注記:** 現在のランタイムでサポートするのは、オブジェクト形式に `sha1` を使うリポジトリに限られます。サポート外の形式は走査や出力の前に、次のエラーで失敗します。
> `Unsupported repository object format: <format>. Supported formats: sha1.`

---

### 4. CI and ephemeral environments

実行のたびに環境を作り直す CI パイプラインでは、環境に合う方式を選びます。

**方法 A — 状態を持たないスナップショット（最も簡単）**

```bash
gitlode -r main ./my-repo
```

状態ファイルは不要です。後続のシステムで重複を除く場合に適しています（例 `oid` をキーにした upsert）。

**方法 B — 永続的な状態を使う増分抽出**

コンテナーにマウントした永続ボリュームに状態ファイルを保存します。

```bash
gitlode --incremental -r main \
  -s /mnt/state/gitlode-state.json \
  --missing-state snapshot \
  ./my-repo
```

`--missing-state snapshot` を使うことで、新規デプロイやボリュームの再作成後の初回実行が手動操作なしで成功します。

---

## State File Management

### What the state file records

実行に成功した後、gitlode は `--state` で指定したパスに JSON ファイルを書き込みます。抽出時点で処理した ref ごとにチェックポイントの項目を記録します。

```json
{
  "version": 2,
  "generatedAt": "2024-06-01T12:00:00.000Z",
  "repositoryPath": "/absolute/path/to/my-repo",
  "refs": [
    {
      "ref": "main",
      "refType": "branch",
      "tipOid": "a1b2c3d4e5f6...",
      "updatedAt": "2024-06-01T12:00:00.000Z"
    },
    {
      "ref": "v1.0",
      "refType": "tag-lightweight",
      "tipOid": "d4e5f6a7b8c9...",
      "updatedAt": "2024-06-01T12:00:00.000Z"
    }
  ]
}
```

### Role of `--state` in each mode

| モード        | 状態ファイルの読み取り | 状態ファイルの書き込み                    |
| ------------- | ---------------------- | ----------------------------------------- |
| `snapshot`    | なし（内容を無視）     | あり（成功時に作成または上書き）          |
| `incremental` | あり                   | あり（成功時に現在の HEAD の OID で更新） |

スナップショットモードでは `--state` は記録用のパスとしてのみ使い、以前の内容は抽出に影響しません。このため、`--incremental` を指定せずに実行すれば、出力に影響を与えずに安全に状態を再初期化できます。

### `--missing-state`

`--incremental` を使い、状態ファイルが存在しない場合の動作を制御します。

| 値                    | 動作                                                                                  |
| --------------------- | ------------------------------------------------------------------------------------- |
| `error`（デフォルト） | 終了コード 1 で終了します。初回の増分実行の前に手動で状態を初期化する必要があります。 |
| `snapshot`            | 標準エラー出力に警告を出し、全件抽出を実行して状態ファイルを作成します。              |

### State file location

gitlode はデフォルトのパスを推定しません。`--state <path>` を明示的に指定し、実行をまたいで保持される場所を選びます。

---

## Multi-Branch Extraction

1 回の実行で複数のブランチから抽出するには、`--ref`（または `-r`）を複数回指定します。

```bash
gitlode -r main -r develop -r release/1.x ./my-repo
```

**重複除去:** 複数の ref で共有されるコミットは 1 回だけ書き込まれます。gitlode は、1 回の実行内ですべての ref に共通の訪問済み OID の集合を保持します。

**出力順:** `--ref` 引数の指定順に、最初の ref のすべてのコミットを書き込んでから、次の ref の処理を始めます。

### Adding a new branch to an existing incremental workflow

`--ref` に列挙された **ブランチ** に一致する `(ref, refType)` の項目が状態ファイルにない場合、gitlode は実行をまたぐ重複を自動的に防ぎます。状態内で追跡しているすべてのブランチのチェックポイントについて **マージベース** を計算し、そのコミットを新しいブランチの抽出境界に使うことで、以前の実行ですでに出力したコミットを除外します。

**共通祖先がない場合のフォールバック:** 新しいブランチが状態内のどのブランチとも履歴を共有しない場合（`git checkout --orphan` で作成した orphan ブランチなど）、gitlode はマージベースを見つけられず、そのブランチについて全履歴走査にフォールバックします。この場合、出力に重複したコミットが含まれることがあります。重複を許容できない場合は、以前の出力を破棄し、すべてのブランチを対象にスナップショットモード（`--incremental` なし）で再実行して抽出し直してから、増分抽出を再開します。

アルゴリズムの詳細と具体例は [Git 走査設計](design/git-traversal.md#across-runs)を参照してください。

---

## Git DAG Constraints

Git のデータモデルの次の性質は、gitlode の出力の解釈に影響します。

### Output order is not chronological

gitlode は幅優先探索（BFS）でコミットグラフを走査します。マージされたブランチをまたぐと、BFS の順序はコミットのタイムスタンプ順と一致しません。**時系列順が必要な場合、`.jsonl` ファイルの行順に依存しないでください。** 後続システムで `committer.timestamp` を使って並べ替えてください。

### Commits carry no branch information

Git のコミットオブジェクトにはブランチのフィールドがありません。「ブランチ X を抽出する」とは「ref X が現在指しているコミットからたどる」という意味です。同じコミット OID に複数のブランチから到達できる場合があり、gitlode は実行ごとに OID で重複を除きますが、どのブランチを経由してコミットに到達したかは記録しません。

### Branch refs are mutable

ブランチのポインターは、新しいコミットがあると先に進みます。強制プッシュによって履歴が書き換えられると、以前に記録したコミットにそのブランチから到達できなくなることがあります。実行と実行の間にこの状況になると、状態ファイルに記録された `lastCommitHash` がブランチの履歴に含まれなくなることがあります。gitlode はこれを検出すると、標準エラー出力に警告を出し、そのブランチの全件抽出にフォールバックします。

---

## File Rotation

デフォルトでは、すべての出力を単一の `.jsonl` ファイルに書き込みます。複数のファイルに分けるには、ファイルローテーションを使います。

```bash
# New file every 10,000 lines
gitlode -r main --rotate-lines 10000 ./my-repo

# New file every 500 MiB
gitlode -r main --rotate-size 500M ./my-repo

# Both — rotation triggers on whichever threshold is reached first
gitlode -r main --rotate-lines 10000 --rotate-size 1G ./my-repo
```

`--rotate-size` には、バイト数をそのまま表す整数（後方互換性のため）、または接尾辞 `K`、`M`、`G` を付けた整数（大文字と小文字を区別せず、2 進単位）を指定できます。有効な範囲は `1M` 以上 `64G` 以下です。

出力ファイルは `<prefix>-<timestamp>-000001.jsonl`、`<prefix>-<timestamp>-000002.jsonl` のように命名します。プレフィックスは、リポジトリのリモート `origin` の URL から導出します（最後のパスセグメントから `.git` を取り除いた値）。上書きするには `--output-prefix` を使います。タイムスタンプ部分（`YYYYMMDDTHHmmssZ`）はセッションごとに一度取得するので、同じ実行のすべてのファイルが同じタイムスタンプを共有し、以前の実行のファイルを上書きしません。

---

## CLI Reference

この節では利用者向けの CLI オプションをまとめます。開発者向けの CLI の契約、検証ルール、標準エラー出力の動作、実装上の注記は、[CLI インターフェース設計](design/cli.md)を参照してください。

```
gitlode [options] <repository-path>
```

### Positional

| パラメーター        | 必須 | 説明                           |
| ------------------- | ---- | ------------------------------ |
| `<repository-path>` | ✅   | Git リポジトリへのローカルパス |

### Extraction mode

| パラメーター    | 別名 | 型                       | デフォルト | 説明                                                                                                                                                                                                         |
| --------------- | ---- | ------------------------ | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `--incremental` |      | boolean                  | `false`    | 指定すると状態を読み取り、新しいコミットだけを抽出します。省略すると、完全なスナップショットを抽出します。                                                                                                   |
| `--ref <ref>`   | `-r` | string（繰り返し指定可） | —          | 走査の起点となる ref です。ブランチ名、タグ、生のコミット OID を指定できます。1 つ以上の指定が必要です。増分ワークフロー（`--state`）では、`(ref, refType)` の組み合わせごとにチェックポイントを追跡します。 |

### Range filter (snapshot mode only)

| パラメーター             | 型     | 説明                                                                                                          |
| ------------------------ | ------ | ------------------------------------------------------------------------------------------------------------- |
| `--since-ref <ref>`      | string | この ref から到達可能なコミットを除外します。タグ、ブランチ名、コミットオブジェクト ID（OID）を指定できます。 |
| `--since-date <ISO8601>` | string | コミッターのタイムスタンプがこの日時より後のコミットだけを含めます。                                          |

`--since-date` と設定フィールド `extraction.range.sinceDate` には、`Z` や `+09:00` などのタイムゾーンを含めてください。秒は省略できます。例えば、`2024-06-01T09:30+09:00` と `2024-06-01T00:30:00Z` は同じ境界日時を指定します。小数秒も使えます。

### State management

| パラメーター      | 別名 | 型                  | デフォルト | 説明                                                                             |
| ----------------- | ---- | ------------------- | ---------- | -------------------------------------------------------------------------------- |
| `--state <path>`  | `-s` | string              | —          | 状態ファイルのパスです。`--incremental` を指定する場合は必須です。               |
| `--missing-state` |      | `error \| snapshot` | `error`    | 状態ファイルがないときの動作です。`--incremental` を指定した場合にのみ有効です。 |

### Output and Repository Metadata

| パラメーター               | 別名 | 型      | デフォルト | 説明                                                                                                                                                                                                                |
| -------------------------- | ---- | ------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--output-dir <path>`      | `-o` | string  | `./`       | 出力する `.jsonl` ファイルのディレクトリです。存在する必要があります。                                                                                                                                              |
| `--output-prefix <string>` |      | string  | 自動導出   | ファイル名のプレフィックスです（省略時はリモート `origin` から導出）。                                                                                                                                              |
| `--per-file`               |      | boolean | `false`    | 指定すると、コミットごとに変更ファイル 1 件につき 1 レコードを出力します。                                                                                                                                          |
| `--max-diff-size <value>`  |      | string  | —          | このサイズを超えるファイルでは行単位の差分計算をスキップします（バイト数または接尾辞 `K`、`M`、`G`）。スキップしたファイルの追加行数と削除行数に `null` を出力します。`--per-file` を指定した場合にのみ適用します。 |
| `--rotate-lines <n>`       |      | number  | —          | `n` 行の後に新しいファイルを開きます。                                                                                                                                                                              |
| `--rotate-size <bytes>`    |      | string  | —          | しきい値に達した後に新しいファイルを開きます（バイト数または `K`、`M`、`G`。範囲は `1M` から `64G`）。                                                                                                              |
| `--repo-name <string>`     |      | string  | —          | すべての出力レコードの `repository.name` を上書きします。状態ファイルでのリポジトリの識別や増分抽出の動作には影響しません。                                                                                         |
| `--repo-url <string>`      |      | string  | —          | すべての出力レコードの `repository.url` を上書きします。状態ファイルでのリポジトリの識別や増分抽出の動作には影響しません。                                                                                          |

### Control

| パラメーター | 別名 | 型      | デフォルト | 説明                                                                                                           |
| ------------ | ---- | ------- | ---------- | -------------------------------------------------------------------------------------------------------------- |
| `--quiet`    | `-q` | boolean | `false`    | 標準エラー出力への進捗、概要、プロファイルの出力を抑制します。警告とエラーは引き続き表示されます。             |
| `--profile`  |      | boolean | `false`    | 抽出に成功した後、ローカルのパフォーマンスプロファイルを標準エラー出力に表示します。`--quiet` で抑制されます。 |

### Configuration File

| パラメーター      | 別名 | 型     | デフォルト | 説明                                                                                                                                        |
| ----------------- | ---- | ------ | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `--config <path>` | `-c` | string | —          | gitlode の設定ファイルへのパスです。ref、範囲、出力、リポジトリ、プロファイルのデフォルトと、任意のプラグインによる情報付加を設定できます。 |

設定ファイルの使用は明示的に選択する方式で、gitlode は `--config` が渡された場合にのみ設定ファイルを読み取ります。

`version: 1` で対応する最上位のセクションは次のとおりです。

- `extraction`
- `output`
- `repository`
- `runtime`
- `extensions`

優先順位のルールは次のとおりです。

- `--ref` は `extraction.refs` を置き換えます（統合しません）。
- `--since-ref` または `--since-date` は `extraction.range` を置き換えます。
- スカラーやパスのデフォルトには `CLI explicit > config > built-in` の順序を使います。
- `--rotate-lines` と `--rotate-size` は、それぞれのしきい値を独立に上書きします。
- プロファイルは `--profile OR runtime.profile` に従います。
- 実際に使われる Git アダプターは `runtime.gitAdapter OR "isomorphic-git"` で、CLI からの上書きはできません。

競合のルールは次のとおりです。

- 設定の `extraction.range` は `--incremental` と併用できません。

### Profiling

プロファイリングでは、開発者が gitlode のパフォーマンスを調査できるように、処理回数や所要時間を報告します。利用は任意で、通常の抽出には必要ありません。抽出コマンドに `--profile` を追加します。

```bash
gitlode --profile -r main ./my-repo
```

[設定ファイル](#configuration-file)の `runtime.profile` でもプロファイリングを有効にできます。実行が成功すると、通常の概要に続いて標準エラー出力にプロファイルが表示されます。実行が失敗した場合は表示されず、`--quiet` でも抑制されます。プロファイリングによって抽出される JSONL データが変わることはありません。プロファイリングを初期化できない場合は警告を出し、プロファイルなしで抽出を続けます。

結果の読み方と制約は[プロファイリングガイド](profiling.md)を参照してください。計測対象のコードを調査、変更する際の開発者向けドキュメントも案内しています。

### Mutual exclusion rules

| 組み合わせ                               | エラー                                             |
| ---------------------------------------- | -------------------------------------------------- |
| `--since-ref` + `--since-date`           | 併用できません。                                   |
| `--since-ref` + `--incremental`          | `--since-ref` はスナップショットモード専用です。   |
| `--since-date` + `--incremental`         | `--since-date` はスナップショットモード専用です。  |
| `--incremental` なしで `--missing-state` | `--missing-state` を使うには増分モードが必要です。 |
| `--state` なしで `--incremental`         | 増分モードには `--state` が必要です。              |

### Exit codes

| コード | 意味                                              |
| ------ | ------------------------------------------------- |
| `0`    | 成功                                              |
| `1`    | ユーザーエラー（無効な引数、検証の失敗）          |
| `2`    | 実行時エラー（I/O の失敗、予期しない Git エラー） |

---

## File-Level Output Mode

デフォルトでは、出力レコード 1 件がコミット 1 件を表します。

`--per-file` を指定すると、各レコードはコミット内で変更された **ファイル** 1 件を表し、すべてのレコードにコミットのメタデータが非正規化されて入ります。これにより、各行が単独で完結するため、結合せずにファイル単位で分析できます。

```bash
gitlode -r main --per-file ./my-repo
```

### Output record shape (file mode)

各レコードではコミット単位モードのスキーマに `file` オブジェクトを追加します。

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
  "repository": { "name": "my-repo", "url": "https://github.com/org/my-repo" },
  "file": {
    "path": "src/auth/handler.ts",
    "status": "modified",
    "additions": 5,
    "deletions": 2
  }
}
```

| フィールド       | 型                                   | 注記                                               |
| ---------------- | ------------------------------------ | -------------------------------------------------- |
| `file.path`      | string                               | リポジトリのルートからの相対パス。区切り文字は `/` |
| `file.status`    | `"added" \| "modified" \| "deleted"` | リネームは検出しません。                           |
| `file.additions` | number \| null                       | 追加行数。バイナリファイルの場合は `null`          |
| `file.deletions` | number \| null                       | 削除行数。バイナリファイルの場合は `null`          |

### Behavior notes

- **空のコミット**（変更ファイルなし）は、ファイルモードでは **出力レコードを生成しません**。
- **マージコミット** は第一親とのみ差分を取ります。
- **バイナリファイル** では `"additions": null, "deletions": null` を出力します。
- **大きなテキストの差分** については、`--max-diff-size` の指定時に変更前後のいずれかの blob のサイズがしきい値を超えると、gitlode はそのファイルに `"additions": null, "deletions": null` を出力します。
- **ルートコミット**（親がないコミット）では、すべてのファイルを `"added"` として扱います。
- **ファイルローテーション**（`--rotate-lines`、`--rotate-size`）はレコード単位で適用されるので、同じコミットのファイルレコードがローテーションの境界をまたぐことがあります。
- 進捗に出るのは書き込まれたファイル単位のレコード数であり、処理したコミット数ではありません。

### Large-file diff guardrail

ファイルモードで非常に大きなファイルの行単位の差分計算のコストを避けるには、`--max-diff-size` を使います。

```bash
# Skip diff counts for files larger than 100 KiB
gitlode -r main --per-file --max-diff-size 100K ./my-repo

# Same option with plain bytes
gitlode -r main --per-file --max-diff-size 100000 ./my-repo
```

詳細は次のとおりです。

- このオプションはデフォルトで無効です。
- `--per-file` モードにのみ影響します。
- バイト数（`100000`）か、2 進単位の接尾辞 `K`、`M`、`G` を使った値（`100K`、`1M` など）を指定できます。
- 変更前の blob または変更後の blob のいずれかのサイズが設定値を超えた場合、そのファイルはしきい値を超えたと判定します。
- しきい値を超えたファイルもファイルレコードとして出力されますが、`additions` と `deletions` は `null` になります。

リポジトリの特性に応じて、まずは `100K` または `1M` を使うことを推奨します。

---

## Plugin Enrichment

`--config` を指定した場合、gitlode はプラグインを宣言する外部設定ファイルを読み込みます。各プラグインは、出力レコードの `extensions` オブジェクト内の固有の名前空間キーの下にカスタムデータを追加します。

```bash
gitlode -r main --config ./gitlode.config.json ./my-repo
```

### Configuration file format

```json
{
  "version": 1,
  "extraction": {
    "refs": ["main"],
    "range": { "sinceRef": "v1.0" }
  },
  "output": {
    "directory": "./out",
    "prefix": "gitlode"
  },
  "repository": {
    "name": "repo-override"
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

| フィールド      | 必須 | 説明                                                                                                                |
| --------------- | ---- | ------------------------------------------------------------------------------------------------------------------- |
| `version`       | ✅   | `1` でなければなりません。                                                                                          |
| `extraction`    |      | `--ref` とスナップショット範囲のデフォルトです。                                                                    |
| `output`        |      | 出力ディレクトリとプレフィックス、ローテーションのしきい値のデフォルトです。                                        |
| `repository`    |      | `--repo-name` と `--repo-url` のデフォルトです。                                                                    |
| `runtime`       |      | `profile` や `gitAdapter` など、ランタイムの動作のデフォルトです。                                                  |
| `extensions`    |      | 名前空間からプラグイン項目へのマップです。指定する場合は少なくとも 1 件の項目が必要です。                           |
| `entrypoint`    | ✅   | モジュールのパスまたは指定子です。相対パスは設定ファイルのディレクトリを起点に解決します。                          |
| `config`        |      | プラグインファクトリーに渡します。任意の JSON 値を指定できます。                                                    |
| `failurePolicy` |      | `"skip-fact"`（デフォルト）または `"fatal"` です。fact の処理中にプラグインでエラーが起きたときの動作を指定します。 |

`runtime.gitAdapter` のデフォルトは `"isomorphic-git"` です。Git 実行ファイルを介してコミットを走査し、ファイルの blob の事実を読み取るには `"git-cli"` を使います。ファイルサイズによるスキップ、バイナリの検出、行差分の統計には、両方のアダプターで同じコアのポリシーを使います。`git-cli` アダプターは `PATH` 上に `git` がある必要があり、gitlode は走査の前に `git --version` で検証します。

完全なスキーマと優先順位の詳細は、[設定ファイルの設計](design/configuration.md)を参照してください。

### Plugin output in records

各出力レコードに、プラグインごとに 1 つのキーを持つ `extensions` オブジェクトを追加します。

```json
{
  "oid": "a1b2c3d4...",
  "message": "Add caching layer",
  "extensions": {
    "my-plugin": { "score": 88 },
    "label-plugin": "v1.0",
    "flag-plugin": true,
    "other-plugin": null
  }
}
```

非 null の値はプラグインが `success.data` として返した値で、プレーンオブジェクト、文字列、数値、真偽値のいずれかです。`null` はプラグインがその fact をスキップしたことを示します。

### Plugin failure policies

| 方針        | エラー時の動作                                                                   |
| ----------- | -------------------------------------------------------------------------------- |
| `skip-fact` | 名前空間の値を `null` に設定し、標準エラー出力に警告を表示して抽出を続行します。 |
| `fatal`     | エラーメッセージを表示し、直ちに実行を中断します。                               |

### Writing a plugin

プラグインモジュールは、デフォルトのファクトリー関数をエクスポートする必要があります。

```javascript
// my-plugin.js
export default async function factory(config) {
  return {
    async init() {
      // Optional: validate config, open connections, etc.
      return { type: "ready" };
    },

    async project({ fact, baseRecord }) {
      if (fact.type !== "commit") {
        return { type: "skip", message: "file-change facts not supported" };
      }
      return { type: "success", data: { score: computeScore(fact) } };
    },
  };
}
```

プロファイリングを使わない場合も、プラグインは OpenTelemetry API の tracer と meter を受け取ります。テレメトリが無効な場合や初期化時に縮退した場合は no-op の計測器を使い、セッションルートの trace/span ID は無効で、相関付けに使える識別子を提供できません。明示的な親コンテキストと context manager の動作は[テレメトリの契約](design/telemetry-runtime.md#worker-telemetry-session)に従います。

プラグインの契約の全仕様は、[プラグインシステムの設計](design/plugins.md)を参照してください。

### Installing a plugin package

gitlode を実行するリポジトリで、プラグインを通常の npm 依存関係としてインストールします。

```bash
npm install -g @gitlode/plugin-conventional-commits
```

解析したフィールドと issue 参照の例は、[Conventional Commits プラグインガイド](../../plugin-conventional-commits/README.md)を参照してください。

続いて、設定でパッケージ名を参照します。

```json
{
  "version": 1,
  "extensions": {
    "conventional-commits": {
      "entrypoint": "@gitlode/plugin-conventional-commits"
    }
  }
}
```

### Example: identity normalization and profile enrichment

`@gitlode/plugin-identity-profile` はインラインの対応表に基づいて出力される `author` と `committer` の識別情報を書き換え、任意でカスタム属性を付加できます。

```bash
npm install -g @gitlode/plugin-identity-profile
```

```json
{
  "version": 1,
  "extensions": {
    "identity-profile": {
      "entrypoint": "@gitlode/plugin-identity-profile",
      "config": {
        "attributeFields": ["team"],
        "profileMappings": [
          {
            "matchEmail": "dev@example.com",
            "name": "Developer Canonical",
            "email": "developer.canonical@example.com",
            "team": "platform"
          }
        ]
      }
    }
  }
}
```

このプラグインは入力値の完全一致を使い、最初に `matchEmail` を確認し、メールアドレスが一致しない場合にのみ `matchName` にフォールバックし、一致しなかった側は変更せずに出力します。

#### Compatibility warnings

gitlode は起動時に、実行中のコアのバージョンを、各プラグインの `package.json` に宣言された `peerDependencies.gitlode` の範囲と比較します。実行中のバージョンが宣言された範囲外の場合は、抽出を始める前に標準エラー出力に警告を表示します。

```
Plugin "conventional-commits" declares peer gitlode ^0.6.0, but running gitlode is 0.7.0. Continuing; behavior may be incompatible.
```

プラグインが `peerDependencies.gitlode` を宣言していない場合は、別の警告を表示します。

```
Plugin "conventional-commits" does not declare peerDependencies.gitlode. Compatibility unknown; continuing.
```

これらの警告は、`--quiet` を指定した場合でも常に表示されます。これらの警告が原因で終了コードが 0 以外になることはなく、抽出はそのまま続行されます。不一致を解消するには、実行中の gitlode コアと互換性があるバージョンにプラグインを更新するか、プラグインが宣言した範囲内のバージョンに gitlode を固定します。

プラグインのパッケージ化の規則と peer の範囲に関する方針は、設計文書の[プラグインパッケージの方針](design/plugins.md#plugin-package-policy)の節を参照してください。
