---
sourceSha256: "d888f48427e00e401ca8d93b95ff5ec33fb9f7a713763635a7c7f1a4c9a6aaf8"
---

# Build, Test, and Release Validation

## Purpose and scope

この文書は、TypeScript プロジェクト、開発ビルド、ソーステスト、リリース用バンドル、パッケージの検証、公開前の必須チェックに関するコントリビューター向けの正式なガイドです。ワークスペースを指定したコマンドが示されている場合を除き、リポジトリのルートからコマンドを実行してください。

ソフトウェアの論理アーキテクチャは[アーキテクチャの文書](../design/architecture.md)で定義しています。ドメインの所有範囲、パッケージの依存関係、公式のパッケージエクスポートは[ドメイン設計の文書](../design/domain-design.md)で定義しています。この文書では、それらのパッケージをどのようにビルドして組み立てるかを説明するもので、ソースの依存関係を許可したり、ドメイン境界を再定義したりするものではありません。

## Build model overview

モノレポでは、意図的に二つのビルド形態を使い分けます。

| ビルド形態 | 用途                              | 出力形態                                                                                    |
| ---------- | --------------------------------- | ------------------------------------------------------------------------------------------- |
| 開発       | リポジトリの開発                  | 各ワークスペースは独立して利用できる、バンドルされていない TypeScript の出力を生成します。  |
| リリース   | 公開用の `gitlode` のパッケージ化 | 非公開ワークスペースを `gitlode` にバンドルし、プラグインパッケージは独立したままにします。 |

この区別により、リポジトリ内のパッケージは、非公開パッケージを利用者の依存関係や公開の互換性契約に含めることなく、開発時に所有範囲を強制できます。

## Development build

すべての本番用ワークスペースは TypeScript のコンポジットプロジェクトです。ルートの `tsconfig.json` はソリューションプロジェクトで、プロジェクト参照によって次のビルド順序が決まります。

1. 非公開の基盤および契約ワークスペース
2. 非公開のアダプターワークスペース
3. 公開の `gitlode` ワークスペース
4. プラグインワークスペース

```bash
npm run build:dev
npm run build:watch
npm run build:clean
```

開発ビルドは、バンドルされていない NodeNext ESM、型宣言、宣言マップ、ソースマップを各ワークスペースの `dist` ディレクトリに出力します。インクリメンタルビルド用のメタデータは公開用の出力先ではなく、`.cache/tsc/` に保存します。ワークスペースをまたぐインポートは公式のパッケージ指定子を使い、参照先ワークスペースのビルド済みエクスポートを解決するため、クリーンなソリューションビルドはルートから始め、TypeScript のプロジェクト参照に従って依存先を先にビルドする必要があります。

`npm run build:watch` はソリューション全体を監視します。変更がワークスペースをまたぐ場合は、テストを監視するコマンドと併用してください。

### Tooling and editor TypeScript project

ルートのソリューションは `packages/gitlode/tsconfig.tooling.json` も参照します。このプロジェクトは出力を生成せず、gitlode のテスト、スクリプト、パッケージ単位の TypeScript 設定ファイルを管轄します。これにより、エディターはそれらのファイルを推論プロジェクトに割り当てず、リポジトリの Node.js の型とコンパイラー設定を使用します。

ツール用プロジェクトは現在 `noCheck` を使っています。既存のテストフィクスチャには型付けの追加作業が必要なため、リポジトリ全体のテストコードの型チェックへの移行は別途延期しています。本番用プロジェクトでは引き続き完全な型チェックを実行します。したがって、`noCheck` はツール用コードへの適用範囲を明示するもので、本番用コードのコンパイル条件を緩めるものではありません。

## Source tests

ルートの Vitest 設定は、すべてのワークスペースのプロジェクトを一つのプロセスで実行します。

```bash
npm test
npm run test:watch
```

テストを所有する各ワークスペースは `vitest.config.ts` を持ち、たとえば次のように単独で実行できます。

```bash
npm test -w gitlode
```

通常のテストコマンドは、先にインクリメンタルな開発ビルドを実行します。ルートの監視コマンドはワークスペースをまたぐ出力を継続的には再ビルドしないため、テスト対象のコードがワークスペースをまたぐ場合は `npm run build:watch` を併用してください。

