# 日本語訳を追加・修正する

対象の版とページを指定して訳文を編集します。リリース済みの `stable` でも、[固定した原文に沿って訳文を改善](README.md#リリース後の変更範囲)できます。
対象が未定なら[翻訳の状態を確認](translation-status.md)します。

## この版の原文を開く

1. 対象の版と原文パスを確認します。公開ページから調べるには、ページ末尾の **Canonical English source** を開き、GitHub に表示された `packages/` から始まるパスを控えます。`config/<版ID>/navigation.json`（[next](../../config/next/navigation.json)・[stable](../../config/stable/navigation.json)）からも探せます。
2. [作業ブランチを用意して原文を取得](setup.md)します。`npm run content:stage` を実行し、表示されたディレクトリの `manifest.json` を開きます。
3. `editions` の中で `name` が対象の版 ID の項目を選び、`documents` から `sourcePath` が一致する項目を探します。`sourceUrl` で原文を開き、同じ項目の `sha256` を控えます。

公開中のサイトと作業中の版では、原文が異なることがあります。翻訳には `sourceUrl` から開いた原文を使います。
新規の翻訳や、原文が変わっていない訳文の修正は[訳文の編集](#訳文を編集する)に進みます。

## 原文の変更を確認する

原文変更の通知（`source-changed`）がある場合は、[今の版の原文](#この版の原文を開く)を開きます。訳文の先頭の `sourceSha256` がどの原文に対応しているか、翻訳時の PR の原文リンクや Git 履歴で確認します。
前回と今回の英語原文を比較し、変更箇所に対応する訳文を見直します。前回の原文を特定できなければ、現在の原文と訳文を全文照合します。

**通知を消すためだけにハッシュを書き換えないでください。** 照合の結果、訳文が今も正確ならハッシュだけ更新できます。

## 訳文を編集する

`translations/ja/<版ID>/<原文パス>` を作成または編集します。
例えば `next` の `packages/plugin-file-type/README.md` に対応するのは [`translations/ja/next/packages/plugin-file-type/README.md`](../../translations/ja/next/packages/plugin-file-type/README.md) です。

ファイルの先頭は次の形式です。`sourceSha256` は、**照合した英語ファイルの `sha256`**（64桁の小文字の16進数）に置き換えます。
原文が同じで訳文だけを直す場合は、今の値を維持します。

```markdown
---
sourceSha256: "e0bc603ad0eeb424cbecaecc761546ccfd58dadf29a1a1e329676e79bdd2a8d6"
---

# @gitlode/plugin-file-type

ファイル種別を分類するための gitlode 公式プラグインパッケージです。
```

- 先頭の `---` で囲んだ部分（frontmatter）は `sourceSha256` の1項目だけです。閉じる `---` の後に空行を入れ、原文と同じ先頭見出しから始めます。
- 各見出しはリンク先を維持するため、英語の表記と階層を保ちます。コマンド、出力例、リンク先は原文に合わせ、本文中のリンクの表示テキストを訳します。相対リンクは英語原文のディレクトリが基準です。
- 原文に誤りが疑われる場合は、[レビューでの扱い](translation-review.md#原文に誤りがある場合)を確認します。

## ほかの版にも同じ修正が必要な場合

`stable` で見つけた誤訳は `next` でも確認します。両方に適用できる修正は1つの PR にまとめられます。
原文が違う場合は版ごとに照合し、同じ PR または関連 PR で直します。特定の版に限る修正はその版だけに適用します。

## 読者に見える結果を確認する

[変更を検証](verification.md)し、日本語本文、言語切り替え、見出しへのリンク、コマンドと出力例を確認します。
照合を終えたページが [`current`](translation-status.md) になり、通知が消えたことを確かめます。
[PR](pull-request.md) に `sourceUrl` を載せ、[人によるレビュー](translation-review.md)を依頼します。

[運用ガイドの目次へ](README.md)
