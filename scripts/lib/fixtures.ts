// テスト用に、Notion API の応答と同じ形のオブジェクトを最小限の項目で組み立てる
import type {
	BlockObjectResponse,
	PageObjectResponse,
	RichTextItemResponse,
} from '@notionhq/client';
import type { BlockNode } from './convert.ts';

type Annotations = Partial<RichTextItemResponse['annotations']>;

export function rt(
	text: string,
	annotations: Annotations = {},
	href: string | null = null,
): RichTextItemResponse {
	return {
		type: 'text',
		text: { content: text, link: href ? { url: href } : null },
		plain_text: text,
		href,
		annotations: {
			bold: false,
			italic: false,
			strikethrough: false,
			underline: false,
			code: false,
			color: 'default',
			...annotations,
		},
	} as RichTextItemResponse;
}

let seq = 0;

export function node(
	type: string,
	content: Record<string, unknown>,
	children: BlockNode[] = [],
	id = `block-${++seq}`,
): BlockNode {
	return {
		block: {
			object: 'block',
			id,
			type,
			[type]: content,
			has_children: children.length > 0,
		} as unknown as BlockObjectResponse,
		children,
	};
}

export const p = (text: string, children: BlockNode[] = []) =>
	node('paragraph', { rich_text: text ? [rt(text)] : [], color: 'default' }, children);

export interface PageInput {
	id?: string;
	title?: string;
	slug?: string;
	category?: string | null;
	status?: string;
	tags?: string[];
	noteKey?: string;
	emoji?: string;
}

export function page(input: PageInput = {}): PageObjectResponse {
	const id = input.id ?? '1a2b3c4d-0000-0000-0000-000000000000';
	return {
		object: 'page',
		id,
		url: `https://www.notion.so/${id.replace(/-/g, '')}`,
		icon: input.emoji ? { type: 'emoji', emoji: input.emoji } : null,
		properties: {
			Title: { type: 'title', title: [rt(input.title ?? 'テスト記事')] },
			Slug: { type: 'rich_text', rich_text: [rt(input.slug ?? 'test-article-slug')] },
			Category: {
				type: 'select',
				select:
					input.category === null ? null : { name: input.category ?? 'tech' },
			},
			Status: { type: 'status', status: { name: input.status ?? 'Published' } },
			Tags: {
				type: 'multi_select',
				multi_select: (input.tags ?? ['typescript']).map((name) => ({ name })),
			},
			NoteKey: {
				type: 'rich_text',
				rich_text: input.noteKey ? [rt(input.noteKey)] : [],
			},
		},
	} as unknown as PageObjectResponse;
}
