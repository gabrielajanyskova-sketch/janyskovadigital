import { rateLimited } from '../_lib/security.js';

// Originální, nemodifikované vydání RustDesk; konfigurace je pouze v názvu souboru.
const VERSION = '1.5.5';
const SOURCE = `https://github.com/rustdesk/rustdesk/releases/download/${VERSION}/rustdesk-${VERSION}-x86_64.exe`;
const LENGTH = 26389016;
const SHA256 = '24102101febd3cecd44a31b015c36221bb21bd5369a580435252b43353888cd9';
const NAME = 'rustdesk-host=support.janyskovadigital.cz,key=gZzfwM6k3iFOt0y3CEvmebSWtM0BU03SOmCNTM4tjpA=,.exe';
// Klíč mezipaměti obsahuje verzi i otisk: po aktualizaci se nikdy nepodá starý soubor.
const CACHE_KEY = `https://janyskovadigital.cz/__cache/rustdesk/${VERSION}-${SHA256}.exe`;

const headers = () => ({
  'Content-Type': 'application/octet-stream',
  'Content-Disposition': 'attachment; filename="' + NAME + '"',
  'Content-Length': String(LENGTH),
  'X-Content-Type-Options': 'nosniff',
  'Cache-Control': 'public, max-age=86400',
});

const text = (message, status, extra = {}) => new Response(message, {
  status,
  headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', ...extra },
});

const fail = () => text('Stažení je dočasně nedostupné. Vraťte se na stránku podpory a zkuste to později.', 503);

// Stáhne vydání z GitHubu a vrátí ho jen při přesné shodě velikosti a SHA-256.
async function fetchVerified() {
  const response = await fetch(SOURCE, { redirect: 'follow', signal: AbortSignal.timeout(60000) });
  if (!response.ok || !response.body) return null;
  const reader = response.body.getReader();
  const bytes = new Uint8Array(LENGTH);
  let offset = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (offset + value.length > LENGTH) { await reader.cancel(); return null; }
    bytes.set(value, offset);
    offset += value.length;
  }
  if (offset !== LENGTH) return null;
  const digest = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), (b) => b.toString(16).padStart(2, '0')).join('');
  return digest === SHA256 ? bytes : null;
}

export async function onRequestGet({ request, env, waitUntil }) {
  if (await rateLimited(env, request, { binding: 'DOWNLOAD_LIMITER', limit: 5, windowMs: 600000 })) {
    return text('Příliš mnoho stažení. Zkuste to prosím za 10 minut.', 429, { 'Retry-After': '600' });
  }
  const cache = globalThis.caches?.default;
  try {
    if (cache) {
      const cached = await cache.match(CACHE_KEY);
      if (cached) return new Response(cached.body, { headers: headers() });
    }
    const bytes = await fetchVerified();
    if (!bytes) return fail();
    if (cache) {
      const put = cache.put(CACHE_KEY, new Response(bytes, { headers: headers() })).catch(() => {});
      if (waitUntil) waitUntil(put); else await put;
    }
    return new Response(bytes, { headers: headers() });
  } catch {
    return fail();
  }
}
