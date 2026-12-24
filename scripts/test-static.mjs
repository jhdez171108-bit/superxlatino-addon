const B = 'http://127.0.0.1:7001';
async function j(p) { const r = await fetch(B + p); const t = await r.text(); let o; try { o = JSON.parse(t); } catch { o = t.slice(0, 200); } return { s: r.status, len: t.length, o }; }
(async () => {
  const out = {};
  out.manifest = (await j('/manifest.json')).o;
  const cm = await j('/catalog/movie/sx_peliculas.json');
  out.cat_movie = { s: cm.s, n: cm.o.metas.length, first: cm.o.metas[0] };
  const cm2 = await j('/catalog/movie/sx_peliculas/skip=600.json');
  out.cat_movie_skip600 = { s: cm2.s, n: cm2.o.metas.length, first: cm2.o.metas[0].name };
  const cs = await j('/catalog/series/sx_series.json');
  out.cat_series = { s: cs.s, n: cs.o.metas.length, first: cs.o.metas[0] };
  const ct = await j('/catalog/tv/sx_canales.json');
  out.cat_tv = { s: ct.s, n: ct.o.metas.length, first: ct.o.metas[0] };
  out.meta_movie = (await j('/meta/movie/sx-m-545876.json')).o;
  out.stream_movie = (await j('/stream/movie/sx-m-545876.json')).o;
  const sid = cs.o.metas.find(m => m.name === '22.11.63') || cs.o.metas[0];
  const sm = await j('/meta/series/' + sid.id + '.json');
  out.meta_series = { id: sid.id, name: sid.name, videos: sm.o.meta.videos.length, first: sm.o.meta.videos[0] };
  out.stream_ep = (await j('/stream/series/' + sm.o.meta.videos[0].id + '.json')).o;
  out.meta_tv = (await j('/meta/tv/sx-c-28244.json')).o;
  out.stream_tv = (await j('/stream/tv/sx-c-28244.json')).o;
  const m3u = await fetch(B + '/canales.m3u', { method: 'HEAD' });
  out.m3u_head = { s: m3u.status, ct: m3u.headers.get('content-type'), len: m3u.headers.get('content-length') };
  const h = await j('/health').catch(() => null);
  out.datos_head = await fetch(B + '/datos.json', { method: 'HEAD' }).then(r => ({ s: r.status, len: r.headers.get('content-length') }));
  console.log(JSON.stringify(out, null, 1));
})().catch(e => { console.error(e); process.exit(1); });
