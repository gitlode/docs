---
sourceSha256: "f1e8f2c2612b9e728860aede2e832593936e4f3ff93308fff2f71d82ab17c91f"
---

# CLI Interface Design

## Purpose

この文書は、開発者向けに gitlode CLI インターフェースの正規の契約を定めます。コマンドの形式、オプション、検証、標準エラー出力の動作、終了コード、実装上の注記を扱います。

エンドユーザー向けのワークフローと例は[ユーザーガイド](../usage.md)に記載しています。CLI への適用に固有でない設定ファイルの構造と優先順位の詳細は[設定ファイルの設計](configuration.md)に記載しています。

CLI の動作ルールは、この文書で定めます。`.github/instructions/cli.instructions.md` などのエージェント向けの入口では、この文書を要約したり案内したりできますが、長期的に維持する CLI 仕様の正本としてこの文書に取って代わってはいけません。

## Command Signature

```bash
gitlode [options] <repository-path>
```

`<repository-path>` は位置引数で、対象の Git リポジトリへのローカルファイルシステム上のパスです。

---

## Parameter Reference

### Help Option Groups

`gitlode --help` は Commander の標準のオプショングループ化を使います。グループ化されたオプションのセクションと割り当ては次のとおりです。

| グループ                           | オプション                                                                                      |
| ---------------------------------- | ----------------------------------------------------------------------------------------------- |
| `Required Input`                   | `--ref`                                                                                         |
| `Runtime and Diagnostics`          | `--quiet`, `--profile`                                                                          |
| `Output and Repository Metadata`   | `--output-dir`, `--output-prefix`, `--per-file`, `--max-diff-size`, `--repo-name`, `--repo-url` |
| `Extraction Range (Snapshot Mode)` | `--since-ref`, `--since-date`                                                                   |
| `Incremental Extraction`           | `--incremental`, `--state`, `--missing-state`                                                   |
| `File Rotation`                    | `--rotate-lines`, `--rotate-size`                                                               |
| `Configuration File`               | `--config`                                                                                      |

使用形式では引き続き `<repository-path>` は位置引数です。

### Positional

| パラメーター        | 型     | 必須 | 説明                           |
| ------------------- | ------ | ---- | ------------------------------ |
| `<repository-path>` | string | ✅   | Git リポジトリへのローカルパス |

### Extraction Mode

