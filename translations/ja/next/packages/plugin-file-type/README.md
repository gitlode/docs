---
sourceSha256: "e0bc603ad0eeb424cbecaecc761546ccfd58dadf29a1a1e329676e79bdd2a8d6"
---

# @gitlode/plugin-file-type

ファイル種別を分類するための gitlode 公式プラグインパッケージです。

このプラグインは、ファイルパスから得られるファイル種別の情報を gitlode のファイルごとのレコードに追加します。コミット単位の出力にはこのプラグインが分類に使うファイルパスの情報が含まれないため、`--per-file` と併用することを想定しています。

このプラグインの対象は、ファイルパスのシグネチャに基づいて機械的に判定できるファイル種別に限られます。ソースとテストの区別、アーキテクチャ上のドメイン、所有者など、解釈を要する事項は分類しません。

## Installation

```bash
npm install -g @gitlode/plugin-file-type
```

## Usage

`--config` で gitlode を設定します。

```json
{
  "version": 1,
  "extensions": {
    "file-type": {
      "entrypoint": "@gitlode/plugin-file-type"
    }
  }
}
```

ファイルごとの出力を有効にして gitlode を実行します。

```bash
gitlode -r main --per-file --config ./gitlode.config.json ./my-repo
```

各レコードの出力例です。

```json
{
  "extensions": {
    "file-type": {
      "name": "TypeScript"
    }
  }
}
```

## Configuration

デフォルトで適用されるプラグイン設定です。

```json
{
  "debug": false,
  "ruleSets": ["common"],
  "mappings": {},
  "unknownPolicy": "emit"
}
```

対応する設定フィールドは以下のとおりです。

- `debug`: 省略可能な真偽値です。デフォルトは `false` です。
- `ruleSets`: 省略可能な文字列の配列です。V1 では `"common"` のみをサポートします。デフォルトは `["common"]` です。
- `mappings`: パスのシグネチャを空でないファイル種別名に対応付ける、省略可能なオブジェクトです。
- `unknownPolicy`: 省略可能な文字列で、`"emit"` または `"skip"` を指定できます。デフォルトは `"emit"` です。

設定は以下のルールで検証されます。

- トップレベルに未知の設定フィールドがある場合は、致命的な設定エラーになります。
- `ruleSets` に重複する値がある場合は無効です。
- マッピングに不正なシグネチャを指定すると無効になります。

### Mapping Key Syntax

`mappings` は、サフィックスとベース名の照合に同じオブジェクトを使います。

- `*.` で始まるキーはサフィックスのマッピングです。
- `*.` で始まらないキーはベース名の完全一致マッピングです。
- 一般的な glob 構文には対応していません。
- 複合サフィックス（例 `*.d.ts`）に対応しています。
- ドットで始まるベース名もキーに使えます（例 `.gitignore`、`.config.json`、`.ts`）。

設定例です。

```json
{
  "mappings": {
    "*.vue": "Vue",
    "*.d.ts": "TypeScript",
    "Dockerfile": "Dockerfile",
    ".config.json": "Tool config"
  }
}
```

### Matching Semantics

照合の優先順位は以下のとおりです。

1. ユーザー定義のベース名マッピング
2. ユーザー定義のサフィックスマッピング
3. 組み込みのベース名マッピング
4. 組み込みのサフィックスマッピング
5. 種別が不明な場合の処理

以下のルールも適用されます。

- ベース名の照合では大文字と小文字を区別します。
- サフィックスの照合では大文字と小文字を区別しません。
- 複数のサフィックスに一致する場合は、最も長いサフィックスが優先されます。
- ファイルの削除は、追加や変更と同じルールで分類されます。

### Built-In Rule Set

V1 が提供する組み込みルールセットは、`common` の 1 種類です。

`common` は、広く使われている言語、形式、アーカイブ、リポジトリ内のファイル名のマッピングをまとめた実用的なルールセットです。マッピングの全一覧は `src/rule-sets.ts` にあり、ソース内のコメントで保守用のカテゴリごとに区分されています。

`common` のマッピング例です。

- `*.ts` -> `TypeScript`
- `*.json` -> `JSON`
- `package.json` -> `npm package manifest`
- `.gitignore` -> `Git ignore file`

複数の種別に該当しやすいシグネチャは V1 では意図的に省いており、必要に応じて後から追加できます。

### Unknown Handling

- `unknownPolicy: "emit"`（デフォルト）は `{ "name": "Unknown" }` を出力します。
- `unknownPolicy: "skip"` ではプラグインが `skip` を返すため、gitlode はこの名前空間に `null` を出力します。

### Debug Output

`debug: true` の場合、プラグインは `_debug` メタデータを追加します。

```json
{
  "name": "TypeScript",
  "_debug": {
    "source": "common",
    "matched": "*.ts"
  }
}
```

`source` が取る値は以下のとおりです。

- `common`: 組み込みルールセットに一致
- `plugin-config`: ユーザー定義のマッピングに一致
- `unknown`: 種別不明

### Commit Facts

コミットの fact（`fact.type === "commit"`）に対して、プラグインは常に `skip` を返します。

## Compatibility

対応する gitlode のバージョン範囲は、[`package.json`](package.json) の `peerDependencies.gitlode` で宣言されています。
実行中の gitlode のバージョンがこの範囲を満たさない場合、gitlode は警告を出して処理を続行します。

## License

[MIT](LICENSE)

## Changelog

[変更履歴](CHANGELOG.md)
