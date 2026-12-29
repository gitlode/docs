---
sourceSha256: "c1e0939ee8a2f398cd869d14bab4b2d1097a433017f68b5f337ecfc6f57ed833"
---

# gitlode Execution Flow

## Purpose and scope

本書では現在の実装で gitlode の実行がどのようにデータを変換し、処理を進めるかを説明します。プロダクトの目的、リポジトリから JSONL までの概念上の流れ、責務の境界については、まず[アーキテクチャ概要](architecture.md)を参照してください。

ここでは最初にデータモデルを取り上げ、次にメインとワーカーの処理順序、接続された `AsyncIterable` の各段階を動かす制御を説明します。概念上の流れはバッチの実行順序ではなく、上流の処理、射影、出力は同じレコード消費ループ内で進行できます。この説明を理解するのにテレメトリの知識は必要ありません。

本書はコンポーネントをまたぐ実行の説明を担当します。走査とチェックポイントの詳細な方針は引き続き [Git 走査](git-traversal.md)、出力フィールドは[出力スキーマ](schema.md)、プラグインの動作は[プラグイン](plugins.md)で扱います。末尾のソースへのリンクから、この説明に対応する実装をたどれます。

## How the data changes

| 値                          | 実行時の意味                                                     | 次の用途                                                                    |
| --------------------------- | ---------------------------------------------------------------- | --------------------------------------------------------------------------- |
| 要求された ref              | 履歴の先端を指定するためにユーザーが選んだ名前やオブジェクト ID  | 計画時に識別情報と先端を解決し、除外境界を選びます                          |
| `TraversalPlan`             | 解決済みの先端、ref の識別情報、任意の履歴除外境界               | `CommitTraversalExtractor` が `GitAdapter` に選択した履歴の走査を依頼します |
| 生のコミット → `CommitFact` | Git のコミットデータがリポジトリの文脈を含む抽出モデルになります | 選択と重複排除を経て直接の射影かファイル展開に進みます                      |
| `FileChangeFact`            | 変更されたファイル 1 件、追加・削除情報、所属する `CommitFact`   | ファイル単位の射影でファイルレコードを生成します                            |
| `ProjectedRecord`           | 任意でプラグインが情報を付加した組み込みの出力形式               | 設定した `OutputSink` が JSONL にシリアライズします                         |
| `ExtractionCheckpoint` 候補 | 成功時に次の抽出用に返せる解決済みの ref の先端                  | 設定されていて条件を満たす場合にメイン側の実行処理が永続化します            |

fact はプロダクト内部の中間値であり、シリアライズされた出力行ではありません。射影によって公開出力形式に変換します。`FileChangeExpander` は `GitAdapter` を通じてファイルや blob の変更を取得し、行差分の適用条件を判定しますが、差分をスキップしただけではファイルレコードを除外しません。レコードのフィールドとファイル変更の意味は[出力スキーマ](schema.md)、情報付加の契約は[プラグイン](plugins.md)を参照してください。チェックポイントは独立した実行結果で、fact の射影や JSONL の sink を通りません。

## Preparing, executing, and completing a run

メインプロセスは呼び出し、表示、永続状態の調整を担当します。ワーカーはリポジトリの処理と `ExtractionPipeline` を担当します。`executeRun` がメイン側を調整し、`executeWorkerRunRequest` がワーカー側を構成して実行します。進捗と診断は実行中に送信し、最終結果は別のメッセージで送信します。以下では成功時の手順を示し、失敗とチェックポイントの境界は後で説明します。

1. **メイン側で呼び出し内容を確定します。** 引数と設定を解析し、実行入力を解決して表示に協力するコンポーネントを準備します。該当する増分実行では前回のチェックポイントを読み込み、それ以外では空のチェックポイントを渡します。ワーカーメッセージでは状態ファイルの保存形式に代えてバージョンに依存しない値を渡します。
2. **ワーカーを準備します。** `GitAdapter` の実装を選択し、リポジトリへのアクセスと過去の状態を検証して、リポジトリのメタデータと範囲の入力を解決し、抽出と出力のコンポーネントを構築します。抽出前に設定済みプラグインを読み込んで初期化します。こうして得られる `FactProjector` が組み込みの射影を拡張します。
3. **要求された履歴の走査を計画します。** `TraversalPlanner` は要求された ref と前回のチェックポイントを考慮し、利用可能な先端を解決して、計画ごとの抽出開始前に計画を返します。`ExtractionPipeline` は解決した先端から `ExtractionCheckpoint` 候補を準備します。候補があっても出力が成功したことや永続状態が進んだことを意味しません。
4. **計画ごとにレコードを消費します。** 計画を順に取り上げ、走査、コミットの選択、実行全体での重複排除、任意のファイル展開、射影を接続します。得られたレコードを消費し、sink への書き込みを毎回待ちます。接続した操作は後述のように一緒に進みます。グラフ順は時系列順ではないため、日付フィルターでは古いコミットをスキップして走査を続けます。
5. **出力を完了してワーカーの結果を返します。** `ExtractionPipeline` は `OutputSink` を閉じ、抽出とクローズの成功後に件数とチェックポイント候補を返します。ワーカー側の実行処理はリソースのクリーンアップを終え、メインプロセスに結果を返します。
6. **メイン側で永続化と表示を行います。** ワーカーの結果が成功で、状態ストアが設定され、チェックポイントに ref があれば、実行処理はチェックポイントを保存します。その後、アプリケーション境界で結果を表示と終了動作に対応付けます。

