import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { decryptJson } from './secret.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const DATA_FILE = path.join(__dirname, '..', 'data', 'superx.bin');
export const RAW_BIN = fs.readFileSync(DATA_FILE);
export const data = decryptJson(RAW_BIN);

export const PANEL = data.panel;
export const USER = data.usuario;
export const PASS = data.clave;

export const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export const attr = (v) => String(v ?? '').replace(/"/g, "'").replace(/[\r\n]+/g, ' ').trim();

const encodeCred = (v) => encodeURIComponent(v);

export function panelUrl(kind, e) {
  if (kind === 'canal') return `${PANEL}/${encodeCred(USER)}/${encodeCred(PASS)}/${e[0]}`;
  if (kind === 'pelicula') return `${PANEL}/movie/${encodeCred(USER)}/${encodeCred(PASS)}/${e[0]}.${e[4]}`;
  return `${PANEL}/series/${encodeCred(USER)}/${encodeCred(PASS)}/${e[0]}.${e[4]}`;
}

export function directUrl(kind, e) {
  if (kind === 'canal') {
    if (e[5]) {
      const tok = data.tokens['live@' + e[5]];
      if (tok) return `http://${e[5]}/${encodeCred(USER)}/${encodeCred(PASS)}/${e[0]}?token=${tok}`;
    }
    if (e[6]) return e[6];
    return panelUrl(kind, e);
  }
  if (kind === 'pelicula') {
    if (e[5]) {
      const tok = data.tokens['movie@' + e[5]];
      if (tok) return `http://${e[5]}/movie/${encodeCred(USER)}/${encodeCred(PASS)}/${e[0]}.${e[4]}?token=${tok}`;
    }
    return panelUrl(kind, e);
  }
  const tok = data.tokens['series@' + data.series_host];
  if (tok) return `http://${data.series_host}/series/${encodeCred(USER)}/${encodeCred(PASS)}/${e[0]}.${e[4]}?token=${tok}`;
  return panelUrl(kind, e);
}

export function cleanPath(kind, e) {
  if (kind === 'canal') return `/c/${e[0]}`;
  if (kind === 'pelicula') return `/p/${e[0]}.${e[4]}`;
  return `/e/${e[0]}.${e[4]}`;
}

export const byId = {
  canal: new Map(),
  pelicula: new Map(),
  serie: new Map(),
};
for (const c of data.canales) byId.canal.set(String(c[0]), c);
for (const m of data.peliculas) byId.pelicula.set(String(m[0]), m);
for (const s of data.series) byId.serie.set(String(s[0]), s);

export const shows = new Map();
export const showById = new Map();
for (const s of data.series) {
  const key = norm(s[5]);
  let sh = shows.get(key);
  if (!sh) {
    sh = {
      key,
      id: 'sx-s-' + crypto.createHash('sha1').update(key).digest('hex').slice(0, 12),
      name: s[5],
      logo: s[3],
      group: s[2],
      episodes: [],
    };
    shows.set(key, sh);
    showById.set(sh.id, sh);
  }
  sh.episodes.push(s);
}

export const catalog = {
  movie: data.peliculas.map((m) => ({ id: 'sx-m-' + m[0], entry: m })),
  series: [...shows.values()].map((sh) => ({ id: sh.id, show: sh })),
  tv: data.canales.map((c) => ({ id: 'sx-c-' + c[0], entry: c })),
};

export function stats() {
  const groups = { canales: new Set(), peliculas: new Set(), series: new Set() };
  for (const e of data.canales) groups.canales.add(e[2]);
  for (const e of data.peliculas) groups.peliculas.add(e[2]);
  for (const e of data.series) groups.series.add(e[2]);
  return {
    nombre: data.nombre,
    generado: data.generado,
    canales: data.canales.length,
    peliculas: data.peliculas.length,
    episodios: data.series.length,
    series: shows.size,
    grupos: { canales: groups.canales.size, peliculas: groups.peliculas.size, series: groups.series.size },
    hosts_directos: [...new Set(Object.keys(data.tokens))],
  };
}