Windows ではルートの Vitest 設定でワークスペースのプロジェクトに `maxWorkers: 2` を設定します。これがルートで通常の `npm test` を実行する際にサポートするリソース方針で、テストの制限時間とアサーションは従来どおりです。Linux では Vitest の既存の既定値を維持します。CLI で明示した `--maxWorkers` が引き続き優先され、ワークスペースを単独で実行するとそのワークスペースの設定が使われます。Windows での上限設定は、並列度を制限しない場合の問題や過去のタイムアウト、EBUSY エラーが解消したことを示すものではありません。プロダクトの動作の回帰テスト用にフィクスチャの所有権を管理する共通ヘルパーを残しており、その目的と廃止条件は[テスト構成ガイド](../../../../tests/README.md)を参照してください。

### Windows with Volta: invocation-local executable setup

Volta のインストール環境によっては、npm ライフサイクルに渡す PATH から標準の shim ディレクトリを取り除きます。対話シェルで npm を解決できても、Vitest ワーカーやその tsx 子プロセスからは `npm.cmd` しか見えず、`spawn npm ENOENT` で失敗することがあります。ツールはコマンドシェルを介さず Node の `execFile` で `npm` を直接起動するため、`npm.cmd` だけでは起動できません。

このサポート対象の構成では、インストール済みの `npm.exe` を使い、ローカルコピーがバイト単位で一致することを確認して、今回の実行に限り新しいディレクトリを PATH の先頭に追加します。グローバルな PATH、ツールチェーンのインストール、リポジトリの npm 解決コードは変更不要です。依存関係のインストール後、リポジトリのルートで以下の PowerShell の手順を実行してください。インストール済みの実行ファイルの識別情報とバージョンを記録し、実際の npm ライフサイクル内の Vitest ワーカーとその tsx 子プロセスの両方で npm の直接実行を確認し、検証が失敗しても PATH を復元します。インストール済みの依存関係をオフラインモードで使用します。この事前確認では実行ファイルの解決だけを調べ、リポジトリの一連のテストは実行しません。

```powershell
$ErrorActionPreference = 'Stop'
$originalPath = $env:PATH
$npmExecutable = (Get-Command npm.exe -CommandType Application -ErrorAction Stop).Source
$nodeVersion = (& node --version).Trim()
$npmVersion = (& $npmExecutable --version).Trim()
$nodeExecutable = (& volta which node).Trim()
if ($LASTEXITCODE -ne 0) { throw 'Cannot resolve the installed Volta Node' }
$setupRoot = Join-Path (Get-Location) ('.cache/windows-npm-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $setupRoot | Out-Null
$localNpm = Join-Path $setupRoot 'npm.exe'
Copy-Item -LiteralPath $npmExecutable -Destination $localNpm
$sourceHash = (Get-FileHash -LiteralPath $npmExecutable -Algorithm SHA256).Hash
if ((Get-FileHash -LiteralPath $localNpm -Algorithm SHA256).Hash -ne $sourceHash) {
    throw 'Installed npm executable copy differs'
}
@{ npmSource = $npmExecutable; npmCopy = $localNpm; sha256 = $sourceHash
   nodeExecutable = $nodeExecutable; node = $nodeVersion; npm = $npmVersion } |
    ConvertTo-Json | Set-Content -LiteralPath (Join-Path $setupRoot 'binding.json') -Encoding utf8
@'
import { execFileSync } from 'node:child_process';
console.log(JSON.stringify({
  node: process.version,
  execPath: process.execPath,
  npm: execFileSync('npm', ['--version'], { encoding: 'utf8', timeout: 3000 }).trim(),
  path: process.env.PATH,
}));
'@ | Set-Content -LiteralPath (Join-Path $setupRoot 'child.mjs') -Encoding utf8
@'
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { expect, it } from 'vitest';
it('resolves installed npm through the lifecycle worker and tsx child', () => {
  const binding = JSON.parse(readFileSync(join(import.meta.dirname, 'binding.json'), 'utf8').replace(/^\uFEFF/, ''));
  const worker = {
    node: process.version, execPath: process.execPath, path: process.env.PATH,
    npm: execFileSync('npm', ['--version'], { encoding: 'utf8', timeout: 3000 }).trim(),
  };
  const child = JSON.parse(execFileSync(process.execPath, [
    resolve('node_modules/tsx/dist/cli.mjs'), join(import.meta.dirname, 'child.mjs'),
  ], { encoding: 'utf8', timeout: 10000 }));
  writeFileSync(join(import.meta.dirname, 'resolution.json'), JSON.stringify({ binding, worker, child }, null, 2));
  for (const result of [worker, child]) {
    expect(result.node).toBe(binding.node);
    expect(result.npm).toBe(binding.npm);
    expect(result.execPath.toLowerCase()).toBe(binding.nodeExecutable.toLowerCase());
  }
});
'@ | Set-Content -LiteralPath (Join-Path $setupRoot 'resolution.test.mjs') -Encoding utf8
$testPath = (Join-Path $setupRoot 'resolution.test.mjs').Replace('\', '/')
"export default { test: { include: ['$testPath'], maxWorkers: 2 } };" |
    Set-Content -LiteralPath (Join-Path $setupRoot 'vitest.config.mjs') -Encoding utf8
try {
    $env:PATH = $setupRoot + ';' + $originalPath
    if ((& node --version).Trim() -ne $nodeVersion -or
        (& $localNpm --version).Trim() -ne $npmVersion) { throw 'Toolchain version changed' }
    & $npmExecutable exec --offline -- vitest run --config (Join-Path $setupRoot 'vitest.config.mjs')
    if ($LASTEXITCODE -ne 0) { throw 'npm lifecycle worker/child resolution failed' }
    # Run the required repository commands here, before PATH is restored.
} finally {
    $env:PATH = $originalPath
    Write-Output "Setup receipts retained at $setupRoot; original PATH restored"
}
```