範囲の選択、存在しない ref、除外、チェックポイントの永続化のルールは引き続き [Git 走査](git-traversal.md)にあります。この概要では実行の中でそれらの責務がどう組み合わさるかを説明します。

## How consumption drives the pipeline

接続された各段階は `AsyncIterable` の値を公開します。iterable は要求に応じて次の値を生成できる供給元を表し、パイプラインを構築してもすべての値を実体化するわけではありません。`ExtractionPipeline` ではレコードの消費側が `FactProjector` に次の `ProjectedRecord` を要求します。`FactProjector` は上流から必要な fact を取得し、その上流もさらにコミットや Git データを要求することがあります。レコードが届くと `ExtractionPipeline` は `OutputSink.write` の完了を待ってから次のレコードを要求します。

例えばプラグインを使わないコミット単位の処理では、消費側の 1 回の反復は次のようになります。

```mermaid
sequenceDiagram
  participant P as ExtractionPipeline
  participant M as FactProjector
  participant C as Selected commit stream
  participant S as OutputSink
  P->>M: Request next record
  M->>C: Request next accepted commit fact
  Note over C: Walk, filter, and deduplicate as needed
  C-->>M: CommitFact
  M-->>P: ProjectedRecord
  P->>S: Write record
  S-->>P: Write completes
  Note over P: Then request the next record
```

このため、走査の完了前に射影を開始でき、射影の完了前に出力を開始できます。例えば重複したコミットや日付で除外されたコミットは出力レコードにならないため、1 回の要求で下流の値を 1 つ生成するまでに上流の値を複数消費することがあります。現在の消費側は 1 つの計画のレコードストリームを処理してから次の計画に移り、訪問済み集合を計画間で共有して同じ実行内で重複する履歴を再出力しないようにします。

ストリーミングでも、各段階が個々の項目を即座に返すとは限りません。現在のファイル単位の経路では、`FileChangeExpander` の実装が 1 コミット分の `FileChangeFact` を配列にまとめてから順次返します。採用したコミットが 3 ファイルを変更する場合、3 件の fact の最初の 1 件が射影に届く前に、ファイルと blob の処理および対象となる行差分の処理が完了します。その後、消費側がレコードを 1 件ずつ射影して書き込み、展開処理が次のコミットに進む前にバッファ内の残りの fact を要求します。ファイルの変更がないコミットからはファイルレコードは生成されません。

走査戦略も候補ノード ID をバッファに保持でき、アダプター操作は内部で並行 I/O を行えます。次の要求前に待つという消費側の動作はパイプラインの境界を説明するもので、アプリケーション内の処理がすべて直列であることやストリーミングのメモリ使用量が一定であることを意味しません。バッファリングと状態保持のトレードオフは[走査の性能特性](git-traversal.md#performance-characteristics)を参照してください。

## Output completion and checkpoint safety

`ExtractionCheckpoint` 候補は計画後に準備しますが、`ExtractionPipeline` が返すのは抽出と sink のクローズの成功後だけです。永続化はメインプロセスが担当し、状態層のアトミックな置き換えを使います。メモリ内での候補の準備、出力の完了、永続状態の更新はそれぞれ別の時点で起こります。

抽出ループは消費や書き込みが失敗した場合も `finally` ブロックで `OutputSink.close` を試みます。ワーカーの結果が失敗ならチェックポイントを進めません。これによって出力と状態が単一のトランザクションになるわけではなく、失敗後も書き込み済みの JSONL が残ったり、出力完了後に状態の永続化が失敗したりすることがあります。復旧時には以前の状態に加えて既存の出力も考慮する必要があるため、[状態ファイルのライフサイクル](git-traversal.md#state-file-lifecycle)を参照してください。

## Reading the implementation

説明とコードを対応付けるには以下をたどってください（これらのリンクは実装の場所を示し、別の契約を定義するものではありません）。

| 疑問                                                           | 実装の入口                                                                                                                                                    |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 処理の振り分けとチェックポイントの永続化はどこで行いますか？   | [`executeRun` と `executeWorkerRunRequest`](../../src/execution/execute-run.ts)                                                                               |
| 進捗と最終結果はどうワーカー境界を越えますか？                 | [`worker-entry.ts`](../../src/execution/worker-entry.ts)                                                                                                      |
| パイプラインの計画、接続、消費、クローズを担うのはどこですか？ | [`ExtractionPipeline`](../../src/extraction/extraction-pipeline.ts)                                                                                           |
| 履歴の境界をどう選びますか？                                   | [`RepositoryTraversalPlanner`](../../src/extraction/repository-traversal-planner.ts)                                                                          |
| Git コミットはどう選択済みの fact になりますか？               | [`CommitFactExtractor`](../../src/extraction/commit-fact-extractor.ts)                                                                                        |
| コミットはどうファイル変更の fact になりますか？               | [`FileChangeFactExpander`](../../src/extraction/file-change-fact-expander.ts)                                                                                 |
| fact の変換と情報付加はどう行いますか？                        | [`BuiltInFactProjector`](../../src/extraction/built-in-fact-projector.ts)、[`EnrichingFactProjector`](../../src/plugin-runtime/plugin-enriching-projector.ts) |
| JSONL ファイルの書き込みとローテーションはどう行いますか？     | [`JsonlFileWriter`](../../src/output/jsonl-file-writer.ts)                                                                                                    |
