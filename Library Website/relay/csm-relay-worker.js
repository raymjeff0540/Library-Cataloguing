/*
 * Common Sense Media relay for the Heartwood LLC Book Sorter.
 *
 * Why this exists: Common Sense Media does not allow other websites to read its
 * pages from inside a browser. This tiny relay fetches the one search page the
 * Book Sorter needs and hands it back with permission for the browser to read it.
 *
 * It runs free on Cloudflare Workers. Setup steps are in README.md.
 * After deploying, paste the worker's address into js/config.js as csmRelayUrl.
 */

// Only your Book Sorter site may use the relay. Add your GitHub Pages address
// here, e.g. "https://yourname.github.io". Leave the list empty to allow any site.
const ALLOWED_SITES = [];

// The relay will only ever fetch Common Sense Media's book search.
const ALLOWED_TARGET = /^https:\/\/www\.commonsensemedia\.org\/ajax\/search\/category\/book\//;

export default {
  async fetch(request) {
    const origin = request.headers.get('Origin') || '';
    const allowed = ALLOWED_SITES.length === 0 || ALLOWED_SITES.includes(origin);
    const cors = {
      'Access-Control-Allow-Origin': ALLOWED_SITES.length === 0 ? '*' : (allowed ? origin : ALLOWED_SITES[0]),
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Vary': 'Origin'
    };

    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (request.method !== 'GET') return new Response('Method not allowed', { status: 405, headers: cors });
    if (!allowed) return new Response('This relay is not open to that site.', { status: 403, headers: cors });

    const target = new URL(request.url).searchParams.get('url') || '';
    if (!ALLOWED_TARGET.test(target)) {
      return new Response('This relay only fetches Common Sense Media book searches.', { status: 400, headers: cors });
    }

    try {
      const upstream = await fetch(target, {
        headers: { 'Accept': 'application/json' },
        cf: { cacheTtl: 86400, cacheEverything: true }   // the same title is not re-fetched for a day
      });
      const body = await upstream.text();
      return new Response(body, {
        status: upstream.status,
        headers: Object.assign({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=86400' }, cors)
      });
    } catch (err) {
      return new Response('Could not reach Common Sense Media.', { status: 502, headers: cors });
    }
  }
};
