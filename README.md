# Mi Ludoteca

App personal para el iPhone (se instala desde Safari o Chrome en la pantalla de inicio) con tres partes:

1. **Mi historia**: línea del tiempo de todos los juegos que has jugado, año a año, con carátulas y la consola de cada época. Al deslizar, los capítulos y los años pasan con fundidos y zoom.
2. **Biblioteca**: tus 371 juegos con filtros por sistema, género y estado. Cada juego lleva tu nota al estilo SwitchUp (Historia, Jugabilidad, Sonido, Gráficos y Valor, cada una sobre 20, total sobre 100), Metacritic, HowLongToBeat, tus notas personales y un ranking.
3. **Próximos**: tu wishlist, con precios de la eShop (España, Hong Kong y EE. UU.), PS Store y otras tiendas vía DekuDeals, el mínimo histórico, los precios que pongas a mano (Taobao…), una «puntuación de compra» según tus criterios y listas de compra con presupuesto.

## Cómo se actualiza sola

Dos procesos automáticos de GitHub (pestaña **Actions** del repositorio):

- **Actualizar precios e imágenes**: cada día. Trae los precios, el tipo de cambio, tu wishlist de DekuDeals, fotos de las consolas y las carátulas que faltan (de Wikipedia). También se lanza cada vez que guardas tus datos desde la app.
- **Actualizar catálogo de la eShop**: cada lunes. Renueva el buscador de juegos de Switch.

Puedes lanzar cualquiera a mano: Actions → elige el proceso → **Run workflow**.

## Bandas sonoras (Spotify)

La actualización diaria busca en Spotify la banda sonora oficial de cada juego y la muestra en su ficha, y en «Mi historia» con el botón «♪ Escuchar». Necesita dos secretos del repositorio (Settings → Secrets and variables → Actions): `SPOTIFY_ID` y `SPOTIFY_SECRET`, de una app creada en developer.spotify.com. Sin ellos, todo lo demás funciona igual. Si una banda sonora no es la correcta, cámbiala desde la ficha del juego.

## Tus datos

Las notas, puntuaciones, wishlist y listas se guardan en el iPhone. En **Ajustes → Sincronizar con GitHub** puedes guardarlas en `data/user.json` de este repositorio (copia de seguridad + para que la actualización diaria sepa qué juegos buscar). Ojo: si el repositorio es público, ese archivo también lo es.

## Archivos

- `index.html`, `app.css`, `app.js`: la app.
- `data/games.json`: tu biblioteca (de tu Excel «202612_Biblioteca.xlsx»).
- `data/catalog.json`: catálogo de la eShop para el buscador.
- `data/prices.json`, `data/fx.json`, `data/media.json`, `data/dekudeals.json`: los rellena la actualización automática.
- `data/update_log.json` y `data/debug_dekudeals.txt`: registro de la última actualización, para arreglar problemas.
- `tools/`: los scripts de actualización.

## Jugar (NES y SNES)

En la ficha de cada juego de NES o Super Nintendo puedes añadir tu ROM desde la app Archivos y jugar en el iPhone. La ROM se guarda solo en el dispositivo (IndexedDB) y nunca se sube al repositorio. El emulador es [EmulatorJS](https://github.com/EmulatorJS/EmulatorJS) 4.2.3 (núcleos FCEUmm y Snes9x), licencia GPL-3.0, alojado en `emu/` (ver `emu/LICENSE`).

## Créditos

El dibujo del mando de Nintendo 64 del icono viene de [RetroArch assets](https://github.com/libretro/retroarch-assets) (libretro), con licencia [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Se ha cambiado el color y se ha convertido en contorno.
