# 手元の作業環境を整える

Windows または Linux で Git、Node.js 22.23.4、npm 11 を使います。
初めての場合は [gitlode/docs](https://github.com/gitlode/docs) を取得します。

```sh
git clone https://github.com/gitlode/docs.git
cd docs
```

取得済みなら、`package.json` と `config/` があるリポジトリのルートでターミナルを開きます。以降のコマンドもここで実行します。

## 変更を加える場合

閲覧や比較だけならブランチの作成は不要です。作業の続きや同じ PR の修正には、今の作業ブランチを使います。

新しい作業は最新の `main` からブランチを作ります。`git status` で別の作業の変更が残っていないことを確認し、`docs/update-next` を作業に合った名前に置き換えます。

```sh
git switch main
git pull --ff-only
git switch -c docs/update-next
```

## 依存関係を用意する

初回と依存関係の変更後に実行します。バージョンの確認や Volta の使い方は[開発環境の説明](../contributing/development.md#environment-and-commands)も参照してください。

```sh
npm ci --ignore-scripts
```

[更新候補を比較する](source-review.md)だけなら、ここまでで準備は完了です。

## 原文を取得する

初回と原文の固定先を変えた後に実行します。同じコミットの原文をすでに取得済みなら省略できます。

```sh
npm run source:acquire
```

各版に `pinned` と40桁のコミット ID が出たら、その版の `config/<版ID>/source.json` の `commit` と照合します。
取得しても設定や訳文は変わりません。`Failed acquiring` が出たら GitHub への接続、指定したブランチやタグ、コミットが取得可能かを確認します。

原文のコピーとビルド結果は `.generated/` に作られます。ここを編集しても次のビルドに反映されません。
英語原文の修正は [gitlode](https://github.com/gitlode/gitlode) 側で行います。原文にあるコマンド例を実行する必要はありません。

[手順一覧](README.md)から目的の作業へ進むか、[サイトをプレビュー](preview.md)します。
