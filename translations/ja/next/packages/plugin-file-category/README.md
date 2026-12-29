---
sourceSha256: "72499d13f3d8105c2c60f32ed799f7ab959638f7c552d5cd863bd85eab8556de"
---

# @gitlode/plugin-file-category

リポジトリ内のパスを使って、ファイルの変更を独自に定義したカテゴリに分類します。設定した各名前空間は、ドメインや役割などの分類軸を 1 つ表し、ファイルの変更ごとに最大 1 つのカテゴリを出力します。

## Installation

gitlode の設定ファイルと同じディレクトリにプラグインをインストールします。

```bash
npm install gitlode @gitlode/plugin-file-category
```

このプラグインには Node.js 22 以降が必要です。対応する gitlode のバージョンは、[`package.json`](package.json) の `peerDependencies.gitlode` を参照してください。

## Configuration and output

以下を `gitlode.config.json` として保存します。同じパッケージを 2 回登録し、それぞれに順序付きのルールの配列を指定しています。名前空間ごとに最後に一致したルールが優先されます。

```json
{
  "version": 1,
  "extensions": {
    "domain": {
      "entrypoint": "@gitlode/plugin-file-category",
      "config": {
        "rules": [
          { "pattern": "src/api/**", "value": "api" },
          { "pattern": "src/shared/**", "value": "shared" }
        ]
      }
    },
    "role": {
      "entrypoint": "@gitlode/plugin-file-category",
      "config": {
        "rules": [
          { "pattern": "*", "value": "other" },
          { "pattern": "src/**", "value": "production" },
          { "pattern": "tests/**", "value": "test" },
          { "pattern": "*.test.ts", "value": "test" }
        ]
      }
    }
  }
}
```

```bash
npm exec -- gitlode --per-file -r main --config ./gitlode.config.json ./my-repo
```

| 変更されたファイル      | `extensions.domain` | `extensions.role` |
| ----------------------- | ------------------- | ----------------- |
| `src/api/users.ts`      | `"api"`             | `"production"`    |
| `src/api/users.test.ts` | `"api"`             | `"test"`          |
| `tests/api/users.ts`    | `null`              | `"test"`          |
| `.gitignore`            | `null`              | `"other"`         |

最初の `role` ルールは、ドットファイルを含むすべてのファイル名に `"other"` を割り当てます。後続のルールがこれを上書きします。最初のルールを削除すると、`.gitignore` の `extensions.role` は `null` になります。

優先されたルールの文字列が指定どおりに出力されます。一致しない場合やコミットレコードの場合、gitlode はその名前空間に `null` を書き込みます。追加、変更、削除のいずれでも、ルールはファイル変更の fact にあるパスを使い、チェックアウト先に存在しない削除済みのパスも対象にします。

各プラグインの設定は `rules` 配列を持つオブジェクトでなければなりません。空の配列を指定すると、すべての fact をスキップします。各ルールには、空でない文字列 `pattern` と空でない文字列 `value` が必要です。未知のフィールド、閉じていない角括弧の文字クラス、降順の範囲、未知の POSIX 文字クラス、末尾に単独で残ったエスケープ文字は初期化エラーになります。複数のルールで同じラベルを割り当てられます。

## Path patterns

パターンには、抽出対象リポジトリのルートにある単一の `.gitattributes` と同じ照合規則を使います。ルールはプラグインの JSON 設定に記述してください。設定ファイルの場所や CLI の作業ディレクトリにかかわらず、抽出対象リポジトリが照合の起点を決めます。区切りには `/` を使います。どの OS でも大文字と小文字を区別します。

- `/` を含まないパターンは、階層の深さを問わずベース名全体と照合します。`package.json` は `package.json` と `tools/package.json` の両方に一致します。`/` を含むパターンはリポジトリからの相対パス全体と照合するため、`/package.json` はルートに適用され、`src/api/**` は `/src/api/**` と同じ意味です。
- `*` はパスの 1 区間内の 0 バイト以上、`?` は 1 バイト、角括弧の文字クラスは 1 バイトに一致します。文字クラスには `[abc]`、`[0-9]`、`[!a]`、`[[:digit:]]` などの形式が使えます。Git は UTF-8 のバイト単位で照合するため、`???.ts` は `猫.ts` に一致します。ワイルドカードは先頭のドットにも一致します。
- 区間全体が 2 個以上のアスタリスクで構成されている場合、複数のディレクトリにまたがって一致できます。`**/file.ts` と `src/**/file.ts` では、途中に任意の数のディレクトリを挟むことができ、挟まなくても構いません。`src/**` は `src` 以下のすべてのファイルに一致します。`ab**cd` のような並びはパスの 1 区間内で一致します。例えば、現在の Git の動作では、`a/b**/*` に一致するには該当ディレクトリの下にファイルが必要です。Git 2.47.3 ではこのパターンは `a/b` 自体にも一致します。
- バックスラッシュはパターン内の次の文字をエスケープします。JSON では、`[slug]` というディレクトリには `"app/\\[slug\\]/**"`、`!` で始まるベース名には `"\\!important"` を使います。通常のパターンでは波括弧と丸括弧は文字どおりに扱います。
- ディレクトリのルールは `/**` で終えてください。末尾の `/` は無効です。ルート直下のディレクトリには `api/**`、任意の深さの `api` というディレクトリには `**/api/**` を使います。先頭の `!` はエスケープしないと無効です。

照合規則の詳細は Git のマニュアルを参照してください。
[Git の属性](https://git-scm.com/docs/gitattributes)、[Git のパスパターン](https://git-scm.com/docs/gitignore)

## Which plugin should I use?

ファイルの変更について何を知りたいですか？どちらのプラグインもファイル名で分類でき、ユーザーが設定を指定できます。

| 分析したいこと                                 | 選び方                                                                                                                                                              |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| どの言語や形式が変わりましたか？               | file-type を使います。組み込みの対応表で一般的なベース名と接尾辞を認識します。独自形式には対応付けを追加してください。                                              |
| この変更はどのドメインや役割に属しますか？     | file-category を使います。ファイル名とディレクトリ構成を使ってプロジェクトで定義したカテゴリを表します。                                                            |
| テストで TypeScript がどれだけ変わりましたか？ | 別々の名前空間で両方を使います。`src/api/users.test.ts` に対し、file-type は `{"name":"TypeScript"}` を出力でき、file-category は `role` に `"test"` を出力します。 |

どちらも `package.json` を `"npm package manifest"` と識別できます。file-type にはこのベース名の対応付けが含まれています。file-category では `{ "pattern": "package.json", "value": "npm package manifest" }` を使えます。ファイルの種別を識別するには file-type を選びます。`package.json` と `scripts/**` などのパスをプロジェクト内の役割 `"tooling"` にまとめるには、file-category で両方のパターンにその値を割り当てます。file-type の構文と優先順位の詳細はドキュメントを参照してください。
[file-type の README](https://github.com/gitlode/gitlode/blob/main/packages/plugin-file-type/README.md)

[MIT ライセンス](LICENSE) · [変更履歴](CHANGELOG.md)
