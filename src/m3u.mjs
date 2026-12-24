import { data, attr, panelUrl, directUrl, cleanPath } from './store.mjs';

const TYPE_LABEL = { canal: 'Canales', pelicula: 'Peliculas', serie: 'Series' };

function line(kind, e, mode, base) {
  const name = attr(kind === 'serie' ? e[1] : e[1]);
  const logo = attr(e[3]);
  const group = attr(e[2]);
  const tvgId = kind === 'canal' ? attr(e[4]) : '';
  const info = `#EXTINF:-1 tvg-id="${tvgId}" tvg-name="${name}" tvg-logo="${logo}" group-title="${group}",${e[1].replace(/[\r\n]+/g, ' ')}`;
  let url;
  if (mode === 'panel') url = panelUrl(kind, e);
  else if (mode === 'directo') url = directUrl(kind, e);
  else url = base + cleanPath(kind, e);
  return info + '\n' + url;
}

export function buildM3u(kind, mode, base) {
  const list = kind === 'canal' ? data.canales : kind === 'pelicula' ? data.peliculas : data.series;
  const parts = ['#EXTM3U'];
  for (const e of list) parts.push(line(kind, e, mode, base));
  return parts.join('\n') + '\n';
}

export const M3U_LABEL = TYPE_LABEL;
