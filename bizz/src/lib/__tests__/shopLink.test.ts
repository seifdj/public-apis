import assert from 'node:assert/strict';
import { test } from 'node:test';

import { isPrivateIp, isReached, isSafeUrl, pageTitle, rdapCreated, webRiskThreat } from '../../../supabase/functions/_shared/linkcheck.ts';
import { displayLink, linkHost, normalizeLink, parseLinkReason } from '../shopLink.ts';

test('normalizeLink: cleans what people type', () => {
  assert.deepEqual(normalizeLink(''), { url: null });
  assert.deepEqual(normalizeLink('  maboutique.fr '), { url: 'https://maboutique.fr/' });
  assert.deepEqual(normalizeLink('http://MaBoutique.FR/Produits'), { url: 'https://maboutique.fr/Produits' });
  assert.deepEqual(normalizeLink('https://www.etsy.com/shop/lea#avis'), { url: 'https://www.etsy.com/shop/lea' });
  assert.deepEqual(normalizeLink('https://shop.fr:443?ref=bizz'), { url: 'https://shop.fr/?ref=bizz' });
});

test('normalizeLink: refuses what is not a public website', () => {
  for (const bad of [
    'javascript:alert(1)',
    'ftp://shop.fr',
    'https://192.168.1.2',
    'https://localhost',
    'https://user@shop.fr',
    'https://shop.fr:8080',
    'pas un lien',
    'https://shop',
    'https://shop.local',
    'https://boutique-café.fr',
  ]) {
    assert.deepEqual(normalizeLink(bad), { error: 'INVALID_LINK' }, bad);
  }
  assert.deepEqual(normalizeLink(`https://shop.fr/${'a'.repeat(300)}`), { error: 'LINK_TOO_LONG' });
});

test('displayLink and linkHost', () => {
  assert.equal(displayLink('https://www.maboutique.fr/'), 'maboutique.fr');
  assert.equal(displayLink('https://www.etsy.com/shop/lea/'), 'etsy.com/shop/lea');
  assert.equal(displayLink(`https://shop.fr/${'x'.repeat(60)}`).length, 42);
  assert.equal(linkHost('https://www.Etsy.com/shop/lea'), 'etsy.com');
});

test('parseLinkReason', () => {
  assert.deepEqual(parseLinkReason('redirect:autre-site.com'), { kind: 'redirect', host: 'autre-site.com' });
  assert.deepEqual(parseLinkReason('moderator:Site: faux'), { kind: 'moderator', text: 'Site: faux' });
  assert.deepEqual(parseLinkReason('http_404'), { kind: 'http' });
  assert.deepEqual(parseLinkReason('too_many_redirects'), { kind: 'unsafe' });
  assert.deepEqual(parseLinkReason('threat:social_engineering'), { kind: 'threat' });
  assert.equal(parseLinkReason(null), null);
});

test('checker: only public https/http addresses are contacted', () => {
  assert.ok(isSafeUrl('https://maboutique.fr/produits'));
  assert.ok(isSafeUrl('http://maboutique.fr'));
  for (const bad of ['https://127.0.0.1', 'https://[::1]/', 'https://metadata.internal', 'file:///etc/passwd', 'https://a@b.fr', 'https://shop.fr:22']) {
    assert.equal(isSafeUrl(bad), false, bad);
  }
  assert.ok(isPrivateIp('10.1.2.3') && isPrivateIp('172.20.0.1') && isPrivateIp('169.254.169.254') && isPrivateIp('::1') && isPrivateIp('fd00::1'));
  assert.ok(isPrivateIp('::ffff:192.168.0.1'));
  assert.equal(isPrivateIp('93.184.216.34'), false);
  assert.equal(isPrivateIp('2a00:1450:4007::1'), false);
});

test('checker: statuses, title, RDAP, Web Risk', () => {
  assert.ok(isReached(200) && isReached(403) && isReached(429) && isReached(503));
  assert.ok(!isReached(404) && !isReached(410) && !isReached(500));
  assert.equal(pageTitle('<html><head><title> Ma &amp; Boutique &#8211; Accueil </title>'), 'Ma & Boutique – Accueil');
  assert.equal(pageTitle('<p>none</p>'), null);
  assert.equal(
    rdapCreated({
      events: [
        { eventAction: 'last changed', eventDate: '2025-01-01T00:00:00Z' },
        { eventAction: 'registration', eventDate: '2019-03-04T10:00:00Z' },
      ],
    }),
    '2019-03-04',
  );
  assert.equal(rdapCreated({}), null);
  assert.equal(webRiskThreat({ threat: { threatTypes: ['SOCIAL_ENGINEERING'] } }), 'social_engineering');
  assert.equal(webRiskThreat({}), null);
});
