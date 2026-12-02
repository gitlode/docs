---
sourceSha256: "d2b789ac4e8be79d34523434326bd43c60872757dfab5facdbf73ef3379eaf16"
---

# Output Schema & File Format Design

## Purpose

この文書は、現在の実装における出力レコード、JSONL ファイルの形式、フィールドのセマンティクス、シリアライズの動作を定める正規の設計契約です。エージェント向けの入口ではこの文書を要約したり案内したりできますが、長期的に維持するスキーマ仕様の正本としてこの文書に取って代わってはいけません。

## File format overview

- 1 行に 1 つの JSON オブジェクト（JSON Lines / JSONL）
- 改行コードは `\n`（LF のみ。`\r\n` は使用しません）
- ファイル拡張子は `.jsonl`
- エンコーディングは UTF-8

## Output file naming

ファイル名は `{prefix}-{timestamp}-{seq}.jsonl` で、各部分の意味は次のとおりです。

- `prefix` はリポジトリから導出します（下記参照）。
- `timestamp` は UTC で秒精度の `YYYYMMDDTHHmmssZ` 形式のセッションタイムスタンプで、実行開始時に一度だけ取得します。
- `seq` は `000001` から始まる、ゼロ埋めした 6 桁の連番です。

同じセッションで生成されるすべてのファイルはタイムスタンプ部分が共通なので、どのファイルが同じ実行に属するかを識別できます。異なるセッションのファイルは異なるタイムスタンプを持ち、互いに上書きされません。

プレフィックスが `my-repo`、セッションタイムスタンプが `20260417T120000Z` の場合の連番の例を示します。

```
my-repo-20260417T120000Z-000001.jsonl
my-repo-20260417T120000Z-000002.jsonl
my-repo-20260417T120000Z-000003.jsonl
```

プレフィックスには、次の優先順位で値を使用します。

1. 明示的に指定された `--output-prefix`
2. リモート `origin` の URL の最後のパスセグメントから末尾の `.git` を取り除いた値
3. リモート `origin` が設定されていない場合は、`<repository-path>` のディレクトリ名

## Record schema

各行はシリアライズされた `ProjectedCommit` オブジェクトです。

```typescript
interface ProjectedCommit {
  oid: string;
  message: string;
  author: {
    name: string;
    email: string;
    timestamp: string; // ISO 8601
  };
  committer: {
    name: string;
    email: string;
    timestamp: string; // ISO 8601
  };
  parents: string[];
  repository: {
    name: string;
    url: string | null;
  };
  // Present only when --config is used and plugins are active.
  extensions?: Record<string, string | number | boolean | Readonly<Record<string, unknown>> | null>;
}
```

## Field definitions

### `oid`

完全なコミットオブジェクト ID（OID）です。Git オブジェクトデータベースから直接取得します。

### `message`

コミットメッセージの全文です。

### `author` and `committer`

どちらも `name`、`email`、`timestamp` という同じ構造を持ちます。

`author` と `committer` の違いは次のとおりです。

- `author` は元の変更を書いた人です。
- `committer` はコミットをリポジトリに適用した人です。通常のコミットでは両者は同じです。チェリーピック、メンテナーによるパッチの適用、リベースでは異なる場合があります。

### `author.timestamp` / `committer.timestamp`

システムのタイムゾーンではなく、コミットオブジェクトに埋め込まれたタイムゾーンオフセットから組み立てた ISO 8601 文字列です。これにより、別のタイムゾーンのマシンで抽出した場合も、タイムスタンプは開発者の現地時刻を忠実に再現します。

変換の仕組みは次のとおりです。

isomorphic-git は、人ごとに 2 つの生の値を公開します。

| フィールド       | 型                                     | 例（JST）                      |
| ---------------- | -------------------------------------- | ------------------------------ |
| `timestamp`      | Unix 時刻（秒）                        | `1705312800`                   |
| `timezoneOffset` | UTC との差（分）、**符号を反転した値** | `-540`（UTC+09:00 を表します） |

