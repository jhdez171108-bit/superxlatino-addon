import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import {
  data, RAW_BIN, stats, byId, shows, showById, catalog, norm,
  panelUrl, directUrl, cleanPath,
} from './store.mjs';
import { buildM3u } from './m3u.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 7000);
const PUBLIC_URL = (process.env.PUBLIC_URL || '').replace(/\/+$/, '');
const LOGO_PATH = path.join(__dirname, '..', 'assets', 'logo.png');
const LOGO = fs.existsSync(LOGO_PATH) ? fs.readFileSync(LOGO_PATH) : null;

function baseUrl(req) {
  if (PUBLIC_URL) return PUBLIC_URL;
  const proto = String(req.headers['x-forwarded-proto'] || 'http').split(',')[0].trim();
  const host = req.headers['x-forwarded-host'] || req.headers.host || `localhost:${PORT}`;
  return `${proto}://${host}`;
}

function log(...args) {
  console.log(new Date().toISOString(), ...args);
}

function acceptsGzip(req) {
  return /\bgzip\b/.test(String(req.headers['accept-encoding'] || ''));
}

function sendBuffer(req, res, status, buf, type, cacheSeconds = 0, extra = {}) {
  const headers = {
    'content-type': type,
    'access-control-allow-origin': '*',
    'cache-control': cacheSeconds ? `public, max-age=${cacheSeconds}` : 'no-store',
    ...extra,
  };
  let body = buf;
  if (buf.length > 1024 && acceptsGzip(req)) {
    if (!buf.gz) buf.gz = gzipSync(buf, { level: 6 });
    body = buf.gz;
    headers['content-encoding'] = 'gzip';
    headers.vary = 'accept-encoding';
  }
  headers['content-length'] = body.length;
  res.writeHead(status, headers);
  if (req.method === 'HEAD') return res.end();
  res.end(body);
}

function sendJson(req, res, status, obj, cacheSeconds = 0) {
  const buf = Buffer.from(JSON.stringify(obj), 'utf8');
  return sendBuffer(req, res, status, buf, 'application/json; charset=utf-8', cacheSeconds);
}

function plain(req, res, status, text) {
  return sendBuffer(req, res, status, Buffer.from(text, 'utf8'), 'text/plain; charset=utf-8', 0);
}

function redirect(req, res, loc) {
  res.writeHead(302, {
    location: loc,
    'access-control-allow-origin': '*',
    'cache-control': 'no-store',
    'content-length': 0,
  });
  res.end();
}

const m3uCache = new Map();
function m3uBuffer(kind, mode, base) {
  const key = `${kind}|${mode}|${mode === 'clean' ? base : ''}`;
  let buf = m3uCache.get(key);
  if (!buf) {
    buf = Buffer.from(buildM3u(kind, mode, base), 'utf8');
    m3uCache.set(key, buf);
    log('m3u cache', key, buf.length);
  }
  return buf;
}

function m3uMode(u) {
  const m = (u.searchParams.get('m') || '').toLowerCase();
  if (m === 'panel' || m === 'crudo' || u.searchParams.get('crudo') === '1') return 'panel';
  if (m === 'directo' || m === 'lb' || u.searchParams.get('d') === '1') return 'directo';
  return 'clean';
}

let datosCache = null;
function datosBuffer(pretty) {
  if (!datosCache) datosCache = {};
  if (!datosCache[pretty ? 'pretty' : 'mini']) {
    datosCache[pretty ? 'pretty' : 'mini'] = Buffer.from(JSON.stringify(data, null, pretty ? 2 : 0), 'utf8');
  }
  return datosCache[pretty ? 'pretty' : 'mini'];
}

