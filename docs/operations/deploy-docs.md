# ドキュメントを公開する

[公開先と承認済みの SHA](deployment.md) を確認します。この操作で [`/docs/`](https://gitlode.github.io/docs/) 以下の**全版・両言語**を一緒に公開します。

## GitHub Actions で実行する

1. `gitlode/docs` の [Deploy documentation](https://github.com/gitlode/docs/actions/workflows/deploy.yml) で **Run workflow** を開きます。
2. ブランチに `main` を選び、`publish_sha` に承認済みの `gitlode/docs` の SHA を入力します。選んだ `main` の先頭と一致することを確認して実行します。
3. 環境の承認が設定されていれば承認を待ち、`deploy` ジョブの成功を確認します。今回の実行でビルド・検証したドキュメントが公開されます。

`main` が進んでいると `check-revision` で停止します。新しいコミットでの[検証結果と承認](deployment.md#公開するコミットを確認する)を改めて確認します。
それ以外で失敗した場合は[失敗したジョブを調べます](deployment-failures.md)。

## 公開後に確認する

実行結果の **Verified Pages candidate** で `Docs commit` と各版の原文の固定先を確認し、[本番のドキュメントを確認](verify-deployment.md#ドキュメントを確認する)します。
公開した各版の URL が開いたら、ホームページにも変更がある場合だけ、[同じ SHA でホームページを公開](deploy-homepage.md)します。

[運用ガイドの目次へ](README.md)
