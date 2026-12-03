import type {
	BlockObjectResponse,
	RichTextItemResponse,
} from '@notionhq/client';

// Notion のブロックを、Zenn 用・Qiita 用の Markdown に変換する。
// notion-to-md はカスタム変換を登録したブロックの子を出力しないため、Zenn と Qiita で記法を出し分けるには自前で組み立てる方が確実

export type Target = 'zenn' | 'qiita';

export interface BlockNode {
	block: BlockObjectResponse;
	children: BlockNode[];
}

export interface RenderOptions {
	target: Target;
	// Notion にアップロードされた画像の、出力先での URL。保存できなかった画像は undefined
	imageUrl: (blockId: string) => string | undefined;
	warn?: (message: string) => void;
}

// Notion のコード言語名のうち、Zenn・Qiita のハイライトが解釈できないものだけを読み替える
const CODE_LANG: Record<string, string> = {
	'plain text': 'text',
	'c++': 'cpp',
	'c#': 'csharp',
	'f#': 'fsharp',
	'objective-c': 'objectivec',
	'vb.net': 'vbnet',
	'java/c/c++/c#': 'java',
	markup: 'html',
};

const LIST_TYPES = new Set([
	'bulleted_list_item',
	'numbered_list_item',
	'to_do',
]);

export function renderMarkdown(nodes: BlockNode[], opts: RenderOptions): string {
	const md = renderNodes(nodes, opts)
		.replace(/\n{3,}/g, '\n\n')
		.trim();
	return md ? `${md}\n` : '';
}

function renderNodes(nodes: BlockNode[], opts: RenderOptions): string {
	let out = '';
	let prevType: string | undefined;
	let number = 0;
	for (const node of nodes) {
		const { type } = node.block;
		number = type === 'numbered_list_item' && prevType === type ? number + 1 : 1;
		const md = renderNode(node, opts, number);
		if (md === undefined) continue;
		// 連続するリスト項目は空行を挟むと別のリストに分かれるため、改行 1 つでつなぐ
		const sep =
			out === '' ? '' : LIST_TYPES.has(type) && prevType === type ? '\n' : '\n\n';
		out += sep + md;
		prevType = type;
	}
	return out;
}

function renderNode(
	node: BlockNode,
	opts: RenderOptions,
	number: number,
): string | undefined {
	const { block } = node;
	const children = () => renderNodes(node.children, opts);
	const withChildren = (head: string) => {
		const body = children();
		return body ? `${head}\n\n${body}` : head;
	};

	switch (block.type) {
		case 'paragraph': {
			const text = richTextToMarkdown(block.paragraph.rich_text);
			if (!text && node.children.length === 0) return undefined;
			return withChildren(text);
		}
		// 記事タイトルが h1 になるため、本文の見出しは 1 段下げる
		case 'heading_1':
			return withChildren(`## ${richTextToMarkdown(block.heading_1.rich_text)}`);
		case 'heading_2':
			return withChildren(`### ${richTextToMarkdown(block.heading_2.rich_text)}`);
		case 'heading_3':
			return withChildren(`#### ${richTextToMarkdown(block.heading_3.rich_text)}`);
		case 'bulleted_list_item':
			return listItem(
				'- ',
				richTextToMarkdown(block.bulleted_list_item.rich_text),
				children(),
			);
		case 'numbered_list_item':
			return listItem(
				`${number}. `,
				richTextToMarkdown(block.numbered_list_item.rich_text),
				children(),
			);
		case 'to_do':
			return listItem(
				block.to_do.checked ? '- [x] ' : '- [ ] ',
				richTextToMarkdown(block.to_do.rich_text),
				children(),
			);
		case 'quote': {
			const body = [richTextToMarkdown(block.quote.rich_text), children()]
				.filter(Boolean)
				.join('\n\n');
			return body
				.split('\n')
				.map((line) => (line ? `> ${line}` : '>'))
				.join('\n');
		}
		case 'callout': {
			const body = [richTextToMarkdown(block.callout.rich_text), children()]
				.filter(Boolean)
				.join('\n\n');
			return container(calloutKind(block.callout.color, opts.target), body);
		}
		case 'toggle': {
			const summary = plainText(block.toggle.rich_text).replace(/\n/g, ' ');
			const body = children();
			if (opts.target === 'zenn') return container(`details ${summary}`, body);
			return `<details><summary>${escapeHtml(summary)}</summary>\n\n${body}\n\n</details>`;
		}
		case 'code': {
			const lang = CODE_LANG[block.code.language] ?? block.code.language;
			const body = plainText(block.code.rich_text);
			const fence = '`'.repeat(Math.max(3, longestRun(body, '`') + 1));
			return `${fence}${lang}\n${body}\n${fence}`;
		}
		case 'equation': {
			const expr = block.equation.expression;
			return opts.target === 'zenn'
				? `$$\n${expr}\n$$`
				: `\`\`\`math\n${expr}\n\`\`\``;
		}
		case 'divider':
			return '---';
		case 'image': {
			const { image } = block;
			const url =
				image.type === 'external'
					? image.external.url
					: image.type === 'file'
						? opts.imageUrl(block.id)
						: undefined;
			if (!url) {
				opts.warn?.(`画像を出力できないため省略した (block ${block.id})`);
				return undefined;
			}
			const caption = plainText(image.caption).replace(/\n/g, ' ');
			const alt = caption.replace(/[[\]]/g, '');
			return caption ? `![${alt}](${url})\n*${caption}*` : `![](${url})`;
		}
		// URL だけの行は、Zenn・Qiita ともにリンクカードとして表示される
		case 'bookmark':
			return block.bookmark.url || undefined;
		case 'link_preview':
			return block.link_preview.url || undefined;
		case 'embed':
			return block.embed.url || undefined;
		case 'video':
			if (block.video.type === 'external') return block.video.external.url;
			opts.warn?.(`Notion にアップロードされた動画は省略した (block ${block.id})`);
			return undefined;
		case 'file':
		case 'pdf': {
			const media = block.type === 'file' ? block.file : block.pdf;
			if (media.type === 'external') {
				const label = plainText(media.caption) || media.external.url;
				return `[${label}](${media.external.url})`;
			}
			opts.warn?.(`Notion にアップロードされたファイルは省略した (block ${block.id})`);
			return undefined;
		}
		case 'table':
			return table(node);
		case 'column_list':
		case 'column':
		case 'synced_block':
			return children() || undefined;
		// Zenn・Qiita とも目次は自動で表示されるため不要
		case 'table_of_contents':
		case 'breadcrumb':
			return undefined;
		default:
			opts.warn?.(`未対応のブロックを省略した: ${block.type} (block ${block.id})`);
			return undefined;
	}
}

