// Teklif formundaki zorunlu "Ürün Grubu" alanı ?urun= ile ön doldurulur.
// Eşleşme boşa düşerse kullanıcı alanı elle seçmek zorunda kalır — bu dosya
// sitedeki her teklif linkinin gerçekten bir gruba (ya da "Diğer"e) düştüğünü
// ve grup adlarının select'te birebir karşılığı olduğunu doğrular.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { mapQuoteProductGroup } from '../src/lib/quote-product.ts';

const srcDir = fileURLToPath(new URL('../src', import.meta.url));

function walk(dir) {
  return readdirSync(dir).flatMap((entry) => {
    const full = `${dir}/${entry}`;
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

/** Sitedeki statik ?urun= değerleri. Şablon ifadeleriyle (quoteHref) üretilen
 *  dinamik linkler statik olarak çözülemez; onları ürün adı testleri kapsar. */
const LINKED_PRODUCTS = (() => {
  const slugs = new Set();
  for (const file of walk(srcDir)) {
    if (!/\.(astro|ts|tsx)$/.test(file)) continue;
    for (const m of readFileSync(file, 'utf8').matchAll(/\/teklif-al\/\?urun=([^"'`\s)]+)/g)) {
      if (m[1].includes('${')) continue;
      slugs.add(decodeURIComponent(m[1].replace(/\+/g, ' ')));
    }
  }
  return [...slugs];
})();

/** Select'te kendi kategorisi olmayan ürünler. Form bunları "Diğer" ile
 *  karşılar (teklif-al.astro), o yüzden eşleşmemeleri hata değil. */
const NO_GROUP_YET = ['İhracat Talebi', 'Kağıt Dolgu (Honeycomb)', 'Kapı İmalat Malzemeleri'];

const PRODUCT_GROUP_OPTIONS = (() => {
  const page = readFileSync(new URL('../src/pages/teklif-al.astro', import.meta.url), 'utf8');
  const block = page.slice(page.indexOf('id="product_group"'));
  return [...block.slice(0, block.indexOf('</select>')).matchAll(/<option value="([^"]*)"/g)]
    .map((m) => m[1])
    .filter(Boolean);
})();

test('her ?urun= linki bir ürün grubuna eşleşir', () => {
  assert.ok(LINKED_PRODUCTS.length > 0, 'hiç teklif linki bulunamadı — regex bozulmuş olabilir');
  const unmapped = LINKED_PRODUCTS.filter(
    (p) => !mapQuoteProductGroup(p) && !NO_GROUP_YET.includes(p),
  );
  assert.deepEqual(unmapped, [], `bu linkler Ürün Grubu alanını dolduramıyor: ${unmapped.join(', ')}`);
});

test('ASCII slug ile Türkçe metin aynı gruba düşer', () => {
  for (const [slug, text] of [
    ['melamin-kapi-yuzeyi', 'Melamin Kapı Yüzeyi'],
    ['kapi-pervazi', 'Kapı Pervazı'],
    ['kapi-kasasi', 'Kapı Kasası'],
  ]) {
    assert.equal(mapQuoteProductGroup(slug), mapQuoteProductGroup(text), `${slug} ≠ ${text}`);
    assert.ok(mapQuoteProductGroup(slug), `${slug} boş döndü`);
  }
});

test('eşleşmeyen ürün boş string döner', () => {
  assert.equal(mapQuoteProductGroup('tamamen alakasiz bir sey'), '');
});

test('"Diğer" seçeneği var ve her grup adı select\'te birebir karşılanıyor', () => {
  // Fallback bu seçeneğe yazıyor; adı değişirse select.value sessizce boşa düşer.
  assert.ok(PRODUCT_GROUP_OPTIONS.includes('Diğer'), 'fallback için "Diğer" seçeneği şart');

  const groups = new Set(LINKED_PRODUCTS.map(mapQuoteProductGroup).filter(Boolean));
  for (const group of groups) {
    assert.ok(PRODUCT_GROUP_OPTIONS.includes(group), `select'te yok: ${group}`);
  }
});

test('terk ölçümü kullanıcının girdiği değerleri analitiğe göndermez', () => {
  const page = readFileSync(new URL('../src/pages/teklif-al.astro', import.meta.url), 'utf8');
  const script = page.slice(page.indexOf('<script'));

  // firstBlockingField yalnızca sabit alan adı döndürmeli. `.value` dönerse
  // müşterinin yazdığı metin (telefon, e-posta, firma adı) Clarity'ye gider.
  const fn = script.slice(script.indexOf('const firstBlockingField'));
  const body = fn.slice(0, fn.indexOf('\n  };'));
  assert.ok(!/return\s+[^;]*\.value/.test(body), 'firstBlockingField bir alan değeri döndürüyor');
  assert.ok(/field\.id \|\| field\.name/.test(body), 'id/name yerine başka bir şey döndürülüyor');

  // Terk eden kullanıcı iki yoldan da raporlanmalı; biri olmazsa veri kaybolur.
  for (const hook of ['visibilitychange', 'pagehide']) {
    assert.ok(script.includes(hook), `${hook} dinleyicisi yok`);
  }
  assert.ok(/finished = true;\s*\n\s*trackQuote\('Quote Submitted'/.test(script),
    'gönderim sonrası finished işaretlenmiyor — başarılı gönderim terk olarak sayılır');
});
