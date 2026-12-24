# SuperX Latino Addon

Un solo JSON cifrado (`data/superx.bin`) con **canales, peliculas y series** de SuperX Latino. El repositorio genera un addon Stremio/Tavo TV 100% estatico para GitHub Pages (sin Render) y listas M3U directas.

## Contenido

- 2,364 canales (TV y radios)
- 10,614 peliculas
- 71,786 episodios de 2,335 series
- 1 archivo de datos: `data/superx.bin` (AES-256-GCM + gzip, ~2.2 MB)

## GitHub Pages (sin Render)

El workflow `.github/workflows/pages.yml` ejecuta `scripts/build-static.mjs` y publica en Pages:

- `manifest.json`
- `catalog/{movie,series,tv}/*.json` (generales y por categoria) y paginas `skip=100.json`, `skip=200.json`, ...
- `meta/{movie,series,tv}/*.json`
- `stream/{movie,series,tv}/*.json`
- `canales.m3u`, `peliculas.m3u`, `series.m3u`, `lista.m3u` (URLs directas con token permanente)
- `datos.json`, `datos.bin`, `resumen.json`

URLs publicas:

- Manifest: `https://jhdez171108-bit.github.io/superxlatino-addon/manifest.json`
- Lista completa: `https://jhdez171108-bit.github.io/superxlatino-addon/lista.m3u`
- Canales: `https://jhdez171108-bit.github.io/superxlatino-addon/canales.m3u`
- Peliculas: `https://jhdez171108-bit.github.io/superxlatino-addon/peliculas.m3u`
- Series: `https://jhdez171108-bit.github.io/superxlatino-addon/series.m3u`
- JSON completo: `https://jhdez171108-bit.github.io/superxlatino-addon/datos.json`

Para activar Pages: **Settings > Pages > Build and deployment > Source: GitHub Actions** (o via API). Cada push a `main` reconstruye y publica todo.

### Agregar a Tavo TV / Stremio

Pega la URL del manifest:

```
https://jhdez171108-bit.github.io/superxlatino-addon/manifest.json
```

El addon trae 3 catalogos generales paginados (100 por pagina) mas 163 catalogos por categoria (como los generos de Nexora):

- `SuperX · Películas` (`movie`) + 59 categorias: Acción, Aventura, Cine retro, Estrenos 2026, Netflix, HBO Max, Sagas, etc.
- `SuperX · Series` (`series`) + 29 categorias: Netflix, Anime, Chilenas, Telenovelas, HBO, Doramas, etc.
- `SuperX · Canales` (`tv`) + 75 categorias: 24/7 VIP, Chile, México, Perú, Deportes, Radios, España, etc.

Cada stream devuelve dos opciones: **SuperX Directo** (host directo, token permanente `time=9999999999`) y **SuperX Panel** (URL canonica del panel).

## Estructura del JSON (`datos.json`)

```json
{
  "v": 1,
  "nombre": "SuperX Latino",
  "panel": "http://superxlatino.com:8880",
  "usuario": "Wcastillo",
  "clave": "5aNA69bBGCLp",
  "tokens": { "live@80.251.153.79:8080": "...", "series@104.238.222.78:8080": "..." },
  "campos": {
    "canales": ["id", "nombre", "grupo", "logo", "tvg_id", "host_directo", "url_externa"],
    "peliculas": ["id", "nombre", "grupo", "logo", "ext", "host_directo"],
    "series": ["id", "nombre", "grupo", "logo", "ext", "serie", "temporada", "episodio"]
  },
  "canales": [[28244, "CL | MEGA HD", "⭐️ CHILE", "http://.../logo.png", "mega.cl", "80.251.153.79:8080", null]],
  "peliculas": [[545876, "3 ½ Minutes, 10 Bullets (2015)", "⭐️Acción", "http://.../logo.jpg", "mkv", "104.238.222.78:8080"]],
  "series": [[461563, "22.11.63 S01 E01", "⭐️ Series Ciencia Ficción", "http://.../logo.jpg", "mp4", "22.11.63", 1, 1]]
}
```

## Servidor Node opcional (local o Render)

El repo tambien incluye un servidor Node sin dependencias (`src/server.mjs`) con listas limpias por redireccion:

| Ruta | Que hace |
| --- | --- |
| `/manifest.json` | Manifest dinamico |
| `/lista.m3u`, `/canales.m3u`, `/peliculas.m3u`, `/series.m3u` | Listas M3U |
| `/c/<id>`, `/p/<id>.<ext>`, `/e/<id>.<ext>` | Redireccion 302 al enlace de reproduccion |
| `/datos.json`, `/resumen.json`, `/datos.enc`, `/health` | JSON, conteos, binario y salud |

Modos: por defecto enlaces limpios que redirigen al host directo; `?m=directo` URLs directas; `?m=panel` URLs canonicas del panel (el panel exige User-Agent de reproductor).

Local:

```bash
npm start                      # http://localhost:7000
npm run build-static           # genera dist/
npm run serve-static           # sirve dist/ en :8080
```

Render (opcional): **New > Blueprint** con este repo (`render.yaml` y `Dockerfile` listos).

## Regenerar los datos

```bash
npm run build-data    # lee ../superxlatino/*.m3u y reescribe data/superx.bin
npm run build-static  # regenera el sitio estatico en dist/
```

## Pruebas

```bash
curl -s https://jhdez171108-bit.github.io/superxlatino-addon/resumen.json
curl -s https://jhdez171108-bit.github.io/superxlatino-addon/catalog/tv/sx_canales.json
curl -s https://jhdez171108-bit.github.io/superxlatino-addon/meta/series/sx-s-f605c701d387.json
curl -s https://jhdez171108-bit.github.io/superxlatino-addon/stream/tv/sx-c-28244.json
curl -sL -r 0-200000 -o NUL -w "%{http_code} %{content_type}" http://localhost:7000/p/545876.mkv
```

## Notas

- La cuenta `Wcastillo` vence el 2027-03-11 (America/Santiago). El panel y las URLs canonicas dejan de funcionar al vencer; los hosts directos con token permanente (`time=9999999999`) no llevan caducidad en la URL, aunque dependen de que el servidor siga validando la cuenta.
- El limite del panel es `max_connections: 3`; en pruebas acepto rafagas de hasta ~9 conexiones simultaneas.
- Al ser un repo publico, el cifrado del JSON es solo ofuscacion: quien inspeccione el codigo o los `stream/*.json` puede ver las URLs.
