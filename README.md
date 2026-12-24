# SuperX Latino Addon

Un solo JSON cifrado (`data/superx.bin`) con **canales, peliculas y series** de SuperX Latino. El addon lo convierte en listas M3U y en un addon Stremio/Tavo TV. Sin tokens que caducan en las listas.

## Contenido

- 2,364 canales (TV y radios)
- 10,614 peliculas
- 71,786 episodios de 2,335 series
- 1 archivo de datos: `data/superx.bin` (AES-256-GCM + gzip, ~2.2 MB)

## Endpoints

| Ruta | Que hace |
| --- | --- |
| `/manifest.json` | Manifest del addon Stremio / Tavo TV |
| `/lista.m3u` | Las 3 listas juntas (enlaces limpios) |
| `/canales.m3u` | Lista de canales |
| `/peliculas.m3u` | Lista de peliculas |
| `/series.m3u` | Lista de series (todos los episodios) |
| `/c/<id>`, `/p/<id>.<ext>`, `/e/<id>.<ext>` | Redireccion 302 al enlace de reproduccion |
| `/datos.json` | JSON completo ya descifrado (`?pretty=1` para verlo formateado) |
| `/resumen.json` | Conteos y hosts |
| `/datos.enc` | El binario cifrado tal cual |
| `/health` | Salud del servicio |

### Modos de las listas M3U

- Por defecto: enlaces limpios `https://<host>/c/28244` que redirigen (302) al host directo con token permanente (`time=9999999999`). Funciona con cualquier User-Agent y no depende del redirector del panel.
- `?m=directo`: la URL directa del host con token permanente va escrita en la lista.
- `?m=panel`: URL canonica `http://superxlatino.com:8880/Wcastillo/.../<id>` (el panel exige User-Agent de reproductor; curl o Python reciben 401).

Ejemplos: `/canales.m3u?m=directo`, `/series.m3u?m=panel`.

## Estructura del JSON (`/datos.json`)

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

## Addon Stremio / Tavo TV

Agrega la URL `https://<host>/manifest.json`. Trae 3 catalogos:

- `SuperX - Peliculas` (`movie`)
- `SuperX - Series` (`series`)
- `SuperX - Canales` (`tv`)

Cada stream devuelve dos opciones: **SuperX Directo** (host directo, token permanente) y **SuperX Panel** (URL canonica).

## Despliegue en Render (gratis)

1. En Render: **New > Blueprint** (o **New > Web Service**) y elige este repositorio. El `Dockerfile` y `render.yaml` ya estan listos.
2. Plan Free, health check `/health`.
3. Opcional: define `PUBLIC_URL=https://tu-servicio.onrender.com` para fijar las URLs de las listas.
4. El plan free se duerme tras ~15 min sin trafico; el primer acceso puede tardar ~30 s.

Tambien corre en cualquier VPS con Node 20+ o Docker:

```bash
docker build -t superxlatino .
docker run -p 7000:7000 superxlatino
```

Local: `npm start` y abre `http://localhost:7000/`.

## Pruebas

```bash
curl -I http://localhost:7000/health
curl -s http://localhost:7000/resumen.json
curl -s http://localhost:7000/datos.json?pretty=1
curl -sL -r 0-200000 -o NUL -w "%{http_code} %{content_type}" http://localhost:7000/p/545876.mkv
curl -sL --max-time 10 -o NUL -w "%{http_code} %{content_type}" http://localhost:7000/c/28244
curl -sL -r 0-100000 -o NUL -w "%{http_code} %{content_type}" http://localhost:7000/e/461563.mp4
```

## Regenerar los datos

```bash
npm run build-data
```

El script `scripts/build-data.mjs` lee las listas originales desde `../superxlatino/` (`CANALES_SIN_TOKEN.m3u`, `PELICULAS_SIN_TOKEN.m3u`, `SERIES_SIN_TOKEN.m3u`, `tokens_by_host.json`, `hosts.jsonl`) y reescribe `data/superx.bin`.

## Notas

- La cuenta `Wcastillo` vence el 2027-03-11 (America/Santiago). El panel y las URLs canonicas dejan de funcionar al vencer; los hosts directos con token permanente (`time=9999999999`) no llevan caducidad en la URL, aunque dependen de que el servidor siga validando la cuenta.
- El limite del panel es `max_connections: 3`; en pruebas acepto rafagas de hasta ~9 conexiones simultaneas.
- Al ser un repo publico, el cifrado del JSON es solo ofuscacion: quien inspeccione el codigo puede descifrarlo.