`try` 内のコメントで示した位置で `npm test` や必要なビルド、テストのコマンドを実行すると、修正した環境を引き継ぎます。`finally` の後で実行すると復元後の環境を使います。結果を報告する際は、`binding.json`、`resolution.json`、コマンドの完全なログをソースのコミットとともに保存してください。実行ごとに固有の `.cache/windows-npm-*` ディレクトリに記録と実行ファイルのコピーを保管するため、ほかの実行の証拠を削除せずに済みます。代替の実行ファイルをダウンロードしたり、エージェント固有のキャッシュをインストール元として使ったりしないでください。

検証済みの修正では代替バージョンを指定せず、インストール済みのバージョンを維持します。この手順で一連のテストに成功しても、修正を適用した実行についての証拠に限られ、元の Volta 環境でも動作するとはいえません。実行ファイルの解決やバージョンのアサーションが失敗した場合は最初のログを保存し、環境を整えてから一連のテストを実行してください。

### Timeouts for process integration tests

実際の Git プロセス、OS によるプロセスの隔離、プロセスの終了を検証するテストでは、一般的な単体テストの既定値の 5 秒に代えてテストごとに有限のタイムアウトを明示できます。該当するケースと時間配分の根拠を、起動、処理負荷、出力の確定、別枠で時間を限ったクリーンアップを含めて記録してください。外側のドライバーの制限時間もこれらの段階と整合させます。タイムアウトはハングを検出するもので、性能の受け入れ基準ではありません。キャンセルの障害注入とクリーンアップのアサーションを維持してください。タイムアウトで失敗したら、合格するまで繰り返し延長せず、原因を調べてください。これらのテストのために全体の既定値を引き上げたり、プロセスの停止確認や証拠の保全の要件を緩めたりしないでください。

### Optional coverage

```bash
npm run test:coverage
```

カバレッジはローカルでの診断に使います。CI では収集せず、公開前の必須チェックにも含めません。必要な箇所の計測に役立つ場合に利用できるよう、カバレッジの設定と依存関係は残しています。

## Release build and bundling

```bash
npm run build:release
```

リリースコマンドは、まず TypeScript ソリューションのビルドを完了し、次に公開用の `gitlode` パッケージに対して tsdown を実行します。プラグインパッケージは通常の TypeScript 出力を維持します。tsdown は `@gitlode/internal-foundation`、`@gitlode/internal-contracts`、`@gitlode/git-adapters`、`@gitlode/line-diff-adapters` を、それらのパッケージが公開する型も含めてバンドルします。`diff` や `isomorphic-git` などのサードパーティのランタイム依存関係は外部依存のままとし、公開パッケージで宣言します。

