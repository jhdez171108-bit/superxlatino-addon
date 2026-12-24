const B = 'http://127.0.0.1:7000';
async function j(p) { const r = await fetch(B + p); const t = await r.text(); let o; try { o = JSON.parse(t); } catch { o = t; } return { s: r.status, o, len: t.length }; }
async function head(p) { const r = await fetch(B + p, { method: 'GET', redirect: 'manual' }); const t = await r.text(); return { s: r.status, loc: r.headers.get('location'), ct: r.headers.get('content-type'), len: t.length, first: t.slice(0, 120).replace(/\n/g, ' | ') }; }
(async () => {
  const out = {};
  out.health = await head('/health');
  out.manifest = (await j('/manifest.json')).o;
  out.resumen = (await j('/resumen.json')).o;
  const d = await j('/datos.json');
  out.datos = { s: d.s, keys: Object.keys(d.o), canales: d.o.canales.length, peliculas: d.o.peliculas.length, series: d.o.series.length, len: d.len };
  out.canales = await head('/canales.m3u');
  out.peliculas = await head('/peliculas.m3u');
  out.series = await head('/series.m3u');
  out.lista = await head('/lista.m3u');
  out.redir_canal = await fetch(B + '/c/28244', { redirect: 'manual' }).then(r => ({ s: r.status, loc: r.headers.get('location') }));
  out.redir_canal_d = await fetch(B + '/c/28244?d=1', { redirect: 'manual' }).then(r => ({ s: r.status, loc: r.headers.get('location') }));
  out.redir_movie = await fetch(B + '/p/545876.mkv', { redirect: 'manual' }).then(r => ({ s: r.status, loc: r.headers.get('location') }));
  out.redir_ep = await fetch(B + '/e/461563.mp4', { redirect: 'manual' }).then(r => ({ s: r.status, loc: r.headers.get('location') }));
  out.cat_movie = await j('/catalog/movie/sx_peliculas.json');
  out.cat_movie_meta0 = out.cat_movie.o.metas[0];
  out.cat_series = await j('/catalog/series/sx_series.json');
  out.cat_tv = await j('/catalog/tv/sx_canales.json');
  out.cat_search = await j('/catalog/movie/sx_peliculas/search=matrix.json');
  out.cat_search_n = out.cat_search.o.metas.length;
  out.cat_skip = await j('/catalog/movie/sx_peliculas/skip=100.json');
  out.meta_movie = await j('/meta/movie/' + out.cat_movie_meta0.id + '.json');
  out.meta_tv = await j('/meta/tv/' + out.cat_tv.o.metas[0].id + '.json');
  const sid = out.cat_series.o.metas[0].id;
  out.meta_series = await j('/meta/series/' + sid + '.json');
  out.meta_series_videos = out.meta_series.o.meta ? out.meta_series.o.meta.videos.length : null;
  out.stream_movie = await j('/stream/movie/' + out.cat_movie_meta0.id + '.json');
  out.stream_tv = await j('/stream/tv/' + out.cat_tv.o.metas[0].id + '.json');
  const ep = out.meta_series.o.meta.videos[0].id;
  out.stream_ep = await j('/stream/series/' + ep + '.json');
  out.head = await fetch(B + '/canales.m3u', { method: 'HEAD' }).then(r => ({ s: r.status, len: r.headers.get('content-length') }));
  console.log(JSON.stringify(out, null, 1));
})().catch(e => { console.error(e); process.exit(1); });

