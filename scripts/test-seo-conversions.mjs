import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { runInNewContext } from 'node:vm';
import test from 'node:test';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('legacy product redirects retain both path variants and have a real destination', () => {
  const { redirects } = JSON.parse(read('vercel.json'));
  const rules = new Map(redirects.map((rule) => [rule.source, rule]));
  assert.equal(rules.size, redirects.length);
  const panel = '/urunler/kastamonu-entegre/kapi-paneli/';
  const examples = {
    '/urunler/kapi-yuzeyi-dorpan': panel,
    '/doorpan-kapi-paneli/assos-doorpan-kapi-panel': panel,
    '/hareketli-pervaz-70-x-218': '/urunler/kapi-pervazi/',
    '/kapi-dolgu-petegi': '/urunler/kapi-imalat-malzemeleri/kagit-dolgu/',
    '/bayilik/kayalar-kimya': '/urunler/genc-boya/',
    '/pdf/doorlam.pdf': '/documents/kastamonu-entegre/kastamonu-entegre-doorlam-2024-v1.pdf',
  };
  for (const [source, destination] of Object.entries(examples)) {
    assert.equal(rules.get(source)?.destination, destination);
    assert.equal(rules.get(source)?.statusCode, 301);
  }
  for (const { source, destination, statusCode } of redirects) {
    if (statusCode !== 301 || !Object.values(examples).includes(destination)) continue;
    assert.ok(!rules.has(destination), source);
    if (source.endsWith('.pdf')) {
      assert.ok(statSync(new URL('../public' + destination, import.meta.url)).size > 0);
      continue;
    }
    const base = source.replace(/\/$/, '');
    for (const variant of [base, base + '/']) {
      assert.equal(rules.get(variant)?.destination, destination);
      assert.equal(rules.get(variant)?.statusCode, 301);
    }
    assert.ok(read('src/pages' + destination.slice(0, -1) + '.astro'));
  }
});

const script = (path) => read(path).match(/<script>([\s\S]*?)<\/script>/)[1]
  .replace(/^\s*import .*;$/gm, '');

test('contact and quote links emit once; messages are excluded', () => {
  const events = [];
  let click;
  class Element {
    constructor(href, dataset = {}) { this.href = href; this.dataset = dataset; }
    closest() { return this; }
    getAttribute() { return this.href; }
  }
  runInNewContext(stripTypeScriptTypes(script('src/components/AnalyticsEvents.astro')), {
    Element, URL,
    window: { location: { href: 'https://www.yigiter.com.tr/urunler/genc-boya/', origin: 'https://www.yigiter.com.tr', pathname: '/urunler/genc-boya/' } },
    document: { addEventListener: (_, handler) => { click = handler; } },
    trackConversion: (...args) => events.push(args),
  });
  click({ target: new Element('tel:+905333876756') });
  click({ target: new Element('https://wa.me/905333876756?text=private-message', { analyticsEvent: 'WhatsApp Click' }) });
  click({ target: new Element('/teklif-al?urun=Gen%C3%A7+Boya') });
  click({ target: new Element('/urunler/') });
  assert.deepEqual(events.map(([name]) => name), ['Phone Click', 'WhatsApp Click', 'Quote Click']);
  assert.equal(events[1][1].destination.includes('private-message'), false);
  assert.equal(events[2][1].page, '/urunler/genc-boya/');
});

test('analytics exceptions do not escape or block the other destination', () => {
  const events = [];
  const source = read('src/lib/analytics-events.ts').replace(/^import .*;$/gm, '').replace('export function', 'function');
  const context = {
    track: () => { throw new Error('unavailable'); },
    window: { clarity: (...args) => events.push(args) },
  };
  runInNewContext(`${stripTypeScriptTypes(source)}\ntrackConversion('Quote Submitted', {productGroup: 'Boya', sourcePage: '/urunler/genc-boya'});`, context);
  assert.equal(events[0][1], 'quote_submitted');
  assert.ok(events.some(([, key, value]) => key === 'quote_source' && value === '/urunler/genc-boya'));
  context.window.clarity = () => { throw new Error('blocked'); };
  assert.doesNotThrow(() => runInNewContext(`${stripTypeScriptTypes(source)}\ntrackConversion('Quote Submitted');`, context));
});

for (const [label, ok, success, expected, referrer, source] of [
  ['success', true, true, true, 'https://www.yigiter.com.tr/urunler/genc-boya/?private=123', '/urunler/genc-boya'],
  ['API rejection', true, false, false, 'https://example.org/private', 'external'],
  ['HTTP error', false, true, false, 'https://www.yigiter.com.tr/private', 'other'],
  ['network error', null, false, false, '', 'unknown'],
]) {
  test(`quote form: ${label}`, async () => {
    const handlers = {};
    const events = [];
    const elements = new Map();
    const form = {
      dataset: { sources: '/ /urunler/genc-boya' },
      addEventListener: (event, handler, options) => {
        if (event === 'input') assert.equal(options.once, true);
        handlers[event] = handler;
      },
    };
    elements.set('teklif-form', form);
    elements.set('submit-btn', { disabled: false });
    const location = { origin: 'https://www.yigiter.com.tr', search: '?urun=Gen%C3%A7%20Boya%20100%25', pathname: '/teklif-al/', href: '' };
    runInNewContext(stripTypeScriptTypes(script('src/pages/teklif-al.astro')), {
      URL, URLSearchParams, Date, Promise, alert: () => {},
      window: { location, setTimeout: (fn) => fn() },
      document: { referrer, getElementById: (id) => elements.get(id) ?? null },
      FormData: class { entries() { return [['product_group', 'Boya']]; } get() { return 'Boya'; } },
      fetch: async () => {
        if (ok === null) throw new Error('offline');
        return { ok, json: async () => ({ success }) };
      },
      trackConversion: (...args) => events.push(args), mapQuoteProductGroup: () => 'Boya',
    });
    handlers.input();
    const submit = () => handlers.submit({ preventDefault() {} });
    await Promise.all([submit(), submit()]);
    assert.deepEqual(events.map(([name]) => name), ['Quote Started', expected ? 'Quote Submitted' : 'Quote Failed']);
    assert.equal(events[1][1].productGroup, 'Boya');
    assert.equal(events[1][1].sourcePage, source);
    assert.doesNotMatch(JSON.stringify(events), /private|123|example.org|100%/);
    assert.equal(location.href, expected ? '/tesekkurler/' : '');
    if (!expected) assert.equal(elements.get('submit-btn').disabled, false);
  });
}