function createManifest(base) {
  return {
    id: 'com.superxlatino.addon',
    version: '1.0.0',
    name: 'SuperX Latino',
    description: 'Canales en vivo, peliculas y series en espanol latino. Listas M3U y catalogo Stremio sin tokens que caducan.',
    logo: `${base}/logo.png`,
    resources: ['catalog', 'meta', 'stream'],
    types: ['movie', 'series', 'tv'],
    idPrefixes: ['sx-'],
    catalogs: [
      { type: 'movie', id: 'sx_peliculas', name: 'SuperX - Peliculas', extra: [{ name: 'search', isRequired: false }, { name: 'skip', isRequired: false }] },
      { type: 'series', id: 'sx_series', name: 'SuperX - Series', extra: [{ name: 'search', isRequired: false }, { name: 'skip', isRequired: false }] },
      { type: 'tv', id: 'sx_canales', name: 'SuperX - Canales', extra: [{ name: 'search', isRequired: false }, { name: 'skip', isRequired: false }] },
    ],
    behaviorHints: { configurable: false },
  };
}

const PAGE_SIZE = 100;

function catalogPage(type, id, extra) {
  const search = norm(extra.get('search') || '').trim();
  const skip = Math.max(0, Number(extra.get('skip') || 0) || 0);
  let items;
  if (type === 'movie') items = catalog.movie.map((x) => ({ id: x.id, type: 'movie', name: x.entry[1], poster: x.entry[3], description: x.entry[2] }));
  else if (type === 'series') items = catalog.series.map((x) => ({ id: x.id, type: 'series', name: x.show.name, poster: x.show.logo, description: x.show.group }));
  else if (type === 'tv') items = catalog.tv.map((x) => ({ id: x.id, type: 'tv', name: x.entry[1], poster: x.entry[3], description: x.entry[2] }));
  else items = [];
  if (search) {
    const words = search.split(/\s+/).filter(Boolean);
    items = items.filter((it) => {
      const n = norm(it.name + ' ' + (it.description || ''));
      return words.every((w) => n.includes(w));
    });
  }
  const page = items.slice(skip, skip + PAGE_SIZE).map((it) => {
    const m = { id: it.id, type: it.type, name: it.name };
    if (it.poster) { m.poster = it.poster; m.posterShape = it.type === 'tv' ? 'square' : 'poster'; }
    if (it.description) m.description = it.description;
    return m;
  });
  return { metas: page, cacheMaxAge: 300, staleReuseMaxAge: 3600 };
}

function videoOf(e, idx) {
  const season = e[6] || 0;
  const episode = e[7] || (season === 0 ? idx + 1 : 0);
  return { id: 'sx-e-' + e[0], title: e[1], season, episode, thumbnail: e[3] || undefined };
}

function metaOf(type, id) {
  if (type === 'movie') {
    const raw = id.replace(/^sx-m-/, '');
    const e = byId.pelicula.get(raw);
    if (!e) return null;
    return { id, type: 'movie', name: e[1], poster: e[3] || undefined, background: e[3] || undefined, description: e[2] || undefined, behaviorHints: { defaultVideoId: id } };
  }
  if (type === 'tv') {
    const raw = id.replace(/^sx-c-/, '');
    const e = byId.canal.get(raw);
    if (!e) return null;
    return { id, type: 'tv', name: e[1], poster: e[3] || undefined, background: e[3] || undefined, description: e[2] || undefined, behaviorHints: { defaultVideoId: id } };
  }
  let sh = showById.get(id);
  if (!sh && id.startsWith('sx-e-')) {
    const e = byId.serie.get(id.slice(5));
    if (e) sh = shows.get(norm(e[5]));
  }
  if (!sh) return null;
  const eps = [...sh.episodes].sort((a, b) => (a[6] - b[6]) || (a[7] - b[7]) || ((a[0] > b[0]) ? 1 : -1));
  return {
    id: sh.id,
    type: 'series',
    name: sh.name,
    poster: sh.logo || undefined,
    background: sh.logo || undefined,
    description: sh.group || undefined,
    videos: eps.map((e, i) => videoOf(e, i)),
  };
}

