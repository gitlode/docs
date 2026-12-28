# 公開済みのサイトを以前の状態に戻す

[本番での確認を通過した公開記録](verify-deployment.md#結果を記録する)から、問題が起きる前の実行 URL と `gitlode/docs` の SHA を選びます。
待機中の別の公開が復旧直後に走らないか担当者間で確認し、復旧先についてオーナーの承認を得ます。

## ドキュメントを戻す

1. [Deploy documentation](https://github.com/gitlode/docs/actions/workflows/deploy.yml) で、**復旧先として選んだ過去の実行**を開きます。
2. **Re-run all jobs** を選びます。[GitHub Actions の再実行](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/re-run-workflows-and-jobs)では元のブランチと SHA が使われます。初回の実行から30日以内に利用できます。
3. 各版の原文を再取得してビルド・検証・公開が完了したら、**Verified Pages candidate** のコミットと各版の原文を復旧先の記録と照合します。

通常の **Run workflow** に過去の `publish_sha` を入れても、現在の `main` と一致しなければ停止します。

### 過去の実行を再実行できない場合

動作確認済みの設定、訳文、ロックファイル、必要な実装を Git 履歴から作業ブランチに戻します。
[原文を取得](setup.md#原文を取得する)して[検証](verification.md)し、[復旧用の PR](pull-request.md) を作ります。マージ後の `main` を[通常の手順で公開](deployment.md)します。
原文が取得できない場合は作業を止め、再現可能な復旧先をオーナーと選びます。

## ホームページを戻す

[ホームページの公開](deploy-homepage.md)で、本番で確認済みの以前の `docs_sha` を指定します。
両サイトを戻す場合は、先にドキュメントを戻して各版の URL を確認します。

## 復旧を確認する

[本番での確認](verify-deployment.md)を繰り返し、両サイトを往復できることを確かめます。復旧に使った実行と結果を記録します。
過去の実行を使っても `main` の内容は変わりません。次の公開で問題が再発しないよう、[原因を調べて](deployment-failures.md)修正します。

## 初回公開で復旧先がない場合

再実行を止めます。緊急に取り下げる場合はオーナーが対象リポジトリの **Settings → Pages** で [Unpublish site](https://docs.github.com/en/pages/getting-started-with-github-pages/unpublishing-a-github-pages-site) を実行します。
原因を解消してから、再公開の承認を得ます。

[運用ガイドの目次へ](README.md)
