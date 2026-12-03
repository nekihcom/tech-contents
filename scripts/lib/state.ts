import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

// 前回の同期結果。Notion のページ ID をキーにする
export interface PageState {
	// 一度決めた slug は変えない（Zenn・Qiita の URL を保つため）
	slug: string;
	// 生成した内容のハッシュ。同じならファイルを書き換えない
	hash: string;
	published: boolean;
}

export interface SyncState {
	pages: Record<string, PageState>;
}

export async function loadState(path: string): Promise<SyncState> {
	if (!existsSync(path)) return { pages: {} };
	const data = JSON.parse(await readFile(path, 'utf8')) as Partial<SyncState>;
	return { pages: data.pages ?? {} };
}

export async function saveState(path: string, state: SyncState): Promise<void> {
	// キー順を固定して、実行ごとに無意味な差分が出ないようにする
	const pages = Object.fromEntries(
		Object.entries(state.pages).sort(([a], [b]) => a.localeCompare(b)),
	);
	await mkdir(dirname(path), { recursive: true });
	await writeFile(path, `${JSON.stringify({ pages }, null, '\t')}\n`);
}
