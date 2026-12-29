---
sourceSha256: "4f3dc3fee5401b1eab2790b9a0b1644d94d459a17cf6254c123be5371627c0b4"
---

# Git Adapter Implementations

## Purpose

この文書は、gitlode の Git アダプターの実装と選択時の動作について、長期的に維持する設計上の契約を定めます。利用者から見た走査のセマンティクスを定める `git-traversal.md` と、isomorphic-git アダプター内部の DAG 走査戦略を説明する `commit-traversal-internals.md` を補完します。

バックエンドに依存しない契約は `@gitlode/internal-contracts/git` からエクスポートされます。具体的なコンストラクターと依存関係の型は非公開の `@gitlode/git-adapters` パッケージからエクスポートされ、安定していない走査方式の選択機能は `@gitlode/git-adapters/experimental` に分離されています。

## Adapter selection

Git アダプターは設定ファイルでのみ選択できます。

```json
{
  "version": 1,
  "runtime": {
    "gitAdapter": "isomorphic-git"
  }
}
```

サポートされる値は次のとおりです。

- `isomorphic-git` — デフォルトです。
- `git-cli` — リポジトリへのアクセスとオブジェクトの読み取りに Git 実行ファイルを使うアダプターです。

アダプターの選択に CLI フラグを設けていないのは意図的です。実際に使われるアダプターは `config runtime.gitAdapter OR "isomorphic-git"` です。

未知のアダプター値は設定の検証エラーになります。生成される JSON スキーマには、エディターやスキーマを利用するツールが未指定時の動作を把握できるよう、デフォルト値が含まれます。

## Shared adapter contract

すべてのアダプター実装は、次の動作上の契約を守る必要があります。

- `resolveRef()` はブランチ、タグ、生のコミット OID をコミット OID に解決します。
- `classifyRefType()` は、走査の計画と状態の処理に使われるランタイムの ref カテゴリーを返します。
- `walkCommits(repoPath, start, exclude)` は集合 `reachable(start) - reachable(exclude)` の要素を順次返します。
- `getFileBlobChanges()` は、ファイルに対応する追加・変更・削除の blob の事実を順次返し、存在する側ごとにパス、オブジェクト ID、Git ファイルモード、バイト内容を含めます。反復順序は規定されていません。
- `findMergeBase()` は最下位共通祖先を返し、共通祖先が存在しない場合は `null` を返します。
- 呼び出し側がアダプターのドメインのエラーコードに依存する箇所では、バックエンド固有の失敗が `GitAdapterError` に変換されます。
- `GitAdapter` は実行単位の `AsyncDisposable` リソースです。アダプターを生成するランタイムが破棄を担当し、それを受け取るオーケストレーションの各段階では破棄しません。

アダプター間で共通の正しさは、走査順序ではなく結果の集合で判定します。同じリポジトリのスナップショットと抽出リクエストに対して最終的なコミットの集合またはファイル変更の集合が同一であれば、アダプターごとにコミットやファイル変更を返す順序は異なってもかまいません。

`GitAdapter` は、行差分の統計の計算、バイナリ内容の判定、`--max-diff-size` の適用、リネームの推定を行いません。`FileChangeFactExpander` は `GitAdapter` と `LineDiffCalculator` を組み合わせ、バイナリ判定に先立ってサイズ制限を適用し、8,000 バイトの NUL によるヒューリスティックを適用したうえで、条件を満たすテキストのみに対して計算器を呼び出します。これらの派生的な判断をリポジトリアクセスより上位に置くことで、両方の Git バックエンドでファイル単位の出力方針が共通になります。

## `isomorphic-git` adapter

`isomorphic-git` は実行時に Git 実行ファイルを必要としないため、引き続きデフォルトのアダプターです。これにより、gitlode のデフォルトの実行要件を抑え、`git` の起動が望ましくない環境や起動できない環境との互換性を維持します。

