import { byId, shows, showById, norm, panelUrl, directUrl } from './store.mjs';

export function listMetas(type) {
  if (type === 'movie') {
    return [...byId.pelicula.values()].map((e) => ({
          id: 'sx-m-' + e[0],
          type: 'movie',
          name: e[1],
          poster: e[3] || undefined,
          posterShape: 'poster',
      description: e[2] || undefined,
    }));
  }
  if (type === 'series') {
    return [...shows.values()].map((sh) => ({
      id: sh.id,
      type: 'series',
      name: sh.name,
      poster: sh.logo || undefined,
      posterShape: 'poster',
      description: sh.group || undefined,
    }));
  }
  if (type === 'tv') {
    return [...byId.canal.values()].map((e) => ({
      id: 'sx-c-' + e[0],
      type: 'tv',
      name: e[1],
      poster: e[3] || undefined,
      posterShape: 'square',
      description: e[2] || undefined,
    }));
  }
  return [];
}

export function videoOf(e, idx) {
  const season = e[6] || 0;
  const episode = e[7] || (season === 0 ? idx + 1 : 0);
  return { id: 'sx-e-' + e[0], title: e[1], season, episode, thumbnail: e[3] || undefined };
}

export function metaOf(type, id) {
  if (type === 'movie') {
    const e = byId.pelicula.get(String(id).replace(/^sx-m-/, ''));
    if (!e) return null;
    return { id, type: 'movie', name: e[1], poster: e[3] || undefined, background: e[3] || undefined, description: e[2] || undefined, behaviorHints: { defaultVideoId: id } };
  }
  if (type === 'tv') {
    const e = byId.canal.get(String(id).replace(/^sx-c-/, ''));
    if (!e) return null;
    return { id, type: 'tv', name: e[1], poster: e[3] || undefined, background: e[3] || undefined, description: e[2] || undefined, behaviorHints: { defaultVideoId: id } };
  }
  let sh = showById.get(id);
  if (!sh && String(id).startsWith('sx-e-')) {
    const e = byId.serie.get(String(id).slice(5));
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

export function streamsOf(type, id) {
  let kind; let e; let label;
  if (type === 'movie') { kind = 'pelicula'; e = byId.pelicula.get(String(id).replace(/^sx-m-/, '')); label = 'Pelicula'; }
  else if (type === 'tv') { kind = 'canal'; e = byId.canal.get(String(id).replace(/^sx-c-/, '')); label = 'Canal'; }
  else { kind = 'serie'; e = byId.serie.get(String(id).replace(/^sx-e-/, '')); label = 'Episodio'; }
  if (!e) return [];
  const direct = directUrl(kind, e);
  const panel = panelUrl(kind, e);
  const list = [{ name: 'SuperX Directo', title: `${e[1]}\n${label} - enlace directo (sin caducidad)`, url: direct }];
  if (panel !== direct) list.push({ name: 'SuperX Panel', title: `${e[1]}\n${label} - enlace del panel`, url: panel });
  return list.map((s) => ({ ...s, behaviorHints: { notWebReady: true } }));
}
