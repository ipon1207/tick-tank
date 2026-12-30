# tick-tank

可処分時間を貯金するアプリ

## ドキュメントについて

```PlainText
docs
├─ adr            # ADR
├─ images
├─ index.html     # トップページ（Marp を使わない）
├─ glossary.md    # 用語集
└─ prd.md         # PRD
```

`docs/` 下のドキュメントはワークフローにより、GitHub Pages で HTML として配信される。Markdown は Marp で変換し、HTML はそのまま配信する

### 文書の置き場所

種類が 1 つしかない文書は `docs/` 直下に置く。同じ種類の文書が 3 つ以上になったら、その種類の名前でディレクトリを作ってまとめる。ADR は増えることが分かっているので、最初から `docs/adr/` に置く

ディレクトリは 1 階層までとし、その中にディレクトリを作らない。ディレクトリ名は `adr` のように文書の種類にする。`pages` や `upstream` のような、公開先や工程の名前は付けない
