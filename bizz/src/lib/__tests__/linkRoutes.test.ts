import assert from 'node:assert/strict';
import { test } from 'node:test';

import { pathFromUrl, targetFromUrl, targetPath } from '../linkRoutes.ts';

const ID = '3f2a1b4c-5d6e-4f70-8a9b-0c1d2e3f4a5b';

test('pathFromUrl strips scheme, host, query and slashes', () => {
  assert.equal(pathFromUrl(`bizz://post/${ID}`), `post/${ID}`);
  assert.equal(pathFromUrl(`https://bizz.example/p/${ID}?utm=story#top`), `p/${ID}`);
  assert.equal(pathFromUrl(`exp://192.168.1.10:8081/--/shop/sweet_cakes`), 'shop/sweet_cakes');
  assert.equal(pathFromUrl(`http://localhost:4176/post/${ID}/`), `post/${ID}`);
  assert.equal(pathFromUrl('https://bizz.example'), '');
  assert.equal(pathFromUrl(`/post/${ID}`), `post/${ID}`);
});

test('a post link opens the post, whatever its form', () => {
  const expected = { pathname: '/post/[id]', params: { id: ID } };
  assert.deepEqual(targetFromUrl(`bizz://post/${ID}`), expected);
  assert.deepEqual(targetFromUrl(`https://bizz.example/p/${ID.toUpperCase()}`), expected);
  assert.deepEqual(targetFromUrl(`exp://10.0.0.2:8081/--/post/${ID}`), expected);
});

test('a shop link opens the shop', () => {
  assert.deepEqual(targetFromUrl('bizz://shop/Sweet_Cakes'), { pathname: '/shop/[slug]', params: { slug: 'sweet_cakes' } });
  assert.deepEqual(targetFromUrl('https://bizz.example/s/drip.vintage'), { pathname: '/shop/[slug]', params: { slug: 'drip.vintage' } });
});

test('a conversation link keeps the side', () => {
  assert.deepEqual(targetFromUrl(`bizz://conversation/${ID}?as=seller`), { pathname: '/conversation/[id]', params: { id: ID, as: 'seller' } });
  assert.deepEqual(targetFromUrl(`bizz://conversation/${ID}`), { pathname: '/conversation/[id]', params: { id: ID, as: 'client' } });
});

test('anything else is ignored', () => {
  for (const url of ['', null, undefined, 'bizz://', 'bizz://post/not-an-id', 'https://bizz.example/', 'https://bizz.example/feed', 'bizz://shop/a', `bizz://admin/${ID}`, 'bizz://shop/../../etc']) {
    assert.equal(targetFromUrl(url), null, String(url));
  }
});

test('targetPath gives the screen path', () => {
  assert.equal(targetPath({ pathname: '/post/[id]', params: { id: ID } }), `/post/${ID}`);
  assert.equal(targetPath({ pathname: '/shop/[slug]', params: { slug: 'seif' } }), '/shop/seif');
});
