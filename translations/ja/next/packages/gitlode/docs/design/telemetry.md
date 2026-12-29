---
sourceSha256: "eeeb60de5ba03d79ecfda7ec3d6a4f114988bd6bd0a6e09fa163a9512e47db5a"
---

# Telemetry Design

## Purpose and reading path

gitlode は、開発者がプロダクトのコードの性能問題を見つけて調査できるようにテレメトリを使います。プロファイルは、実行した処理量とその処理にかかったコストを区別し、どの操作を詳しく調べるべきか判断するのに役立つべきです。調査の根拠を提供しますが、ボトルネックを自動的に特定したりコードの変更を指示したりはしません。

本書では全体設計と、ほかのテレメトリ文書を読むのに必要な概念を説明します。抽出パイプラインに馴染みがない場合は[プロダクトのアーキテクチャ](architecture.md)と[実行フロー](execution-flow.md)から始めてください。ここでは gitlode のテレメトリ実装の予備知識は必要ありません。

初めて読む場合は次の順に進んでください。各文書から直接その話題を読み始めることもできます。

| 読む文書                                | 答えられる問い                                               |
| --------------------------------------- | ------------------------------------------------------------ |
| この設計概要                            | テレメトリの目的は何で、なぜこの構成なのですか？             |
| [計測](telemetry-instrumentation.md)    | プロダクトのどの処理を観測し、計測の境界は何を意味しますか？ |
| [ランタイム](telemetry-runtime.md)      | 収集に失敗した場合も含め、観測はどうレポートになりますか？   |
| [プロファイルの読み方](../profiling.md) | 出力とその制約をどう読めばよいですか？                       |
| [開発](telemetry-development.md)        | 操作、記録、収集を変更するにはどこから始めますか？           |
| [検証](telemetry-verification.md)       | 正しさと非干渉を示すにはどのような証拠が必要ですか？         |

## From product work to a profile

テレメトリは gitlode がもともと実行する抽出経路を観測します。ここでプロダクトの処理とは gitlode によるリポジトリの読み取り、fact の抽出、射影、出力を指し、プロダクトの操作とはレコードの書き込みなどその処理の特定の部分を指します。これらは説明用の一般的な言葉であり、追加のコンポーネント名ではありません。プロファイリングの有効・無効にかかわらず同じ操作を実行します。

