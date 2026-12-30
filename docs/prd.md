---
marp: true
theme: document
size: A4-portrait
lang: ja
title: PRD
paginate: true
header: Tick Tank
footer: PRD
---

<!-- markdownlint-disable-file MD025 -->
<!-- _class: cover -->
<!-- _paginate: false -->
<!-- _header: "" -->
<!-- _footer: "" -->

Tick Tank

# PRD

---

## 概要

タスクを完了すると貯蓄が付与され、その貯蓄を消費してアプリや Web サイトの制限を解除できるアプリケーション

## 課題

YouTube や X、Instagram などの娯楽によって、人の可処分時間が無意識に浪費されることが多く、有意義な時間の利用ができていない

## 前提

- 本人 (ipon1207) だけが使う
- 対応は Android のみで、Google Play には公開しない
- タスク管理は外部のサービスに任せ、このプロダクトはタスクが完了したかどうかだけを扱う

## MVP

最小の規模で実装する機能

- タスクの完了による貯蓄の付与
- 貯蓄の確認
- 制限の解除
- 制限の解除の取消
- 制限する対象の設定
