---
sourceSha256: "c04690521032cf6d8e2a2e0501e7aa9e822f5f580dc66f3d1627935cc7bb7a1e"
---

# Plugin System Design

## Purpose

この文書は、gitlode のプラグインランタイムと公式プラグインパッケージの方針を定める正規の設計契約です。gitlode と外部プラグインの間の契約、設定ファイルの形式、ライフサイクルモデル、情報を付加するパイプライン、および公式の `@gitlode/plugin-*` パッケージの要件を扱います。

プラグイン作者向けの公開インターフェースは引き続き `gitlode/plugin-api` です。リリースの型宣言には公開対象の非公開基盤型と契約型がインライン展開されるので、プラグイン作者は非公開の `@gitlode/internal-*` ワークスペースをインストールしたり、インポートしたりしません。

---

## Motivation

gitlode は Git facts を忠実に抽出します。それらの facts の解釈、情報の付加、カスタム注釈は後続のパイプラインが担います。プラグインシステムは、gitlode のコアを変更せずに、カスタム処理を抽出プロセスに接続して出力レコードに任意のフィールドを追加するための境界を提供します。

プラグインは各出力レコードを元の `Fact` とともに受け取り、`extensions` オブジェクト内の確保された名前空間キーの下に書き込む、ドメイン固有のペイロードを返します。

---

## Plugin Configuration File

プラグインは `--config`（別名 `-c`）で渡す JSON 設定ファイルの `extensions` サブセクションで宣言します。

```bash
gitlode -r main --config ./gitlode.config.json ./my-repo
```

プラグインに関係するサブセクションのスキーマは次のとおりです。

```json
{
  "version": 1,
  "extensions": {
    "<namespace>": {
      "entrypoint": "<path or specifier>",
      "config": { ... },
      "failurePolicy": "skip-fact" | "fatal"
    }
  }
}
```

### Fields

| フィールド   | 型     | 必須 | 説明                                                                                                                          |
| ------------ | ------ | ---- | ----------------------------------------------------------------------------------------------------------------------------- |
| `version`    | `1`    | ✅   | スキーマバージョンです。`1` でなければなりません。                                                                            |
| `extensions` | object |      | 名前空間キーからプラグイン項目へのマップです。ファイル内では任意ですが、指定する場合は 1 件以上の項目を含める必要があります。 |

同じ設定ファイルにはプラグイン以外のセクション（`extraction`、`output`、`repository`、`runtime`）も含められます。v1 スキーマの全体と優先順位のルールは[設定ファイルの設計](configuration.md)を参照してください。

| `<namespace>` | string | ✅ | このプラグインのデータの名前空間キーです。`[a-z0-9-]+` に一致する必要があります。出力の `extensions` 内のキーとして書き込まれます。 |
| `entrypoint` | string | ✅ | モジュール指定子です。相対パス（`.` で始まるパス）は設定ファイルのディレクトリを起点に解決されます。裸の指定子は、設定ファイルのディレクトリを起点とする Node.js のモジュール解決で解決されます。 |
| `config` | 任意の JSON 値 | | プラグインファクトリーにそのまま渡します。使用しない場合は省略するか `null` に設定します。 |
| `failurePolicy` | `"skip-fact"` \| `"fatal"` | | デフォルトは `"skip-fact"` です。プラグインが `fatal` を返すか例外を投げた場合の動作を指定します。 |

---

## Plugin Module Contract

プラグインモジュールは **デフォルトのファクトリー関数** をエクスポートする必要があります。

```typescript
// Factory signature
export default async function factory(config: unknown): Promise<ProjectorPlugin>;
```

返されるオブジェクトは `ProjectorPlugin` を実装する必要があります。

```typescript
interface PluginRuntimeContext extends DiagnosticReporter {
  readonly profiler?: StageProfiler;
}

interface ProjectorPlugin {
  /** Called once before extraction starts. */
  init(runtime: PluginRuntimeContext): Promise<PluginInitResult>;

  /** Called once per output record. Must be fast and non-blocking. */
  project(ctx: ProjectionContext): Promise<PluginProjectionResult>;
}
```

### `PluginInitResult`

```typescript
type PluginInitResult = { type: "ready" } | { type: "fatal"; message: string };
```

