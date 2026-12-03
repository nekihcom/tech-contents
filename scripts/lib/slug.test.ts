import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isZennSlug, makeZennSlug } from './slug.ts';

const ID = '1a2b3c4d-5e6f-7a8b-9c0d-1e2f3a4b5c6d';
const none = new Set<string>();

test('条件を満たす Slug はそのまま使う', () => {
	assert.equal(makeZennSlug('my-first-article', ID, none), 'my-first-article');
});

test('12 文字未満はページ ID で補う', () => {
	const slug = makeZennSlug('short', ID, none);
	assert.equal(slug, 'short-1a2b3c4d');
	assert.ok(isZennSlug(slug));
});

test('ごく短い Slug でも 12 文字以上にする', () => {
	const slug = makeZennSlug('a', ID, none);
	assert.equal(slug, 'a-1a2b3c4d5e');
	assert.ok(isZennSlug(slug));
});

test('50 文字を超える Slug は切り詰める', () => {
	const slug = makeZennSlug('a'.repeat(30) + '-' + 'b'.repeat(30), ID, none);
	assert.equal(slug.length, 50);
	assert.ok(isZennSlug(slug));
});

test('使えない文字はハイフンにし、大文字は小文字にする', () => {
	assert.equal(makeZennSlug('Hello World.JS!', ID, none), 'hello-world-js');
});

test('Slug が空ならページ ID を使う', () => {
	assert.equal(makeZennSlug('', ID, none), ID.replace(/-/g, ''));
});

test('既存の slug と重なるときは ID を付ける', () => {
	const slug = makeZennSlug('my-first-article', ID, new Set(['my-first-article']));
	assert.equal(slug, 'my-first-article-1a2b3c4d');
});

test('note の記事キーはそのまま使える', () => {
	assert.equal(makeZennSlug('n4842fbd29a32', ID, none), 'n4842fbd29a32');
});
