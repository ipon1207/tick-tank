---
marp: true
theme: developer
size: A4-portrait
lang: ja
title: Marp 文書テーマ 開発者向け資料の書き方
paginate: true
header: Marp 文書テーマ
footer: 開発者向け資料の書き方
---

<!-- markdownlint-disable-file MD025 -->
<!-- _class: cover -->
<!-- _paginate: false -->
<!-- _header: "" -->
<!-- _footer: "" -->

theme: developer

# 開発者向け資料の書き方

---

<!-- _class: toc -->

## この資料について

コードやコマンドを載せる資料を、`developer` テーマで書く方法をまとめる。
原稿は `README-developer.md` である。書き方に迷ったら、人も AI も原稿を見て真似る。

ページの種類、図、大きな表、検査の方法は `business` テーマと同じである。
詳しくは `README-business.md` を見る。

## 目次

- **テーマの使い分け** *3*
- **コードを載せる** *4*
- 変更と言語の名前 *5*
- **手順を書く** *6*
- **API を書く** *7*
- **処理の流れを書く** *8*
- 登録のシーケンス図 *9*
- **1 ページの上限** *10*

---

<!-- header: "Marp 文書テーマ **使い分け**" -->

## テーマの使い分け

| テーマ | 読む人 | 載せるもの |
| --- | --- | --- |
| `business` | 顧客、利用者、管理者 | 要件、業務の流れ、操作手順 |
| `developer` | 開発者 | コード、コマンド、API、設定 |

1 つの資料には、1 つのテーマだけを使う。読む人が分かれるときは、資料を分ける。

### 原稿の先頭

`theme` だけが `business` と違う。

```yaml
---
marp: true
theme: developer
size: A4-portrait
lang: ja
title: 経費精算システム 開発者ガイド
paginate: true
header: 経費精算システム 開発者ガイド
---
```

### 守ること

- コードは画像にせず、コードブロックで書く
- コードブロックには、必ず言語の名前を付ける
- 載せるコードは、説明に必要な行だけに絞る
- 省略した箇所は、コメントで省略したと分かるようにする
- パスワードやトークンの値は載せず、`<TOKEN>` のように書く

---

<!-- header: "Marp 文書テーマ **コード**" -->

## コードを載せる

`####` の見出しを直前に書くと、コードの上に付くファイル名になる。

### 書き方

````markdown
#### src/expense/validate.ts

```ts
const NOTE_MAX = 200
```
````

### 表示

#### src/expense/validate.ts

```ts
const NOTE_MAX = 200

// 200 字を超えた備考を誤りとして返す
export function isNoteTooLong(note: string): boolean {
  return note.length > NOTE_MAX
}
```

---

## 変更と言語の名前

### 変更を示す

言語の名前を `diff` にする。消す行は `-`、足す行は `+` で始める。

```diff
-const NOTE_MAX = 200
+const NOTE_MAX = 500
```

### 言語の名前

| 載せるもの | 名前 |
| --- | --- |
| TypeScript、C#、SQL | `ts`、`csharp`、`sql` |
| 設定ファイル | `json`、`yaml` |
| コマンド | `bash`、`powershell` |
| フォルダの構成、出力の結果 | `text` |

---

<!-- header: "Marp 文書テーマ **手順**" -->

## 手順を書く

コマンドは、そのまま貼り付けて動く形で書く。行の先頭に `$` を付けない。

```bash
# 依存パッケージを入れて、開発用のサーバーを起動する
npm install
npm run dev
```

コマンドの後に、成功したと分かる状態を書く。たとえば「`http://localhost:3000` でログイン画面が出る」と書く。

### フォルダの構成

罫線で書き、右側に役割を添える。役割の列は、半角の空白でそろえる。

```text
expense-app/
├── src/
│   ├── expense/      経費の登録と検索
│   └── approval/     承認と差戻し
└── tests/            結合テスト
```

### 注意書き

先頭を太字にすると、色が付いて目立つ。

```markdown
> **注意** `.env` はコミットしない。
```

> **注意** `.env` はコミットしない。

---

<!-- header: "Marp 文書テーマ **API**" -->

## API を書く

1 つの API を 1 ページにまとめ、リクエスト、応答の順に書く。
`####` には、メソッドとパスを書く。

### リクエスト

| 名前 | 型 | 必須 | 内容 |
| --- | --- | --- | --- |
| `usedOn` | string | はい | 利用日。今日までの日付 |
| `amount` | number | はい | 金額。1 以上の整数 |
| `note` | string | いいえ | 備考。200 字まで |

#### POST /api/expenses

```json
{
  "usedOn": "2026-12-01",
  "amount": 1280
}
```

### 応答

正常な応答だけでなく、誤りの応答と、呼び出す側がすることも書く。

| 状態 | 意味 | 呼び出す側の対応 |
| --- | --- | --- |
| `201` | 登録した | `id` を保存する |
| `400` | 入力に誤りがある | `errors` を画面に表示する |
| `401` | 認証されていない | ログイン画面へ移る |

#### 400 の応答

```json
{
  "errors": [{ "field": "amount", "code": "too_small" }]
}
```

---

<!-- _class: flow -->
<!-- header: "Marp 文書テーマ **処理の流れ**" -->

## 処理の流れを書く

1. **画面**
   `POST /api/expenses` を呼ぶ
2. **API**
   `validate` で入力を検証する
3. **データベース**
   `expenses` に 1 行追加する
4. **API**
   `201` と `id` を返す

太字に処理する場所、次の行に処理の内容を書く。このページは `flow` の使用例である。

```markdown
<!-- _class: flow -->

## 登録の流れ

1. **画面**
   `POST /api/expenses` を呼ぶ
2. **API**
   `validate` で入力を検証する
```

分岐や並行する処理は `flow` で書かず、シーケンス図などを SVG にして `figure` で置く。次のページがその例である。

---

<!-- _class: landscape figure -->

## 登録のシーケンス図

![画面が POST /api/expenses を呼び、API が validate で入力を検証する。入力が正しければデータベースの expenses に 1 行追加し、201 と id を返す。入力に誤りがあれば 400 と errors を返す](images/register-sequence.svg)

時系列の図は横に長くなるので、`landscape figure` で横のページに置く。このページは `landscape figure` の使用例である。

---

<!-- header: "Marp 文書テーマ **上限**" -->

## 1 ページの上限

見出し 1 つと、一行で収まる項目だけを置いた場合の実測値である。

| 内容 | 数える単位 | A4 横 | A4 縦 |
| --- | --- | --- | --- |
| コード | 行数 | 25 | 41 |
| 表 | 見出し行を除く行数 | 13 | 21 |
| `dense` の表 | 見出し行を除く行数 | 15 | 24 |
| `form` | 行数 | 14 | 22 |
| `toc` | 行数 | 12 | 19 |
| 箇条書き | 行数 | 17 | 27 |
| `flow` | 工程の数 | 5 | 11 |

コードの 1 行は、縦で半角 78 字、横で半角 118 字まで入る。コードは折り返さないので、長い行は途中で改行する。

> **注意** 41 行のコードは、上限であって目安ではない。1 つのコードは 20 行ほどに抑え、長ければ役割ごとに分ける。

## 検査と変換

```bash
node check-overflow.mjs 原稿.md
npx @marp-team/marp-cli 原稿.md --pdf --no-stdin
```

検査が 0 件になってから PDF に変換し、全ページを目で見る。