`init(runtime)` は必須です。ランタイムコンテキストは、プラグイン単位の診断（`warn`、`error`）に加え、`--profile` が有効な場合は任意のプラグイン単位のプロファイラーを保持します。`init(runtime)` が `{ type: "fatal" }` を返した場合や例外を投げた場合、抽出開始前に終了コード 1 で実行を中断します。複数のプラグインが失敗した場合は、終了前にすべての失敗を報告します。

### `ProjectionContext`

```typescript
interface ProjectionContext {
  /** The raw fact (CommitFact or FileChangeFact) being projected. */
  readonly fact: Fact;
  /** The base projected record produced by gitlode's core projector. Frozen (read-only at runtime). */
  readonly baseRecord: ProjectedRecord;
}
```

### `PluginProjectionResult`

```typescript
/**
 * Scalar or object value a plugin may return as `success.data`.
 * `null` is excluded — return `{ type: "skip" }` to signal no data.
 */
type PluginProjectionValue = string | number | boolean | Readonly<Record<string, unknown>>;

type PluginProjectionResult =
  | { type: "success"; data: PluginProjectionValue }
  | { type: "skip"; message: string }
  | { type: "fatal"; message: string };
```

| 結果の種類 | 動作                                                                                                                                            |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `success`  | `extensions` 内のプラグインの名前空間に `data` を書き込みます。                                                                                 |
| `skip`     | `extensions` 内の名前空間の値を `null` に設定します。`message` を含む警告を出力します。                                                         |
| `fatal`    | 動作は `failurePolicy` によります。`skip-fact` の場合は名前空間の値を `null` に設定して警告を出力し、`fatal` の場合はエラーで実行を中断します。 |

`project()` が例外を投げた場合、その例外は `fatal` の結果として扱われます。

---

## Output Record: `extensions` Field

1 つ以上のプラグインが有効な場合は、各出力レコードに `extensions` オブジェクトが追加されます。

```json
{
  "oid": "...",
  "message": "...",
  "extensions": {
    "my-plugin": { "score": 42 },
    "label-plugin": "v1.0",
    "flag-plugin": true,
    "other-plugin": null
  }
}
```

- 各キーは設定ファイルで宣言したプラグインの名前空間です。
- 値が `null` の場合は、プラグインがこの fact をスキップしたか、処理中にエラーが発生したことを示します（コアが予約した特別な値です）。
- 非 null の値は `success.data` が返した値で、プレーンオブジェクト、文字列、数値、真偽値のいずれかです。
- `extensions` 内のキーの順序は、設定ファイルでのプラグインの宣言順に一致します。
- プラグインが設定されていない場合、出力レコードでは `extensions` フィールドが完全に省略されます。

---

## Lifecycle

1. **設定の読み込み** — `--config` のパスにあるファイルを読み込み、JSON スキーマに照らして検証します。
2. **エントリーポイントの解決** — 各プラグインのモジュールを解決し、インポートします。ファクトリー関数は宣言された `config` の値を渡して呼び出します。
3. **初期化** — すべての `init()` メソッドを並列に呼び出します。いずれかが `fatal` を返すか例外を投げた場合は、実行を中断します。
4. **抽出** — `EnrichingFactProjector` は注入された基本の projector に機能を付加し、すべての fact について各プラグインの `project()` を宣言順で呼び出します。
5. **プロファイリング** — `--profile` が有効な場合、各プラグインは `init(runtime)` で任意のプロファイラーを受け取ります。gitlode は `elapsed/projection/plugins/<namespace>` の下にプラグイン用のプロファイラーを作成しますが、射影全体を計測するか、内部の細かな手順を計測するか、まったく使用しないかはプラグインが決めます。

---

## Failure Policy Details

### `skip-fact` (default)

ある fact に対してプラグインが `fatal` を返すか例外を投げた場合は、次のように動作します。

- `extensions` 内の名前空間の値を `null` に設定します。
- 標準エラー出力に次の警告を出力します。`Plugin "<namespace>" skipped fact <oid>[/<path>]: <message>`
- 抽出を続行します。

### `fatal`

ある fact に対してプラグインが `fatal` を返すか例外を投げた場合は、次のように動作します。

- エラーメッセージを出して直ちに実行を中断します。
- 終了コードは 2 です。

---

## Ownership and Boundaries

