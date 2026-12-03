---
title: "【すぐ消す】連携テスト"
tags:
  - "テスト"
private: false
updated_at: "2026-12-03T19:07:47+09:00"
id: "9695569da0b3f6f8e605"
organization_url_name: null
slide: false
ignorePublish: true
posting_campaign_uuid: null
agreed_posting_campaign_term: false
---

この記事は、自動連携の動作確認のために投稿したテスト記事です。確認が終わったら削除します。

### 確認したいこと

note に書いた記事が、次の順番で自動的に転載されるかを確かめます。

1. note → Notion（毎朝の Note Sync）
2. Notion → ポートフォリオ（毎朝の Deploy）
3. Notion → Zenn・Qiita（毎朝の Sync）

### 表示の確認

見出し、リスト、引用、コードブロックが崩れずに変換されるかも見ます。

> これは引用ブロックです。

```text
console.log("Hello, tech-contents!");
```

リンクの確認：[https://zenn.dev](https://zenn.dev/)

仕組みのメモ

記事は Notion のデータベースに集めています。Status が Published、Category が tech、タグが 1 個以上の記事が Zenn と Qiita に公開されます。各サービスの URL は、最初に決めた Slug で固定されます。

ここまで読んでいただき、ありがとうございました。

---

この記事は[note](https://note.com/nekihcom/n/n9fed2d5bb4ec)にも掲載しています。
