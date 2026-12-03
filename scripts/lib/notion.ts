import {
	Client,
	isFullBlock,
	isFullPage,
	iteratePaginatedAPI,
	type PageObjectResponse,
} from '@notionhq/client';
import { PROP, PUBLISHED, TARGET_CATEGORY } from './article.ts';
import type { BlockNode } from './convert.ts';

export function createNotionClient(token: string): Client {
	return new Client({ auth: token });
}

// 公開対象の記事（Status=Published かつ Category=tech）だけを取得する。
// 対象外になった記事は、前回の同期結果（.sync/state.json）との差分で非公開化する
export async function queryTargetPages(
	notion: Client,
	dataSourceId: string,
): Promise<PageObjectResponse[]> {
	const pages: PageObjectResponse[] = [];
	for await (const page of iteratePaginatedAPI(notion.dataSources.query, {
		data_source_id: dataSourceId,
		filter: {
			and: [
				{ property: PROP.status, status: { equals: PUBLISHED } },
				{ property: PROP.category, select: { equals: TARGET_CATEGORY } },
			],
		},
	})) {
		if (isFullPage(page)) pages.push(page);
	}
	return pages;
}

// 子ページ・子データベースの中身は記事本文ではないため、たどらない
const SKIP_CHILDREN = new Set(['child_page', 'child_database']);

export async function fetchBlockTree(
	notion: Client,
	blockId: string,
): Promise<BlockNode[]> {
	const nodes: BlockNode[] = [];
	for await (const block of iteratePaginatedAPI(notion.blocks.children.list, {
		block_id: blockId,
	})) {
		if (!isFullBlock(block)) continue;
		let children: BlockNode[] = [];
		if (block.has_children && !SKIP_CHILDREN.has(block.type)) {
			// 同期ブロックの複製側は子を持たず、中身は複製元にある
			const source =
				block.type === 'synced_block'
					? (block.synced_block.synced_from?.block_id ?? block.id)
					: block.id;
			children = await fetchBlockTree(notion, source);
		}
		nodes.push({ block, children });
	}
	return nodes;
}
