# ホームページの紹介文を変える

[ホームページ](https://gitlode.github.io/) の見出しや説明を更新します。
版のボタンの表示名やリンク先を変える場合は[版の設定](edition-settings.md)を編集します。

## 文言を編集する

[作業ブランチ](setup.md#変更を加える場合)で [`site/vitepress/cover/index.md`](../../site/vitepress/cover/index.md) を開きます。
ファイル先頭の `---` で囲んだ部分で、変更したい項目の値を編集します。

| 表示箇所                   | 項目                                                               |
| -------------------------- | ------------------------------------------------------------------ |
| 画面の大きな見出し         | `hero` の `text`                                                   |
| 見出しの下の説明           | `hero` の `tagline`                                                |
| ページの説明               | `description`                                                      |
| リンクを共有するときの説明 | `head` 内の `og:description` と `twitter:description` の `content` |

同じ文言を複数の場所で使っている場合は、共有用の説明も更新が必要か確認します。

## 変更を確認する

[全版を検証](verification.md)し、[ホームページのプレビュー](http://127.0.0.1:4173/) で見出しと説明を確認します。
共有用の説明を変えた場合は、ブラウザでページのソースを表示して `og:description` と `twitter:description` を検索し、値を確かめます。

[PR を作成](pull-request.md)し、紹介文だけの変更なら、マージと[公開の承認](deployment.md)を経て[ホームページを公開](deploy-homepage.md)します。

[運用ガイドの目次へ](README.md)
