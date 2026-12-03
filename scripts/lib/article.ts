import { createHash } from 'node:crypto';
import type { PageObjectResponse } from '@notionhq/client';
import {
	joinFrontmatter,
	qiitaFrontmatter,
	zennFrontmatter,
} from './frontmatter.ts';

// Notion DB のプロパティ名。ポートフォリオ（nekihcom/portfolio）と同じ DB を読む
export const PROP = {
	title: 'Title',
	slug: 'Slug',
	category: 'Category',
	status: 'Status',
	tags: 'Tags',
	noteKey: 'NoteKey',
} as const;

export const TARGET_CATEGORY = 'tech';
export const PUBLISHED = 'Published';
export const DEFAULT_EMOJI = '📝';

const PORTFOLIO_URL = 'https://www.mchkn.com';
const NOTE_URL = 'https://note.com/nekihcom';

export interface Article {
	pageId: string;
	title: string;
	slug: string;
	category?: string;
	status?: string;
	tags: string[];
	noteKey?: string;
	emoji: string;
}

type Property = PageObjectResponse['properties'][string];

function text(prop: Property | undefined): string {
	if (prop?.type === 'title') return prop.title.map((t) => t.plain_text).join('');
	if (prop?.type === 'rich_text')
		return prop.rich_text.map((t) => t.plain_text).join('');
	return '';
}

export function readArticle(page: PageObjectResponse): Article {
	const p = page.properties;
	const category = p[PROP.category];
	const status = p[PROP.status];
	const tags = p[PROP.tags];
	return {
		pageId: page.id,
		title: text(p[PROP.title]).trim(),
		slug: text(p[PROP.slug]).trim(),
		category:
			category?.type === 'select' ? category.select?.name || undefined : undefined,
		status: status?.type === 'status' ? status.status?.name || undefined : undefined,
		tags:
			tags?.type === 'multi_select' ? tags.multi_select.map((t) => t.name) : [],
		noteKey: text(p[PROP.noteKey]).trim() || undefined,
		emoji: page.icon?.type === 'emoji' ? page.icon.emoji : DEFAULT_EMOJI,
	};
}

export type Decision =
	| { action: 'publish' }
	| { action: 'skip'; reason: string }
	| { action: 'unpublish' };

// Notion から取得した記事を、出力・スキップ・非公開化のどれにするか決める
export function decide(article: Article): Decision {
	if (article.status !== PUBLISHED || article.category !== TARGET_CATEGORY) {
		return { action: 'unpublish' };
	}
	if (!article.title) return { action: 'skip', reason: 'Title が未入力' };
	// Qiita はタグが 1 個以上必須
	if (article.tags.length === 0) return { action: 'skip', reason: 'Tags が未設定' };
	return { action: 'publish' };
}

export function originalLink(article: Article): { label: string; url: string } {
	if (article.noteKey) {
		return { label: 'note', url: `${NOTE_URL}/n/${article.noteKey}` };
	}
	return { label: 'ポートフォリオ', url: `${PORTFOLIO_URL}/blog/${article.slug}` };
}

export function withFooter(body: string, article: Article): string {
	const { label, url } = originalLink(article);
	const footer = `---\n\nこの記事は[${label}](${url})にも掲載しています。\n`;
	return body ? `${body.trimEnd()}\n\n${footer}` : footer;
}

export interface ArticleFiles {
	zenn: string;
	qiita: string;
	// 前回の同期から内容が変わったかの判定に使う。qiita-cli が書き戻す id・updated_at は含めない
	hash: string;
}

export function buildFiles(
	article: Article,
	body: { zenn: string; qiita: string },
	qiitaMeta: { id: string | null; updatedAt: string },
): ArticleFiles {
	const zenn = joinFrontmatter(
		zennFrontmatter({
			title: article.title,
			emoji: article.emoji,
			tags: article.tags,
			published: true,
		}),
		withFooter(body.zenn, article),
	);
	const qiitaBody = withFooter(body.qiita, article);
	const qiitaInput = { title: article.title, tags: article.tags, ignorePublish: false };
	const qiita = joinFrontmatter(
		qiitaFrontmatter({ ...qiitaInput, ...qiitaMeta }),
		qiitaBody,
	);
	const qiitaForHash = joinFrontmatter(
		qiitaFrontmatter({ ...qiitaInput, id: null, updatedAt: '' }),
		qiitaBody,
	);
	const hash = createHash('sha256')
		.update(zenn)
		.update('\0')
		.update(qiitaForHash)
		.digest('hex');
	return { zenn, qiita, hash };
}