function streamsOf(type, id) {
  let kind, e, label;
  if (type === 'movie') { kind = 'pelicula'; e = byId.pelicula.get(id.replace(/^sx-m-/, '')); label = 'Pelicula'; }
  else if (type === 'tv') { kind = 'canal'; e = byId.canal.get(id.replace(/^sx-c-/, '')); label = 'Canal'; }
  else { kind = 'serie'; e = byId.serie.get(id.replace(/^sx-e-/, '')); label = 'Episodio'; }
  if (!e) return [];
  const direct = directUrl(kind, e);
  const panel = panelUrl(kind, e);
  const list = [{ name: 'SuperX Directo', title: `${e[1]}\n${label} - enlace directo (sin caducidad)`, url: direct }];
  if (panel !== direct) list.push({ name: 'SuperX Panel', title: `${e[1]}\n${label} - enlace del panel`, url: panel });
  return list.map((s) => ({ ...s, behaviorHints: { notWebReady: true } }));
}

const indexHtml = (base) => `<!doctype html>
<html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>SuperX Latino addon</title>
<style>body{font-family:system-ui,sans-serif;max-width:760px;margin:2rem auto;padding:0 1rem;line-height:1.5}code{background:#eee;padding:.1rem .3rem;border-radius:4px}a{word-break:break-all}li{margin:.35rem 0}</style>
<h1>SuperX Latino</h1>
<p>Un solo JSON cifrado con canales, peliculas y series. Listas M3U y addon Stremio sin tokens que caducan.</p>
<h2>Addon Stremio / Tavo TV</h2>
<p><a href="${base}/manifest.json">${base}/manifest.json</a></p>
<h2>Listas M3U</h2>
<ul>
<li><a href="${base}/lista.m3u">${base}/lista.m3u</a> (todo)</li>
<li><a href="${base}/canales.m3u">${base}/canales.m3u</a></li>
<li><a href="${base}/peliculas.m3u">${base}/peliculas.m3u</a></li>
<li><a href="${base}/series.m3u">${base}/series.m3u</a></li>
</ul>
<p>Modos: por defecto enlaces limpios (redirigen al host directo con token permanente); <code>?m=directo</code> URL directa en la lista; <code>?m=panel</code> enlace canonico del panel (requiere User-Agent de reproductor).</p>
<h2>JSON</h2>
<ul>
<li><a href="${base}/datos.json">${base}/datos.json</a> (estructura completa)</li>
<li><a href="${base}/resumen.json">${base}/resumen.json</a> (conteos)</li>
<li><a href="${base}/datos.enc">${base}/datos.enc</a> (binario cifrado)</li>
</ul>
<h2>Pruebas directas</h2>
<ul>
<li><a href="${base}/c/28244">${base}/c/28244</a> (canal CL | MEGA HD)</li>
<li><a href="${base}/p/545876.mkv">${base}/p/545876.mkv</a> (pelicula)</li>
<li><a href="${base}/e/461563.mp4">${base}/e/461563.mp4</a> (episodio)</li>
</ul>
</html>`;