| パラメーター    | 別名 | 型                       | 必須 | デフォルト | 説明                                                                                                                                                             |
| --------------- | ---- | ------------------------ | ---- | ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--incremental` |      | boolean                  |      | `false`    | 指定すると、最後に記録した状態以降の新しいコミットだけを抽出します。省略すると、以前の状態とは独立してスナップショットを抽出します。                             |
| `--ref <ref>`   | `-r` | string（繰り返し指定可） |      |            | 走査の起点となる ref です。ブランチ名、タグ、コミットオブジェクト ID を指定できます。複数回指定できます。設定の `extraction.refs` による指定がなければ必須です。 |

スナップショット抽出がデフォルトのモードです（フラグは不要です）。「snapshot」という用語は、ドキュメントと `--missing-state=snapshot` ではこの抽出モデルを指しますが、CLI のパラメーター値としては使わなくなりました。

`--ref` は複数の値を受け付けます。省略した場合は設定の `extraction.refs` から ref を取得できます。どちらからも ref を取得できない場合、検証は `At least one --ref must be specified` で失敗します。

複数の値を指定する例を示します。

```bash
gitlode --ref main --ref develop ./my-repo
gitlode -r main -r develop ./my-repo
```

### Range Filter (snapshot mode only)

| パラメーター             | 型     | 説明                                                                                                                                         |
| ------------------------ | ------ | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `--since-ref <ref>`      | string | この ref から到達可能なコミットを除外します。コミットオブジェクト ID（OID）、タグ名、ブランチ名を指定できます。`resolveRef()` で解決します。 |
| `--since-date <ISO8601>` | string | コミッターのタイムスタンプがこの日時より後のコミットのみを含めます。                                                                         |

これらのパラメーターはスナップショットモード（`--incremental` フラグなし）でのみ有効です。`--incremental` とは併用できません。

`--since-date` は ISO 8601 の日時を受け付け、`Z` または `±HH:MM` のオフセットが必須です。時刻には時と分だけを指定することも、秒や小数部付きの秒を含めることもできます。検証時はワーカーが解釈できるように元の文字列を保持します。

### State Management

| パラメーター                        | 別名 | 型                  | デフォルト                        | 説明                                                                                                                                                                                                                                       |
| ----------------------------------- | ---- | ------------------- | --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `--state <path>`                    | `-s` | string              |                                   | 状態ファイルへのパスです。スナップショットモードでは内容を無視しますが、成功時にファイルを更新します。増分モードでは、差分範囲を決めるために状態を読み込みます。`--incremental` を指定する場合は必須です。                                 |
| `--missing-state <error\|snapshot>` |      | `error \| snapshot` | `error`（`--incremental` 指定時） | `--incremental` を使い、状態ファイルが存在しない場合の動作です。`error` は終了コード 1 で終了します。`snapshot` は警告を出して全件抽出にフォールバックし、その後に状態ファイルを作成します。`--incremental` を指定した場合にのみ有効です。 |

### Output and Repository Metadata

| パラメーター               | 別名 | 型      | デフォルト               | 説明                                                                                                                                                                                                                 |
| -------------------------- | ---- | ------- | ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--output-dir <path>`      | `-o` | string  | `./`                     | 出力する `.jsonl` ファイルの書き込み先ディレクトリです。存在する必要があります。                                                                                                                                     |
| `--output-prefix <string>` |      | string  | リモート origin から導出 | 出力ファイル名のプレフィックスです。                                                                                                                                                                                 |
| `--per-file`               |      | boolean | `false`                  | 指定すると各コミット内の変更ファイル 1 件につき 1 レコードを出力します。省略するとコミット 1 件につき 1 レコードを出力します（デフォルトの単位）。                                                                   |
| `--max-diff-size <value>`  |      | string  | 無効                     | このサイズを超えるファイルの行単位の差分計算をスキップします（バイト数または `K`、`M`、`G` を指定できます）。スキップしたファイルの追加行数と削除行数に `null` を出力します。`--per-file` の指定時にのみ適用します。 |
| `--repo-name <string>`     |      | string  | —                        | すべての出力レコードの `repository.name` を上書きします。状態ファイルでのリポジトリの識別や増分抽出の動作には影響しません。                                                                                          |
| `--repo-url <string>`      |      | string  | —                        | すべての出力レコードの `repository.url` を上書きします。状態ファイルでのリポジトリの識別や増分抽出の動作には影響しません。                                                                                           |

**`--output-prefix` の導出方法**（未指定の場合）

1. `GitAdapter.getRemoteUrl()` を使って `origin` のリモート URL を取得します。
2. 最後のパスセグメントを取り出し、末尾の `.git` を除いてプレフィックスに使います。
   - `https://github.com/org/my-repo.git` → `my-repo`
   - `git@github.com:org/my-repo.git` → `my-repo`
3. リモート URL を取得できない場合は、`<repository-path>` のディレクトリ名を使います。
4. `--output-prefix` が明示的に指定されていれば、その値を使います（優先順位は最高です）。

### File Rotation

| パラメーター            | 型                   | デフォルト | 説明                                                                                                                                                                                                                                                                                                     |
| ----------------------- | -------------------- | ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--rotate-lines <n>`    | number               | なし       | `n` 行の後に新しい出力ファイルを開きます。                                                                                                                                                                                                                                                               |
| `--rotate-size <value>` | バイト数またはサイズ | なし       | `n` バイトの後に新しい出力ファイルを開きます。単純な整数（バイト数）、または接尾辞 `K`、`M`、`G` を付けた整数を指定できます（2 進単位で 1K=1024、1M=1048576、1G=1073741824）。接尾辞の大文字と小文字は区別しません。最小値は `1M`（1,048,576 バイト）です。最大値は `64G`（68,719,476,736 バイト）です。 |

両方を同時に指定でき、**いずれか** のしきい値に達するとローテーションが発生します。

### Control

| パラメーター | 別名 | 型      | デフォルト | 説明                                                                                                                             |
| ------------ | ---- | ------- | ---------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `--quiet`    | `-q` | boolean | `false`    | 標準エラー出力への進捗、概要、プロファイルの出力を抑制します。警告とエラーは引き続き出力されます。                               |
| `--profile`  |      | boolean | `false`    | 抽出に成功した後、Scope と名前空間ごとのローカル診断プロファイルを収集し、標準エラー出力に表示します。`--quiet` で抑制されます。 |

### Configuration File

| パラメーター      | 別名 | 型     | デフォルト | 説明                                                                                                                                                                                                                                      |
| ----------------- | ---- | ------ | ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--config <path>` | `-c` | string | —          | gitlode の設定ファイルへのパスです。指定すると設定に基づくデフォルト（`extraction`、`output`、`repository`、`runtime`）と、任意のプラグインによる情報付加（`extensions`）を使用できます。パスはカレントディレクトリを基準に解決されます。 |

