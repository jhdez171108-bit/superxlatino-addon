import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { data, RAW_BIN, stats, shows } from '../src/store.mjs';
import { listMetas, metaOf, streamsOf } from '../src/addon.mjs';
import { buildM3u } from '../src/m3u.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const argOut = process.argv.indexOf('--out');
const OUT = path.resolve(ROOT, argOut > 0 ? process.argv[argOut + 1] : 'dist');
const SITE = (process.env.PAGES_BASE || 'https://jhdez171108-bit.github.io/superxlatino-addon').replace(/\/+$/, '');
const PAGE_SIZE = 100;
const CATALOGS_ONLY = process.argv.includes('--catalogs-only');

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

let files = 0;
function write(rel, content) {
  const full = path.join(OUT, rel);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content);
  files++;
}

function writeJson(rel, obj) {
  write(rel, JSON.stringify(obj));
}

function cleanLabel(g) {
  const s = String(g || '').replace(/^[^\p{L}\p{N}]+/u, '').replace(/[^\p{L}\p{N})]+$/u, '').trim();
  return s || 'Sin categoria';
}

function slugify(label) {
  return String(label).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'otros';
}

const manifest = {
  id: 'com.superxlatino.addon',
  version: '1.0.0',
  name: 'SuperX Latino',
  description: 'Canales en vivo, peliculas y series en espanol latino. Addon estatico en GitHub Pages.',
  logo: `${SITE}/logo.png`,
  resources: ['catalog', 'meta', 'stream'],
  types: ['movie', 'series', 'tv'],
  idPrefixes: ['sx-'],
  catalogs: [],
  behaviorHints: { configurable: false },
};

const mainCatalogs = [
  { type: 'movie', id: 'sx_peliculas', name: 'SuperX · Películas' },
  { type: 'series', id: 'sx_series', name: 'SuperX · Series' },
  { type: 'tv', id: 'sx_canales', name: 'SuperX · Canales' },
];

let totalPages = 0;
function writeCatalog(type, id, metas) {
  writeJson(`catalog/${type}/${id}.json`, { metas: metas.slice(0, PAGE_SIZE) });
  for (let skip = 0; skip < metas.length; skip += PAGE_SIZE) {
    writeJson(`catalog/${type}/${id}/skip=${skip}.json`, { metas: metas.slice(skip, skip + PAGE_SIZE) });
    totalPages++;
  }
}

const metaByType = {};
for (const c of mainCatalogs) {
  const metas = listMetas(c.type);
  metaByType[c.type] = metas;
  writeCatalog(c.type, c.id, metas);
  manifest.catalogs.push({ ...c, extra: [{ name: 'skip', isRequired: false }] });
  console.log('catalogo', c.type, c.id, metas.length, 'items');
}

const groupPrefix = { movie: 'sx-m-', series: 'sx-s-', tv: 'sx-c-' };
const groupLabel = { movie: 'Películas', series: 'Series', tv: 'Canales' };

for (const type of ['movie', 'series', 'tv']) {
  const groups = new Map();
  for (const it of metaByType[type]) {
    const raw = it.description || '';
    if (!groups.has(raw)) groups.set(raw, []);
    groups.get(raw).push(it);
  }
  const ordered = [...groups.entries()].sort((a, b) => b[1].length - a[1].length);
  const usedSlugs = new Set();
  let created = 0;
  for (const [raw, items] of ordered) {
    const label = cleanLabel(raw);
    let slug = slugify(label);
    let n = 2;
    while (usedSlugs.has(slug)) slug = slugify(label) + '-' + (n++);
    usedSlugs.add(slug);
    const id = groupPrefix[type] + slug;
    writeCatalog(type, id, items);
    manifest.catalogs.push({
      type,
      id,
      name: `${groupLabel[type]} · ${label}`,
      extra: [{ name: 'skip', isRequired: false }],
    });
    created++;
  }
  console.log('categorias', type, created);
}

writeJson('manifest.json', manifest);

let metaN = 0;
let streamN = 0;

