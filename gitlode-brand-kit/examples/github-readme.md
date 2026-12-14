# README での使用例

リポジトリ直下に README.md があり、キットの `lockup/lockup-accent-light.svg` と `lockup/lockup-accent-dark.svg` を `assets/brand/` に置いた場合の例です。

```html
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./assets/brand/lockup-accent-dark.svg">
  <img src="./assets/brand/lockup-accent-light.svg" alt="gitlode" width="260">
</picture>
```

単色で見せたい場合は、同じフォルダーの `lockup-mono-light.svg` と `lockup-mono-dark.svg` に切り替えられます。製品名を含まない正方形のモチーフを使う場合は、`svg/` からファイルを選び、幅を小さくしてください。
