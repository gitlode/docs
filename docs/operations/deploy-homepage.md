# ホームページを公開する

[ホームページ](https://gitlode.github.io/) を更新します。ドキュメントにも変更がある場合は[ドキュメントを先に公開](deploy-docs.md)し、新しいリンク先が開くことを確認します。

## GitHub Actions で実行する

1. `gitlode/gitlode.github.io` の [Deploy homepage](https://github.com/gitlode/gitlode.github.io/actions/workflows/deploy-homepage.yml) で **Run workflow** を開きます。
2. ブランチは `main` を選びます。`docs_sha` には[承認を得た **`gitlode/docs` の SHA**](deployment.md#公開するコミットを確認する) を入力して実行します。`gitlode/docs` の `main` の履歴に含まれるコミットを指定できます。
3. 実行結果の **Homepage source** が指定した SHA と一致し、`deploy` ジョブが成功したことを確認します。失敗したら[失敗したジョブを調べます](deployment-failures.md)。

## 公開後に確認する

[ホームページと各版の往復を確認](verify-deployment.md#ホームページを確認する)し、実行 URL、使用した SHA、結果を記録します。
リンク先が開かない場合は、[各サイトで公開した内容を照合](deployment-failures.md)します。

[運用ガイドの目次へ](README.md)