`version: 1` の設定ルートの契約は次のとおりです。

- ルートオブジェクトには厳密な検証を適用します（`additionalProperties: false`）。
- 許可されるセクションは `extraction`、`output`、`repository`、`runtime`、`extensions` です。
- ルートやセクション内で未知のキーがあればユーザーエラーになります。
- `extensions` は任意ですが、指定する場合は空にできません。

優先順位は次のとおりです。

- スカラーとパスのデフォルトの優先順位は `CLI explicit value > config value > built-in default` です。
- CLI の `--ref` が一つでもあれば設定の `extraction.refs` を置き換えます（統合しません）。
- CLI の `--since-ref` または `--since-date` は設定の `extraction.range` 全体を置き換えます。
- ローテーションのしきい値はフィールド（`lines`、`size`）ごとに独立して解決します。
- プロファイルは `CLI --profile OR config runtime.profile` の場合に有効になります。

### Successful-Run Stderr Contract

`--quiet` が設定されておらず抽出が成功した場合、標準エラー出力は次の構成になります。

1. 該当する場合は、0 行以上の警告。
2. 3 段階の進捗履歴。

- `Preparing extraction`
- `Extracting history`
- `Finalizing output`

3. 項目をそろえた完了概要のブロック。
4. `--profile` が指定されている場合は、空行を 1 行挟んでProfile ブロックを表示します。テレメトリの表示契約で定義した汎用の Scope とソースで設定する名前空間の階層を使います。

TTY に応じたレンダリングは CLI の境界の責務です。`process.stderr.isTTY === true` の場合は chalk を使った色付けを行います（スピナー、完了マーク、段階ラベル、フィールドのキー、値、単位、ref、重要度バッジ）。`process.stderr.isTTY === false` の場合は装飾を無効にし、同じテキストを ANSI エスケープシーケンスなしで出力します。

スタイルのロールは出力上の役割を表し、状態には `active`、`success`、`warning`、`error`、段階名などのラベルには `label`、見出しには `h1`?`h4`、各種トークンにはそれぞれ `value`、`unit`、`reference`、`separator` を使います。`fieldLabel` は calls/total/avg など、薄く表示する固定ラベルです。`attributeName` は名前自体が情報を持つため独立したロールで、初期設定では既定の前景色を使い、装飾も余白もありません。属性値には引き続き `value` を使います。

ソース上の表示パラメーターは `src/presentation/styling.ts` の型付きテーブル `styleRules` にあります。各ロールには Chalk の `decorate` 関数と、左右それぞれの空白の数を非負整数で示す `padding` があります。余白はレイアウトの一部なので、装飾の有無を問わず装飾処理の前に適用します。ロールの背景にはその余白を含め、周囲のインデントや同じ階層の計測フィールドは含めません。現在、見出しには左右に空白を 1 つずつ入れます。

アプリケーションの概要と Profile のタイトルは `h1` ロールを共有し、Scope には `h2`、その直下には `h3`、さらにその下には `h4` を、名前空間とテレメトリ項目の両方で使います。色が示すのは構造上の階層で、成功や診断の重大度を表すものではありません。`h3` と `h4` の初期背景色は同系色のシアンと明るいシアンです。配色は出力全体を調整するためのソース上のパラメーターで、公開テーマ API ではありません。

