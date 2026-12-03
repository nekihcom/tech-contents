import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type { PageObjectResponse } from '@notionhq/client';
import { buildFiles, decide, readArticle } from './article.ts';
import { type BlockNode, renderMarkdown, type Target } from './convert.ts';
import { patchFrontmatter, readQiitaMeta } from './frontmatter.ts';
import { imageUrl, saveImages } from './images.ts';
import { makeZennSlug } from './slug.ts';
import { loadState, saveState } from './state.ts';

export interface SyncDeps {
	rootDir: string;
	dryRun: boolean;
	listPages: () => Promise<PageObjectResponse[]>;
	fetchTree: (pageId: string) => Promise<BlockNode[]>;
	fetchImpl?: typeof fetch;
	warn: (message: string) => void;
}

export interface SyncSummary {
	created: string[];
	updated: string[];
	unchanged: string[];
	unpublished: string[];
	skipped: string[];
}

export const STATE_PATH = '.sync/state.json';

export function zennPath(slug: string): string {
	return `articles/${slug}.md`;
}

export function qiitaPath(slug: string): string {
	return `public/${slug}.md`;
}

export async function sync(deps: SyncDeps): Promise<SyncSummary> {
	const { rootDir, dryRun } = deps;
	const abs = (rel: string) => join(rootDir, rel);
	const state = await loadState(abs(STATE_PATH));
	const usedSlugs = new Set(Object.values(state.pages).map((p) => p.slug));
	const seen = new Set<string>();
	const summary: SyncSummary = {
		created: [],
		updated: [],
		unchanged: [],
		unpublished: [],
		skipped: [],
	};

	for (const page of await deps.listPages()) {
		const article = readArticle(page);
		const decision = decide(article);
		if (decision.action === 'unpublish') continue;
		// スキップした記事は前回の出力をそのまま残し、非公開化もしない
		seen.add(article.pageId);
		const label = `${article.title || '(無題)'} (${page.url})`;
		if (decision.action === 'skip') {
			deps.warn(`スキップ: ${decision.reason}: ${label}`);
			summary.skipped.push(label);
			continue;
		}

		const prev = state.pages[article.pageId];
		const slug = prev?.slug ?? makeZennSlug(article.slug, article.pageId, usedSlugs);
		usedSlugs.add(slug);

		const tree = await deps.fetchTree(article.pageId);
		const images = await saveImages(tree, article.pageId, {
			rootDir,
			write: !dryRun,
			fetchImpl: deps.fetchImpl,
			warn: (m) => deps.warn(`${m}: ${label}`),
		});
		const render = (target: Target) =>
			renderMarkdown(tree, {
				target,
				imageUrl: (blockId) => {
					const rel = images.get(blockId);
					return rel ? imageUrl(rel, target) : undefined;
				},
				// 警告は Zenn 用の変換でだけ出し、同じ内容を 2 回出さない
				warn: target === 'zenn' ? (m) => deps.warn(`${m}: ${label}`) : undefined,
			});

		const existingQiita = existsSync(abs(qiitaPath(slug)))
			? await readFile(abs(qiitaPath(slug)), 'utf8')
			: undefined;
		const files = buildFiles(
			article,
			{ zenn: render('zenn'), qiita: render('qiita') },
			readQiitaMeta(existingQiita),
		);

		const filesExist =
			existsSync(abs(zennPath(slug))) && existingQiita !== undefined;
		if (prev?.hash === files.hash && filesExist) {
			summary.unchanged.push(slug);
			continue;
		}

		(prev ? summary.updated : summary.created).push(slug);
		if (!dryRun) {
			await writeText(abs(zennPath(slug)), files.zenn);
			await writeText(abs(qiitaPath(slug)), files.qiita);
		}
		state.pages[article.pageId] = { slug, hash: files.hash, published: true };
	}

	// 前回出力したが今回の対象に含まれない記事（Status・Category の変更、ページ削除）を非公開にする。
	// ファイルを消しても Zenn・Qiita の記事は消えないため、frontmatter で止める
	for (const [pageId, entry] of Object.entries(state.pages)) {
		if (seen.has(pageId) || !entry.published) continue;
		summary.unpublished.push(entry.slug);
		if (!dryRun) {
			await patchFile(abs(zennPath(entry.slug)), { published: false });
			// Qiita は公開記事を限定共有に戻せないため、以後の同期を止めるだけにする
			await patchFile(abs(qiitaPath(entry.slug)), { ignorePublish: true });
		}
		state.pages[pageId] = { ...entry, hash: '', published: false };
	}

	if (!dryRun) await saveState(abs(STATE_PATH), state);
	return summary;
}

async function writeText(path: string, text: string): Promise<void> {
	await mkdir(dirname(path), { recursive: true });
	await writeFile(path, text);
}

async function patchFile(
	path: string,
	patch: Record<string, unknown>,
): Promise<void> {
	if (!existsSync(path)) return;
	await writeFile(path, patchFrontmatter(await readFile(path, 'utf8'), patch));
}
