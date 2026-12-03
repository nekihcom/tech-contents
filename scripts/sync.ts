// Notion の技術記事（Category=tech）を、Zenn 用（articles/）と Qiita 用（public/）の Markdown に書き出す。
// 必要な環境変数: NOTION_TOKEN（読み取り専用で可）、NOTION_DATA_SOURCE_ID
// --dry-run を付けると、ファイルを書き換えずに作成・更新・非公開化の予定だけを出力する
import { fileURLToPath } from 'node:url';
import { createNotionClient, fetchBlockTree, queryTargetPages } from './lib/notion.ts';
import { sync } from './lib/sync.ts';

const rootDir = fileURLToPath(new URL('..', import.meta.url));
const dryRun = process.argv.includes('--dry-run');

try {
	process.loadEnvFile(`${rootDir}.env`);
} catch {
	// .env がない環境（CI など）では process.env の値だけを使う
}

const token = process.env.NOTION_TOKEN;
const dataSourceId = process.env.NOTION_DATA_SOURCE_ID;
if (!token || !dataSourceId) {
	throw new Error('NOTION_TOKEN / NOTION_DATA_SOURCE_ID が未設定');
}

const notion = createNotionClient(token);
const summary = await sync({
	rootDir,
	dryRun,
	listPages: () => queryTargetPages(notion, dataSourceId),
	fetchTree: (pageId) => fetchBlockTree(notion, pageId),
	warn: (m) => console.warn(`::warning::${m}`),
});

const prefix = dryRun ? '[dry-run] ' : '';
const report = (label: string, items: string[]) => {
	console.log(`${prefix}${label}: ${items.length} 件`);
	for (const item of items) console.log(`  - ${item}`);
};
report('作成', summary.created);
report('更新', summary.updated);
report('非公開化', summary.unpublished);
report('スキップ', summary.skipped);
console.log(`${prefix}変更なし: ${summary.unchanged.length} 件`);
