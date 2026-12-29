---
sourceSha256: "72e020ba7c0f469144b119b1645fb5961ea7e52e1669c78fd5eab4f90c520c4f"
---

# Git Traversal Design

## Purpose

この文書は、現在の実装で gitlode が Git 履歴を走査し、差分抽出を適用する方法について定める正規の設計契約です。エージェント向けの入口ではこの文書を要約したり案内したりできますが、長期的に維持する走査仕様の正本としてこの文書に取って代わってはいけません。

Git 走査の契約は `@gitlode/internal-contracts/git` に、汎用の DAG アルゴリズムは `@gitlode/internal-foundation/dag` に、Git 固有の走査方針とアダプター実装は `@gitlode/git-adapters` に属します。

## Why traversal is graph-based

Git 履歴は DAG であり、単一のリストではありません。

- コミットには親へのリンクがありますが、ブランチを表すフィールドはありません。
- ブランチは、1 つのコミットを指す移動可能な ref です。
- 同じコミットに複数のブランチから到達できる場合があります。

したがって、ブランチの抽出とは、実行時にそのブランチの先端から到達可能なコミットを走査することです。

## Adapter-level traversal model

アダプターは、コミット DAG の親へのリンクをたどってコミットを走査します。コミットを返す厳密な順序は、安定した契約に含まれません。

大まかな手順は次のとおりです。

1. ブランチの ref を先端の OID に解決します。
2. 内部のコミット走査戦略を選択します。
3. 任意の除外境界を適用しながら、先端から親へのリンクをたどります。
4. 訪問済みのコミットや、除外が証明されたコミットはスキップします。
5. 残りの各コミットを抽出ポリシーに 1 回ずつ渡します。

選択された戦略は、除外対象を先に確定しても段階的に確定してもかまいませんが、同じ到達可能集合の差を求める必要があります。戦略の選択と内部のグラフ処理のトレードオフは `commit-traversal-internals.md` に記載されています。この設計では、高水準のライブラリー関数がサポートしていない除外のセマンティクスに依存せずに済みます。

## Differential extraction modes

### Full extraction

状態ファイルも手動の範囲オプションも指定しない場合の動作は次のとおりです。

- 設定された各ブランチの先端から開始します。
- 到達可能な履歴全体を走査します。

図を示します。

```mermaid
gitGraph
	commit id: "1"
	commit id: "2"
	commit id: "3"
```

代表的な走査結果のリストは次のとおりです。

- `[3, 2, 1]`

### Differential by state file

`--state` を指定したときの動作は次のとおりです。

- 抽出処理は `refs[]` の項目にある v2 チェックポイントを使います。
- `(ref, refType)` が完全に一致するチェックポイントを選びます。
- 一致した `tipOid` を `excludeHash` に使います。
- 走査で返されるのは、現在の先端からは到達でき、`excludeHash` からは到達できないコミットの集合だけです。

`excludeHash..currentHead` と考えると同じです。

図を示します。

```mermaid
gitGraph
	commit id: "1"
	commit id: "2"
	commit id: "3"
	branch feature
	checkout feature
	commit id: "A"
	commit id: "B"
	commit id: "C"
	checkout main
	merge feature
	commit id: "5"
```

状態に基づく差分は次のように読み取れます。

- 前回の実行から `excludeHash = 3` が得られたとします。
- `merge feature` で作成されたマージコミットを `M` とします。
- 新たに含まれる集合は `{5, M, C, B, A}` です。
- 処理済みの集合は `{3, 2, 1}` です。
- この差分実行での代表的な走査結果は `[5, M, C, B, A]` です。

### Differential by commit object ID (OID) or ref

`--since-ref` を指定したときの動作は次のとおりです。

- CLI は `resolveRef()` で ref（タグ、ブランチ名、または完全なコミット OID）をコミット OID に解決します。
- 抽出処理は、解決された OID を `excludeHash` として渡します。

走査結果のリストの例は次のとおりです。

- 走査の動作は状態に基づく差分の場合と同じです。
- 上の図で `--since-ref 3`（またはコミット 3 を指すタグ）を指定した場合、代表的な結果の一つは `[5, M, C, B, A]` です。

現在、ランタイムがサポートするのは、オブジェクト形式に `sha1` を使うリポジトリに限られます。オブジェクト形式の検査は、走査の計画や状態ファイルの境界の適用に先立って実行されます。サポートされていない形式では、次のエラーで直ちに失敗します。
`Unsupported repository object format: <format>. Supported formats: sha1.`

### Differential by date

`--since-date` を指定したときの動作は次のとおりです。

- 抽出処理は `excludeHash` を使わずに走査します。
- 抽出処理は、走査で返されたコミットをコミッターのタイムスタンプで絞り込みます。

