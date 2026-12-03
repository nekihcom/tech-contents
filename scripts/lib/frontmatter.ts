import { parse, stringify } from 'yaml';

export type Frontmatter = Record<string, unknown>;

export interface ZennFrontmatterInput {
	title: string;
	emoji: string;
	tags: string[];
	published: boolean;
}

export interface QiitaFrontmatterInput {
	title: string;
	tags: string[];
	ignorePublish: boolean;
	// qiita-cli が publish 時に書き戻す値。消すと別記事として二重投稿されるため、既存ファイルから引き継ぐ
	id: string | null;
	updatedAt: string;
}

const MAX_TAGS = 5;

// Zenn の topics は英数字のみ。Zenn の慣習（nextjs、claudecode など）に合わせて空白・記号を取り除き、
// 日本語など英数字が残らないタグは Zenn 側でだけ外す
export function zennTopics(tags: string[]): string[] {
	return unique(
		tags.map((t) => t.toLowerCase().replace(/[^a-z0-9]/g, '')).filter(Boolean),
	).slice(0, MAX_TAGS);
}

// Qiita のタグは空白を含められないため、ハイフンに置き換える
export function qiitaTags(tags: string[]): string[] {
	return unique(
		tags.map((t) => t.trim().replace(/\s+/g, '-')).filter(Boolean),
	).slice(0, MAX_TAGS);
}

export function zennFrontmatter(input: ZennFrontmatterInput): Frontmatter {
	return {
		title: input.title,
		emoji: input.emoji,
		type: 'tech',
		topics: zennTopics(input.tags),
		published: input.published,
	};
}

// キーの順序は qiita-cli が生成する形式に合わせる
export function qiitaFrontmatter(input: QiitaFrontmatterInput): Frontmatter {
	return {
		title: input.title,
		tags: qiitaTags(input.tags),
		private: false,
		updated_at: input.updatedAt,
		id: input.id,
		organization_url_name: null,
		slide: false,
		ignorePublish: input.ignorePublish,
	};
}

export function joinFrontmatter(data: Frontmatter, body: string): string {
	// updated_at などの日時文字列は、引用符がないと qiita-cli（js-yaml）が Date として読むため、文字列はすべて引用する
	const yaml = stringify(data, {
		defaultStringType: 'QUOTE_DOUBLE',
		defaultKeyType: 'PLAIN',
		lineWidth: 0,
	});
	return `---\n${yaml}---\n\n${body}`;
}

export function splitFrontmatter(
	text: string,
): { data: Frontmatter; body: string } | undefined {
	const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
	if (!m) return undefined;
	const data = parse(m[1]) as unknown;
	if (typeof data !== 'object' || data === null || Array.isArray(data)) {
		return undefined;
	}
	return { data: data as Frontmatter, body: m[2].replace(/^\r?\n/, '') };
}

// 既存の Qiita 用ファイルから、qiita-cli が書き戻した id と updated_at を読む
export function readQiitaMeta(text: string | undefined): {
	id: string | null;
	updatedAt: string;
} {
	const data = text ? splitFrontmatter(text)?.data : undefined;
	const id = typeof data?.id === 'string' && data.id ? data.id : null;
	const raw = data?.updated_at;
	const updatedAt =
		typeof raw === 'string' ? raw : raw instanceof Date ? raw.toISOString() : '';
	return { id, updatedAt };
}

// frontmatter の一部だけを書き換える。本文はそのまま残す
export function patchFrontmatter(text: string, patch: Frontmatter): string {
	const parsed = splitFrontmatter(text);
	if (!parsed) throw new Error('frontmatter を読み取れない');
	return joinFrontmatter({ ...parsed.data, ...patch }, parsed.body);
}

function unique(values: string[]): string[] {
	return [...new Set(values)];
}
