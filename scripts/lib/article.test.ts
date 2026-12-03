import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { buildFiles, decide, originalLink, readArticle } from './article.ts';
import { page } from './fixtures.ts';

describe('対象判定', () => {
	test('Published・tech・タグありは公開', () => {
		assert.deepEqual(decide(readArticle(page())), { action: 'publish' });
	});

	test('Published 以外は非公開化', () => {
		assert.equal(decide(readArticle(page({ status: 'Draft' }))).action, 'unpublish');
	});

	test('tech 以外・カテゴリ未設定は非公開化', () => {
		assert.equal(decide(readArticle(page({ category: 'life' }))).action, 'unpublish');
		assert.equal(decide(readArticle(page({ category: null }))).action, 'unpublish');
	});

	test('タグなしはスキップ', () => {
		assert.deepEqual(decide(readArticle(page({ tags: [] }))), {
			action: 'skip',
			reason: 'Tags が未設定',
		});
	});

	test('タイトルなしはスキップ', () => {
		assert.equal(decide(readArticle(page({ title: '' }))).action, 'skip');
	});
});

describe('記事の読み取り', () => {
	test('ページアイコンの絵文字を使い、なければ既定の絵文字にする', () => {
		assert.equal(readArticle(page({ emoji: '🚀' })).emoji, '🚀');
		assert.equal(readArticle(page()).emoji, '📝');
	});
});

describe('元記事リンク', () => {
	test('ポートフォリオ由来はブログ記事の URL', () => {
		assert.deepEqual(originalLink(readArticle(page({ slug: 'my-post' }))), {
			label: 'ポートフォリオ',
			url: 'https://www.mchkn.com/blog/my-post',
		});
	});

	test('note 由来は note の URL', () => {
		assert.deepEqual(originalLink(readArticle(page({ noteKey: 'n4842fbd29a32' }))), {
			label: 'note',
			url: 'https://note.com/nekihcom/n/n4842fbd29a32',
		});
	});
});

describe('ファイル生成', () => {
	const article = readArticle(page({ slug: 'my-post' }));
	const body = { zenn: '本文\n', qiita: '本文\n' };

	test('末尾に元記事リンクを付ける', () => {
		const files = buildFiles(article, body, { id: null, updatedAt: '' });
		const footer = '本文\n\n---\n\nこの記事は[ポートフォリオ](https://www.mchkn.com/blog/my-post)にも掲載しています。\n';
		assert.ok(files.zenn.endsWith(footer));
		assert.ok(files.qiita.endsWith(footer));
	});

	test('Qiita の id・updated_at を引き継ぐ', () => {
		const files = buildFiles(article, body, { id: 'abc', updatedAt: '2026-01-01' });
		assert.match(files.qiita, /^id: "abc"$/m);
		assert.match(files.qiita, /^updated_at: "2026-01-01"$/m);
	});

	test('ハッシュは qiita-cli が書き戻す値に左右されず、本文の変更で変わる', () => {
		const a = buildFiles(article, body, { id: null, updatedAt: '' });
		const b = buildFiles(article, body, { id: 'abc', updatedAt: '2026-01-01' });
		const c = buildFiles(article, { zenn: '変更\n', qiita: '変更\n' }, { id: null, updatedAt: '' });
		assert.equal(a.hash, b.hash);
		assert.notEqual(a.hash, c.hash);
	});
});
