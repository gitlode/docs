# gitlode  |  Brand assets

[preview.html](preview.html) をブラウザで開くと、Light / Dark と表示サイズを切り替えて各画像を保存できます。ダウンロードにサーバーやネットワーク接続は不要です。プレビューから保存したファイル名は ZIP 内のものと同じです。

## 用途から選ぶ

| 場面 | 最初に試すファイル | 意図 |
| --- | --- | --- |
| カバー、登壇スライドの表紙 | [hero-light.svg](svg/hero-light.svg) | 採用した G3b。岩の面と鉱脈の上端の影で奥行きを出す |
| ナビゲーション、図表、本文の脇 | [mono-light.svg](svg/mono-light.svg) | 岩を単色で描き、銅鉱脈に当たる部分から背景を見せる |
| 小さな製品マーク、資料の章扉 | [accent-light.svg](svg/accent-light.svg) | 鉱脈だけを銅色にして、分岐を残す |
| GitHub のアバター | [github-avatar-light.png](avatar/github-avatar-light.png) · [github-avatar-dark.png](avatar/github-avatar-dark.png) | 円形の表示に合わせて余白を持たせた正方形 |
| README、プレゼン資料 | [lockup-accent-light.svg](lockup/lockup-accent-light.svg) · [lockup-mono-light.svg](lockup/lockup-mono-light.svg) | 製品名とモチーフを横に組んだ使用例 |
| リポジトリのリンクを共有 | [github-preview-light.png](share/github-preview-light.png) · [github-preview-dark.png](share/github-preview-dark.png) | 1280 × 640 px。製品名と用途を一枚に収めた画像 |
| Web ページのリンクを共有 | [og-light.png](share/og-light.png) · [og-dark.png](share/og-dark.png) | 1200 × 630 px。Open Graph 向け |
| 印刷、LaTeX 原稿 | [mono-black.pdf](pdf/mono-black.pdf) · [accent-light.pdf](pdf/accent-light.pdf) | 拡大できるベクター PDF。白抜き版、暗い背景用も同梱 |

`-light` は明るい背景に、`-dark` は暗い背景に置く版です。アバターと共有画像は背景が画像に含まれます。どちらも掲載先のテーマにかかわらず同じ見え方になるので、使う一枚を選びます。GitHub 用の画像は `avatar/` が正方形、`share/` が横長です。

## 形と配色

3 種とも 512 × 512 の同じ座標系で、修正後の右側の輪郭と分岐を共有します。同じ幅・高さで差し替えると位置がそろいます。

| 仕様 | Light | Dark |
| --- | --- | --- |
| Hero の銅の地色 | `#CD702D` | `#ED984C` |
| Mono / Accent の岩 | `#232723` | `#F4F1E8` |
| Accent の鉱脈 | `#CD702D` | `#CD702D` |
| カバーの製品名 | `#AD490F` | `#FF9C61` |
| カバーのボタン背景 | `#A94810` | `#F59A60` |

- **Hero** は採用した G3b の明暗別 SVG をそのまま収録。鉱脈には面の境界を入れず、上端にだけ影を付けています。SVG のマスクやぼかしを再現しにくい環境では PNG が使えます。
- **Mono** の鉱脈は透明です。背景の模様も透けるため、無地の背景が向いています。3 つのパスは個別に編集できます。
- **Accent** は岩の上に分岐全体を 1 本のパスで載せています。明暗どちらも同じ銅色にして、アイボリーの岩でも分岐が見えるようにしました。色を調整する場合は 2 つ目のパスの fill を変更できます。

## 形式と収録先

- `svg/` に透過 SVG、`png/` に 256、512、2048 px の透過 PNG があります。純黒・純白の Mono は SVG と 2048 px PNG、`pdf/` には黒・白の Mono と明暗別の Accent を収録しました。白いマークは白いビューアー上で見えなくなるため、濃い色の上に配置してください。
- `svg/mono-current.svg` は、SVG 本体を HTML に直接埋め込むと CSS の `color` に追従します。`img` で読み込むときは色指定済みの SVG を使ってください。
- `lockup/` は透過 SVG と 2000 × 563 px PNG、`share/` は背景付きの SVG と PNG です。横組みは Inter Bold を使った提案です。共有画像の英文にはカバー案の “Turn Git history into structured data.” を使いました。文字はパス化済みでフォントのインストールは不要です。書体は Inter（Rasmus Andersson）。
- `avatar/` の PNG は 500 × 500 px。背景はアイボリーまたはチャコールです。四隅は塗りつぶしたまま、円形表示で岩が欠けないように配置しました。元の SVG も同梱しています。
- `icons/favicon.svg` は `prefers-color-scheme` で岩の色が変わります。固定色の `favicon.ico` は 16、32、48 px の 3 サイズで、明暗両方の背景を想定し岩に `#40545D`、銅に `#ED984C` を使いました。個別の透過 PNG も同梱しています。
- `icons/apple-touch-icon.png` は 180 px。`icons/icon-192.png` と `icons/icon-512.png` は通常の Web アイコン用です。これらの背景はアイボリーで、角丸は端末側の処理に任せています。Web アプリの manifest では通常用の `purpose: "any"` を想定しています。

## 組み込み例

### VitePress

[hero.md](examples/vitepress/hero.md)、[config.ts.txt](examples/vitepress/config.ts.txt)、[copper.css](examples/vitepress/copper.css) は既存設定に必要な項目だけを取り込むためのサンプルです。

1. サンプルの配置先はカバー側の `public/brand/` です。`svg/` から `hero-light.svg`、`hero-dark.svg`、`mono-light.svg`、`mono-dark.svg`、`icons/` から `favicon.svg` と `favicon.ico` を置く前提です。
2. カバーの frontmatter の `hero.image` と、既存の `defineConfig` の `themeConfig.logo`、`head` に対応する項目を合わせます。既存のボタン、メニューや他の設定は残せます。サンプルの URL はルート公開時の例です。サブパス公開時は favicon の URL を公開パスに合わせてください。
3. 製品名とボタンにも銅系の色を使う場合は `copper.css` をテーマから読み込みます。適用範囲をカバーの Hero に絞っています。

`preview.html` の「カバー」はレイアウトを確認するための簡易表示です。実サイトの変更やビルドは行っていません。

### GitHub README

[github-readme.md](examples/github-readme.md) に横組みロゴを明暗で切り替える例があります。リポジトリには使う 2 ファイルだけを配置できます。

### 参照先

- [GitHub のプロフィール画像](https://docs.github.com/en/account-and-profile/reference/profile-reference#profile-picture-requirements)
- [GitHub のリポジトリ共有画像](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/customizing-your-repositorys-social-media-preview)
- [VitePress のホームページ](https://vitepress.dev/reference/default-theme-home-page)
- [VitePress のナビゲーション](https://vitepress.dev/reference/default-theme-nav)
