# tech-contents

Notion の技術記事を Markdown にして、Zenn と Qiita に公開するリポジトリ。

記事は Notion で書く。このリポジトリのファイルは自動で生成・更新するので、直接編集しない。

## 仕組み

```
Notion DB（Status=Published かつ Category=tech）
  │ 毎日 06:30 JST / 手動（.github/workflows/sync.yml）
  ▼
scripts/sync.ts
  ├─ articles/<slug>.md   Zenn 用 → Zenn の GitHub 連携が push を検知して公開
  ├─ public/<slug>.md     Qiita 用 → 同じワークフローで qiita-cli が公開
  ├─ images/<page-id>/    Notion にアップロードされた画像
  └─ .sync/state.json     Notion のページ ID と slug・内容ハッシュの対応表
```

- Notion の DB は、ポートフォリオ（`nekihcom/portfolio`）のブログと同じもの
- すぐ反映したいときは、Actions → Sync →「Run workflow」で手動実行する

## 対象になる記事

| 条件 | 扱い |
| --- | --- |
| `Status=Published` かつ `Category=tech` かつ `Tags` が 1 個以上 | Zenn・Qiita に公開する |
| 上の条件で `Tags` が空 | スキップして警告を出す（Qiita はタグ必須のため）。前回の出力はそのまま残る |
| 前回公開したが、`Status`・`Category` の変更やページの削除で対象外になった | Zenn は `published: false`、Qiita は `ignorePublish: true` にする |

note から同期した記事（`NoteKey` あり）も、`Category=tech` にすれば対象になる。

## Notion のプロパティ

| プロパティ | 種類 | 使い道 |
| --- | --- | --- |
| Title | タイトル | 記事タイトル |
| Slug | テキスト | Zenn の slug・ファイル名の元。元記事リンク（ポートフォリオの URL）にも使う |
| Category | セレクト | `tech` の記事だけが対象 |
| Status | ステータス | `Published` の記事だけが対象 |
| Tags | マルチセレクト | Zenn の topics と Qiita の tags。それぞれ先頭から最大 5 個 |
| NoteKey | テキスト | あれば note 由来の記事として、元記事リンクを note の URL にする |
| ページアイコン | 絵文字 | Zenn の emoji。なければ 📝 |

### タグの注意

- Zenn の topics は英数字しか使えない。空白と記号を取り除いて小文字にする（例：`Claude Code` → `claudecode`、`Next.js` → `nextjs`）。日本語だけのタグは、Zenn では外れて Qiita にだけ付く
- Qiita のタグに空白は使えないため、ハイフンに置き換える

## 変換のルール

| Notion | Zenn | Qiita |
| --- | --- | --- |
| 見出し 1〜3 | `##`〜`####`（記事タイトルが h1 のため 1 段下げる） | 同左 |
| コールアウト | `:::message`（赤は `:::message alert`） | `:::note info`（黄・橙は `warn`、赤は `alert`） |
| トグル | `:::details` | `<details>` |
| 数式ブロック | `$$` | ` ```math ` |
| ブックマーク・埋め込み | URL 単独行（リンクカード） | 同左 |
| 画像（Notion にアップロード） | `/images/...` | `https://raw.githubusercontent.com/nekihcom/tech-contents/main/images/...` |
| 画像（外部 URL） | そのまま | そのまま |
| 子ページ・子データベース・Notion にアップロードした動画やファイル | 省略して警告 | 同左 |

記事の末尾には、元記事（ポートフォリオの `/blog/<Slug>`、note 由来なら note の記事）へのリンクを付ける。

## 制約

- **Qiita は公開記事を限定共有に戻せない。** 対象外になった記事は以後の同期を止めるだけなので、消したいときは Qiita 上で手動で削除する
- Zenn・Qiita とも、ファイルを消しても記事は消えない
- 一度決めた slug は変えない。Notion で Slug を変えても、Zenn・Qiita の URL は変わらない
- Zenn の slug は 12〜50 文字の英小文字・数字・`-`・`_` に限られる。足りない長さや重複は Notion のページ ID で補う
- Zenn は 1 枚 3MB を超える画像を表示できない
- `public/*.md` の `id`・`updated_at` は qiita-cli が書き戻す値。同期処理はこれを引き継ぐ

## セットアップ

1. Notion DB に `Tags`（マルチセレクト）を追加する
2. Zenn で GitHub 連携を設定し、このリポジトリの `main` を連携する（https://zenn.dev/zenn/articles/connect-to-github）
3. Qiita でアクセストークン（`read_qiita`・`write_qiita`）を発行する
4. GitHub Secrets（Settings → Secrets and variables → Actions）に登録する
   - `NOTION_TOKEN`：Notion のインテグレーションのトークン。読み取り専用でよい
   - `NOTION_DATA_SOURCE_ID`：Notion DB のデータソース ID
   - `QIITA_TOKEN`：Qiita のアクセストークン

## ローカルで実行する

`.env` に `NOTION_TOKEN` と `NOTION_DATA_SOURCE_ID` を書く（`.gitignore` 済み）。

```sh
npm ci

# ファイルを書き換えずに、作成・更新・非公開化の予定だけを出力する
npm run sync:dry

# ファイルを書き出す
npm run sync

# 表示を確認する
npm run zenn:preview   # http://localhost:8000
npm run qiita:preview  # http://localhost:8888（Qiita のログインが必要）

# テストと型チェック
npm test
npm run typecheck
```

ローカルで書き出したファイルはコミットしなくてよい。本番の同期は GitHub Actions が行う。