表示の変更を試すには、ロールの `decorate` チェーン（例 `chalk.black.bgCyanBright` や `chalk.cyan.underline`）または `padding` を編集して `npm run build:dev` を実行し、ビルドした CLI を利用者のリポジトリで通常の `--profile`、ref/範囲、出力のオプションを指定して実行します。この編集にフォーマッターのロジックの変更は不要です。ビルドを繰り返す代わりに別の端末で `npm run build:watch` を使えますが、コンパイルが終わってから CLI を再実行してください。抽出は通常どおり行われ、指定した既存の出力ディレクトリに JSONL を書き込みます。人工的なプレビューは個々のロールには役立ちますが、実際のレポート全体のバランスまでは判断できません。

`createStyling(false)` は設定した余白を保ちながらすべての装飾を抑制します。エクスポートされる `plainStyling` オブジェクトはフォーマッター単体の呼び出しやテストで入力をそのまま返す基準であり、実際の CLI で装飾の有無を比較するには `createStyling(true)` と `createStyling(false)` を使う必要があります。実行時のテーマ設定、背景の検出、色の強制は導入しません。名前空間の深さはこのロールのパラメーター表とは別にソースで指定します。

`src/presentation/reporting/profile-layout.ts` の `profileLayout.namespaceDepth` を編集し、ドット区切りの先頭何区間を名前空間の階層とするかを設定します（非負の安全な整数、既定値 0）。既定の表示はフラットですが、今後の表示実験に使えるように名前空間によるグループ化の実装は残しています。反映するにはビルドして CLI を再実行します。0 では名前空間によるグループ化が無効になり、Scope 直下に項目の絶対名を出力します。残りの区間は観測行にまとめ、上限より短い名前では最後の名前空間の行に値を表示します。計測と診断のみの識別子には同じツリー構築方法を使います。名前空間の見出しも項目名も表示の深さだけで見出しスタイルが決まり、Scope の下では `[styling.h3, styling.h4]`、それより下では装飾も見出しの余白もありません。深さ 0 では項目に h3 を使い、深さ 1 では名前空間に h3、その子項目に h4 を使います。計測フィールド、属性、診断テキストにはそれぞれのロールを保ちます。インデントとルートのスラッシュは装飾に依存しません。これはソース上の調整用パラメーターで、実行時の CLI や設定ファイルの項目ではありません。

Profile のレイアウト実験では描画関数を直接変更することもでき、設定パラメーターで表現する必要はありません。`src/presentation/reporting/` では、`profile-renderer.ts` が Profile、Scope、Namespace、Observation、Attribute、Notice のテンプレート階層を担当します。`renderScope` は自身の見出し、scope の識別情報、通知、内容を担当します。名前空間の描画では、見出しと自身の計測値、配下の観測、子の名前空間の再帰的な描画を分けます。描画関数は `(sink, context, styling, options)` を受け取り、必要に応じてローカルオプションで深さ、表示名、属性の基点を渡します。`profile-data.ts` はグループ化、識別子の順序付け、診断との照合を担当し、`profile-values.ts` は値と診断テキストの整形を担当します。データ準備ではフラット表示と階層表示で同名の計測と診断をまとめる処理を共有します。観測名のブランド型は未加工の識別子を示すもので検証済みであることは示さず、エスケープ後の表示名は通常の文字列です。描画は読み取り専用のコレクションを使い、ツリー構築時の変更可能なデータは内部に留めます。レイアウトの実験でも識別と利用可否に関するこれらの契約を維持してください。

CLI は `writeLine` の sink（`TerminalSink` のうち使用する部分）を渡して `renderProfile` を呼び出し、描画結果全体を `string[]` として保持せず、同期的に行を出力します。グループ化には引き続き中間データの割り当てがあり、性能向上を実測したわけではありません。`formatProfileLines` は同じレンダラーを使ってプレビューやテスト用に行を集める薄いアダプターです。プレゼンターは最初の行を出力するときだけ進行中の進捗表示を閉じて区切りの改行を加え、空のレポートではどちらも行いません。描画と sink の例外は再出力やロールバックを行わずに伝播するため、最初の書き込み後にエラーが起きると端末にレポートの一部が残ることがあります。

`process.stderr.isTTY === true` の場合は、点字のスピナーを使って段階ごとの行をその場で更新します。

```text
⠋ Preparing extraction  0.3s
⠙ Extracting history  branch 2/3  commits 1542  records 3108  1.2MB  8.5s
⠹ Finalizing output  0.8s
```

