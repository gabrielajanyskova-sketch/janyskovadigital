import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { completeSeo, schemaNodes } from '../src/lib/seo.js';
import { withTimeout } from '../src/js/request-timeout.js';

const origin = 'https://janyskovadigital.cz';
async function pages(dir = '.') {
  const entries = await readdir(dir, { withFileTypes: true });
  const nested = await Promise.all(
    entries
      .filter(
        (entry) =>
          !['src', 'node_modules', '.git', 'testwebu'].includes(entry.name),
      )
      .map(async (entry) => {
        const path = `${dir}/${entry.name}`;
        return entry.isDirectory()
          ? pages(path)
          : path.endsWith('.html')
            ? [path]
            : [];
      }),
  );
  return nested.flat();
}

test('SEO: each indexable page has unique metadata, consistent canonical and a page identity', async () => {
  const titles = new Set(),
    descriptions = new Set(),
    canonicals = new Set();
  const sitemap = await readFile('sitemap.xml', 'utf8');
  for (const file of await pages()) {
    const html = await readFile(file, 'utf8');
    const head = html.split('</head>')[0];
    if (/name="robots" content="[^"]*noindex/.test(head)) continue;
    const canonical = head.match(/rel="canonical" href="([^"]+)"/)[1];
    const title = head.match(/<title>([^<]+)<\/title>/)[1];
    const description = head.match(/name="description" content="([^"]+)"/)[1];
    for (const [set, value] of [
      [titles, title],
      [descriptions, description],
      [canonicals, canonical],
    ]) {
      assert.ok(!set.has(value), `Duplicate metadata: ${file}: ${value}`);
      set.add(value);
    }
    assert.ok(canonical.startsWith(`${origin}/`), file);
    assert.ok(sitemap.includes(`<loc>${canonical}</loc>`), file);
    assert.equal(
      head.match(/property="og:url" content="([^"]+)"/)[1],
      canonical,
      file,
    );
    for (const field of [
      'og:title',
      'og:description',
      'og:image',
      'og:locale',
      'twitter:card',
      'twitter:title',
      'twitter:description',
      'twitter:image',
    ]) {
      assert.ok(head.includes(`="${field}" content="`), `${file}: ${field}`);
    }
    const nodes = schemaNodes(head);
    assert.ok(
      nodes.some(
        (node) =>
          node.url === canonical &&
          ['WebPage', 'CollectionPage', 'FAQPage', 'AboutPage'].includes(node['@type']),
      ),
      file,
    );
    for (const node of nodes.filter((node) => node['@type'] === 'FAQPage')) {
      const visible = html
        .split('</head>')[1]
        .replace(/<[^>]+>/g, '')
        .replace(/\s+/g, ' ');
      for (const question of node.mainEntity)
        assert.ok(
          visible.includes(question.name),
          `${file}: schema FAQ is not visible`,
        );
    }
  }
  assert.equal(canonicals.size, [...sitemap.matchAll(/<loc>/g)].length);
});

test('SEO: default completion preserves explicit metadata, nested breadcrumbs and idempotence', () => {
  const html = `<html><head><title>Test &amp; web</title><meta name="description" content="Popis stránky"><link rel="canonical" href="${origin}/test"><meta property="og:title" content="Vlastní název"><script type="application/ld+json">{"@type":"WebPage","url":"${origin}/test","breadcrumb":{"@type":"BreadcrumbList","itemListElement":[]}}</script></head><body></body></html>`;
  const output = completeSeo(html, [['Otázka?', 'Odpověď.']]);
  assert.ok(output.includes('property="og:title" content="Vlastní název"'));
  assert.equal(
    schemaNodes(output).filter((node) => node['@type'] === 'BreadcrumbList')
      .length,
    1,
  );
  assert.equal(
    schemaNodes(output).filter((node) => node['@type'] === 'FAQPage').length,
    1,
  );
  // An already complete document must not gain repeated tags or scripts.
  assert.equal(completeSeo(output, [['Otázka?', 'Odpověď.']]), output);
  assert.equal(
    completeSeo('<head><meta name="robots" content="noindex"></head>'),
    '<head><meta name="robots" content="noindex"></head>',
  );
});

test('request timeout: aborts pending work and preserves non-timeout errors', async () => {
  await assert.rejects(
    withTimeout(
      5,
      (signal) =>
        new Promise((_resolve, reject) => {
          signal.addEventListener('abort', () => reject(new Error('aborted')));
        }),
    ),
    { name: 'TimeoutError' },
  );
  const failure = new Error('network unavailable');
  await assert.rejects(
    withTimeout(1000, async () => {
      throw failure;
    }),
    (error) => error === failure,
  );
  assert.equal(
    await withTimeout(1000, async (signal) => !signal.aborted),
    true,
  );
});

test('city pages stay concise and keep their local content and business identity', async () => {
  const cities = JSON.parse(await readFile('src/data/cities.json', 'utf8'));
  const { business } = JSON.parse(await readFile('src/data/schema-business.json', 'utf8'));
  for (const city of cities) {
    const html = await readFile(`${city.slug}/index.html`, 'utf8');
    const main = html.split('<main id="main">')[1].split('</main>')[0];
    // 7 obsahových sekcí + blok Testu webu pod úvodem
    assert.equal((main.match(/<section\b/g) || []).length, 8, city.slug);
    assert.ok(main.includes('id="webtest-title"') && main.includes('class="hero-test"'), city.slug);
    assert.equal((main.match(/<article class="home-work-card">/g) || []).length, 2, city.slug);
    assert.ok(html.includes(city.localP1), city.slug);
    const nodes = schemaNodes(html);
    const faq = nodes.find(node => node['@type'] === 'FAQPage');
    assert.equal(faq.mainEntity.length, 3, city.slug);
    const localBusiness = nodes.find(node => node['@id'] === business['@id'] && node.address);
    assert.deepEqual(localBusiness.address, business.address, city.slug);
  }
});

test('FAQPage: every question is a short visible question, not a captured page section', async () => {
  for (const page of await pages()) {
    const html = await readFile(page, 'utf8');
    for (const [, json] of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
      for (const node of [].concat(JSON.parse(json))) {
        if (node['@type'] !== 'FAQPage') continue;
        for (const question of node.mainEntity) {
          assert.ok(question.name.length < 250, `${page}: ${question.name.slice(0, 80)}`);
          assert.ok(!question.name.includes('</'), page);
        }
      }
    }
  }
});

test('SEO: sitemap contains no redirect source and Barter uses its final URL', async () => {
  const sitemap = await readFile('sitemap.xml', 'utf8');
  const urls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, url]) => url);
  const redirects = (await readFile('_redirects', 'utf8')).split('\n')
    .map(line => line.trim().split(/\s+/))
    .filter(([from, to, status]) => from?.startsWith('/') && to && /^30[1278]$/.test(status || '') && !/[:*]/.test(from))
    .map(([from]) => from);
  for (const url of urls) assert.ok(!redirects.includes(new URL(url).pathname), `Redirect in sitemap: ${url}`);
  assert.ok(urls.includes(`${origin}/barter/`));
  assert.ok(!urls.includes(`${origin}/barter`));
});
