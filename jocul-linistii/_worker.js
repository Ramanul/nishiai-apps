// Cloudflare Pages, advanced mode. Runs only for "/" (see _routes.json) and sends the visitor to the page
// in their own language: a valid ?lang, otherwise the browser's Accept-Language, otherwise English.
// No cookie: the service worker asks for "/?shell", so returning visitors and installed apps keep "/",
// where the page applies the language saved on the phone.
const LANGS = ['ro', 'en', 'es', 'pt', 'zh', 'hi', 'fr', 'de', 'it', 'pl', 'tr', 'id', 'vi', 'nl'];

const primary = (tag) => {
  const p = String(tag || '').trim().toLowerCase().split(/[-_]/)[0];
  return LANGS.includes(p) ? p : '';
};

export function pickLanguage(query, header) {
  const asked = primary(query);
  if (asked) return asked;
  const wanted = String(header || '').split(',').map((part, i) => {
    const [tag, ...params] = part.split(';');
    const q = params.map((p) => p.trim()).find((p) => p.startsWith('q='));
    return { lang: primary(tag), q: q ? Number(q.slice(2)) : 1, i };
  }).filter((x) => x.lang && x.q > 0).sort((a, b) => b.q - a.q || a.i - b.i);
  return wanted.length ? wanted[0].lang : 'en';
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname !== '/' || url.searchParams.has('shell') || (request.method !== 'GET' && request.method !== 'HEAD')) {
      return env.ASSETS.fetch(request);
    }
    const lang = pickLanguage(url.searchParams.get('lang'), request.headers.get('Accept-Language'));
    return new Response(null, {
      status: 302,
      // "#auto" tells the page that nobody picked this language, so a saved one still applies (index.src.html)
      headers: { Location: `/${lang}/${url.search}#auto`, Vary: 'Accept-Language', 'Cache-Control': 'private, no-cache' },
    });
  },
};