その場で更新されるのは進行中の行だけです。段階が完了すると、スピナーを除去し、その列に末尾のスペース付きで完了マーク `✓` を置きます。

```text
✓ Preparing extraction  0.3s
✓ Extracting history  branch 3/3  commits 1542  records 3108  1.2MB  8.5s
✓ Finalizing output  0.8s
```

計測値は空白なしで数値と単位をつなげた `number+unit` 形式で表します（例 `1.2MB`、`8.5s`、`12.34ms`）。数値は本文として扱い、既定の前景色で装飾のない `value` ロールを使い、単位の接尾辞は薄く表示します。

抽出の行は常に、スピナーまたは完了マーク、段階ラベル、ブランチの位置、`commits traversed`、`records written`、読みやすい形式の `bytes written`、経過時間の順に表示します。準備と最終処理の行では、処理中はスピナーまたは完了マークと経過時間のみを表示します。

`process.stderr.isTTY === false` の場合、CLI は段階の稼働状況を示す UI を完全に抑制し、警告と最終概要のブロックのみを出力します。この非 TTY 時の動作は意図したものであり、フォールバックのエラーとしては扱いません。

その場で更新されるのは現在進行中の段階の行だけです。完了した段階の行は表示されたままです。意味のあるカウンターの値が変わらない場合でも、処理中のすべての段階で、動作中であることを示す必要があります。フェーズ 7 ではその表示として `spinner + elapsed` を選択し、段階が実行中である間、画面更新の間隔を最大 `1s` とします。

処理が定常的に進んでいる間は進行中の段階の行を最大で毎秒 1 回更新し、段階の切り替え、意味のある進捗の変化、警告後の再描画、最終完了時には直ちに更新します。

したがって、`Preparing extraction` と `Finalizing output` も、定量的なカウンターを表示しなくても進行中は更新されます。

`Extracting history` の行には次のフィールドがこの順序で表示されます。

- スピナーの表示と段階ラベル
- `branch <current>/<total>`
- `commits traversed`
- `records written`
- 読みやすい形式の `bytes written`
- `elapsed`

`Preparing extraction` と `Finalizing output` の行は、処理中にスピナー、段階ラベル、経過時間を表示します。

警告の行には、TTY と非 TTY のどちらでも `[WARN] ` が先頭に付きます。TTY モードではバッジを `chalk.yellow.bold` で装飾し、メッセージ本文はデフォルトの前景色で表示します。

デフォルトの完了概要のブロックでは、フィールドの順序は次のとおりです。

- `Records written`
- `Commits traversed`
- `Files created`
- `Bytes written`
- `Elapsed time`
- `Refs`

項目をそろえた完了概要のブロックの正規のレイアウトは次のとおりで、レコードが 0 件の成功時にも適用します。

```text
Extraction complete
  Records written   : 3108
  Commits traversed : 1542
  Files created     : 524
  Bytes written     : 1.2MB
  Elapsed time      : 8.5s
  Refs              : main, develop
```

デフォルトの概要は、引き続きプロファイリング出力と分かれています。Profile の計測値と収集に関する通知は通常の成功時の概要には含めません。

警告によってその場で更新中の進捗行が中断されたら、警告を独立した行に出力した後で、進行中の段階の行を再描画します。

---

## Mutual Exclusion Rules

次の組み合わせは無効で、処理を始める前に明確なエラーメッセージを出す必要があります。

| 組み合わせ                                            | エラーメッセージ                                            |
| ----------------------------------------------------- | ----------------------------------------------------------- |
| `--since-ref` + `--since-date`                        | `--since-ref and --since-date cannot be used together`      |
| `--incremental` + `--since-ref`                       | `--since-ref cannot be used with --incremental`             |
| `--incremental` + `--since-date`                      | `--since-date cannot be used with --incremental`            |
| `--incremental` を指定せずに `--missing-state` を指定 | `--missing-state is only valid with --incremental`          |
| `--incremental` を指定し、`--state` を省略            | `--state is required when using --incremental`              |
| 設定の `extraction.range` + `--incremental`           | `Config extraction.range cannot be used with --incremental` |

スナップショットモード（`--incremental` なし）では `--state` と `--since-*` の併用が **可能** です。この場合、`--state` は記録の書き込み先としてのみ使い、`--since-*` は独立して抽出範囲を制御します。

---

