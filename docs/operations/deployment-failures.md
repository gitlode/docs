# 公開の失敗を切り分ける

最初に、現在のサイトと GitHub の `github-pages` 環境のデプロイ履歴を確認します。
失敗した実行の URL、対象のサイト、症状を記録し、待機中の公開がないかを担当者間で確認します。

## ワークフローが途中で止まった場合

[Deploy documentation](https://github.com/gitlode/docs/actions/workflows/deploy.yml) または [Deploy homepage](https://github.com/gitlode/gitlode.github.io/actions/workflows/deploy-homepage.yml) の実行を開き、最初に失敗したステップのログを読みます。

| 停止した箇所                                              | 確認すること                                                                                                                                                                                                                      |
| --------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `check-revision` または `Check out the reviewed revision` | ブランチは `main` か、[公開する SHA](deployment.md#公開するコミットを確認する) は正しいか。`publish_sha` は実行時の `main` と一致し、`docs_sha` は `gitlode/docs` の `main` の履歴に含まれる必要があります。                      |
| `prepare` または `build`                                  | 原文取得やビルドの失敗なら[検証時のエラー](verification.md#失敗したとき)を確認します。アップロードの失敗なら `actions/upload-pages-artifact` と `actions/upload-artifact` の利用制限も調べます。                                  |
| `deploy`                                                  | 環境の承認待ちか、権限エラーかを確認します。権限エラーなら `github-pages` のブランチ制限、Pages の公開元、`actions/deploy-pages` の利用制限を確認します。Pages と OIDC の書き込み権限はこのジョブが持ち、個人トークンは不要です。 |

現在のサイトが正常なら、原因を解消して[承認済みの変更を公開](deployment.md)します。コミットを変更した場合は検証と承認をやり直します。

## デプロイ成功後に問題がある場合

- ホームページから開けない場合は、各版の URL を [ドキュメント一覧](https://gitlode.github.io/docs/) からも開きます。両サイトを更新した場合、**Homepage source** と **Verified Pages candidate** の **Docs commit** が同じか確認します。
- 文書の内容が想定と違う場合は、ページ末尾の原文のコミットと公開記録を照合します。日本語ページは[翻訳の状態](translation-status.md)も確認します。

公開済みの内容を元に戻す場合は[復旧手順](recovery.md)に進みます。再公開や復旧の後は、もう一度[本番で確認](verify-deployment.md)します。

[運用ガイドの目次へ](README.md)