function listItem(marker: string, text: string, children: string): string {
	const pad = ' '.repeat(marker.length);
	const head = marker + text.replace(/\n/g, `\n${pad}`);
	if (!children) return head;
	return `${head}\n${indent(children, pad)}`;
}

function indent(text: string, pad: string): string {
	return text
		.split('\n')
		.map((line) => (line ? pad + line : line))
		.join('\n');
}

function calloutKind(color: string, target: Target): string {
	const red = color.startsWith('red');
	const yellow = color.startsWith('yellow') || color.startsWith('orange');
	if (target === 'zenn') return red ? 'message alert' : 'message';
	return red ? 'note alert' : yellow ? 'note warn' : 'note info';
}

// ::: の入れ子は、外側のコロンを内側より多くしないと閉じ位置を誤認されるため、中身の最長より 1 つ多くする
export function container(head: string, body: string): string {
	const colons = ':'.repeat(Math.max(3, longestLineStartRun(body, ':') + 1));
	return `${colons}${head}\n${body}\n${colons}`;
}

function longestLineStartRun(text: string, ch: string): number {
	let max = 0;
	for (const line of text.split('\n')) {
		const m = line.trimStart().match(new RegExp(`^\\${ch}+`));
		if (m) max = Math.max(max, m[0].length);
	}
	return max;
}

function longestRun(text: string, ch: string): number {
	let max = 0;
	for (const m of text.matchAll(new RegExp(`\\${ch}+`, 'g'))) {
		max = Math.max(max, m[0].length);
	}
	return max;
}

function table(node: BlockNode): string | undefined {
	const rows = node.children
		.map(({ block }) => (block.type === 'table_row' ? block.table_row.cells : undefined))
		.filter((cells) => cells !== undefined)
		.map((cells) =>
			cells.map((cell) =>
				richTextToMarkdown(cell).replace(/\|/g, '\\|').replace(/\n/g, '<br>'),
			),
		);
	if (rows.length === 0) return undefined;
	// Markdown の表は見出し行が必須のため、Notion で列見出しが未設定でも 1 行目を見出しにする
	const toRow = (cells: string[]) => `| ${cells.join(' | ')} |`;
	const [head, ...body] = rows;
	return [toRow(head), toRow(head.map(() => '---')), ...body.map(toRow)].join('\n');
}

export function plainText(items: RichTextItemResponse[]): string {
	return items.map((t) => t.plain_text).join('');
}

export function richTextToMarkdown(items: RichTextItemResponse[]): string {
	return items
		.map((item) => {
			if (item.type === 'equation') return `$${item.equation.expression}$`;
			// 前後の空白を装飾記号の内側に入れると、太字などとして解釈されなくなる
			const m = item.plain_text.match(/^(\s*)([\s\S]*?)(\s*)$/);
			const [, lead = '', core = '', trail = ''] = m ?? [];
			if (!core) return item.plain_text;
			const { code, bold, italic, strikethrough } = item.annotations;
			let s = code ? inlineCode(core) : core;
			if (strikethrough) s = `~~${s}~~`;
			if (italic) s = `*${s}*`;
			if (bold) s = `**${s}**`;
			if (item.href) s = `[${s}](${absoluteUrl(item.href)})`;
			return lead + s + trail;
		})
		.join('');
}

function inlineCode(text: string): string {
	const ticks = '`'.repeat(longestRun(text, '`') + 1);
	const pad = text.startsWith('`') || text.endsWith('`') ? ' ' : '';
	return `${ticks}${pad}${text}${pad}${ticks}`;
}

// Notion 内のページへのリンクは "/<id>" の相対パスで返るため、外部から開ける URL にする
function absoluteUrl(href: string): string {
	return href.startsWith('/') ? `https://www.notion.so${href}` : href;
}

function escapeHtml(text: string): string {
	return text
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;');
}