if (!CATALOGS_ONLY) {
  for (const e of data.peliculas) {
    const id = 'sx-m-' + e[0];
    const meta = metaOf('movie', id);
    if (meta) { writeJson(`meta/movie/${id}.json`, { meta }); metaN++; }
    writeJson(`stream/movie/${id}.json`, { streams: streamsOf('movie', id) });
    streamN++;
  }
  console.log('movie meta/stream', metaN, streamN);

  for (const sh of shows.values()) {
    const meta = metaOf('series', sh.id);
    if (meta) { writeJson(`meta/series/${sh.id}.json`, { meta }); metaN++; }
  }

  for (const e of data.series) {
    const id = 'sx-e-' + e[0];
    writeJson(`stream/series/${id}.json`, { streams: streamsOf('series', id) });
    streamN++;
  }
  console.log('series meta/stream', shows.size, streamN);

  for (const e of data.canales) {
    const id = 'sx-c-' + e[0];
    const meta = metaOf('tv', id);
    if (meta) { writeJson(`meta/tv/${id}.json`, { meta }); metaN++; }
    writeJson(`stream/tv/${id}.json`, { streams: streamsOf('tv', id) });
    streamN++;
  }
  console.log('tv meta/stream', data.canales.length, streamN);

  write('peliculas.m3u', buildM3u('pelicula', 'directo'));
  write('series.m3u', buildM3u('serie', 'directo'));
  write('canales.m3u', buildM3u('canal', 'directo'));
  const parts = [buildM3u('canal', 'directo'), buildM3u('pelicula', 'directo'), buildM3u('serie', 'directo')]
    .map((s) => s.replace(/^#EXTM3U\r?\n/, ''));
  write('lista.m3u', '#EXTM3U\n' + parts.join(''));

  write('datos.bin', RAW_BIN);
  write('datos.json', Buffer.from(JSON.stringify(data), 'utf8'));
  writeJson('resumen.json', { ...stats(), manifest: `${SITE}/manifest.json`, catalogos: manifest.catalogs.length, paginas_catalogo: totalPages });

  fs.copyFileSync(path.join(ROOT, 'assets', 'logo.png'), path.join(OUT, 'logo.png'));
  files++;

  write('.nojekyll', '');

  const base = SITE;
  write('index.html', `<!doctype html>
<html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>SuperX Latino</title>
<style>body{font-family:system-ui,sans-serif;max-width:760px;margin:2rem auto;padding:0 1rem;line-height:1.6}code{background:#eee;padding:.1rem .3rem;border-radius:4px}a{word-break:break-all}li{margin:.3rem 0}</style>
<h1>SuperX Latino</h1>
<p>Addon estatico en GitHub Pages: canales, peliculas y series en un mismo manifest, con catalogos por categoria.</p>
<h2>Addon Stremio / Tavo TV</h2>
<p><a href="./manifest.json">${base}/manifest.json</a></p>
<h2>Listas M3U</h2>
<ul>
<li><a href="./lista.m3u">${base}/lista.m3u</a> (todo)</li>
<li><a href="./canales.m3u">${base}/canales.m3u</a></li>
<li><a href="./peliculas.m3u">${base}/peliculas.m3u</a></li>
<li><a href="./series.m3u">${base}/series.m3u</a></li>
</ul>
<h2>JSON</h2>
<ul>
<li><a href="./datos.json">${base}/datos.json</a> (todo el contenido, 13 MB)</li>
<li><a href="./datos.bin">${base}/datos.bin</a> (cifrado)</li>
<li><a href="./resumen.json">${base}/resumen.json</a> (conteos)</li>
</ul>
<h2>Pruebas</h2>
<ul>
<li><a href="./stream/tv/sx-c-28244.json">stream/tv/sx-c-28244.json</a> (canal CL | MEGA HD)</li>
<li><a href="./stream/movie/sx-m-545876.json">stream/movie/sx-m-545876.json</a> (pelicula)</li>
<li><a href="./stream/series/sx-e-461563.json">stream/series/sx-e-461563.json</a> (episodio)</li>
</ul>
</html>`);
}

console.log('LISTO', JSON.stringify({ out: OUT, files, catalogos: manifest.catalogs.length, paginas: totalPages, meta: metaN, stream: streamN }));
