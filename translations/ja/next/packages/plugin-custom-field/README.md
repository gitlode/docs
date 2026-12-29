---
sourceSha256: "ea29303e65c9981db76556e38c24c3c2ef8fdae1cea615facee531d30e811137"
---

# @gitlode/plugin-custom-field

静的なカスタムフィールドを gitlode の各出力レコードの `extensions["custom-field"]` に追加します。

このプラグインは、セッションにラベルを付けるためのシンプルで実用的なツールです。
典型的な用途として、ブランチ、環境、実行 ID などのパイプラインのメタデータを抽出結果に付加することが挙げられます。

## Installation

```bash
npm install -g @gitlode/plugin-custom-field
```

## Usage

`--config` で gitlode を設定します。

```json
{
  "version": 1,
  "extensions": {
    "custom-field": {
      "entrypoint": "@gitlode/plugin-custom-field",
      "config": {
        "value": {
          "branch": "develop",
          "run_id": 20260526,
          "is_backfill": false,
          "notes": null
        }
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
    "custom-field": {
      "branch": "develop",
      "run_id": 20260526,
      "is_backfill": false,
      "notes": null
    }
  }
}
```

## Configuration

このプラグインの `config` 値のスキーマを示します。

```json
{
  "value": "<string|number|boolean>"
}
```

または

```json
{
  "value": {
    "<fieldName>": "<string|number|boolean|null>"
  }
}
```

次のルールが適用されます。

- `value` は必須で、次のいずれかである必要があります。
  - スカラー値（`string`、有限の `number`、または `boolean`）
  - 1 件以上のエントリを含むオブジェクト
- フィールド名は `^[A-Za-z_][A-Za-z0-9_-]*$` に一致する必要があります。
- フィールド値には JSON のスカラー値（`string`、`number`、`boolean`、`null`）のみを指定できます。
- 数値は有限である必要があります（`NaN`、`Infinity`、`-Infinity` は拒否されます）。

## Notes on Numeric Values

このプラグインは解析済みの JSON 値をそのまま書き込みます。
JSON のパースやシリアライズを経ると、一部の数値リテラルでは元の表記が維持されない場合があります（たとえば、IEEE-754 の安全な範囲を超える整数、指数表記、小数部末尾のゼロなどです）。

元の表記を厳密に維持する必要がある場合（たとえば外部 ID）には、文字列を使用してください。

## Compatibility

対応する gitlode のバージョン範囲は、[`package.json`](package.json) の `peerDependencies.gitlode` で宣言されています。
実行中の gitlode のバージョンがこの範囲を満たさない場合、gitlode は警告を出して処理を続行します。

## License

[MIT](LICENSE)

## Changelog

[変更履歴](CHANGELOG.md)