アダプターは isomorphic-git を介してコミットオブジェクトと親へのリンクを読み取り、内部の DAG ウォーカーに委譲することでコミットを走査します。除外境界がある場合、現在のデフォルトの戦略は `commit-traversal-internals.md` に記載されている certified-lazy ウォーカーです。内部実験では `GITLODE_EXPERIMENTAL_COMMIT_TRAVERSAL` で `phase-certified-fifo` または `phase-certified-timestamp` を選択できますが、これは CLI、設定、公開 API のいずれにも属しません。この戦略では、証明条件が成立する場合に除外対象の古い祖先の読み取りを省略できますが、保守的な証明条件が成立しない場合は到達可能集合全体を使う差集合計算にフォールバックします。

## `git-cli` adapter

`git-cli` アダプターは `runtime.gitAdapter: "git-cli"` で選択します。`git` 実行ファイルが `PATH` 上にある必要があります。

ランタイムはリポジトリを走査する前に、次のコマンドで実行ファイルを検証します。

```text
git --version
```

検証に成功すると、プロファイルに `gitlode.git.cli.version` を表示できます。`gitlode.git.cli.version.check` span は数値のバージョンを抽出するか、`unknown` を報告します。現在、`gitlode.run` span は `git --version` の出力の前後の空白を取り除いたものを受け取ります。Git が見つからない場合や実行できない場合は、アダプターの構築時にユーザーエラーとして扱います。

### CLI-backed operations

アダプターはリポジトリとオブジェクトの操作に Git CLI コマンドを使います。

| アダプターの操作                 | Git CLI の仕組み                                                         |
| -------------------------------- | ------------------------------------------------------------------------ |
| Git 実行ファイルの検証           | `git --version`                                                          |
| ref の解決とタグの peel          | `git -C <repo> rev-parse --verify <ref>^{commit}`                        |
| オブジェクト形式の取得           | `git -C <repo> config --get extensions.objectFormat`                     |
| リモート URL の取得              | `git -C <repo> config --get remote.origin.url`                           |
| コミット範囲の走査               | `git -C <repo> rev-list --topo-order <start> --not <exclude>`            |
| コミットメタデータの一括読み取り | `rev-list` の標準出力をストリームで渡す `git -C <repo> cat-file --batch` |
| マージベースの取得               | `git -C <repo> merge-base <oid...>`                                      |
| ファイルの blob の変更の検出     | `git -C <repo> diff-tree --raw --no-abbrev -r -z --no-renames ...`       |
| ファイルの blob の内容の読み取り | リポジトリ単位で常駐する `git -C <repo> cat-file --batch`                |

すべてのコマンドは、シェルで展開するコマンド文字列ではなく argv 配列を使って呼び出します。

### File-blob acquisition

`diff-tree` の出力は、リネーム検出を無効にした状態で、NUL 区切りの生の A/M/D/T エントリーとして解析されます。通常ファイル（`100644`）、実行可能ファイル（`100755`）、シンボリックリンク（`120000`）は、ファイルに対応する blob です。gitlink やサブモジュール（`160000`）は blob ではなく、blob と gitlink の間の変更は、方向に応じて blob の追加または削除の事実になります。モードのみの変更は、変更前後で blob OID が同じでも blob の変更の事実として扱います。

変更の検出では、パス、OID、モードを記述する情報のみをバッファーに保持します。その後、`AsyncIterable` の利用側が反復を進めるたびに、変更 1 件分の blob の内容を実際に読み込みます。変更の場合は前後の両方が必要ですが、後続の変更を先読みすることはありません。

アダプターはリポジトリパスごとに、ファイルの blob を読み取る再利用可能な `cat-file --batch` セッションを 1 つ所有します。バッチ応答には順序があり、リクエスト ID がないため、リクエストは直列化されます。セッションはアダプターの実行中は維持され、`GitAdapter` の破棄時に閉じられます。現在、コミット走査では `rev-list` の出力を直接受け取る走査単位の別のバッチプロセスを使っており、その一括ストリーミングとキャンセルのモデルは、任意のオブジェクトを読み取る再利用可能なセッションのモデルと異なります。

