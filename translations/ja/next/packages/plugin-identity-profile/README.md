---
sourceSha256: "8a9e429408ef9cdf21147f60d4cdd8950b6f599e0a7c9a90d66e5053d15ea351"
---

# @gitlode/plugin-identity-profile

識別情報の正規化とプロファイルの拡充を行う gitlode 公式プラグインパッケージです。

このプラグインは、設定に直接記述したマッピングのマスターテーブルを使って出力される `author` と `committer` の識別情報を書き換え、後続の分析に使う追加のプロファイル属性も必要に応じて付加できます。

## Installation

```bash
npm install -g @gitlode/plugin-identity-profile
```

## Usage

`--config` で gitlode を設定します。

```json
{
  "version": 1,
  "extensions": {
    "identity-profile": {
      "entrypoint": "@gitlode/plugin-identity-profile",
      "config": {
        "attributeFields": ["team", "costCenter"],
        "profileMappings": [
          {
            "matchEmail": "author@example.com",
            "name": "Author Canonical",
            "email": "author.canonical@example.com",
            "team": "platform",
            "costCenter": 42
          },
          {
            "matchName": "Committer Alias",
            "name": "Committer Canonical",
            "email": "committer.canonical@example.com",
            "team": "ops"
          }
        ]
      }
    }
  }
}
```

gitlode を実行します。

```bash
gitlode -r main --config ./gitlode.config.json ./my-repo
```

出力される各レコードには次の内容が含まれます。

```json
{
  "extensions": {
    "identity-profile": {
      "author": {
        "name": "Author Canonical",
        "email": "author.canonical@example.com",
        "attributes": {
          "team": "platform",
          "costCenter": 42
        }
      },
      "committer": {
        "name": "Committer Canonical",
        "email": "committer.canonical@example.com",
        "attributes": {
          "team": "ops"
        }
      }
    }
  }
}
```

一方がマッピングのどの行にも一致しない場合、その側は入力の `name` と `email` をそのまま出力します。

## Configuration

このプラグインの `config` 値のスキーマを示します。

```json
{
  "debug": false,
  "attributeFields": ["team", "costCenter"],
  "profileMappings": [
    {
      "matchEmail": "author@example.com",
      "matchName": "Author Alias",
      "name": "Author Canonical",
      "email": "author.canonical@example.com",
      "team": "platform",
      "costCenter": 42
    }
  ]
}
```

次のルールが適用されます。

- `profileMappings` は必須で、1 行以上を含む必要があります。
- 各行には、空でない `name` と `email` の値を定義する必要があります。
- 各行には、有効な照合条件 `matchEmail` または `matchName` の少なくとも一方を定義する必要があります。
- `matchEmail` と `matchName` は、元の値を使って完全一致で照合します。まず `matchEmail` で照合し、メールアドレスの一致が見つからない場合に限って `matchName` を使います。
- `matchEmail` または `matchName` の空文字列と `null` は、指定なしとして扱います。
- `attributeFields` は省略できます。省略すると `[]` として扱われ、カスタム属性は出力されません。
- 属性値には `string`、`number`、`boolean`、`null` を指定できます。
- 予約済みのフィールド名は `matchEmail`、`matchName`、`name`、`email` で、これらを `attributeFields` に含めてはいけません。
- 予約済みでも `attributeFields` にも記載されていない未知の行フィールドは無視され、`init()` の実行時にフィールド名ごとに 1 回警告が出ます。
- `matchEmail` や `matchName` の値は重複していても構いません。最初に一致した行が採用され、重複するキーについてプラグインは `init()` の実行時に警告を出します。

## Debug Output

出力する各側に `_debug` メタデータを含めるには、`debug: true` を設定します。

```json
{
  "extensions": {
    "identity-profile": {
      "author": {
        "name": "Author Canonical",
        "email": "author.canonical@example.com",
        "_debug": {
          "source": "master",
          "matchedBy": "email"
        }
      },
      "committer": {
        "name": "Committer Alias",
        "email": "committer@example.com",
        "_debug": {
          "source": "input"
        }
      }
    }
  }
}
```

`debug` が有効な場合にのみ `_debug` を出力します。

## Diagnostics

このプラグインは `init()` の実行時に設定を検証します。

- 致命的な設定の問題は、gitlode のプラグインランタイムの `error()` チャネルで報告され、その後、初期化が失敗します。
- 未知のフィールドや照合キーの重複など、許容される問題は `warn()` で報告され、抽出が続行されます。

## Compatibility

対応する gitlode のバージョン範囲は、[`package.json`](package.json) の `peerDependencies.gitlode` で宣言されています。
実行中の gitlode のバージョンがこの範囲を満たさない場合、gitlode は警告を出して処理を続行します。

## License

[MIT](LICENSE)

## Changelog

[変更履歴](CHANGELOG.md)
