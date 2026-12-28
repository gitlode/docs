# サイドバーの順序やグループ名を変える

掲載する文書と URL を保ったまま、両言語のサイドバーを整理します。文書の順序は各言語のトップにも反映されます。
`stable` は[リリース後の変更範囲](README.md#リリース後の変更範囲)を確認します。

## 表示順や見出しを編集する

[作業ブランチ](setup.md#変更を加える場合)で `config/<版ID>/navigation.json`（[next](../../config/next/navigation.json)・[stable](../../config/stable/navigation.json)）を開きます。

- **文書の順序を変える**には、グループの `files` 内で行を移動します。別のグループに移すときは元の行を残さず、移動先に1回だけ入れます。
- **グループの順序を変える**には、`groups` 内で `label` と `files` を含むまとまりを移動します。
- **グループ名を変える**には、`label` を空白以外の文字を含む名前に変えます。両言語で同じ名前が表示されます。

例えば `Using gitlode` で README を先頭に残し、`profiling.md` を `usage.md` より先に表示するには、`files` の並びを次のようにします。

```json
[
  "packages/gitlode/README.md",
  "packages/gitlode/docs/profiling.md",
  "packages/gitlode/docs/usage.md"
]
```

**パスを一覧から取り除くと、ページ自体も掲載されなくなります。** 追加や削除が目的なら[掲載文書を変更](publication.md)します。

## 表示を確認する

[変更を検証](verification.md)します。英語・日本語のサイドバーでグループ名と文書の順序を確認し、各言語のトップからも同じ順で開けることを確かめます。
変更前と文書数が一致し、移動したページが元の URL で開けたら、[PR を作成](pull-request.md)します。

[運用ガイドの目次へ](README.md)
