// Herovideo in delen (HTTP Range). Cloudflare's statische bestanden antwoorden altijd met het hele bestand (200);
// Safari op iPhone heeft 206 nodig om een video betrouwbaar te starten.
// Elke naam hier moet ook in run_worker_first staan (wrangler.jsonc).
export const VIDEO_PATHS = new Set(['hero-video.mp4', 'hero-video.webm', 'hero-video-mobiel.mp4', 'hero-video-mobiel.webm'].map((n) => `/assets/${n}`));

export async function serveVideo(request, env) {
  const res = await env.ASSETS.fetch(request);
  if (res.status !== 200) return res;
  const headers = new Headers(res.headers);
  headers.set('Accept-Ranges', 'bytes');
  // Het adres heeft een versienummer (?v=), dus de browser mag de video bewaren.
  if (new URL(request.url).searchParams.has('v')) headers.set('Cache-Control', 'public, max-age=31536000, immutable');

  const m = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('Range') || '');
  const ifRange = request.headers.get('If-Range');
  if (request.method !== 'GET' || !m || (!m[1] && !m[2]) || (ifRange && ifRange !== headers.get('ETag'))) {
    return new Response(res.body, { status: 200, headers });
  }

  const file = await res.arrayBuffer();
  const size = file.byteLength;
  const start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
  const end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
  if (start > end) {
    return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
  }
  headers.set('Content-Range', `bytes ${start}-${end}/${size}`);
  headers.set('Content-Length', String(end - start + 1));
  return new Response(file.slice(start, end + 1), { status: 206, headers });
}
