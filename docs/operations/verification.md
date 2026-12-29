# PR に出す変更を検証する

設定や訳文の変更をまとめて、実際に提出するコミットで確認します。表示だけを確認したい場合は[プレビュー](preview.md)を使います。

## 変更をまとめる

1. `git status` で作業ブランチと変更内容を確かめます。各版の[原文の取得](setup.md#原文を取得する)がまだなら、ここで済ませます。
2. `npm run format:write` で整形します。`git status --short` と `git diff` で、変更・削除したファイルを確認します。新規ファイルの内容も開いて確認します。
3. `git add ファイル名` で今回のファイルを選び、`git diff --cached` で差分を確認して `git commit` でコミットします。
4. `git status --short` の出力が空になったことを確認し、`git rev-parse HEAD` で検証対象のコミット ID を控えます。

## 全版を検証する

```sh
npm run check:site
```

コードのチェックとテスト、ホームページと全版のビルド、HTTP と検索の検証を順に実行します。
ビルド結果の **Japanese translation summary** で[翻訳状態とリンクの警告](translation-status.md#版全体を調べる)を確認します。警告が残る場合は、該当ページと読者への影響を PR に記載します。
**最後まで成功したら**、[ブラウザでプレビュー](preview.md#ブラウザで確認する)し、作業した手順の確認項目を英語・日本語の両方で確かめます。
確認を終えたら[PR を作成](pull-request.md)します。途中で止まったら[失敗したとき](#失敗したとき)を参照してください。

## ビルドに使った原文を確認する

版の更新時や、意図した原文が表示されないときに確認します。

1. `Built complete site preview` に表示された `dist` の親ディレクトリで `build.json` を開きます。
2. `staging` が指すディレクトリの `manifest.json` を開きます。`docsRevision` が控えたコミット ID、`docsDirty` が `false` なら、コミットした状態でのビルドです。
3. `editions` の各版の `requestedRef` と `resolvedCommit` を `source.json` の `ref` と `commit` に照らします。`documents` では `sourcePath` ごとに原文リンク（`sourceUrl`）とハッシュ（`sha256`）を確認できます。

`npm run content:stage` だけを実行してもサイトは作られません。検証には今回のビルドが示す記録を使います。

## 失敗したとき

最初のエラーから確認します。ビルドが失敗しても前回のプレビューが残ることがあります。HTTP や検索の検証だけが失敗した場合も、検証は未完了です。

| メッセージや症状                               | 確認先                                                                                                                          |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `Cannot resolve commit`                        | [原文を取得](setup.md#原文を取得する)し、対象版の `commit` を確認します。                                                       |
| `Missing or non-regular selected file`         | そのコミットに[掲載文書のパス](publication.md#掲載一覧を編集する)があるか調べます。後継文書を確認してから掲載の扱いを決めます。 |
| `Invalid translation frontmatter`              | [訳文先頭の書式](translations.md#訳文を編集する)とハッシュの桁数を確認します。                                                  |
| `Missing or unsafe target`、`Missing fragment` | リンク先のファイルと見出しを確認します。[詳しい調べ方](../design/links.md#diagnose-a-broken-link)も参照できます。               |
| `Images require an explicit asset allowlist`   | 原文や訳文への画像の埋め込みは使えません。該当する文書の修正先を確認します。                                                    |

その他のエラーは[開発ガイドのトラブルシューティング](../contributing/development.md#troubleshooting)を参照します。
修正後は整形・コミットからやり直します。

[運用ガイドの目次へ](README.md)
