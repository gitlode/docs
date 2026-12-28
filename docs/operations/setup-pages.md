# GitHub Pages で初めて公開する準備をする

初回の本番公開、所有者やホスティングの変更はオーナーが判断します。
すでに公開しているサイトの更新なら[公開先とコミットの確認](deployment.md)から始めます。

## ドキュメントの公開先を用意する

1. `gitlode/docs` で、レビューと **Test and Build** を通過した PR を `main` に squash merge します。
2. [Settings → Pages](https://github.com/gitlode/docs/settings/pages) で公開元が **GitHub Actions**、カスタムドメインが空であることを確認します。
3. `github-pages` 環境のブランチ制限と承認設定を確認します。[公開する SHA の承認](deployment.md#公開するコミットを確認する)を得て、[ドキュメントを公開](deploy-docs.md)します。

## ホームページの公開先を用意する

1. 組織のオーナーが公開リポジトリ `gitlode/gitlode.github.io` の `main` を用意します。
2. [Settings → Pages](https://github.com/gitlode/gitlode.github.io/settings/pages) で公開元に **GitHub Actions** を選び、[テンプレート](../../.github/pages/deploy-homepage.yml)をそのリポジトリの `.github/workflows/deploy-homepage.yml` に配置します。
3. `/docs/` 側の各版のリンク先が開くことを確認し、[ホームページを公開](deploy-homepage.md)します。
4. ドキュメントのヘッダーから `/` に戻る変更が未反映なら[ドキュメント側を公開](deploy-docs.md)します。最後に[両サイトの往復を確認](verify-deployment.md)します。

[運用ガイドの目次へ](README.md)