## Validation Rules

抽出とファイル出力を始める前に、すべての検証を完了する必要があります。検証は 5 段階で進みます。

1. **CLI の形式と排他条件** — ファイルは読み込みません（`--missing-state` の値、CLI の排他条件、数値の形式、CLI の `--since-date` における ISO 8601 の検証）。
2. **設定の読み込みとスキーマの検証**（`--config` を指定した場合のみ）— JSON を読み込み、厳密な `version: 1` のスキーマを検証し、設定ファイル基準の相対パスを正規化します。
3. **CLI と設定の統合および競合チェック** — 有効な ref、範囲、プロファイル、出力、リポジトリ、ローテーションを解決し、有効な ref の必須条件を確認し、設定上の範囲と増分モードの指定が競合する場合は直ちに失敗します。
4. **ファイルシステム** — `<repository-path>`、有効な出力ディレクトリ、`--state` の親ディレクトリの存在を確認し、増分モードでは状態ファイルの存在を確認します。
5. **Git** — リポジトリの同一性（最初の有効な ref で `resolveRef`）、リポジトリのオブジェクト形式の互換性を確認し、有効な `since-ref` を解決し、状態ファイルの内容（JSON 構造、`version`、`repositoryPath` の一致）を検証します。

**検証段階 2 — 増分モードにおける状態ファイルの存在確認**

- `--incremental` が指定され、状態ファイルが存在しない場合の動作は次のとおりです。
  - `--missing-state error`（未指定時のデフォルト）では、終了コード 1 で終了します。
  - `--missing-state snapshot` では、標準エラー出力に警告を出し、フォールバックフラグを設定します（範囲の絞り込みを行わないスナップショットとして動作します）。

| 条件                                          | 段階 | エラー                                                                                                  |
| --------------------------------------------- | ---- | ------------------------------------------------------------------------------------------------------- |
| `<repository-path>` が存在しない              | 2    | `Repository not found: <path>`                                                                          |
| `<repository-path>` が Git リポジトリではない | 5    | `Not a Git repository: <path>`                                                                          |
| CLI と設定の統合後に有効な ref がない         | 3    | `At least one --ref must be specified`                                                                  |
| `--missing-state` の値が無効                  | 1    | `--missing-state must be "error" or "snapshot"`                                                         |
| 有効な出力ディレクトリが存在しない            | 4    | `Output directory not found: <path>`                                                                    |
| `--state` の親ディレクトリが存在しない        | 4    | `Parent directory for state file not found: <dir>`                                                      |
| `--since-date` が有効な ISO 8601 形式ではない | 1    | `Invalid date format for --since-date. Expected ISO 8601 (e.g. 2024-01-01T00:00:00Z)`                   |
| 有効な `since-ref` がリポジトリにない         | 5    | `Ref not found: <ref>`                                                                                  |
| `--rotate-lines` が正の整数ではない           | 1    | `--rotate-lines must be a positive integer`                                                             |
| `--rotate-size` の形式が無効                  | 1    | `--rotate-size must be a positive integer (bytes) or an integer with suffix K, M, or G (e.g. 500M, 1G)` |
| `--rotate-size` の値が範囲外                  | 1    | `--rotate-size must be between 1048576 and 68719476736 bytes`                                           |
| 設定の `extraction.range` + `--incremental`   | 3    | `Config extraction.range cannot be used with --incremental`                                             |
| リポジトリのオブジェクト形式がサポート外      | 5    | `Unsupported repository object format: <format>. Supported formats: <supported-list>.`                  |
| 状態ファイルの `repositoryPath` が一致しない  | 5    | `State file was created for a different repository: <recorded-path>`                                    |

---

## Exit Codes

| コード | 意味                                              |
| ------ | ------------------------------------------------- |
| `0`    | 成功                                              |
| `1`    | ユーザーエラー（無効な引数、検証の失敗）          |
| `2`    | 実行時エラー（I/O の失敗、予期しない Git エラー） |

---

## Usage Examples

