// Zenn の slug の制約: 英小文字・数字・ハイフン・アンダースコアのみ、12〜50 文字
const MIN = 12;
const MAX = 50;
const ZENN_SLUG = /^[a-z0-9_-]{12,50}$/;

export function isZennSlug(slug: string): boolean {
	return ZENN_SLUG.test(slug);
}

// Notion の Slug から Zenn の slug を作る。足りない長さや重複は、Notion のページ ID で補う
export function makeZennSlug(
	notionSlug: string,
	pageId: string,
	used: ReadonlySet<string>,
): string {
	const id = pageId.replace(/-/g, '').toLowerCase();
	let slug = notionSlug
		.toLowerCase()
		.replace(/[^a-z0-9_-]+/g, '-')
		.replace(/-{2,}/g, '-')
		.replace(/^[-_]+|[-_]+$/g, '');

	if (!slug) {
		slug = id;
	} else if (slug.length < MIN) {
		slug = `${slug}-${id.slice(0, Math.max(8, MIN - slug.length - 1))}`;
	}
	slug = truncate(slug, MAX);

	if (used.has(slug)) {
		const suffix = `-${id.slice(0, 8)}`;
		slug = `${truncate(slug, MAX - suffix.length)}${suffix}`;
	}
	// ページ ID の先頭が一致する極端な重複は、ID 全体を使って確実に避ける
	if (used.has(slug)) slug = id;
	return slug;
}

function truncate(slug: string, max: number): string {
	return slug.length > max ? slug.slice(0, max).replace(/[-_]+$/, '') : slug;
}
