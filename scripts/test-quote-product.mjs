// Teklif formundaki zorunlu "Ürün Grubu" alanı ?urun= ile ön doldurulur.
// Eşleşme boş dönerse kullanıcı alanı elle seçmek zorunda kalır — bu dosya
// sitedeki her teklif linkinin gerçekten bir gruba düştüğünü doğrular.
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

/** Ön doldurmanın çalışması beklenen linkler. Select'te karşılığı olmayan
 *  ürünler (ihracat, kağıt dolgu, imalat malzemeleri) bilerek dışarıda. */
const NO_GROUP_YET = ['İhracat Talebi', 'Kağıt Dolgu (Honeycomb)', 'Kapı İmalat Malzemeleri'];

test('her ?urun= linki bir ürün grubuna eşleşir', () => {
  const slugs = new Set();
  for (const file of walk(srcDir)) {
    if (!/\.(astro|ts|tsx)$/.test(file)) continue;
    for (const m of readFileSync(file, 'utf8').matchAll(/\/teklif-al\/\?urun=([^"'`\s)]+)/g)) {
      // Şablon ifadeleri (quoteHref ile üretilen dinamik linkler) statik olarak
      // çözülemez; onları ürün adı testleri kapsar.
      if (m[1].includes('${')) continue;
      slugs.add(decodeURIComponent(m[1].replace(/\+/g, ' ')));
    }
  }
  assert.ok(slugs.size > 0, 'hiç teklif linki bulunamadı — regex bozulmuş olabilir');

  const unmapped = [...slugs].filter((s) => !mapQuoteProductGroup(s) && !NO_GROUP_YET.includes(s));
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