両方の Git アダプターが担当する範囲は、blob の事実を返すところまでです。`FileChangeFactExpander` は、どちらのアダプターが blob を生成したかに関係なく、バイナリ、サイズ、行差分の処理を行います。

## Profiling and troubleshooting

まず `gitlode.run` の `gitlode.git.adapter` を確認します。どちらのアダプターも論理的に同じ `gitlode.git.commit.walk` span を使います。その所要時間にはイテレーターの呼び出し間の待ち時間が含まれます。[走査ガイド](../profiling.md#traversal-work)を使って、その時間に行った処理を比較してください。

- **Isomorphic Git** は走査中に `gitlode.dag.traversal` を使います。グラフ処理とコミットの読み取り、キャッシュの再利用を[目的](commit-traversal-internals.md#instrumentation-and-tests)ごとに比較します。
- **Git CLI** は走査の下で `gitlode.git.cli.rev_list` と `gitlode.git.cli.commit_batch` を実行します。正常に最後まで読み取った場合、ストリーム、パイプ、両プロセスの終了後に両 span が同時に終了します。どちらの所要時間からも単一プロセスの実行時間だけを取り出すことはできません。現在、記録箇所が 2 点、[metric カタログ](telemetry-catalog/metrics.yaml)と異なります。アダプターは `gitlode.git.object.read` にコミットの読み取りを含めず、解析前に `gitlode.git.commit.yielded` を増やします。読み取り回数がなくても Git が供給したコミット数は判断できません。解析に失敗すると、呼び出し元が受け取っていないコミットが計上されたままになることがあります。

ファイル単位の処理では、`gitlode.git.cli.diff_tree` がコマンド 1 回を、`gitlode.git.cli.file_blob_batch` が多数のコミットにまたがり得る再利用可能なセッションを対象にします。[ファイル展開の例](../profiling.md#file-expansion)を読んで、展開、blob アクセス、行差分の所要時間のヒストグラムを比較してください。バッチセッションの存続時間から blob の読み取りコストだけを取り出すことはできません。

責務は [Git の計測](telemetry-instrumentation.md#git-adapters)、記録の契約は [span](telemetry-catalog/spans.yaml) と [metric](telemetry-catalog/metrics.yaml) のカタログを参照してください。

## Benchmarking guidance

同じリポジトリのスナップショットと抽出リクエストでアダプターを比較するには、プロファイリングを使います。

推奨する比較手順は次のとおりです。

1. 過去の履歴が膨大でリリース間の差分が小さいリポジトリを選びます。
2. 各アダプターで同じ `--ref` / `--since-ref` の抽出を繰り返します。
3. 出力モード、ref、範囲、開始時の状態、プラグイン設定は同じにします。
4. プロファイルの行と最終件数を比較します。JSONL の行順の違いは許容します。時間について結論を出す前に[比較の指針](../profiling.md#comparing-runs)に従ってください。

比較に適したシナリオは次のとおりです。

- `reachable(v9)` が大きく差分が小さい `v9..v10` 形式のリリース範囲。
- isomorphic-git の certified-lazy 走査がフォールバックする、マージの多い履歴。
- ファイル展開を省きつつ射影と書き込みを含むコミット単位の抽出。
- 変更の検出、blob の読み取り、共通の差分処理のコストを比較するファイル単位の抽出。

## Current limitations and future work

- CLI のファイル変更の処理経路は現在、コミットごとに `diff-tree` プロセスを 1 つ起動します。今後、永続的な `cat-file --batch` 通信でツリーオブジェクトを読み取り、TypeScript でツリー構造を比較する方法を調査する予定です。どのように実装しても、管理下のプロセスのクリーンアップ、キャンセル、既存のアダプターの結果の契約を維持しなければなりません。
- アダプターは設定でのみ選択します。将来の利用手順で必要性が認められない限り、CLI による上書きは引き続き対象外です。
- gitlode は引き続きサポート対象のオブジェクト形式プロファイルでリポジトリのオブジェクト形式を制限しており、今回の作業で対応する OID 形式は増えません。