動作上の注意点は次のとおりです。

- 絞り込みには、`break` ではなく `continue` を使います。
- 古いコミットはスキップされますが、走査は続きます。

特にマージ付近では、グラフの走査順が時系列順にならないためです。早期に打ち切ると、別の経路から到達できる新しいコミットを見落とします。

図を示します。

```mermaid
gitGraph
	commit id: "old-1"
	commit id: "old-2"
	branch hotfix
	checkout hotfix
	commit id: "new-h1"
	checkout main
	commit id: "new-m1"
	merge hotfix
	commit id: "new-m2"
```

日付による絞り込みは次のように読み取れます。

- 境界より古いコミットはスキップされます。
- 走査を続けるので、`new-h1`、`new-m1`、`new-m2` を見落としません。
- `merge hotfix` で作成されたマージコミットを `M` とします。
- 日付で絞り込む前の代表的な走査結果は `[new-m2, M, new-m1, new-h1, old-2, old-1]` です。
- 日付で絞り込んだ後の代表的な出力は `[new-m2, M, new-m1, new-h1]` です。

## Merge handling and exclusion correctness

除外は、単なる出現順ではなく到達可能性に基づく必要があります。

マージを含む DAG で前回の状態がコミット `3`、現在の先端が `5` である場合、正しい出力には、`3` より後に第一親をたどる経路とマージされたブランチの両方から追加されたコミットが含まれます。

走査戦略は、集合を先に収集する場合も除外を段階的に証明する場合も、`excludeHash` から到達可能な集合全体を考慮する必要があります。これにより、マージで加わった新しいコミットを残しつつ、過去の履歴を正しく除外できます。

## Deduplication strategy

### Within one run

抽出処理は、設定されたすべてのブランチに共通の `visited` 集合を保持します。

結果は次のとおりです。

- 同じ実行中に複数のブランチの先端から到達できる履歴も、一度だけ書き込まれます。

### Across runs

増分実行で `--ref` に新しいブランチを追加すると、gitlode は **マージベースの計算** によって過去の実行との重複を自動的に除去します。

**以下の例で使うリポジトリのトポロジー**

```mermaid
gitGraph
	commit id: "1"
	commit id: "2"
	branch release
	checkout release
	commit id: "4"
	commit id: "5"
	checkout main
	branch develop
	checkout develop
	commit id: "A"
	commit id: "B"
	checkout main
	commit id: "3"
```

`release` と `develop` はどちらもコミット `2` から分岐します。その後、`release` と `main` は独立して進み、2 回目の実行で追加するブランチは `develop` です。

**単純に全履歴を走査すると重複する理由**

- 1 回目の実行では `--ref main --ref release` を使います。
- 1 回目の実行の出力（同一セッション内の重複除去後）は `[3, 2, 1, 5, 4]` です。状態は `{ main: "3", release: "5" }` です。
- 2 回目の実行では `--ref main --ref release --ref develop` を使います。
- `main` は状態の OID `"3"` からの差分で、この例では新しいコミットはありません。
- `release` は状態の OID `"5"` からの差分で、この例では新しいコミットはありません。
- `develop` には前回の状態がないため、重複除去なしで全履歴を走査すると `[B, A, 2, 1]` が返されます。
- コミット `2, 1` が重複します。

**マージベースによる重複除去の仕組み**

ref ごとの走査ループの前に、gitlode は新しいブランチの ref（`--ref` の引数にあり、同じ `(ref, refType)` が状態に存在しないもの）を特定します。状態にブランチのチェックポイントが 1 件以上ある場合、gitlode は状態内にあるブランチの `tipOid` の値を `oids` として `adapter.findMergeBase()` を呼び出します。返された OID は、新しいブランチの ref のみに `excludeHash` として使われます。

上記のシナリオでは次のようになります。

- `develop` は新しいブランチです。既存の状態の HEAD は `["3", "5"]`（`{ main: "3", release: "5" }` に由来）です。
- `findMergeBase(["3", "5"])` = コミット `"2"` — `main` と `release` の最も深い共通祖先です。
- `excludeHash = "2"` で `develop` を走査すると、`[B, A]` だけが返されます。重複はありません。 ✅

**アルゴリズム（ループ前の処理）**

1. `config.branches` にあり、`stateMap` に含まれないブランチを新しいブランチとして特定します。
2. 新しいブランチが存在し、`stateMap.size > 0` の場合は次のように処理します。
   - `existingHeads` として、`stateMap` の `lastCommitHash` の値（現在ではなく前回実行時の HEAD）を集めます。これにより既存ブランチでの状態値の使い方と一致し、追加の `resolveRef()` 呼び出しも避けられます。
   - `adapter.findMergeBase(repoPath, existingHeads)` を呼び出します。
   - 結果が非 null の場合は、すべての新しいブランチに `excludeHash` として使います。
   - 結果が `null`（共通祖先なし）の場合は、それらのブランチを全履歴走査にフォールバックさせます。
