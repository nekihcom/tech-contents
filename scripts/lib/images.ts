import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, extname, join } from 'node:path';
import type { BlockNode, Target } from './convert.ts';

export const RAW_BASE_URL =
	'https://raw.githubusercontent.com/nekihcom/tech-contents/main/';

// Zenn の GitHub 連携は 1 枚 3MB までの画像しか受け付けない
const ZENN_MAX_BYTES = 3 * 1024 * 1024;

const EXT_BY_TYPE: Record<string, string> = {
	'image/png': 'png',
	'image/jpeg': 'jpg',
	'image/gif': 'gif',
	'image/webp': 'webp',
};

export interface SaveImagesOptions {
	rootDir: string;
	// false のときはダウンロードだけして書き込まない（--dry-run 用）
	write: boolean;
	fetchImpl?: typeof fetch;
	warn?: (message: string) => void;
}

// Notion にアップロードされた画像は URL が約 1 時間で失効するため、リポジトリに保存する。
// 戻り値はブロック ID → リポジトリ直下からの相対パス
export async function saveImages(
	nodes: BlockNode[],
	pageId: string,
	opts: SaveImagesOptions,
): Promise<Map<string, string>> {
	const fetchImpl = opts.fetchImpl ?? fetch;
	const saved = new Map<string, string>();
	const dir = `images/${pageId.replace(/-/g, '')}`;

	for (const { block } of walk(nodes)) {
		if (block.type !== 'image' || block.image.type !== 'file') continue;
		const url = block.image.file.url;
		const res = await fetchImpl(url);
		if (!res.ok) {
			opts.warn?.(`画像を取得できない: ${res.status} (block ${block.id})`);
			continue;
		}
		const bytes = Buffer.from(await res.arrayBuffer());
		const ext = imageExt(res.headers.get('content-type'), url);
		if (!ext) {
			opts.warn?.(`対応していない画像形式のため省略した (block ${block.id})`);
			continue;
		}
		if (bytes.length > ZENN_MAX_BYTES) {
			opts.warn?.(`画像が 3MB を超えるため Zenn で表示されない可能性がある (block ${block.id})`);
		}
		// 内容のハッシュを名前にして、同じ画像を何度保存しても差分が出ないようにする
		const hash = createHash('sha256').update(bytes).digest('hex').slice(0, 16);
		const rel = `${dir}/${hash}.${ext}`;
		const abs = join(opts.rootDir, rel);
		if (opts.write && !existsSync(abs)) {
			await mkdir(dirname(abs), { recursive: true });
			await writeFile(abs, bytes);
		}
		saved.set(block.id, rel);
	}
	return saved;
}

export function imageUrl(rel: string, target: Target): string {
	// Zenn は /images 以下を自前で配信する。Qiita は画像をアップロードできないため GitHub の raw URL を参照する
	return target === 'zenn' ? `/${rel}` : `${RAW_BASE_URL}${rel}`;
}

export function imageExt(
	contentType: string | null,
	url: string,
): string | undefined {
	const type = contentType?.split(';')[0].trim().toLowerCase();
	if (type && EXT_BY_TYPE[type]) return EXT_BY_TYPE[type];
	const ext = extname(new URL(url).pathname).slice(1).toLowerCase();
	if (ext === 'jpeg') return 'jpg';
	return Object.values(EXT_BY_TYPE).includes(ext) ? ext : undefined;
}

function* walk(nodes: BlockNode[]): Generator<BlockNode> {
	for (const node of nodes) {
		yield node;
		yield* walk(node.children);
	}
}
