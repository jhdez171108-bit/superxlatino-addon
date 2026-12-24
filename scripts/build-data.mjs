import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { encryptJson, decryptJson } from '../src/secret.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.resolve(ROOT, '..', 'superxlatino');

const PANEL = 'http://superxlatino.com:8880';
const USER = 'Wcastillo';
const PASS = '5aNA69bBGCLp';
const SERIES_LB = '104.238.222.78:8080';

function parseAttrs(line) {
  const get = (name) => {
    const m = line.match(new RegExp(name + '="([^"]*)"'));
    return m ? m[1] : '';
  };
  let comma = -1;
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') quoted = !quoted;
    else if (ch === ',' && !quoted) { comma = i; break; }
  }
  const name = comma >= 0 ? line.slice(comma + 1).trim() : get('tvg-name');
  return { tvgId: get('tvg-id'), tvgName: get('tvg-name'), logo: get('tvg-logo'), group: get('group-title').trim(), name };
}

function readM3u(file) {
  const lines = fs.readFileSync(path.join(SRC, file), 'utf8').split(/\r?\n/);
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (!l.startsWith('#EXTINF')) continue;
    const url = (lines[i + 1] || '').trim();
    if (!url) continue;
    const u = new URL(url);
    const base = u.pathname.split('/').pop();
    const dot = base.lastIndexOf('.');
    const id = dot > 0 ? base.slice(0, dot) : base;
    const ext = dot > 0 ? base.slice(dot + 1).toLowerCase() : '';
    out.push({ info: parseAttrs(l), id, ext, path: u.pathname });
  }
  return out;
}

const tokens = JSON.parse(fs.readFileSync(path.join(SRC, 'tokens_by_host.json'), 'utf8'));
const tokHost = {};
for (const v of Object.values(tokens)) tokHost[v.type + '@' + v.host] = v.token;

const resolved = new Map();
for (const l of fs.readFileSync(path.join(SRC, 'hosts.jsonl'), 'utf8').split(/\r?\n/)) {
  if (!l) continue;
  try {
    const r = JSON.parse(l);
    const prev = resolved.get(r.u);
    if (!prev || (r.code === 302 && prev.code !== 302)) resolved.set(r.u, r);
  } catch {}
}

const canales = [];
const peliculas = [];
const series = [];

for (const e of readM3u('CANALES_SIN_TOKEN.m3u')) {
  const panelUrl = PANEL + e.path;
  const r = resolved.get(panelUrl.replace(/\/+$/, '')) || resolved.get(panelUrl);
  let lb = null;
  let extUrl = null;
  if (r && r.code === 302 && r.loc) {
    const h = new URL(r.loc).host;
    if (tokHost['live@' + h]) lb = h;
    else extUrl = r.loc;
  }
  canales.push([Number(e.id) || e.id, e.info.name, e.info.group, e.info.logo, e.info.tvgId, lb, extUrl]);
}

for (const e of readM3u('PELICULAS_SIN_TOKEN.m3u')) {
  const panelUrl = PANEL + e.path;
  const r = resolved.get(panelUrl);
  let lb = null;
  if (r && r.code === 302 && r.loc) {
    const h = new URL(r.loc).host;
    if (tokHost['movie@' + h]) lb = h;
  }
  peliculas.push([Number(e.id) || e.id, e.info.name, e.info.group, e.info.logo, e.ext, lb]);
}

for (const e of readM3u('SERIES_SIN_TOKEN.m3u')) {
  const m = e.info.name.match(/^(.*?)\s+S(\d+)\s+E(\d+)$/i);
  const show = m ? m[1] : e.info.name;
  const season = m ? Number(m[2]) : 0;
  const episode = m ? Number(m[3]) : 0;
  series.push([Number(e.id) || e.id, e.info.name, e.info.group, e.info.logo, e.ext, show, season, episode]);
}

const data = {
  v: 1,
  generado: new Date().toISOString(),
  nombre: 'SuperX Latino',
  panel: PANEL,
  usuario: USER,
  clave: PASS,
  series_host: SERIES_LB,
  tokens: Object.fromEntries(Object.entries(tokens).map(([k, v]) => [k, v.token])),
  campos: {
    canales: ['id', 'nombre', 'grupo', 'logo', 'tvg_id', 'host_directo', 'url_externa'],
    peliculas: ['id', 'nombre', 'grupo', 'logo', 'ext', 'host_directo'],
    series: ['id', 'nombre', 'grupo', 'logo', 'ext', 'serie', 'temporada', 'episodio'],
  },
  canales,
  peliculas,
  series,
};

const outFile = path.join(ROOT, 'data', 'superx.bin');
const bin = encryptJson(data);
fs.writeFileSync(outFile, bin);

const check = decryptJson(fs.readFileSync(outFile));
const raw = Buffer.byteLength(JSON.stringify(data));
console.log(JSON.stringify({
  canales: canales.length,
  peliculas: peliculas.length,
  series: series.length,
  json_bytes: raw,
  bin_bytes: bin.length,
  roundtrip: check.canales.length === canales.length && check.peliculas.length === peliculas.length && check.series.length === series.length,
  ej_canal: canales[0],
  ej_pelicula: peliculas[0],
  ej_serie: series[0],
  con_lb: { live: canales.filter(x => x[5]).length, ext: canales.filter(x => x[6]).length, movie: peliculas.filter(x => x[5]).length },
}, null, 2));