- **プラグインランタイムはホスト境界の責務です。** モジュールの解決、互換性の確認、ファクトリーの呼び出し、初期化、ホストへの登録、情報付加処理の調整は `src/plugin-runtime/` にあります。
- **プラグインの初期化はホスト境界の責務です。** `src/plugin-runtime/initializer.ts` はランタイムコンテキストを受け取り、すべての `init(runtime)` を並列に呼び出し、抽出開始前に初期化の失敗を集約します。
- **情報を付加する射影はプラグインランタイムの責務です。** `EnrichingFactProjector` は注入された `FactProjector` に機能を付加し、基本の抽出実装をインポートしたり再実装したりしません。
- **`plugin-api` はプラグイン作者向けの契約を定義します。** `ProjectorPlugin`、`PluginFactory`、初期化と射影の結果、射影の値とコンテキスト、失敗時の方針、ランタイムコンテキスト、名前空間は `src/plugin-api/` にあります。`src/plugin-api.ts` はパッケージのエクスポート用のファサードにすぎません。
- **ホストのレジストリは公開 API ではありません。** `PluginEntry` は `src/plugin-runtime/types.ts` にあり、`gitlode/plugin-api` からはエクスポートされません。
- **fact ごとのプラグインのプロファイリングはプラグインが制御します。** `EnrichingFactProjector` は、すべての `project()` 呼び出しをホスト側の計測でラップすることはなくなりました。プラグインが射影をプロファイリングする場合は、`init(runtime)` で受け取った任意のプロファイラーを使います。
- **Git アダプターや出力レイヤーの内部からプラグインを呼び出してはいけません。** レイヤーをまたぐこの呼び出しはアーキテクチャ上の境界に違反します。
- **`extensions` フィールドは抽出レコードの責務です。** `ProjectedExtensions` と `ProjectedExtensionValue` は `packages/internal-contracts/src/extraction-api/records.ts` で定義しています。後者はシリアライズ可能な非 null のプラグインペイロード値と、ホストが所有する特別な値 `null` を含みます。プラグインがその値を生成できるのは `skip`、または `skip-fact` のもとでの `fatal` を通じて間接的に行う場合だけであり、`success.data` で `null` を返すことはできません。
- **gitlode が保証するのは `extensions` の外側の契約だけです。** これには名前空間のキーの配置、有効なプラグインがない場合の省略、宣言順の維持、および `null` の意味が含まれます。プラグインの非 null のペイロードの内部構造は、プラグインの作者と、ユーザーが選んだ名前空間と設定の組み合わせの両方によって決まります。

---

## Plugin Package Policy

この節では、`@gitlode` スコープ内でプラグインを配布し、バージョンを管理する公式の方針を定義します。すべての公式 `@gitlode/plugin-*` パッケージに適用します。サードパーティーのプラグイン作者にも同じ規約に従うことを推奨しますが、必須ではありません。

### Package Naming

公式プラグインは `@gitlode/plugin-<name>` として公開します。将来のプラグイン以外のパッケージ（共有型、ヘルパーなど）にもこのスコープを使えるように、`@gitlode` スコープ内で `plugin-` プレフィックスは必須です。コアパッケージの `gitlode` には引き続きスコープを付けません。

コミュニティのプラグインは npm で見つけやすくするために `gitlode-plugin-<name>` という規約を使えますが、ランタイムはサードパーティーのプラグインに命名要件を課しません。

### Required `package.json` Metadata

すべての `@gitlode/plugin-*` パッケージには次を含める必要があります。

| フィールド                   | 制約                                                              |
| ---------------------------- | ----------------------------------------------------------------- |
| `"name"`                     | `"@gitlode/plugin-<name>"`                                        |
| `"type"`                     | `"module"` — CJS との二重公開には対応していません。               |
| `"exports"`                  | 単一のエントリー `{ ".": "./dist/index.js" }`（または同等のもの） |
| `"peerDependencies.gitlode"` | Semver の範囲（下記参照）                                         |

`"engines.node": ">=22.0.0"` は推奨ですが、必須ではありません。npm で見つけやすくするため、`"keywords"` に `"gitlode-plugin"` を含めることを推奨します。

### Peer Range Policy

**推奨形式** はキャレット表記です（例 `"gitlode": "^0.7.0"`）。

