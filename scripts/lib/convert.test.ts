import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { type BlockNode, renderMarkdown, richTextToMarkdown, type Target } from './convert.ts';
import { node, p, rt } from './fixtures.ts';

const render = (nodes: BlockNode[], target: Target, images: Record<string, string> = {}) => {
	const warnings: string[] = [];
	const md = renderMarkdown(nodes, {
		target,
		imageUrl: (id) => images[id],
		warn: (m) => warnings.push(m),
	});
	return { md, warnings };
};

const both = (nodes: BlockNode[]) => ({
	zenn: render(nodes, 'zenn').md,
	qiita: render(nodes, 'qiita').md,
});

describe('リッチテキスト', () => {
	test('装飾とリンクを Markdown にする', () => {
		assert.equal(
			richTextToMarkdown([
				rt('太字', { bold: true }),
				rt(' と '),
				rt('code', { code: true }),
				rt(' と '),
				rt('リンク', {}, 'https://example.com'),
				rt('と'),
				rt('消し', { strikethrough: true }),
				rt('と'),
				rt('斜体', { italic: true }),
			]),
			'**太字** と `code` と [リンク](https://example.com)と~~消し~~と*斜体*',
		);
	});

	test('前後の空白は装飾の外に出す', () => {
		assert.equal(richTextToMarkdown([rt(' 太字 ', { bold: true })]), ' **太字** ');
	});

	test('バッククォートを含むコードは、長い区切りで囲む', () => {
		assert.equal(richTextToMarkdown([rt('a`b', { code: true })]), '``a`b``');
	});

	test('Notion 内リンクは絶対 URL にする', () => {
		assert.equal(richTextToMarkdown([rt('x', {}, '/abc')]), '[x](https://www.notion.so/abc)');
	});
});