符号の反転は isomorphic-git 特有の挙動で、JST（UTC+9）は `+540` ではなく `-540` として保存されます。変換関数は、オフセット文字列を組み立てる前にこの符号を元に戻します。

```
offsetMinutes = -timezoneOffset           // -(-540) = +540
offsetStr      = "+09:00"                 // 540 / 60 = 9 hours
localMs        = (timestamp + offsetMinutes * 60) * 1000
```

`timestamp = 1705312800`、`timezoneOffset = -540`（JST）を使った計算例を示します。

```
offsetMinutes = 540
offsetStr     = "+09:00"
localMs       = (1705312800 + 540 * 60) * 1000
              = 1705345200000
UTC date      = 2024-01-15T18:00:00Z
Local date    = 2024-01-16T03:00:00+09:00  ← final output
```

### `parents`

親コミットの OID の配列です。

| コミットの種類 | `parents` の長さ | 例                     |
| -------------- | ---------------- | ---------------------- |
| ルートコミット | `0`              | `[]`                   |
| 通常のコミット | `1`              | `["abc123"]`           |
| マージコミット | `2`              | `["abc123", "def456"]` |

### `repository`

後続の取り込み処理で各行を単独で扱えるよう、すべてのレコードにリポジトリのメタデータを含めます。

| フィールド | 取得元                                                                                                                                                         |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `name`     | リモート `origin` の URL（末尾のパスセグメントから `.git` を取り除いた値）か、リモートがなければディレクトリ名から導出します。`--repo-name` で上書きできます。 |
| `url`      | リモート `origin` の URL をそのまま使い、未設定の場合は `null` になります。`--repo-url` で上書きできます。                                                     |

`--repo-name` または `--repo-url` を指定すると、すべての出力レコードの自動導出値が指定値に置き換わります。これらの上書きは、状態ファイルでのリポジトリの識別や増分抽出の動作には影響しません。

### `extensions`

`--config` が指定され、1 つ以上のプラグインが有効な場合にのみ存在します。

各キーは設定ファイルで宣言されたプラグインの名前空間です。値が `null` の場合、プラグインがその fact をスキップしたことを示します（`skip` の結果、または `failurePolicy: "skip-fact"` が指定された場合の `fatal` の結果によります）。非 null の値は `success.data` が返す値で、プレーンオブジェクト、文字列、数値、真偽値のいずれかです。キーの順序はプラグインの宣言順に一致します。

プラグインを設定していない場合、出力レコードから `extensions` は完全に省略されます。

gitlode が保証するのは `extensions` の外側の契約だけで、名前空間のキーの配置、有効なプラグインがない場合の省略、宣言順の維持、および `null` の意味が対象です。プラグインの非 null のペイロードの内部構造は、プラグインの作者と、ユーザーが選んだ名前空間と設定の組み合わせの両方によって決まります。

## Complete example record (no plugins)

```json
{
  "oid": "a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2",
  "message": "Fix null pointer in auth module\n\nDetailed explanation of the fix.\n\nCloses #123",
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
  "parents": ["b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3"],
  "repository": {
    "name": "my-repo",
    "url": "https://github.com/org/my-repo"
  }
}
```

## Complete example record (with plugins)

`--config` で 2 つのプラグイン（`my-plugin` と `other-plugin`）を使い、`other-plugin` がその fact をスキップした場合の例を示します。

```json
{
  "oid": "a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2",
  "message": "Fix null pointer in auth module\n\nDetailed explanation of the fix.\n\nCloses #123",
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
  "parents": ["b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3"],
  "repository": {
    "name": "my-repo",
    "url": "https://github.com/org/my-repo"
  },
  "extensions": {
    "my-plugin": { "score": 42 },
    "other-plugin": null
  }
}
```

## File rotation

ファイルローテーションでは、上限のない 1 つのファイルを生成する代わりに、連番付きの複数のファイルに出力を分けます。

