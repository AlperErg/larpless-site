// Runs only for the paths in wrangler.jsonc's assets.run_worker_first; every other
// request is served from dist/ by static assets without reaching this code.

// Umami analytics, served from this domain so ad blockers don't drop it.
const UMAMI_SCRIPT = 'https://cloud.umami.is/script.js';
const UMAMI_SEND = 'https://gateway.umami.is/api/send';

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);

    if (pathname === '/_v/s.js') return umamiScript(request);
    if (pathname === '/_v/api/send') return umamiSend(request);
    if (pathname.endsWith('.mp4')) return withRange(request, await env.ASSETS.fetch(request));
    return new Response('Not found', { status: 404 });
  },
};

/** The tracker script itself, fetched from Umami Cloud and passed through unchanged. */
async function umamiScript(request) {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response('Method not allowed', { status: 405, headers: { Allow: 'GET, HEAD' } });
  }
  return fetch(UMAMI_SCRIPT, { method: request.method });
}

/**
 * Forwards an Umami event. A plain proxy would make every visit look like it came from
 * the Cloudflare data center that forwarded it, so this passes the visitor's IP in
 * x-umami-client-ip, which Umami Cloud reads first. Umami uses it to look up country and
 * city and doesn't store it.
 */
async function umamiSend(request) {
  if (request.method !== 'POST') {
    return new Response('Method not allowed', { status: 405, headers: { Allow: 'POST' } });
  }
  return fetch(UMAMI_SEND, {
    method: 'POST',
    body: request.body,
    headers: {
      'Content-Type': request.headers.get('Content-Type') ?? 'application/json',
      'User-Agent': request.headers.get('User-Agent') ?? '',
      'x-umami-client-ip': request.headers.get('CF-Connecting-IP') ?? '',
    },
  });
}

/**
 * Static assets answer a Range request with the whole file (200), and Safari won't play
 * a <video> that way. This cuts the requested bytes out of the asset and answers 206.
 * Only a single range is handled; anything else gets the asset response as it is.
 */
async function withRange(request, asset) {
  const range = request.headers.get('Range');
  if (request.method !== 'GET' || asset.status !== 200 || !range || request.headers.has('If-Range')) {
    return withAcceptRanges(asset);
  }

  const match = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
  if (!match || (match[1] === '' && match[2] === '')) return withAcceptRanges(asset);

  const body = await asset.arrayBuffer();
  const size = body.byteLength;
  let start;
  let end;
  if (match[1] === '') {
    // bytes=-N: the last N bytes.
    start = Math.max(0, size - Number(match[2]));
    end = size - 1;
  } else {
    start = Number(match[1]);
    end = match[2] === '' ? size - 1 : Math.min(Number(match[2]), size - 1);
  }

  const headers = new Headers(asset.headers);
  headers.set('Accept-Ranges', 'bytes');
  if (start >= size || start > end) {
    headers.set('Content-Range', `bytes */${size}`);
    headers.delete('Content-Length');
    return new Response(null, { status: 416, headers });
  }

  // The slice is of the decoded bytes, so no encoding may be claimed for it.
  headers.delete('Content-Encoding');
  headers.set('Content-Range', `bytes ${start}-${end}/${size}`);
  headers.set('Content-Length', String(end - start + 1));
  return new Response(body.slice(start, end + 1), { status: 206, headers });
}

function withAcceptRanges(asset) {
  if (asset.status !== 200) return asset;
  const response = new Response(asset.body, asset);
  response.headers.set('Accept-Ranges', 'bytes');
  return response;
}
