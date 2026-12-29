---
sourceSha256: "37f0aae3b3535d05d4031b6a0cdd6044ed17847d288e27777c163e3a057a16d9"
---

# @gitlode/plugin-conventional-commits

[conventional-commits-parser](https://www.npmjs.com/package/conventional-commits-parser) でコミットメッセージを解析し、解析結果を gitlode の各出力レコードの `extensions["conventional-commits"]` に書き込みます。

このプラグインはコミット単位のファクトとファイル変更単位のファクトの両方に元コミットのコミットメッセージを使うため、どちらのレコード型でも同じ解析済みペイロードを利用できます。

## Installation

```bash
npm install -g @gitlode/plugin-conventional-commits
```

## Usage

`--config` で gitlode を設定します。

```json
{
  "version": 1,
  "extensions": {
    "conventional-commits": {
      "entrypoint": "@gitlode/plugin-conventional-commits"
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
    "conventional-commits": {
      "merge": null,
      "revert": null,
      "header": "feat(parser): add plugin docs",
      "body": "Expand README and CHANGELOG.",
      "footer": "Refs: #123",
      "notes": [],
      "mentions": [],
      "references": [
        {
          "raw": "Refs: #123",
          "action": null,
          "owner": null,
          "repository": null,
          "prefix": "#",
          "issue": "123"
        }
      ],
      "type": "feat",
      "scope": "parser",
      "subject": "add plugin docs"
    }
  }
}
```

ペイロードの詳細な構造は、上流の `conventional-commits-parser` の結果に従います。
よく使われるフィールドには `type`、`scope`、`subject`、`body`、`footer`、`notes`、`mentions`、`references` があります。

例えば、`fix: #1 Fixes #2` からは 2 件の参照が得られます。アクション `Fixes` が付くのは 2 件目だけです。`#general` のようなラベルは issue への参照に数えません。パーサーの更新により、過去のコミットを再抽出したときにこれらの結果が変わることがあります。

例えば、`fix: #1 Fixes #2` からは 2 件の参照が得られます。アクション `Fixes` が付くのは 2 件目だけです。`#general` のようなラベルは issue への参照に数えません。パーサーの更新により、過去のコミットを再抽出したときにこれらの結果が変わることがあります。

## Configuration

このプラグインには固有の設定項目はありません。

`config` は丸ごと省略できます。

```json
{
  "version": 1,
  "extensions": {
    "conventional-commits": {
      "entrypoint": "@gitlode/plugin-conventional-commits"
    }
  }
}
```

## Compatibility

対応する gitlode のバージョン範囲は、[`package.json`](package.json) の `peerDependencies.gitlode` で宣言されています。
実行中の gitlode のバージョンがこの範囲を満たさない場合、gitlode は警告を出して処理を続行します。

## License

[MIT](LICENSE)

## Changelog

[変更履歴](CHANGELOG.md)