3. `stateMap.size === 0`（初回の増分実行）の場合、計算に使う既存の HEAD がないため、すべてのブランチで全履歴を抽出します。これが想定される初期化時の動作です。

**注記:** 追加したブランチの数にかかわらず、マージベースの計算は 1 回だけです。`findMergeBase` は既存のすべての HEAD を一度に受け取り、それらすべての最も深い共通祖先を返すため、すべての新しいブランチに同じ `excludeHash` が適用されます。

**共通祖先がない場合のフォールバック**

`findMergeBase` が `null` を返した場合（独立した履歴を持つ orphan ブランチなど）、gitlode は新しいブランチで全履歴走査にフォールバックします。出力に重複コミットが含まれることがあります。

復旧するには、以前の出力を破棄し、すべてのブランチを対象に `--mode snapshot` で再実行してから増分抽出を再開します。

## State file lifecycle

状態の永続化と抽出チェックポイントの方針は、それぞれ別の担当が管理します。

読み取り段階（`state` と実行境界）では次の処理を行います。

- 状態の JSON を解析します。
- バージョンを検証します（増分モードでは `2` のみ）。
- 解決済みの絶対パスを使ってリポジトリの同一性を検証します。
- 各 `refs[]` 項目（`refType`、`tipOid`）を検証します。

書き込み段階（抽出処理がチェックポイントを生成し、実行境界が永続化します）では次の処理を行います。

- 計画後、抽出処理は解決に成功した ref の先端から、バージョンに依存しないチェックポイント候補を用意します。レコードの処理中はメモリに保持します。
- 抽出処理は出力の書き込みと sink のクローズの両方が成功した場合にのみ、その候補を返します。
- ワーカーが成功を返した後、状態ストアが設定され、候補に ref が含まれていれば、メイン側の実行処理がチェックポイントを永続化します。状態層はこれを v2 の保存用文書に変換します。
- 新しい状態を一時ファイルに書き込み、対象パスへアトミックにリネームします。

これにより、出力の一部が失敗したときに状態が先に進むのを防ぎます。出力ファイルの書き込みと状態の置き換えは単一のトランザクションではないため、抽出失敗後に一部の出力が残る場合や、出力成功後に状態の書き込みが失敗する場合があります。メインとワーカーの責務、レコードを消費するループについては[実行フロー](execution-flow.md)を参照してください。

## Ordering guarantees

現在の保証は次のとおりです。

- ブランチは CLI で指定した順に走査されます。
- 次のブランチの処理を始める前に、現在のブランチのコミットを処理します。

保証されない点は次のとおりです。

- JSONL の行順は時系列順ではありません。
- 時系列順が必要な場合、利用側は後続処理でタイムスタンプによる並べ替えを行う必要があります。

## Error and recovery behavior

- 指定された ref が見つからない場合は、警告を出してその ref をスキップします。
- 以前の状態で境界となるコミットが見つからない場合は、警告を出してその ref の全履歴走査にフォールバックします。
- 状態の追跡が有効なとき、静的な ref（`commit-oid`、`tag-annotated`）では、対象が変わらない限り通常は今後の差分が空になるため、その旨を警告で知らせます。
- リポジトリではないパスは、検証時に直ちにエラーになります。

この方式は、復旧可能な状況では警告を明示しながら抽出を完了することを優先します。

## Performance characteristics

- 走査は非同期イテラブルを公開しますが、戦略によっては除外の判定が確定するまで候補ノードの ID をバッファーに保持します。メモリー使用量は、実際に読み込んだコミットオブジェクトだけで決まるのではなく、走査のフロンティア、訪問済みと除外対象、証明条件、候補結果の状態の規模に応じて増減します。
- 戦略が過去の履歴を深くたどる必要がある場合や、除外対象の到達可能集合全体を集める方式にフォールバックする場合、大規模な履歴では除外判定にコストがかかることがあります。
- セッション内での重複除去に要するメモリーは、走査した一意のコミットの数に応じて増えます。

## Future enhancement candidates

- 走査のカウンターに基づく進捗と概要の報告。
- 非常に大きなリポジトリで、除外集合を走査するコストを抑えるためのヒューリスティック。

## References

- `packages/gitlode/docs/design/architecture.md`
- `packages/gitlode/docs/design/commit-traversal-internals.md`
- `src/extraction/repository-traversal-planner.ts`
- `src/extraction/commit-fact-extractor.ts`
- `src/extraction/extraction-pipeline.ts`
- `packages/git-adapters/src/git-impl/isomorphic-git-adapter.ts`