しきい値はどちらも任意で、併用できます。

| オプション         | 切り替えの条件                                                                                                                                                                   |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--rotate-lines N` | N 行目を書き込むと、次のレコードの書き込み時に新しいファイルが開きます。                                                                                                         |
| `--rotate-size N`  | ファイルが N バイトに達すると、次のレコードの書き込み時に新しいファイルが開きます（`N` はバイト数をそのまま指定するか、`K`、`M`、`G` を使えます。範囲は `1M` から `64G` です）。 |

両方を設定すると、**いずれか** のしきい値に達した時点でローテーションが発生します。

ローテーションの判定は各書き込みの **後** に行います。レコードの途中でしきい値をまたいで分割することはありません。

バイト数には `Buffer.byteLength(line, "utf8")` を使い、文字数ではなくエンコード後のバイト数を数えます。これはマルチバイトの Unicode 文字を含む場合に重要です。

## Ordering note

JSONL の行順は、コミットの時系列順ではなく、Git DAG の幅優先探索の走査順を反映します。時系列順が必要な後続処理では、`committer.timestamp` で並べ替える必要があります。

---

## File-Level Output Schema

`--per-file` を使うと、出力の各行は、1 コミット内で変更されたファイル 1 件を表します。複数のファイルが変更されたコミットからは、複数行が出力されます。空のコミット（ファイル変更がないコミット）からは、何も出力されません。

各行には、`ProjectedCommit` のすべてのコミットフィールド（非正規化済み）と `file` オブジェクトが含まれます。

```typescript
interface ProjectedFileChange extends ProjectedCommit {
  file: {
    path: string;
    status: "added" | "modified" | "deleted";
    additions: number | null; // null for binary files
    deletions: number | null; // null for binary files
  };
}
```

### `file.path`

リポジトリのルートからの相対パスです。OS にかかわらず区切り文字には `/` を使います。

### `file.status`

- `"added"` は、このコミットにはファイルがあり、親コミットにはないことを示します。
- `"modified"` は、両方のコミットにファイルがあり、内容かファイルモードが異なることを示します。
- `"deleted"` は、親コミットにはファイルがあり、このコミットにはないことを示します。

リネームの検出は行いません。リネームされたファイルには、旧パスの `"deleted"` エントリーと新パスの `"added"` エントリーが出力されます。

### `file.additions` / `file.deletions`

行単位の差分統計です。ファイルがバイナリ（先頭 8000 バイトに NUL バイトが含まれる）の場合は `null` です。

Git アダプターは変更前後の blob の事実を返し、そこから導出する出力の方針は `FileChangeFactExpander` が担当します。設定された最大サイズ制限を適用し、先頭 8,000 バイトでバイナリ内容を判定し、条件を満たすテキストの処理は `LineDiffCalculator` に委譲します。デフォルトの `JsLineDiffCalculator` は、UTF-8 でデコードし、`diff` パッケージの `diffLines` 関数を使います。サイズ制限でスキップした変更とバイナリの変更は、どちらも計算器を呼び出さずに、追加行数と削除行数に `null` を出力します。

`"added"` のファイルでは、`deletions` は `0`、`additions` は総行数です。
`"deleted"` のファイルでは、`additions` は `0`、`deletions` は総行数です。

### Merge commits

変更は **第一親のみ** を基準に計算します。

### Example file-mode record

```json
{
  "oid": "a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2",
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
  "parents": ["b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3"],
  "repository": {
    "name": "my-repo",
    "url": "https://github.com/org/my-repo"
  },
  "file": { "path": "src/auth/handler.ts", "status": "modified", "additions": 5, "deletions": 2 }
}
```

## References

- `packages/gitlode/docs/design/cli.md`
- `packages/gitlode/docs/design/architecture.md`
- `src/output/utils.ts`
- `src/output/jsonl-file-writer.ts`
- `packages/internal-contracts/src/extraction-api/records.ts`