公開リリースには、固定パスに配置された次の三つの ESM ランタイムエントリがあります。

- `dist/index.js`
- `dist/plugin-api.js`
- `dist/worker-entry.js`

公開の型宣言は `dist/index.d.ts` と `dist/plugin-api.d.ts` のみです。ワーカーのエントリは、リリース用バンドルからの相対パスに置くランタイムアセットであり、パッケージのエクスポートではありません。共通のアプリケーションコードは、名前にハッシュが付いたチャンクとして `dist` の直下に出力されることがあります。

開発用の TypeScript ビルドと tsdown はどちらも `packages/gitlode/dist` に書き込みますが、出力は異なるビルド形態に対応します。tsdown がそのディレクトリをクリーンアップする前に、リリースフックは `.cache/tsc/gitlode.tsbuildinfo` のみを無効化します。そのため、後続の `tsc -b` では、リリース用バンドルを最新の TypeScript 出力と誤認せず、gitlode のバンドルされていない開発出力を再ビルドする必要があり、無関係なワークスペースのビルドキャッシュは引き続き有効です。

リリースビルドでもソースマップは有効です。ソースマップの埋め込み内容、正確なファイル数、チャンク名など、tsdown 内部の配置の詳細は、独自のリリース契約に含まれません。

## Installed-package validation

```bash
npm run validate:publint -w gitlode
npm run test:system:package -w gitlode
npm run test:package
```

リリースの検証では、意図的に責務を分けています。

- tsdown はランタイムと型宣言のバンドルを生成します。
- `publint --strict --pack npm` は `npm pack` が作成したパッケージのメタデータを検証します。
- インストール済みパッケージのシステムテストは、利用者の視点で製品の代表的な動作を検証します。

システムテストは npm の tarball を作成し、モノレポの外にある一時的な利用側プロジェクトにインストールして、その CLI とワーカーを動作させます。両方の Git アダプター、代表的なファイル単位の行差分出力、プラグインによる動的な情報の付加、公開済みの設定スキーマ、`gitlode/plugin-api` を使う NodeNext TypeScript の利用側プロジェクトを対象とします。

インストール後の抽出が成功すればランタイムバンドルとワーカーが動作できることを確認でき、利用側でコンパイルが成功すれば公開の型宣言が必要とする依存関係がすべて揃っていることを確認できます。このテストでは、チャンクの正確な構成やソースマップの内容など、副次的な出力構造をチェックして tsdown 自体のテストと重複させることはありません。

`npm run test:package` はリリース用のビルドを行ってから、メタデータとインストール済みパッケージの両方を検証します。リリース用の出力がすでにビルドされている場合は、個別のコマンドを利用できます。

## Architecture, schemas, and dependency maintenance

アーキテクチャのチェックは、ソースのドメインとビルド済みの非公開パッケージのエクスポートの両方を対象とするため、ルートのコマンドは先に開発ビルドを実行します。

```bash
npm run architecture:check
npm run schema:check -w gitlode
```

