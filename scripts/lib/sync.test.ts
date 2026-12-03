import assert from 'node:assert/strict';
import { existsSync, readdirSync } from 'node:fs';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, test } from 'node:test';
import type { PageObjectResponse } from '@notionhq/client';
import type { BlockNode } from './convert.ts';
import { node, type PageInput, p, page } from './fixtures.ts';
import { splitFrontmatter } from './frontmatter.ts';
import { qiitaPath, STATE_PATH, sync, zennPath } from './sync.ts';

const PAGE_ID = '1a2b3c4d-0000-0000-0000-000000000000';
const SLUG = 'test-article-slug';

let root: string;
let pages: PageObjectResponse[];
let trees: Record<string, BlockNode[]>;
let warnings: string[];

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
const fakeFetch: typeof fetch = async () =>
	new Response(PNG, { headers: { 'content-type': 'image/png' } });

const run = (dryRun = false) =>
	sync({
		rootDir: root,
		dryRun,
		listPages: async () => pages,
		fetchTree: async (id) => trees[id] ?? [],
		fetchImpl: fakeFetch,
		warn: (m) => warnings.push(m),
	});

const setPage = (input: PageInput = {}, tree: BlockNode[] = [p('本文')]) => {
	pages = [page({ id: PAGE_ID, ...input })];
	trees = { [PAGE_ID]: tree };
};

const read = (rel: string) => readFile(join(root, rel), 'utf8');
const frontmatter = async (rel: string) => splitFrontmatter(await read(rel))?.data;

beforeEach(async () => {
	root = await mkdtemp(join(tmpdir(), 'tech-contents-'));
	pages = [];
	trees = {};
	warnings = [];
});

afterEach(async () => {
	await rm(root, { recursive: true, force: true });
});

describe('同期', () => {
	test('新規の記事を Zenn 用・Qiita 用に書き出す', async () => {
		setPage();
		const summary = await run();
		assert.deepEqual(summary.created, [SLUG]);
		assert.equal((await frontmatter(zennPath(SLUG)))?.published, true);
		assert.equal((await frontmatter(qiitaPath(SLUG)))?.ignorePublish, false);
		const state = JSON.parse(await read(STATE_PATH));
		assert.equal(state.pages[PAGE_ID].slug, SLUG);
	});

	test('内容が変わらなければ書き換えない', async () => {
		setPage();
		await run();
		const before = await read(zennPath(SLUG));
		const summary = await run();
		assert.deepEqual(summary.unchanged, [SLUG]);
		assert.deepEqual(summary.updated, []);
		assert.equal(await read(zennPath(SLUG)), before);
	});

	test('qiita-cli が id を書き戻しても、変更なしと判定し id を消さない', async () => {
		setPage();
		await run();
		const path = join(root, qiitaPath(SLUG));
		const text = (await readFile(path, 'utf8'))
			.replace('id: null', 'id: abc123')
			.replace('updated_at: ""', "updated_at: '2026-01-01T00:00:00+09:00'");
		await writeFile(path, text);

		assert.deepEqual((await run()).unchanged, [SLUG]);

		trees[PAGE_ID] = [p('変更後')];
		assert.deepEqual((await run()).updated, [SLUG]);
		const fm = await frontmatter(qiitaPath(SLUG));
		assert.equal(fm?.id, 'abc123');
		assert.equal(fm?.updated_at, '2026-01-01T00:00:00+09:00');
	});

	test('Notion で Slug を変えても、ファイル名（Zenn の slug）は変えない', async () => {
		setPage();
		await run();
		setPage({ slug: 'renamed-article-slug' });
		await run();
		assert.ok(existsSync(join(root, zennPath(SLUG))));
		assert.ok(!existsSync(join(root, zennPath('renamed-article-slug'))));
	});

	test('対象から外れた記事は、Zenn を非公開に、Qiita を同期対象外にする', async () => {
		setPage();
		await run();
		pages = [];
		const summary = await run();
		assert.deepEqual(summary.unpublished, [SLUG]);
		assert.equal((await frontmatter(zennPath(SLUG)))?.published, false);
		assert.equal((await frontmatter(qiitaPath(SLUG)))?.ignorePublish, true);
		assert.match(await read(zennPath(SLUG)), /本文/);

		// 2 回目以降は何もしない
		assert.deepEqual((await run()).unpublished, []);
	});

	test('再び対象になった記事は公開に戻す', async () => {
		setPage();
		await run();
		pages = [];
		await run();
		setPage();
		const summary = await run();
		assert.deepEqual(summary.updated, [SLUG]);
		assert.equal((await frontmatter(zennPath(SLUG)))?.published, true);
		assert.equal((await frontmatter(qiitaPath(SLUG)))?.ignorePublish, false);
	});

	test('タグのない記事はスキップし、前回の出力を残す', async () => {
		setPage();
		await run();
		setPage({ tags: [] });
		const summary = await run();
		assert.equal(summary.skipped.length, 1);
		assert.deepEqual(summary.unpublished, []);
		assert.equal((await frontmatter(zennPath(SLUG)))?.published, true);
		assert.equal(warnings.length, 1);
	});

	test('Notion の画像を保存し、Zenn と Qiita でそれぞれの URL で参照する', async () => {
		setPage({}, [
			node('image', { type: 'file', file: { url: 'https://s3.example/a.png?x=1' }, caption: [] }),
		]);
		await run();
		const dir = join(root, 'images', PAGE_ID.replace(/-/g, ''));
		const [file] = readdirSync(dir);
		assert.match(file, /^[0-9a-f]{16}\.png$/);
		const rel = `images/${PAGE_ID.replace(/-/g, '')}/${file}`;
		assert.match(await read(zennPath(SLUG)), new RegExp(`!\\[\\]\\(/${rel}\\)`));
		assert.match(
			await read(qiitaPath(SLUG)),
			new RegExp(`!\\[\\]\\(https://raw\\.githubusercontent\\.com/nekihcom/tech-contents/main/${rel}\\)`),
		);
	});

	test('--dry-run ではファイルを書き込まない', async () => {
		setPage({}, [
			node('image', { type: 'file', file: { url: 'https://s3.example/a.png' }, caption: [] }),
		]);
		const summary = await run(true);
		assert.deepEqual(summary.created, [SLUG]);
		assert.ok(!existsSync(join(root, 'articles')));
		assert.ok(!existsSync(join(root, 'images')));
		assert.ok(!existsSync(join(root, STATE_PATH)));
	});
});