```bash
# Snapshot extraction of main branch (default mode — no flag needed)
gitlode --ref main ./my-repo
gitlode -r main ./my-repo

# Multiple branches, custom output dir
gitlode -r main -r develop -o ./output ./my-repo

# Snapshot with state recording (for later incremental runs)
gitlode --ref main --state ./gitlode-state.json ./my-repo

# Incremental run using state file
gitlode --incremental --ref main --state ./gitlode-state.json ./my-repo
gitlode --incremental -r main -s ./gitlode-state.json ./my-repo

# Incremental with auto-initialization on first run (fall back to full snapshot if no state)
gitlode --incremental -r main -s ./gitlode-state.json --missing-state snapshot ./my-repo

# Snapshot from a release tag (extract only commits after v1.0)
gitlode --ref main --since-ref v1.0 ./my-repo

# Snapshot from a release tag with state recording
gitlode -r main -r develop --since-ref v1.0 -s ./gitlode-state.json ./my-repo

# Time-based snapshot
gitlode --ref main --since-date 2024-01-01T00:00:00Z ./my-repo

# File-granularity output (one record per changed file per commit)
gitlode --per-file -r main ./my-repo

# Successful-run profiling output on stderr
gitlode --profile -r main ./my-repo

# With file rotation (plain bytes or human-readable suffix)
gitlode -r main --rotate-lines 10000 --rotate-size 104857600 ./my-repo
gitlode -r main --rotate-lines 10000 --rotate-size 100M ./my-repo
```

---

## CLI Framework

**[commander](https://github.com/tj/commander.js)** — v0.4.1 時点で採用され、使用されています（citty から移行しました）。TypeScript に対応し、レガシーなオーバーヘッドがなく、厳密モードでの未知のオプション検出と繰り返し指定できるオプションを標準でサポートします。

---

## Unknown Option Behavior

未知のオプション（コマンド定義に登録されていないフラグ）は、gitlode では **実行を中止するエラー** です。この動作は一般的な CLI の慣例と、未知のオプションを致命的エラーとする Git 自体の方針に沿っています。

### Error output

```
Unknown option: --<flag>
```

標準エラー出力に書き込みます。既存のユーザーエラーメッセージの形式に合わせて、`"error:"` や `"fatal:"` のプレフィックスは付きません。

### Exit code

ほかのユーザー入力の検証エラーと同様に `1` です。

### Scope of the check

次の値は未知のオプションとして **扱いません**。

- `--`（オプションの解析を終了し、`--` の後のトークンは位置引数として扱います）
- 位置引数の `<repository-path>`
- 認識されるオプションの値（例 `--ref main` の `main`）
- 認識されるオプションの繰り返し指定（例 `--ref main --ref develop`）
- 短い別名の形式（`-r`、`-o`、`-s`、`-q`）

### Interaction with `--quiet`

未知のオプションのエラーは `--quiet` でも **抑制されません**。`--quiet` を指定したときに入力ミスが通知されないと、最も診断しにくい失敗になります。

### Typo suggestion

編集距離のヒューリスティック（最も近い既知のオプション名を提案する機能）は **実装されていません**。ロードマップ上の今後の項目として保留されています。

---

## Implementation Notes

### Module responsibilities

- `src/cli/command-definition.ts` は、モジュールレベルの Commander の `program` と、すべての引数、オプション、ヘルプグループ、ヘルプテキストのメタデータを管理します。
- `src/cli/option-schema.ts` は、Commander が解析したオプションの形を検証し、`config` がエクスポートする日時とサイズの構文とローテーションの上限・下限を再利用します。
- `src/cli/parse-options.ts` は、Commander を呼び出し、Commander や Zod の失敗とヘルプまたはバージョン表示による終了を初期化処理の結果に変換します。
- `src/cli/resolve-invocation.ts` は、設定を読み込み、CLI と設定の優先順位および競合ルールを適用し、初期化処理の有効な入力を生成します。
- `src/cli/filesystem-preflight.ts` は、有効な設定が決まった後で、リポジトリ、出力、状態のパスを検証して解決します。

設定のローダーは設定側が管理する診断を返します。`resolve-invocation.ts` だけが、その診断を CLI のユーザーエラーによる終了結果に変換します。

### `--ref` / `-r` repeatable option

commander はアキュムレーターのパターンを使い、オプションの繰り返し指定を標準で処理します。

```typescript
.option('-r, --ref <ref>', 'description', (val, prev: string[]) => [...prev, val], [])
```

結果の値は `string[]` です。`process.argv` を手動で事前に走査する必要はありません。
