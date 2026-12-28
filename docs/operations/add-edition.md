# 新しい版を追加する

`stable` や `next` と並べて、別の版を読めるようにします。
既存の `stable` を次のリリースに進めるだけなら、[版の英語原文を更新](editions.md)します。

## 版の設定を用意する

既存の `stable` と同じ原文と掲載文書から始める例です。
[作業ブランチ](setup.md#変更を加える場合)で、`archive-012` と `0.12` を追加する版に合わせて置き換えます。

1. [`config/stable/`](../../config/stable/) の `source.json` と `navigation.json` を、新しいディレクトリ `config/archive-012/` にコピーします。
2. [`config/editions.json`](../../config/editions.json) の `editions` に `archive-012` を追加します。既存の版は残し、メニューに出したい位置に入れます。次は追加後の `editions` の例です。

   ```json
   {
     "stable": { "path": "stable", "label": "stable" },
     "next": { "path": "next", "label": "next" },
     "archive-012": { "path": "archive-012", "label": "0.12" }
   }
   ```

   版 ID はディレクトリ名と合わせます。英小文字と数字を使い、単語間にハイフンを入れられます。`all`、`constructor`、`prototype` は使えません。
   [`path` と `label` の条件](edition-settings.md#変えたい項目を選ぶ)も確認します。

3. `npm run source:acquire` を実行します。新しい版 ID と `pinned` の後に、コピーした `source.json` の `commit` が表示されます。

## この版の掲載内容を決める

- 別のコミットを使う場合は、[更新候補の比較](source-review.md)から[原文の更新](editions.md)まで、新しい版 ID を指定して進めます。
- [掲載文書](publication.md)と[サイドバーの順序](sidebar.md)を確認します。変更は新しい版の `navigation.json` で行います。
- 設定をコピーしても訳文は付きません。未翻訳のページには英語本文が表示されます。必要なら[別の版から訳文を引き継ぐ](translation-transfer.md)か、[個別に翻訳](translations.md)します。

## 追加を確認する

[全版を検証](verification.md)し、ホームページと既存の版のメニューから新しい版に移動します。両言語で URL、表示名、掲載内容、ページ末尾の原文リンクを確認します。
[PR](pull-request.md) に追加の目的と基にした版を記載し、マージ後は[ドキュメントを先に公開](deployment.md)します。

[運用ガイドの目次へ](README.md)