計測コードはこの処理を観測します。操作の所有者とは、その操作の開始、完了、失敗の時点を制御フローで決めるコンポーネントです。ヘルパーで span の生存期間を管理し、ドメインの recorder で操作固有の計測値を metric に変換します。recorder は [後述](#domain-recorders-connect-operations-to-metrics)する gitlode で繰り返し使う実装パターンで、OTel の型や単一の共有クラスではありません。

OpenTelemetry（OTel）は計測コードが使うトレースと metric の API、および収集に使う SDK を提供します。gitlode はプロダクト固有の観測とローカルプロファイルの動作を提供します。

[実行フロー](execution-flow.md#preparing-executing-and-completing-a-run)で説明するように、ワーカースレッドがリポジトリの処理を実行し、メインスレッドが呼び出しと表示を調整します。ワーカーでテレメトリを記録・収集し、メインスレッドがレポートを受け取って標準エラー出力にプロファイルを表示します。両側がテレメトリに関わるため、これは実行の境界であり、プロダクトコードとテレメトリコードの区分ではありません。

```mermaid
flowchart LR
  P["Product operation"] --> I["Owner's instrumentation: helpers and recorders"]
  I --> A["OTel API: Tracer and Meter"]
  A --> N["Disabled: no-op behavior"]
  A --> S["Enabled: worker-owned OTel SDK"]
  S --> C["Local collection and aggregation"]
  C --> R["ProfileReport"]
  R --> V["Main thread: profile presentation"]
```

矢印は観測の経路を示し、抽出段階を追加するものではありません。プロダクトは引き続き通常のパイプラインを通じて fact とレコードを供給します。`WorkerTelemetrySession` はワーカーの実行 1 回分のテレメトリランタイムを選択して管理します。有効時は完了した span をローカルで集計し、終了処理中に metric を収集します。ワーカーは SDK に依存しない `ProfileReport` を返し、表示層がこれをプロファイル表示に変換します。実行 span の終了前にアプリケーションのリソースを解放し、終了後にテレメトリの収集とシャットダウンを行います。

プロファイリングが無効な場合は no-op の API オブジェクトとドメインの recorder を使い、呼び出し元は記録用インターフェースを使いますが、計測値は収集しません。初期化に失敗すると抽出を続行できるように縮退した no-op 動作を選びます。一方、収集に失敗すると診断付きの部分的なレポートが残ることがあります。これらは異なる状態であり、レポートがない場合と空のレポートの収集に成功した場合は異なります。正確な動作は[ランタイム契約](telemetry-runtime.md)で説明します。現在 CLI がプロファイルを表示するのは、実行が成功し、quiet モードでない場合だけです。

ローカルプロファイルは集計結果であり、トレースを保存したものではありません。有用な合計、件数、分布、範囲を限定した説明用の属性を保持し、個々の span、親子関係、ヒストグラムの生のサンプルは保持しません。外部エクスポートは未実装です。これにより収集と出力が扱いやすくなる一方、一部の診断に必要な詳細を失います。

## Basic concepts in gitlode

### Spans describe operation lifetimes

`Tracer` は span を作成します。span は開始、終了、属性（操作を説明する名前付きの値）、ステータスを持ち、区切りのある 1 つの操作を表します。例えば `gitlode.extract` は計画から出力のクローズと結果の構築までの抽出を表します。エラーステータスは観測対象の操作の結果を表し、必ずしもテレメトリが新たに引き起こしたアプリケーションの失敗を表すわけではありません。

span は論理ストリームの消費も表せます。`gitlode.projection` は消費側が出力を書き込んでいる間の待ち時間を含め、イテレーターの呼び出しをまたいで開いたままです。そのため、所要時間は fact をレコードに変換する時間とは異なります。親子関係は因果関係を表し、経過時間を重複のないコストに分割するものではありません。[計測ガイド](telemetry-instrumentation.md#connecting-product-work-to-observations)では、こうした生存期間とプル型パイプラインを対応付けます。

### Metrics describe repeated work

`Meter` は名前付きの計測器を作成します。カウンターは書き込みに成功したレコード数などの量を加算します。ヒストグラムは出力の書き込みごとの所要時間などをサンプルとして記録し、収集結果には各サンプルを保存せずに件数、合計、範囲、設定済みのバケットを示します。属性は種類を限定した観測の分類を区別します。

これらのシグナルは相補的な問いに答えます。長い抽出 span は経過した時間の区間を、成功レコード数は処理量を、書き込み時間のサンプルは sink 呼び出しのコストを示します。これらを使って処理量の増加と操作コストの増加を区別できます。所要時間は重なる場合があるため、単純に合計して実行時間の内訳にはできません。観測ごとに対象とする成功・失敗の試行も異なり得るため、件数の比較や操作あたりのコストの計算の前に記録の境界を確認する必要があります。

### Domain recorders connect operations to metrics

一連の文書でドメインの recorder とは、metric の計測器を保持し、操作の語彙で記録メソッドを公開する操作固有のオブジェクトを指します。ファクトリーは `Meter` を受け取り、必要なカウンターとヒストグラムを事前に作成します。例えば抽出パイプラインの recorder は採用したコミット数と出力書き込みの計測を扱い、ほかの所有者にはそれぞれの recorder インターフェースとファクトリーがあります。

所有者は制御フローの適切な箇所でこれらのメソッドを呼び出します。recorder はカタログに定めた計測器名、属性、単位、時間計測の仕組みを提供します。プロダクトの操作の実行、実行全体のテレメトリの収集、`ProfileReport` の構築は行いません。プロファイリングが無効でも no-op 実装が同じ操作固有の記録インターフェースを提供します。

この用語は共通のパターンを指し、共通の `Recorder` 基底型を指すものではありません。アプリケーションの制御フローと記録の仕組みを分離する理由は[所有に関する設計判断](#keep-recording-decisions-with-the-operation-owner)で説明します。

### Context carries causal relationships

OpenTelemetry の `Context` は計測対象の処理を通じてアクティブな span とほかのコンテキスト値を伝えます。これは操作の入力データとも属性とも異なります。子操作はアクティブなコンテキストや明示的な親コンテキストを使ってほかの処理との関係を確立できます。

この区別は非同期コードで重要です。たまたま値を要求したイテレーターによって、接続された全ストリームの親が意図せず決まるべきではありません。gitlode は抽出の下で走査と射影を明示的に兄弟関係にします。iterable ヘルパーは供給元のイテレーターを呼び出す間ストリームのコンテキストを有効にし、下流の消費側の処理はそのストリームの子にしません。SDK 側の context manager は有効時の経路で非同期伝播を支援し、no-op モードではその manager を設置しません。既存の manager がある場合と無効時の動作は[セッション契約](telemetry-runtime.md#worker-telemetry-session)を参照してください。

### Instrumentation scope identifies the recording source

instrumentation scope は名前と任意のバージョンで計測機能の提供元を識別します。例えば `gitlode.extraction` は抽出コアの計測機能を識別し、プラグインは通常、自身のパッケージ名とバージョンを受け取ります。これは `gitlode.output.write.duration` などの観測名や観測対象の操作を説明する属性とは別です。

プロファイルは scope ごとに観測をまとめます。このグループ化は実行順序、呼び出しツリー、scope ごとの個別の実行を表しません。同じプラグインパッケージの 2 つの登録は意図的に scope を共有します。具体的な識別情報は [scope の方針](#instrumentation-scopes)で定義します。

## Telemetry domains

テレメトリにはプロダクトのソースドメインをまたぐ独自の責務分担があります。この図ではパッケージやディレクトリによらず計測上の役割でコードをまとめます。例えばドメインの recorder は異なる操作の所有者のそばに実装されますが、ここでは 1 つの役割を共有します。テレメトリの境界が見えるように、プロダクトの抽出、Git、出力、プラグインの各コンポーネントを操作の所有者にまとめています。

### Responsibilities

| 図中のドメイン             | 責務                                                                              | 境界                                                                            |
| -------------------------- | --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| 操作の所有者               | プロダクトの制御フローと処理の開始・完了・失敗の時点                              | 収集の実装を選ばず記録契約を使います                                            |
| ドメインの recorder        | 事前作成した計測器を使って操作固有の結果を metric に変換                          | プロダクトの処理の実行や実行レポートの収集は行いません                          |
| トレースヘルパー           | 再利用可能な span、コンテキスト、イテレーターのライフサイクル機構                 | OTel API に依存し、汎用ヘルパーは gitlode の観測名や方針を持ちません            |
| OTel API                   | 記録に使うトレース、metric、コンテキストの契約                                    | 呼び出し元が SDK 実装に依存せず有効時や no-op の動作を使えます                  |
| OTel SDK                   | API の背後のプロバイダーとトレース・metric の収集機構                             | 計測対象のプロダクトコードではなくワーカーの実行処理が選択・管理します          |
| gitlode のテレメトリ契約   | 観測の語彙、メタデータ、収集方針、SDK に依存しないレポートモデル                  | 記録、収集、表示でプロダクト固有の意味を共有します                              |
| ローカル収集とレポート構築 | gitlode の span 集計、metric 変換、診断、レポートの組み立て                       | 証拠の保持に上限を設け、SDK オブジェクトを公開せず `ProfileReport` を生成します |
| ランタイムの構成           | 有効時と no-op の動作の選択、計測機能の提供、テレメトリのリソースの生存期間の管理 | ワーカーの実行ごとに契約と実装を結び付けます                                    |
| プロファイル表示           | 表示用にレポートを解釈                                                            | SDK や collector に依存せずレポートデータと共通の識別子を使います               |

### Dependencies and composition

ノードの色と形は[ドメイン設計](domain-design.md)に従い、青のスタジアム形は契約、オレンジのサブルーチン枠は実装、緑の角丸長方形は方針や調整、紫の長方形はアプリケーション境界、灰色の六角形は汎用基盤を表します。この図では操作の所有者とドメインの recorder を制御フローと記録方針の役割で分類しますが、ソースの実装は各プロダクトドメインに分散したままです。

サブグラフはプロダクト固有の記録、gitlode の共通支援機能、外部の OTel フレームワーク、アプリケーションのランタイムと表示を区別します。共有していても動作が汎用とは限らず、テレメトリ契約は gitlode 固有の語彙と方針を含みますが、汎用トレースヘルパーはそれらに依存しません。共有グループ内でもノードのスタイルでこの区別を維持します。グループは説明用で、パッケージ、実行スレッド、全メンバーへの依存の許可を表しません。例えば表示はメインスレッドで、収集はワーカーで実行します。

矢印のスタイルも同じ文書の依存関係に焦点を当てた図に従います。

- 実線の矢印は利用側から依存先の契約や機構に向かいます。
- 破線の矢印は実装からそれが実装する契約に向かいます。
- 太い矢印はランタイムの構成が対象を選択または構築することを示します。

依存関係には型レベルの知識と実行時の利用の両方を含みます。図は主要なテレメトリ境界を示し、すべての依存関係やソースの直接インポートを示すものではありません。矢印は実行順序や計測値の受け渡しを示しません。それらの流れは[観測経路](#from-product-work-to-a-profile)と[ランタイム概要](telemetry-runtime.md#runtime-overview)で説明します。

```mermaid
flowchart TB
  subgraph Recording["Product-specific recording"]
    O("Operation owners")
    R("Domain recorders")
  end
  subgraph Application["Application runtime and presentation"]
    X("Runtime composition")
    L[["Local collection and report construction"]]
    V["Profile presentation"]
  end
  subgraph Shared["Shared gitlode support"]
    C(["gitlode telemetry contracts"])
    H{{"Generic tracing helpers"}}
  end
  subgraph OTel["OpenTelemetry"]
    A(["OTel API"])
    S[["OTel SDK"]]
  end

  classDef contract fill:#dbeafe,stroke:#2563eb,color:#172554
  classDef implementation fill:#ffedd5,stroke:#ea580c,color:#431407
  classDef policy fill:#dcfce7,stroke:#16a34a,color:#052e16
  classDef boundary fill:#f3e8ff,stroke:#9333ea,color:#3b0764
  classDef foundation fill:#f3f4f6,stroke:#6b7280,color:#111827

  class A,C contract
  class S,L implementation
  class O,R,X policy
  class V boundary
  class H foundation

  O --> R
  O --> H
  O --> A
  O --> C
  R --> A
  R --> C
  H --> A
  C -->|configured tracing bindings| H
  S -.-> A
  L --> S
  L --> C
  V --> C
  X ==> R
  X --> A
  X --> C
  X ==>|enabled| S
  X ==>|enabled| L
```

API と SDK の区別が重要で、SDK は API 契約を実装し、操作の所有者、recorder、ヘルパーはその契約を使います。SDK を背後に持つ `Tracer` や `Meter` で記録しても呼び出し元は SDK の実装型に依存しません。ローカルの processor と reader は SDK の拡張点に依存しますが、表示に必要なのは共有レポート契約だけです。ローカル収集ノードには SDK に面するアダプターと SDK 非依存のレポートロジックの両方があるため、SDK への辺があってもノード内の全モジュールが SDK をインポートするとは限りません。

ランタイムの構成では有効時のプロバイダーと collector を作成し、計測対象の連携先に API オブジェクトを供給してドメインの recorder の実装を選択します。無効時の経路では有効時のバックエンドを読み込まず no-op 動作を提供します。`WorkerTelemetrySession` がこの選択と終了処理の境界を担い、SDK に依存する実装をその内側に留めます。太い辺はこれらの責務をまとめたもので、すべてのオブジェクトを直接構築する単一のファクトリーを表しません。

契約ノードも複数の責務をまとめており、全利用側に単一のインターフェースを指定しません。recorder は観測メタデータと時間計測の支援機能、collector は保持方針とレポート定義、表示層はレポート定義と共通の識別子を参照します。gitlode 固有のトレースバインディングはカタログ方針と汎用ヘルパーを組み合わせます。汎用ヘルパーはその方針に依存しません。

汎用 DAG アルゴリズムは独立した観測フックを公開し、Git 実装がテレメトリのバインディングを提供するため、操作の所有者ノードの OTel 依存関係から省略しています。同様に図は計測対象の実装を説明し、`GitAdapter` などの安定したポートにテレメトリの要件を追加しません。これらの境界は後述の[プロダクトのポートとアルゴリズム](#preserve-product-ports-and-generic-algorithm-boundaries)で説明します。

これらの責務の具体的な配置は[ソースと依存関係の境界](telemetry-runtime.md#source-and-dependency-boundaries)をたどってください。パッケージとドメインの責務の定義、ソースのインポート規則は引き続き[ドメイン設計](domain-design.md)を正とします。このテレメトリの図ではそれらのソース境界が守る責務を説明します。

## Design choices and their trade-offs

### Use the OTel API for recording, and keep the SDK in execution

OpenTelemetry API は計測対象のコードが使うトレースと metric の契約を提供します。SDK は観測の収集に使う具体的なプロバイダー、processor、reader、コンテキスト管理を提供します。gitlode は SDK の仕組みをプロダクトのインターフェースで公開せず、ワーカーの実行処理でこれらを構成します。

この境界により、プロダクトの操作は有効時も no-op 時も同じ `Tracer` や `Meter` の契約を使えます。また、プロダクトのポートで特定の processor やレポートビルダーを記述せずに収集方法を変更できます。観測の語彙、記録の意味論、収集方針、表示は引き続き gitlode が担い、OTel を使ってもプロダクトのどの処理を計測すべきか、ローカルプロファイルに何を残すかは決まりません。

### Keep recording decisions with the operation owner

操作の所有者は試行の開始時点と完了した効果を把握しています。ドメインの recorder は事前作成した計測器を使い、この判断をカタログにある metric に変換します。アプリケーションの制御フローは所有者が維持し、recorder は操作の実行や失敗が抽出に与える影響の判断を行いません。

例えば `ExtractionPipeline` が出力レコードの成功を記録するのは `OutputSink.write` が正常に完了した後だけです。書き込み側は下位の書き込みの成功後にバイト数を別途記録します。そのため後続の失敗によって、その sink 呼び出しに対してバイト数が記録されても成功レコードが記録されないことがあります。これらはそれぞれに担当がいる異なる効果の観測です。区別を明示しておくとプロダクトコードが変わったときに計測の意味をレビューできます。

### Preserve product ports and generic algorithm boundaries

`GitAdapter` と `LineDiffCalculator` はプロダクトの機能を表します。それぞれの実装は安定したポートにテレメトリのパラメーターを加えずに内部処理を記録できます。構成時に必要な実装に計測機能を渡します。

汎用 DAG アルゴリズムも境界の 1 つで、グラフ処理の証拠を得るための Git や OTel に依存しない観測フックを公開し、Git 実装がそれらを gitlode の OTel 観測に結び付けます。これにより gitlode 固有の名前と収集方針を汎用アルゴリズムの外に保ちます。その代わり、保守担当者が観測の出所を調べるには操作の所有者とバインディングの両方をたどる必要があります。[ソース境界](telemetry-runtime.md#source-and-dependency-boundaries)にそれらの場所を記載しています。

### Use metrics for high-frequency work and spans for logical structure

レコード、blob、差分ごとに個別の末端 span を記録すると、リポジトリの規模に応じてトレース処理が増大します。gitlode はこうした反復処理にカウンターとヒストグラムを使い、span は意味のある操作とストリームの境界に限定します。共通ヘルパーが span のライフサイクルを、ドメインの recorder が反復計測を扱います。

これにより項目ごとの履歴を保持せずに処理量と分布を残せます。一方で復元できる情報には制約があり、集計だけでは個別の遅い項目を特定できません。[シグナル方針](telemetry-instrumentation.md#signal-selection)は境界と、カタログにある外部コマンドの span などの明示的な例外を定義します。

### Bound retained detail and make loss visible

観測名と属性にはカタログに定めた範囲の語彙を使います。既定ではパス、オブジェクト ID、生のエラー、任意の設定を診断の分類軸として記録しません。ローカル収集では保持するグループと詳細も制限し、証拠が部分的な場合や利用できない場合は明示的に報告します。これらの方針によって機密データの露出と保持するレポートのサイズを抑えます。

実行時のすべての割り当てに全体の上限があるわけではなく、例えばレポートの metric データ点の上限は SDK の収集後に適用します。また、完全なレポートでも元の関係をすべて保持するわけではありません。span の属性は所要時間と独立に要約するため、個々の所要時間と属性の対応は復元できません。欠けたデータをゼロとみなしたり集計をより具体的な主張の根拠にしたりする前に、[収集契約](telemetry-runtime.md#local-collection)と[レポート契約](telemetry-runtime.md#profile-report-and-presentation)を読んでください。

## Behavioral invariants

テレメトリの役割は観測です。設定、有無、内部ライフサイクルの失敗、収集上限によって次のものを変えてはいけません。

- 抽出された fact、レコード、JSON スキーマ、JSONL のシリアライズ。
- 走査、フィルタリング、範囲、重複排除、チェックポイントの意味。
- プラグインが生成する拡張値。
- 出力順序の保証。
- アプリケーションの結果分類や終了動作。
- アプリケーションが所有するリソースの解放。

プロファイリングを有効にしても異なる抽出経路を選択してはいけません。等価性の検証の一環として、プロファイリング無効時と有効時の代表的な JSONL 出力を比較する必要があります。

プロファイル表示自体は安定した機械可読形式ではありません。長期的な要件は、フェーズのコスト、Git アクセス、走査効率、差分と blob の処理、射影、プラグイン、出力、フォールバックの判断、エラーについて診断に役立つ証拠を保持することです。表示レイアウトの細部の互換性は目標に含めません。観測に徹してもオーバーヘッドがゼロとは限らず、時間の実測結果はワークロード固有の証拠であり、ランタイム設計の保証ではありません。

## API boundary

計測対象コードは `@opentelemetry/api` の型を直接使います。

- トレースには `Tracer` と `Span`。
- `SpanOptions`、`Context`、属性、イベント、ステータス。
- metric には `Meter`、`Counter`、`Histogram`。
- プロファイリングが無効な場合は OpenTelemetry の no-op 動作。

gitlode はこれらの契約の縮小版や独自の no-op トレース抽象を保持してはいけません。OpenTelemetry SDK の型、プロバイダー、processor、reader、exporter、context manager の実装をプロダクト、アダプター、DAG、プラグインの契約に含めてはいけません。

ドメイン固有の metric recorder は許可します。アプリケーションの観測を表し、事前作成した計測器を所有するもので、OpenTelemetry の metric API を置き換えるものではありません。

## Instrumentation scopes

コアの scope は種類の少ない安定した識別子です。

- `gitlode.execution`
- `gitlode.extraction`
- `gitlode.dag`
- `gitlode.git`
- `gitlode.line_diff`
- `gitlode.plugin_runtime`

プラグインは取得可能な場合、自身のパッケージ名とバージョンを scope とする tracer と meter を受け取ります。安定したパッケージ名を解決できない場合、ホストは範囲を限定した代替値 `gitlode.plugin.<namespace>` を使います。同じパッケージを複数の名前空間に登録した場合は意図的に同じパッケージ scope を使います。これらの登録を区別するためだけに名前空間を metric の属性に追加してはいけません。

## Where to read next

続いて[計測](telemetry-instrumentation.md)でこれらの概念をプロダクトの操作と記録の境界に結び付けてください。正確な観測名、属性、単位、バケットは[観測カタログ](telemetry-instrumentation.md#observation-catalog-rules)にあり、参照用の資料なので概要を読む前に目を通す必要はありません。
