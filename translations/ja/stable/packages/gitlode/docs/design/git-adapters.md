---
sourceSha256: "37075e14e87867c1b4f2374df9663401f0e0b6a670ae60b9cf91541bea17c688"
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

検出されたバージョンは、プロファイリング出力に `git.cli.version` として記録されます。Git が見つからない場合や実行できない場合は、走査中に回避可能なランタイムエラーとして扱うのではなく、アダプターの生成時にユーザーエラーとして扱います。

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
| ファイルの blob の変更の検出     | `git -C <repo> diff-tree --raw --no-abbrev -r -z --no-renames ...`       |
| ファイルの blob の内容の読み取り | リポジトリ単位で常駐する `git -C <repo> cat-file --batch`                |

すべてのコマンドは、シェルで展開するコマンド文字列ではなく argv 配列を使って呼び出します。

### File-blob acquisition

`diff-tree` の出力は、リネーム検出を無効にした状態で、NUL 区切りの生の A/M/D/T エントリーとして解析されます。通常ファイル（`100644`）、実行可能ファイル（`100755`）、シンボリックリンク（`120000`）は、ファイルに対応する blob です。gitlink やサブモジュール（`160000`）は blob ではなく、blob と gitlink の間の変更は、方向に応じて blob の追加または削除の事実になります。モードのみの変更は、変更前後で blob OID が同じでも blob の変更の事実として扱います。

変更の検出では、パス、OID、モードを記述する情報のみをバッファーに保持します。その後、`AsyncIterable` の利用側が反復を進めるたびに、変更 1 件分の blob の内容を実際に読み込みます。変更の場合は前後の両方が必要ですが、後続の変更を先読みすることはありません。

アダプターはリポジトリパスごとに、ファイルの blob を読み取る再利用可能な `cat-file --batch` セッションを 1 つ所有します。バッチ応答には順序があり、リクエスト ID がないため、リクエストは直列化されます。セッションはアダプターの実行中は維持され、`GitAdapter` の破棄時に閉じられます。現在、コミット走査では `rev-list` の出力を直接受け取る走査単位の別のバッチプロセスを使っており、その一括ストリーミングとキャンセルのモデルは、任意のオブジェクトを読み取る再利用可能なセッションのモデルと異なります。

両方の Git アダプターが担当する範囲は、blob の事実を返すところまでです。`FileChangeFactExpander` は、どちらのアダプターが blob を生成したかに関係なく、バイナリ、サイズ、行差分の処理を行います。

## Profiling and troubleshooting

実行単位の `gitlode.run` span は、実行ごとに `git.adapter` を記録します。`git-cli` が選択されている場合は、同じ span に `git.cli.version` も記録します。

アダプター固有の子 span は、意図的にカーディナリティを低く抑えています。現在の `git-cli` の span には次が含まれます。

- `git.cli.version`
- `git.cli.resolve_ref`
- `git.cli.repository_object_format`
- `git.cli.classify_ref`
- `git.cli.get_remote_url`
- `git.cli.rev_list`
- `git.cli.cat_file_batch`
- `git.cli.diff_tree`
- `git.cli.file_blob_batch`
- `git.cli.merge_base`

ファイル単位の span は担当ごとに分かれています。Git アダプターは blob の事実のストリームに対する `git.file_blob_changes` と、個々の読み取りに対する `git.blob_read` を担当します。抽出処理は 1 コミット分の展開に対する `gitlode.file_change_expansion` を担当し、デフォルトの行差分実装は具体的な計算に対する `line_diff.compute` を担当します。長時間維持されるバッチの span が計測するのはプロセスやセッションの存続時間であり、Git だけが使用した CPU 時間ではありません。個々のオブジェクト読み取りの処理を確認するには `git.blob_read` を使います。

アダプターを比較するときは、次の項目を確認します。

- `gitlode.run` の `git.adapter` と `git.cli.version`
- isomorphic-git アダプターの `git.walk_commits`
- Git CLI アダプターの `git.cli.rev_list` と `git.cli.cat_file_batch`
- 走査で返されたコミット数と最終的に出力されたレコード数

## Benchmarking guidance

同じリポジトリのスナップショットと抽出リクエストでアダプターを比較するには、プロファイリングを使います。

推奨する比較手順は次のとおりです。

1. 長い履歴があり、リリース間の差分が小さいリポジトリを選びます。
2. 同じ `--ref` / `--since-ref` の抽出を、`runtime.gitAdapter: "isomorphic-git"` と `runtime.gitAdapter: "git-cli"` で 1 回ずつ実行します。
3. 出力モード、ref、範囲、状態、プラグイン設定を同一に保ちます。
4. プロファイルの行と最終件数を比較します。JSONL の行順は比較の対象外です。

比較に適したシナリオは次のとおりです。

- `reachable(v9)` が大きく差分が小さい、`v9..v10` のようなリリース範囲。
- マージが多く、isomorphic-git の certified-lazy ウォーカーがフォールバックする履歴。
- 走査とコミットメタデータのコストを切り出せる、コミット単位の抽出。
- 変更の検出、blob の読み取り、共通の差分計算のコストをプロファイル内の別々の行として比較する、ファイル単位の抽出。

## Current limitations and future work

- CLI のファイル変更処理では、現在、コミットごとに `diff-tree` プロセスを 1 つ起動します。今後の作業として、常駐の `cat-file --batch` を通じてツリーオブジェクトを読み取り、TypeScript でツリー構造を比較する方式を調査する予定です。プロセス管理とキャンセルの指針は [`../handoff/git-cli-adapter-plan.md`](../handoff/git-cli-adapter-plan.md) に記録されています。
- アダプターは設定ファイルでのみ選択できます。将来、利用者のワークフローに必要となるまでは、CLI による上書きは対象外です。
- gitlode は引き続き、サポート対象のオブジェクト形式のプロファイルに従ってリポジトリのオブジェクト形式を制限します。この作業でサポート対象の OID 形式は増えません。