`packages/gitlode/src` 直下にモジュールを追加するときは、その開発ビルドの出力を `.rev-dep.config.json` の `processIgnoredFiles` に含めます。`npm run build:release` の後でもう一度 `npm run architecture:check` を実行し、残ったバンドルのチャンクが[ソースの依存関係チェック](../design/domain-design.md#43-enforcement)に影響しないことを確認してください。

各ワークスペースは、ソース、テスト、設定、スクリプトで使用する本番用と開発用の依存関係を宣言します。共通の依存関係のバージョンは、意図的かつ文書化された非互換性から必要になる場合を除き、揃えておくべきです。四つの非公開パッケージは引き続き `0.0.0` に固定します。SDK 2.x の peer 要件が API 1.10 を除外している間は、全ワークスペースで `@opentelemetry/api` にチルダ範囲を使ってください。キャレット範囲では互換性のない API バージョンが併存する可能性があります。SDK 更新時にこの例外を見直してください。Syncpack は、これらのリポジトリ規約をチェックします。

```bash
npm run syncpack:check
npm run syncpack:fix
```

パッケージマニフェストは依存関係の所有範囲を定義します。Rev-dep の設定は、インポートが未宣言のルートの開発用依存関係に頼っていないことを検証し、`domain-design.md` に記載されたドメインルールは、宣言された依存関係のうち実際に使ってよいものを制限します。

## CI and publish gates

CI はソースを検証した後、開発ビルド、生成成果物のチェック、ソーステスト、リリースビルド、パッケージ化したメタデータの検証、インストール済みパッケージのシステムテストという明示的なステップでリリースパイプラインを実行します。カバレッジは意図的に含めていません。

```bash
npm run validate:release
```

`validate:release` はリリース準備のうち機能とパッケージの検証を担います。依存関係の整合性、フォーマット、Lint、アーキテクチャ、生成したスキーマの整合性、ソーステストを確認してから、リリースをビルドし、publint とインストール済みパッケージのシステムテストを実行します。これだけでテレメトリの実測に基づく受け入れが成立するわけではありません。

リリースワークフローでは Changesets CLI 3 と `changesets/action@v2` を組み合わせます。`version-script` は `npm run version-packages` を実行し、Version PR で changeset を適用して npm のロックファイルを同期します。破壊的なプラグイン API の変更で新しい peer 範囲が必要な場合は、意図するプラグインのバージョン引き上げを changeset に含め、Version PR で生成された peer 範囲をレビューしてください。

ワークフローの `publish-script` は `npm run release` を実行し、その中で `changeset:publish`（`changeset publish`）の前に `validate:release` を実行します。`changeset:publish` 自体は公開のための基本操作で、検証コマンドではありません。どちらの公開コマンドも検証の一環として呼び出さないでください。公開権限の境界は引き続きリポジトリのレビュールールと npm Trusted Publishing で定めます。候補を受け入れても、エージェントに公開や PR の承認、マージの権限は与えられません。

通常のプロダクト、リリース境界、インストール済みパッケージのチェックも引き続き必要です。

### Lazy telemetry release boundary

[テレメトリの検証契約](../design/telemetry-verification.md#failure-injection)では、SDK を使わない無効時の経路について、出力されたグラフ、ホストとワーカーでの実行時の読み込み、パッケージ内の動的アセットをそれぞれ独立に確認する必要があります。3 つの安定したエントリーすべてで、共有チャンクと外部の推移的依存関係も静的な依存関係の閉包に含めます。パッケージ化後に有効な状態で実行したときは、レポートの生成と出力済みの遅延読み込み用アセットの読み込みを実際に確認できなければなりません。ソーステストだけではインストール済みパッケージの境界は検証できません。リリースビルドでは `typecheck:release-boundary` とプロダクト側の tsdown メタデータ検証ツール（`scripts/tooling/release-telemetry-boundary.ts`）を実行します。各安定エントリーから静的なチャンク間の辺をたどり、モジュールの所有元を調べ、宣言された外部依存関係の識別情報を安全側に倒して追跡します。遅延読み込みの辺は区別し、出力されたアセットの名前を指定する必要があります。即時読み込みが禁止された所有元や非公開ワークスペースの指定子があるとビルドは失敗しますが、名前とチャンク数は固定しません。

インストール後のランナーは、継承された Node のプリロードを通じて実際の CLI とワーカーで ESM の resolve/load と CommonJS の解決・読み込みを観測します。各 isolate で両方のガード機構を実際に作動させます。SDK を使わないプラグインフィクスチャでプロダクトの証拠を分離し、別のプラグイン所有の SDK フィクスチャでインポート元を特定できることを示します。両アダプターで Disabled、Enabled、SDK の拒否を試し、JSONL の一致を確認します。Enabled では観測を含む完全な schema-2 レポートを返し、SDK と遅延アセットの実際の読み込みを確認する必要があり、使い捨ての環境でアセットを欠落させた場合は縮退して抽出に成功してもそのアサーションが失敗しなければなりません。パッケージの識別情報の出力には tarball とランタイムの SHA-256 値、利用側のコンパイラーのバージョンを含めます。任意の `GITLODE_PACKAGE_EVIDENCE` を使うとガードのトレース、識別情報、最初の失敗を利用側の外部に保存できますが、これらは検証の成果物であり、正式な計測の証拠ではありません。バンドルやインストールの成功だけで正式な性能の受け入れが成立することはありません。

## Checked system tooling and commands

`tests/system/tsconfig.json` は管理下のすべての `scripts/**/*.ts` を strict な NodeNext、`noCheck: false`、`noEmit: true` で独立にチェックします。これは composite ではなく、ソリューションビルドの対象外で、プロダクトへの参照もエイリアスも持ちません。パッケージ用ツールで保留中の noCheck と既存のフィクスチャの型付けは変わりません。

標準コマンドはルートで実行する `npm run typecheck:system` と `npm run test:system:package` です。後者は非公開ワークスペースの型チェックとランナーに処理を委譲し、既存のリリース出力を必要とします。残してあるエイリアス `npm run test:system:package -w gitlode` はルートに一方向に委譲し、将来の削除には別の変更が必要です。`npm run test:package` は引き続きリリース出力をビルドし、publint を実行してこのエイリアスを呼び出します。dist を共有しているため、バンドルからパッケージ化までの間に build:dev を実行しないでください。CI と validate:release はシステムの型を明示的にチェックし、ルートの標準パッケージコマンドを呼び出します。どちらのコマンドも正式な性能計測を開始せず、移行の受け入れも確定しません。

ホストには Node 22 以降、npm、Git が必要です。リポジトリのパスは呼び出し元の cwd ではなくスクリプトを基準に解決します。子プロセスでは cwd を明示し、シェルを介さず引数の配列を使い、再試行なしで順次実行します。作成前に OS の一時ディレクトリの親の実体がチェックアウト先の実体の外にある必要があり、空白や別ドライブにも対応しています。子プロセスの終了を待った後、finally で新規作成した一時ルートだけを削除します。拒否時はディレクトリを作成せず、既存データも削除しません。エラーには stdout/stderr を保持します。各子プロセスの制限時間は 180 秒です。タイムアウトすると管理下の子プロセス（Windows ではそのプロセスツリーも）を強制終了しますが、Windows のロックでクリーンアップできない場合があります。再試行はありません。失敗の証拠を保存し、診断のために処理を戻してください。パッケージの実行は逐次的で、一連の処理全体にも外側の制限時間が適用されます。

利用側は実際の tarball と `typescript@^7.0.2` をインストールし、レジストリへのアクセスと解決されたコンパイラーのバージョンが実行条件になります。公開 API の利用側の型チェックでは skipLibCheck を false にします。非公開ワークスペースにはビルドや公開のスクリプトも本番用エントリーポイントもありません。プロダクトの `files: [dist, schemas]` の対象外で、exports、bin、バンドラーの入力、実行時依存関係は変わりません。ワークスペース全体のソーステストではパッケージ化を呼び出しません。

## Shared product test support

`tests/support` にはプロダクトの回帰テストで使う、Node 専用の決定的なリポジトリ、動作比較、フィクスチャ所有権のヘルパーがあります。[構成ガイド](../../../../tests/README.md)を参照してください。以前の性能測定用ワークスペース、そのコマンド、単独の Windows ランチャーは廃止済みです。`tests/system` のインストール済みパッケージの境界と通常のプロダクトテストは残っています。

これらのヘルパーを独立に strict モードで出力せずにチェックするには `npm run typecheck:test-support` を実行します。これは CI と `validate:release` に含まれ、生成されたプロダクトの型宣言には依存しません。

## Empirical comparisons

時間とリソースについての結論は、実際の候補、依存関係、入力、抽出設定、環境に結び付けてください。相対差とともに絶対値を報告し、失敗した試行を保存して、計測の妥当性とリリース責任者による受け入れ判断を区別します。再実行に成功しても以前の失敗の説明にはなりません。プロダクトに関する具体的な問いに作業を絞り、検証基盤を拡張する前にその価値を再評価してください。

可能なら JSONL の内容を比較します。件数やファイルサイズだけでは内容の一致を証明できません。機能とパッケージのチェックでは未計測のワークロードや OS での性能は確認できません。特定のリリースに関する選択と結果はプロダクトの設計契約に含めず、作業調整の記録に残してください。

テスト用リポジトリでは Git のバージョンによって Git のメンテナンスの既定値が変わることがあります。プロセスの終了だけではすべての子孫プロセスの停止は確認できないため、使用中の可能性があるデータを削除せず、停止を確認できないルートは保持します。これらの注意事項は特定のベンチマークやランチャーの実装を要求するものではありません。