describe('ブロックの変換', () => {
	test('見出しは 1 段下げる', () => {
		const md = render(
			[
				node('heading_1', { rich_text: [rt('A')] }),
				node('heading_2', { rich_text: [rt('B')] }),
				node('heading_3', { rich_text: [rt('C')] }),
			],
			'zenn',
		).md;
		assert.equal(md, '## A\n\n### B\n\n#### C\n');
	});

	test('リストは連続させ、番号と入れ子を保つ', () => {
		const md = render(
			[
				node('bulleted_list_item', { rich_text: [rt('a')] }, [
					node('bulleted_list_item', { rich_text: [rt('a-1')] }),
				]),
				node('bulleted_list_item', { rich_text: [rt('b')] }),
				node('numbered_list_item', { rich_text: [rt('one')] }),
				node('numbered_list_item', { rich_text: [rt('two')] }),
				node('to_do', { rich_text: [rt('done')], checked: true }),
			],
			'zenn',
		).md;
		assert.equal(md, '- a\n  - a-1\n- b\n\n1. one\n2. two\n\n- [x] done\n');
	});

	test('コールアウト', () => {
		const nodes = [node('callout', { rich_text: [rt('注意')], color: 'gray_background' })];
		assert.deepEqual(both(nodes), {
			zenn: ':::message\n注意\n:::\n',
			qiita: ':::note info\n注意\n:::\n',
		});
	});

	test('赤・黄のコールアウトは警告にする', () => {
		const red = [node('callout', { rich_text: [rt('x')], color: 'red_background' })];
		const yellow = [node('callout', { rich_text: [rt('x')], color: 'yellow_background' })];
		assert.equal(render(red, 'zenn').md, ':::message alert\nx\n:::\n');
		assert.equal(render(red, 'qiita').md, ':::note alert\nx\n:::\n');
		assert.equal(render(yellow, 'zenn').md, ':::message\nx\n:::\n');
		assert.equal(render(yellow, 'qiita').md, ':::note warn\nx\n:::\n');
	});

	test('トグル', () => {
		const nodes = [node('toggle', { rich_text: [rt('詳細 <b>')] }, [p('中身')])];
		assert.deepEqual(both(nodes), {
			zenn: ':::details 詳細 <b>\n中身\n:::\n',
			qiita: '<details><summary>詳細 &lt;b&gt;</summary>\n\n中身\n\n</details>\n',
		});
	});

	test('入れ子の ::: は外側のコロンを増やす', () => {
		const nodes = [
			node('toggle', { rich_text: [rt('外')] }, [
				node('callout', { rich_text: [rt('内')], color: 'default' }),
			]),
		];
		assert.equal(
			render(nodes, 'zenn').md,
			'::::details 外\n:::message\n内\n:::\n::::\n',
		);
	});

	test('数式ブロック', () => {
		const nodes = [node('equation', { expression: 'E=mc^2' })];
		assert.deepEqual(both(nodes), {
			zenn: '$$\nE=mc^2\n$$\n',
			qiita: '```math\nE=mc^2\n```\n',
		});
	});

	test('コードブロックは言語名を読み替え、中のバッククォートより長い区切りにする', () => {
		const md = render(
			[node('code', { rich_text: [rt('a\n```\nb')], language: 'plain text', caption: [] })],
			'zenn',
		).md;
		assert.equal(md, '````text\na\n```\nb\n````\n');
	});

	test('ブックマーク・埋め込みは URL 単独行にする', () => {
		const nodes = [
			node('bookmark', { url: 'https://example.com/a', caption: [] }),
			node('embed', { url: 'https://example.com/b', caption: [] }),
		];
		assert.deepEqual(both(nodes), {
			zenn: 'https://example.com/a\n\nhttps://example.com/b\n',
			qiita: 'https://example.com/a\n\nhttps://example.com/b\n',
		});
	});

	test('Notion の画像は出力先ごとの URL にし、外部画像はそのまま使う', () => {
		const nodes = [
			node('image', { type: 'file', file: { url: 'https://s3/x.png' }, caption: [rt('図1')] }, [], 'img-1'),
			node('image', { type: 'external', external: { url: 'https://note/x.png' }, caption: [] }),
		];
		assert.equal(
			render(nodes, 'zenn', { 'img-1': '/images/p/a.png' }).md,
			'![図1](/images/p/a.png)\n*図1*\n\n![](https://note/x.png)\n',
		);
		assert.equal(
			render(nodes, 'qiita', { 'img-1': 'https://raw/images/p/a.png' }).md,
			'![図1](https://raw/images/p/a.png)\n*図1*\n\n![](https://note/x.png)\n',
		);
	});

	test('保存できなかった画像は省略して警告する', () => {
		const { md, warnings } = render(
			[node('image', { type: 'file', file: { url: 'x' }, caption: [] })],
			'zenn',
		);
		assert.equal(md, '');
		assert.equal(warnings.length, 1);
	});

	test('表は 1 行目を見出しにし、| をエスケープする', () => {
		const row = (...cells: string[]) => node('table_row', { cells: cells.map((c) => [rt(c)]) });
		const md = render(
			[node('table', { has_column_header: true }, [row('a', 'b'), row('1|2', '3')])],
			'qiita',
		).md;
		assert.equal(md, '| a | b |\n| --- | --- |\n| 1\\|2 | 3 |\n');
	});

	test('引用は子ブロックも含めて > を付ける', () => {
		const md = render([node('quote', { rich_text: [rt('a')] }, [p('b')])], 'zenn').md;
		assert.equal(md, '> a\n>\n> b\n');
	});

	test('未対応のブロックは省略して警告する', () => {
		const { md, warnings } = render([node('child_database', { title: 'db' }), p('本文')], 'zenn');
		assert.equal(md, '本文\n');
		assert.equal(warnings.length, 1);
	});

	test('空の段落は出力しない', () => {
		assert.equal(render([p('a'), p(''), p('b')], 'zenn').md, 'a\n\nb\n');
	});
});
