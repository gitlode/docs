---
sourceSha256: "8c00744e695c4c451028da606b98d9940f22221c1d20a780405c3fa8ea099e1a"
---

# @gitlode/plugin-assay-metrics

開発活動のヒューリスティックな指標を提供する gitlode 公式プラグインです。

このプラグインは gitlode のファイル単位のレコードに assay metrics を付加します。

Assay metrics は差分データから算出するヒューリスティックな指標です。
開発者の労力やコードの価値について絶対的な正解を示すものではありませんが、作成者、期間、リポジトリをまたいで集計すると、開発活動の傾向を見つける手がかりとなる定量的なシグナルを提供します。

これらの指標は、ある時点の絶対値として解釈するよりも、時系列やリポジトリ間で比較することを想定しています。

## Installation

```bash
npm install -g @gitlode/plugin-assay-metrics
```

## Usage

`--config` で gitlode を設定します。

```json
{
  "version": 1,
  "extensions": {
    "assay-metrics": {
      "entrypoint": "@gitlode/plugin-assay-metrics"
    }
  }
}
```

ファイル単位の出力を有効にして gitlode を実行します。

```bash
gitlode -r main --per-file --config ./gitlode.config.json ./my-repo
```

各レコードの出力例です。

```json
{
  "extensions": {
    "assay-metrics": {
      "delta": -5,
      "churn": 25,
      "net-change": 15
    }
  }
}
```

## Measures

このセクションの指標はすべて、ファイル単位の `addition` と `deletion` の行数から計算し、gitlode のファイル単位のレコードに付加します。

### delta

```
delta = additions - deletions
```

追加行数と削除行数の符号付きの差です。
正の値は増加を、負の値は減少を示します。
この指標は増減の方向を反映するため、大規模に書き換えても、追加行数と削除行数が同じなら `delta` はゼロになります。

### churn

```
churn = additions + deletions
```

追加行数と削除行数を相殺せずに合計した、変更対象の総行数です。
`delta` と違って `churn` では書き換えが相殺されず、追加行数と削除行数が同じファイルでも `churn` はゼロ以外となり、正味の行数が変わらなくても作業があったことを示します。

### net-change

```
net-change = max(additions, deletions)
```

書き換え時に `churn` で起こり得る二重計上を避けながら、意図的なコード変更の規模を概算するためのヒューリスティックな指標です。
この指標は、単一コミット内の同じファイルでの追加と削除は無関係な変更よりも関連する作業に由来する可能性が高く、その前提では追加と削除が重なる部分は二つの別個の作業ではなく同じ作業を表す、という仮定に基づきます。

`net-change` は、同じ規模の追加のみ、削除のみ、書き換えを区別せず、三つとも同等の作業量として扱います。
これは意図的な単純化であり、コードの価値や正しさをモデル化するものではありません。

### Interpreting these measures together

`delta`、`churn`、`net-change` は同じ量を求める別の式ではなく、何を「作業」と見なすかについて異なる仮定を表し、単独ではなく併せて読むことを想定しています。
値の乖離そのものが手がかりになる場合もあり、たとえば `delta` がゼロに近い一方で `churn` や `net-change` が大きければ、正味の増減よりも書き換えが多いことを示唆します。

すべての assay metrics と同様に、これらの値はヒューリスティックな指標です。
開発者の労力やコードの価値を直接測るものではなく、単一レコードから解釈するより、期間、作成者、リポジトリをまたいで集計して使うのに適しています。

## Configuration

このプラグインには固有の設定項目はありません。

`config` は丸ごと省略できます。

```json
{
  "version": 1,
  "extensions": {
    "assay-metrics": {
      "entrypoint": "@gitlode/plugin-assay-metrics"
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