const server = http.createServer((req, res) => {
  try {
    if (req.method === 'OPTIONS') {
      res.writeHead(204, { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET,HEAD,OPTIONS' });
      return res.end();
    }
    const u = new URL(req.url, 'http://localhost');
    let p;
    try { p = decodeURIComponent(u.pathname); } catch { p = u.pathname; }
    p = p.replace(/\/+$/, '') || '/';
    const base = baseUrl(req);

    if (p === '/') return sendBuffer(req, res, 200, Buffer.from(indexHtml(base), 'utf8'), 'text/html; charset=utf-8', 0);
    if (p === '/health') return plain(req, res, 200, 'ok');
    if (p === '/manifest.json') return sendJson(req, res, 200, createManifest(base), 3600);
    if (p === '/resumen.json') return sendJson(req, res, 200, stats(), 300);
    if (p === '/datos.json') {
      const pretty = u.searchParams.get('pretty') === '1';
      return sendBuffer(req, res, 200, datosBuffer(pretty), 'application/json; charset=utf-8', 600);
    }
    if (p === '/datos.enc') return sendBuffer(req, res, 200, RAW_BIN, 'application/octet-stream', 600);

    if (p === '/logo.png' && LOGO) return sendBuffer(req, res, 200, LOGO, 'image/png', 86400);

    const m3uMap = { '/canales.m3u': 'canal', '/peliculas.m3u': 'pelicula', '/series.m3u': 'serie' };
    if (m3uMap[p]) {
      const kind = m3uMap[p];
      const mode = m3uMode(u);
      return sendBuffer(req, res, 200, m3uBuffer(kind, mode, base), 'audio/x-mpegurl; charset=utf-8', 300);
    }
    if (p === '/lista.m3u') {
      const mode = m3uMode(u);
      const parts = ['canal', 'pelicula', 'serie'].map((k) => m3uBuffer(k, mode, base).toString('utf8').replace(/^#EXTM3U\r?\n/, ''));
      const buf = Buffer.from('#EXTM3U\n' + parts.join(''), 'utf8');
      return sendBuffer(req, res, 200, buf, 'audio/x-mpegurl; charset=utf-8', 300);
    }

    let m = p.match(/^\/c\/([^/]+)$/);
    if (m) {
      const e = byId.canal.get(m[1]);
      if (!e) return plain(req, res, 404, 'canal no encontrado');
      const usePanel = u.searchParams.get('m') === 'panel' || u.searchParams.get('p') === '1';
      return redirect(req, res, usePanel ? panelUrl('canal', e) : directUrl('canal', e));
    }
    m = p.match(/^\/p\/([^/.]+)(?:\.[^/]*)?$/);
    if (m) {
      const e = byId.pelicula.get(m[1]);
      if (!e) return plain(req, res, 404, 'pelicula no encontrada');
      const usePanel = u.searchParams.get('m') === 'panel' || u.searchParams.get('p') === '1';
      return redirect(req, res, usePanel ? panelUrl('pelicula', e) : directUrl('pelicula', e));
    }
    m = p.match(/^\/e\/([^/.]+)(?:\.[^/]*)?$/);
    if (m) {
      const e = byId.serie.get(m[1]);
      if (!e) return plain(req, res, 404, 'episodio no encontrado');
      const usePanel = u.searchParams.get('m') === 'panel' || u.searchParams.get('p') === '1';
      return redirect(req, res, usePanel ? panelUrl('serie', e) : directUrl('serie', e));
    }

    m = p.match(/^\/catalog\/(movie|series|tv)\/([^/]+)(?:\/(.+?))?\.json$/);
    if (m) {
      const extra = new URLSearchParams(m[3] || '');
      for (const [k, v] of u.searchParams) if (!extra.has(k)) extra.set(k, v);
      return sendJson(req, res, 200, catalogPage(m[1], m[2], extra), 300);
    }
    m = p.match(/^\/meta\/(movie|series|tv)\/([^/]+)\.json$/);
    if (m) {
      const meta = metaOf(m[1], m[2]);
      return sendJson(req, res, meta ? 200 : 404, { meta }, 3600);
    }
    m = p.match(/^\/stream\/(movie|series|tv)\/([^/]+)\.json$/);
    if (m) return sendJson(req, res, 200, { streams: streamsOf(m[1], m[2]) }, 120);

    return sendJson(req, res, 404, { error: 'not found', path: p });
  } catch (e) {
    log('fatal', e.stack || e.message);
    if (!res.headersSent) return sendJson(req, res, 500, { error: 'internal' });
    res.end();
  }
});

server.listen(PORT, () => {
  log(`SuperX Latino addon escuchando en :${PORT} (PUBLIC_URL=${PUBLIC_URL || 'auto'})`);
  log('resumen', JSON.stringify(stats()));
});