1.0 未満のキャレットの意味は `^0.7.0` ≡ `>=0.7.0 <0.8.0` です。1.0 未満ではマイナーバージョンを上げるたびに API の破壊的変更が入り得るため、次のマイナーバージョンを暗黙の上限とするのが適切なデフォルトです。

1.0 未満のキャレット表記による曖昧さを避けたい作者は、同等の範囲を明示した形式（`>=0.7.0 <0.8.0`）も使えます。

**下限** は、プラグイン作者が検証した最も古い `gitlode` バージョンです。API の下限として v0.7.0 を対象とする新しいプラグインは、少なくとも `^0.7.0` を宣言します。

**複数の範囲を指定する構文**（例 `^0.7.0 || ^0.8.0`）は使用できます。ランタイムは `semver.satisfies` を使用し、有効な `node-semver` の範囲をすべて受け付けます。

**バージョンを上げるタイミング** については、コアの公開 API が後方互換性を保って変更された場合、プラグイン作者は peer の範囲を広げることができます。破壊的に変更された場合、プラグイン作者は peer の範囲を更新した新バージョンをリリースする必要があります。

### Runtime Compatibility Check

`--config` を指定すると、gitlode はプラグインの初期化前に、警告のみを行う互換性チェックを実行します。各プラグインのエントリーポイントに最も近い `package.json` の `peerDependencies.gitlode` の範囲を読み取り、実行中のコアバージョンと比較します。

| 条件                                                    | メッセージ（標準エラー出力）                                                                                               |
| ------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| 範囲を満たす                                            | _（出力なし）_                                                                                                             |
| 範囲が宣言されているが満たさない                        | `Plugin "<ns>" declares peer gitlode <range>, but running gitlode is <version>. Continuing; behavior may be incompatible.` |
| `peerDependencies.gitlode` がない                       | `Plugin "<ns>" does not declare peerDependencies.gitlode. Compatibility unknown; continuing.`                              |
| `package.json` に到達できない、読み取れない、または無効 | `Plugin "<ns>" compatibility check skipped: unable to read package metadata at <path>.`                                    |

これらの警告は常に標準エラー出力へ書き込まれ、**`--quiet` でも抑制されません**。このチェックでは警告のみを行い、不一致が原因で終了コードが 0 以外になることはありません。

`--config` を指定しない場合は、このチェック自体をスキップします。

### Namespace Guidance

設定ファイルの `extensions` セクションの名前空間キーは、各出力レコードの `extensions` オブジェクトのキーになります。これはプラグイン自体ではなく、そのプラグインの出力先を識別します。

特に希望がなければ、プラグインの短い名前（`@gitlode/plugin-` の後ろの部分）を使えます。たとえば `@gitlode/plugin-conventional-commits` なら `conventional-commits` です。同じプラグインを異なる設定で複数の名前空間に登録するときや、出力レコードで短いラベルを使いたいときは別の名前を選んでください。

### Documentation Requirement

すべての公式プラグインパッケージには次を含める必要があります。

- 短い説明、インストール手順、設定オプション、`peerDependencies.gitlode` の範囲を示す互換性の注記を含む `README.md`。
- プロジェクトのリリース履歴の規約に従った `CHANGELOG.md`。

---

## Example Plugin

```typescript
// my-plugin.ts
import type { PluginFactory } from "gitlode/plugin-api";

interface MyConfig {
  threshold: number;
}

const factory: PluginFactory = async (rawConfig) => {
  const config = rawConfig as MyConfig;

  return {
    async init() {
      if (config.threshold < 0) {
        return { type: "fatal", message: "threshold must be non-negative" };
      }
      return { type: "ready" };
    },

    async project({ fact }) {
      if (fact.type !== "commit") {
        return { type: "skip", message: "file-change facts are not supported" };
      }
      const score = computeScore(fact, config.threshold);
      return { type: "success", data: { score } };
    },
  };
};

export default factory;

function computeScore(fact: unknown, threshold: number): number {
  // Custom logic here
  return threshold;
}
```

設定ファイルは次のとおりです。

```json
{
  "version": 1,
  "extensions": {
    "my-plugin": {
      "entrypoint": "./my-plugin.js",
      "config": { "threshold": 10 },
      "failurePolicy": "skip-fact"
    }
  }
}
```
