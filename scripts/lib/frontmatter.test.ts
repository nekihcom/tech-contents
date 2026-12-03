import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
	joinFrontmatter,
	patchFrontmatter,
	qiitaFrontmatter,
	qiitaTags,
	readQiitaMeta,
	splitFrontmatter,
	zennFrontmatter,
	zennTopics,
} from './frontmatter.ts';

test('Zenn の topics は空白・記号を除いた英数字を小文字で最大 5 個', () => {
	assert.deepEqual(
		zennTopics(['TypeScript', '設計', 'Next.js', 'Claude Code', 'claudecode', 'a', 'b']),
		['typescript', 'nextjs', 'claudecode', 'a', 'b'],
	);
});

test('Qiita のタグは最大 5 個で、空白はハイフンにする', () => {
	assert.deepEqual(qiitaTags(['GitHub Actions', '設計', 'a', 'b', 'c', 'd']), [
		'GitHub-Actions',
		'設計',
		'a',
		'b',
		'c',
	]);
});

test('Zenn の frontmatter', () => {
	const text = joinFrontmatter(
		zennFrontmatter({ title: 'A: B', emoji: '📝', tags: ['TS'], published: true }),
		'本文\n',
	);
	assert.equal(
		text,
		'---\ntitle: "A: B"\nemoji: "📝"\ntype: "tech"\ntopics:\n  - "ts"\npublished: true\n---\n\n本文\n',
	);
});

test('Qiita の frontmatter は qiita-cli と同じキー順で、日時は引用する', () => {
	const text = joinFrontmatter(
		qiitaFrontmatter({
			title: 'T',
			tags: ['x'],
			ignorePublish: false,
			id: 'abc123',
			updatedAt: '2026-01-01T00:00:00+09:00',
		}),
		'本文\n',
	);
	assert.equal(
		text,
		[
			'---',
			'title: "T"',
			'tags:',
			'  - "x"',
			'private: false',
			'updated_at: "2026-01-01T00:00:00+09:00"',
			'id: "abc123"',
			'organization_url_name: null',
			'slide: false',
			'ignorePublish: false',
			'---',
			'',
			'本文',
			'',
		].join('\n'),
	);
});

test('qiita-cli が書き戻した id と updated_at を読む', () => {
	const written = [
		'---',
		'title: T',
		'tags:',
		'  - x',
		'private: false',
		"updated_at: '2026-01-01T00:00:00+09:00'",
		'id: abc123',
		'organization_url_name: null',
		'slide: false',
		'ignorePublish: false',
		'---',
		'本文',
	].join('\n');
	assert.deepEqual(readQiitaMeta(written), {
		id: 'abc123',
		updatedAt: '2026-01-01T00:00:00+09:00',
	});
});

test('新規の記事は id なし', () => {
	assert.deepEqual(readQiitaMeta(undefined), { id: null, updatedAt: '' });
});

test('frontmatter の一部だけを書き換え、本文は残す', () => {
	const text = joinFrontmatter({ title: 'T', published: true }, '本文\n\n---\n\n末尾\n');
	const patched = patchFrontmatter(text, { published: false });
	assert.deepEqual(splitFrontmatter(patched), {
		data: { title: 'T', published: false },
		body: '本文\n\n---\n\n末尾\n',
	});
});
