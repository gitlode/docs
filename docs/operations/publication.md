# 掲載する文書を変更する

**文書を1件追加すると、英語・日本語の両ページができます。掲載をやめると両方のページがなくなります。**
並び順やグループ名だけを変える場合は[サイドバーを整理](sidebar.md)します。
`stable` は[リリース後の変更範囲](README.md#リリース後の変更範囲)を確認します。

## 掲載できる文書

対象の版の `config/<版ID>/source.json`（[next](../../config/next/source.json)・[stable](../../config/stable/source.json)）で指定したコミットにある、次の通常ファイルを掲載できます。

- CLI と公式プラグインの `packages/gitlode/README.md`、`packages/plugin-*/README.md`
- `packages/gitlode/docs/` 直下の `usage.md` と `profiling.md`
- `packages/gitlode/docs/design/` と `packages/gitlode/docs/contributing/` 以下の `.md` ファイル

リポジトリ直下や `packages/gitlode/docs/` 直下の README、内部パッケージの資料、変更履歴、エージェント向け指示や引き継ぎ資料は GitHub で参照します。
文書へのリンクを張るだけでは掲載されません。

追加する文書を探すには、[原文を取得](setup.md#原文を取得する)して、以下の `COMMIT` を `source.json` の `commit` に置き換えます。
新しいコミットにしかない文書なら、先に[版の原文を更新](editions.md)します。

```sh
git -C .generated/source ls-tree -r --name-only COMMIT -- packages
```

## 掲載一覧を編集する

[作業ブランチ](setup.md#変更を加える場合)で `config/<版ID>/navigation.json`（[next](../../config/next/navigation.json)・[stable](../../config/stable/navigation.json)）を開きます。
`groups` 内の各グループには名前（`label`）と原文パスの一覧（`files`）があります。次は1グループの例です。

```json
{
  "label": "Using gitlode",
  "files": [
    "packages/gitlode/README.md",
    "packages/gitlode/docs/usage.md",
    "packages/gitlode/docs/profiling.md"
  ]
}
```

- **追加する**場合は、`files` の表示したい位置に原文パスを入れます。日本語版にも同じパスを使うので、訳文のパスを追加する必要はありません。
- **原文が移動した**場合は、旧パスを新しいパスに差し替えます。訳文があれば[訳文の保存先](translations.md#訳文を編集する)も新しいパスに合わせます。
- **掲載をやめる**場合は、`files` から該当パスを削除します。訳文ファイルは残りますが、次回この版をコピー先にして[訳文を一括置換](translation-transfer.md)すると対象外のファイルは消えます。

版全体で1件以上を掲載し、同じパスは1回だけにします。大文字・小文字だけの違いも重複です。
新しい文書の翻訳が必要なら[日本語訳を追加](translations.md)します。

## 掲載結果を確認する

[変更を検証](verification.md)し、次の点を確認します。

- 英語・日本語のサイドバーと各言語のトップに、選んだ文書が指定順に並ぶ。他の版の掲載内容は変わっていない。
- 各言語のトップから、パッケージの README は `packages/<package-name>/`、セクションの README はそのディレクトリの URL で開く。
- 関連文書から相対リンクをたどると、目的のページと見出しに着く。掲載中の文書はサイト内、それ以外の既存ファイルやディレクトリは固定したコミットの GitHub ページが開く。

移動・掲載終了で旧 URL が使えなくなる場合はリンク元を調べます。掲載文書の変更理由と読者への影響を [PR](pull-request.md) に残します。

[運用ガイドの目次へ](README.md)
