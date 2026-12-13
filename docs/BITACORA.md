# Bitácora de City Cruise ’84 · Tucumán Edition

Qué se hizo, en qué orden y cómo, desde la ciudad clásica hasta la versión publicada.
El detalle línea por línea está en los commits (`git log`). Acá van las decisiones y el porqué.

- Juego publicado: https://city-cruise-84-tucuman.pages.dev
- Repo: https://github.com/PrometheusIALab/city-cruise-84-tucuman (rama `main`)
- Versión clásica, aparte y sin tocar: repo `city-cruise-84`, rama `main`

## 1. Punto de partida: la ciudad clásica (noviembre–diciembre 2026)

City Cruise ’84 empezó como un juego de manejo cenital con estética de los 80: sin reloj, sin daño y sin game over. Tiene una ciudad inventada y modos de paseo libre y taxi.

Versiones de la clásica:
- **v0.12:** se puede instalar como app (PWA), tiene volante táctil grande y busca actualizaciones sola.
- **v0.19:** suma la autopista (`hwGo` / `renderHighway`), los viajes largos en taxi y mejoras de manejo.

Todo el juego vive en un solo `index.html` (canvas 2D).

## 2. Las calles reales de Tucumán (Codex, 12 dic 2026)

Commits `af7bba4` a `30a6a25`. El detalle está en el [README](../README.md).

- Se descargó de **OpenStreetMap** el centro de San Miguel de Tucumán (`tools/import_osm.py`) y se derivaron las manzanas (`tools/derive_blocks.py`).
- `maps/tucuman.json` guarda calles, nodos, manos y plazas. `maps/tucuman-data.js` tiene los mismos datos, para poder abrir el juego sin servidor.
- `maps/vector-city.js` es el motor de ciudad vectorial:
  - superficie: asfalto, vereda o sólido;
  - tráfico que respeta las manos;
  - calle más cercana;
  - destinos de taxi.
- La ciudad clásica sigue disponible con `?mapa=clasico`. Cada ciudad guarda su propia partida (`cityKey`).
- Pruebas: `node --test tests/vector.test.js` y `node tests/browser.mjs`.

## 3. Que se vea como Tucumán (Claude, sesión 1, 12 dic 2026)

Incluido en el commit `836f65d`. Revisado por la sesión 1.

### Qué se encontró en lo de Codex

- **Se dejó igual:** el plano de OpenStreetMap (114 calles con sus manos), el tráfico, el modo taxi, los choques y el mapa guardado dentro del juego.
- **Se rehízo:** el dibujo. Las manzanas eran rectángulos marrones lisos, el plano salía torcido (el damero de Tucumán está girado unos 12°) y el nombre de la calle flotaba en un cartel arriba de la pantalla.

### Plano repintado (`maps/vector-city.js`, `paint`)

- **Damero enderezado:** `gridAngle` busca el ángulo dominante de las calles y gira todo el plano para que la cuadrícula quede recta, como en la clásica. Las calles y su orden son los reales; solo el norte queda apenas inclinado.
- **Manzanas al estilo clásico:** vereda de baldosas de 10 px (`SW`) con cordón, edificios con techos de colores y sombra, casas con jardín, playas de estacionamiento y plazoletas con árboles. Las plazas reales tienen senderos, árboles, fuente y su nombre.
- **Pintura de la calle:** cebras en las esquinas, línea amarilla en las de doble mano y flechas en las de mano única.
- **Nombres sobre el asfalto** con la fuente pixelada (`labelsFor`). Si no entra en la cuadra, se acorta: sin el año («24 DE SETIEMBRE»), sin «AV.», y por último solo el apellido («ROCA»). Las palabras largas usan abreviaturas (`ABBR`: Gral., Dr., Pte.…). Se sacó el cartel flotante.
- **Un solo nombre por cuadra:** las avenidas de doble calzada (por ejemplo Avellaneda) son dos calles paralelas en OSM y cada una llevaba su nombre. Ahora, si ya hay el mismo nombre a menos de 90 px, no se repite (`placed`).
- **Se pinta una sola vez**, cuando la fuente y las imágenes ya cargaron. Tarda la mitad que la versión de Codex (0,7 s contra 1,5 s en la PC).
- **Semáforos** en las 206 esquinas donde cruza una avenida o calle principal. Las dos manos de una avenida cambian juntas, con el ciclo de 16 s de la clásica, y el tráfico frena antes de la cebra.

### Edificios emblemáticos (`LANDMARKS` en `index.html`)

Las imágenes las hizo Gemini: vista cenital, PNG con fondo transparente y frente hacia abajo de la imagen. El juego las gira para que miren a su calle.

**Cómo se procesaron:** se abren en el navegador, se recortan por la transparencia (no por color: ya venían transparentes y un primer intento que tomó el gris como fondo las dañaba), se achican a 256 px como máximo y se guardan en `maps/`. Los originales quedan en `raw/`.

**Cómo se ubica cada uno** (`city.landmarkSpot()`):
- `park` + `dir`: la manzana vecina a una plaza, hacia ese lado (`[-1,0]` = oeste).
- `at: [calle, calle]` + `dir`: la manzana de esa esquina, hacia ese lado (`[-1,-1]` = noroeste).
- `at` + `rect: [dx, dy, w, h]`: un rectángulo fijo medido desde la esquina, cuando la manzana automática no sirve (Casa Histórica, Teatro).
- `face`: hacia dónde mira la fachada. Si falta, mira al lado contrario de `dir`.
- Nunca usa una manzana que tenga adentro una plaza.
- Tamaño máximo 124 px, para que todos se vean parejos aunque la manzana sea enorme.

Alrededor del edificio se pinta una explanada de baldosas, y los edificios inventados, árboles sueltos y plazoletas no se dibujan encima (`busy`).

Ubicaciones que confirmó el usuario (algunas costaron dos o tres intentos: conviene preguntarle antes de ubicar algo nuevo):

| Edificio | Dónde | Cómo está escrito |
|---|---|---|
| Casa de Gobierno | Manzana al oeste de Plaza Independencia, cruzando 25 de Mayo, fachada hacia la plaza | `park:'Plaza Independencia', dir:[-1,0]` |
| Catedral | Al sur de la plaza | `park`, `dir:[0,1]` |
| San Francisco | Manzana noroeste de 25 de Mayo y San Martín, en diagonal a la plaza | `at`, `dir:[-1,-1]`, `face:[1,0]` |
| Casa Histórica | Frente a la peatonal Congreso, mirando al este | `at:['Congreso de Tucumán','San Lorenzo']`, `rect`, `face:[1,0]` |
| Teatro San Martín | Sarmiento 600, lado norte, entre Muñecas y 25 de Mayo, en diagonal a Plaza Urquiza. Queda fuera de la zona jugable: es solo decorado | `at:['Avenida Sarmiento','Muñecas']`, `rect`, `face:[0,1]` |

### Plazas, peatonal y vida en la calle

- **Plaza Independencia** (`PLAZAS`): una imagen cubre toda la plaza, recortada con la forma real de la plaza, y la Estatua de la Libertad de Lola Mora va en el centro (`size: .34`). Se arma en un lienzo chico y después se pega.
- **Peatonal Congreso** (`PEATONALES`, `city.peatonal()`): OSM no trae las peatonales (`import_osm.py` las descarta), así que se agregan a mano. `peatonal({at, dir, to})` sale de la esquina `at`, avanza hacia `dir` y se detiene al llegar a la calle `to`. Va desde Congreso y San Lorenzo hasta 24 de Setiembre (dos cuadras), con adoquines y árboles cada 56 px. Para sumar otra (por ejemplo Mendoza), es una línea más.
- **Taxi con destinos reales:** el pasajero pide una esquina («24 de Setiembre y Ayacucho»), una plaza o un edificio emblemático. El destino queda escrito debajo del minimapa (`city.place()`, `cityDrop`).
- **Línea 4:** uno de cada cinco vehículos es un colectivo (`maps/colectivo.png`), más largo y más lento. Los autos le dejan más espacio (`long`) y choca a lo largo.
- **Hora del día** (solo Tucumán): arranca en la hora real del teléfono y un día dura 8 minutos (`DAY_LEN = 480`). La hora va debajo de la barra de nafta.
  - De noche se oscurece con una capa (`nightC`) que tiene agujeros de luz en los faroles (esquinas con 3 calles o más) y en los faros de los autos.
  - En la siesta (13:30 a 16:30) la mitad del tráfico desaparece, siempre fuera de la pantalla (`c.off`).

### Portada viva

- **Portada:** `maps/portada.jpg`, hecha con Gemini (achicada a 756×1344). Título grande y «TOCÁ PARA EMPEZAR». Aparece solo al abrir el juego.
- **Menú:** al tocar queda un menú chico abajo, con una sola línea de texto y los botones. El usuario pidió sacar las explicaciones del volante, la palanca y el teclado: los controles se aprenden jugando, con el aviso corto que aparece al arrancar.
- **Recorrido:** detrás del menú la cámara pasea por Casa de Gobierno, San Francisco, Catedral y Casa Histórica (`tourAt`). Apunta adonde quedó dibujado cada edificio (`rect`), no al centro de su manzana, y se corre un poco hacia arriba para que el edificio no quede tapado por el menú.

### Cómo se probaba

- `node --test tests/vector.test.js` después de cada cambio del motor.
- Navegador en tamaño de celular (375×812) con `?test`: `cityCruiseDebug.LANDMARKS` da dónde quedó cada edificio (`rect`), `setHour(22.5)` muestra la noche y `cityCruiseBoard(x, y)` lleva el auto a un punto.
- Antes de recargar: desregistrar el service worker y borrar las cachés. Si no, se ve la versión vieja.

## 4. Guía, cortes, nafta y Ruta 9 (Claude, sesión 2, 12 dic 2026)

Incluido en el commit `836f65d`.

### Guía turística

Es un tercer botón en el menú (`#goTour`), que aparece solo en Tucumán.
- **Puntos:** 10 (`GUIDE`). Al pasar cerca de uno (`GUIDE_NEAR` = 46 px) aparece una tarjeta de 2 o 3 líneas.
- **Progreso:** se guarda en `localStorage` con `cityKey('paseoRojo.guia')`.
- **En pantalla:** puntos verdes en el minimapa y el contador «GUIA n/10».
- **Textos:** solo datos firmes. Se dejaron afuera los dos que las fuentes no confirman: el año de terminación de la Casa de Gobierno (1910 o 1912) y el año en que el Teatro cambió de nombre.

### Cortes en el centro: feria, marcha y procesión

- **Cuándo:** el primer corte llega a los 70 s, dura 180 s y se repite cada 150 a 270 s (`evStart`, `updateEvents`).
- **Una cuadra entera:** `cuadra(e)` une los tramos cortos de OSM (25 de Mayo está partida en 6) para cortar de esquina a esquina.
- **Dónde:**
  - procesión en la calle frente a la fachada de la Catedral;
  - marcha frente a la Casa de Gobierno;
  - feria cerca de Plaza Independencia.
- **Bloqueo:** `closedAt()` hace que `surfAt` devuelva «sólido» dentro del corte. Al tráfico se le pasa `avoid` en `city.advance()` para que no entre, y si un auto queda sin salida reaparece en otro lado. El colectivo de la línea 4 también desvía.
- **Dibujo** (`drawEvent`):
  - vallas rojas y blancas y un solo cartel sobre la vereda;
  - la feria tiene puestos con toldos;
  - la marcha, gente con banderas celestes y blancas;
  - la procesión, dos filas y las andas.

### Estación de servicio y comida rápida

`cornerLot(calleA, calleB, sx, sy, kind)` arma una playa de 72 px en la esquina real. Reusa la lógica clásica de nafta y comida (`ZONES`, `POIS`, `updateStops`).
- **Nafta:** Av. Roca y 9 de Julio, esquina noreste.
- **Comida rápida:** Santiago del Estero y 25 de Mayo, lado este, esquina noreste.
- **Detalle:** la playa empieza 2 px adentro de la vereda. Si no, quedaba una línea sólida de 1 px que frenaba el auto.

### Salida a la Ruta 9

`CITY_EXIT` está en el extremo este de Sarmiento, que ahí sigue como Av. Gobernador del Campo.
- **Ida:** se entra a la autopista clásica con paisaje de montaña y ciudad (sin mar).
- **Vuelta:** por la salida de la derecha; `hwSpot()` deja el auto yendo al oeste.
- **Cartel:** «RUTA 9 >». En modo taxi la salida está cerrada (`gateOpen`).

## 5. Problemas encontrados y cómo se arreglaron

| Problema | Causa | Arreglo |
|---|---|---|
| En el celular, calles verde fuerte y la plaza a medias (sesión 1) | Achicar y girar imágenes directamente sobre el plano grande lo dañaba en teléfonos | Cada imagen se achica y se gira en un lienzo chico aparte (`small()` en `paint`), y recién después se pega en el plano sin escalar. El usuario lo probó en el teléfono: el verde desapareció y la plaza cargó entera |
| Nombres de calle repetidos uno al lado del otro (sesión 1) | Las avenidas de doble calzada son dos calles paralelas en OSM | Si el mismo nombre ya está a menos de 90 px, no se pinta (`placed`) |
| Imágenes de Gemini dañadas al recortarlas (sesión 1) | El recorte tomaba el gris como fondo, pero ya venían transparentes | Recortar por la transparencia |
| El Teatro caía dentro de Plaza Urquiza (sesión 1) | `landmarkSpot` aceptaba la manzana de la plaza | Se saltean las manzanas con una plaza adentro. Después se fijó con `rect` |
| San Francisco salía enorme (sesión 1) | Su manzana es muy grande | Tamaño máximo de 124 px |
| Árboles y plazoletas encima de los edificios (sesión 1) | Se dibujaban sin mirar dónde iban los edificios | Se omite cualquier plazoleta que se cruce con un edificio (`busy`) |
| El recorrido de la portada mostraba manzanas vacías (sesión 1) | Apuntaba al centro del lugar libre de la manzana | Apunta al `rect` donde quedó dibujado el edificio |
| En el celular, manzanas grises sin edificios y sin las imágenes de los edificios (commit `f08985c`) | El plano grande (`world`) vivía en la memoria de la placa de video, y el teléfono lo perdía después de pintarlo: quedaban las calles y lo último pintado | `world.getContext('2d', { willReadFrequently: true })` lo pasa a memoria común, igual con la pantalla y la capa de noche. Las playas de nafta y comida se dibujan en pantalla en cada cuadro (`drawLots`), no sobre el plano. Probado en el teléfono: se ve bien |
| La app instalada daba `ERR_FAILED` y el link pegado andaba (commit `160c48d`) | Cloudflare Pages redirige `/index.html` a `/`. El service worker guardaba la redirección y el navegador no abre una página redirigida desde la caché | `sw.js` abre la página desde la copia de `./` (`SCOPE.href`) |
| «GUÍA» y «PROCESIÓN» se veían mal | La fuente Press Start 2P no tiene mayúsculas con tilde | En el canvas y en los botones se escribe sin tilde: «GUIA», «PROCESION» |
| La marcha no encontraba lugar | 25 de Mayo está partida en tramos muy cortos en OSM | `cuadra()` une los tramos en cuadras enteras |

## 6. Cómo se trabaja en este proyecto

- **Probar antes de subir:** cada cambio va primero a un link de prueba (artifact de claude.ai «City Cruise ’84 · Tucumán (prueba)»). El usuario lo prueba en su teléfono, y recién con su OK se hace commit, push y publicación.
- **Publicación:** Cloudflare Pages, proyecto `city-cruise-84-tucuman`, conectado a este repo. Se creó por «Continúa en Pages», no por el flujo de Workers. Configuración:
  - rama `main`;
  - sin framework;
  - sin comando de compilación;
  - salida en la raíz.

  Cada push a `main` se publica solo.
- **Archivos guardados en el teléfono:** si cambia un archivo que el teléfono guarda, hay que subir la versión de `CACHE` en `sw.js` (va por `v10`). Si no, los teléfonos siguen con la copia vieja.
- **Imágenes nuevas:** las hace Gemini con un pedido exacto: vista cenital, pixel art, PNG con fondo transparente y la paleta del juego. Se guardan en `maps/` y se agregan a `PATHS` en `sw.js` y a `FILES` en `tools/package_pages.py`.
- **Ayudas de prueba:** en localhost, con `?test`, están `cityCruiseDebug` (auto, tráfico, `LOTS`, `ZONES`, `ev`, `evStart`, `setHour`), `cityCruiseTest()` y `cityCruiseBoard`.
- **Antes de dibujar algo nuevo en el plano** (manzanas, edificios, imágenes), por lo que pasó en los celulares:
  - el plano `world` se crea con `getContext('2d', { willReadFrequently: true })`. No sacarlo, o el teléfono vuelve a perder lo pintado y quedan manzanas grises;
  - nunca achicar ni girar una imagen directamente sobre `world`: prepararla en un lienzo chico con `small()` y pegarla sin escalar;
  - lo que cambia o aparece durante el juego (como las playas de nafta y comida) se dibuja en pantalla en cada cuadro, no sobre el plano;
  - probar en el teléfono: en la PC estos errores no aparecen.
- **Pendiente:** llenar las manzanas grises grandes y darle al centro un aspecto más de ciudad densa.

## 2026-12-12 · Cruces peatonales y flechas (publicado)

**Pedido:** que no falte ni se encime ninguna senda, y que las flechas no choquen con ellas.

**Causa:** las sendas se calculaban tramo por tramo de OSM. En tramos cortos faltaban, y en las avenidas de doble mano se dibujaban dos corridas entre sí.

**Cómo se hizo** (`maps/vector-city.js`, función `markings()`):
- una senda por cada boca de cada cruce, siguiendo la calle por los nodos intermedios;
- los nodos muy juntos cuentan como un solo cruce, y las calzadas pegadas comparten senda;
- flechas, nombres y línea amarilla solo donde hay lugar libre;
- semáforos corridos a la vereda y sin encimarse;
- el tráfico frena antes de la senda (`index.html`);
- `sw.js`: caché `v10`.

**Verificado:** `node --test tests/vector.test.js`, 4 de 4. Quedan 16 puntas sin salida del borde sin senda. Link de prueba actualizado (versión 1797101768-c925).

**Aprobado:** El autor lo probó el 12/12/2026 y pidió subirlo a `main`.

**Próximas etapas** (orden a confirmar con el autor):
1. Llenar las manzanas grises grandes y densificar el centro, empezando por una manzana piloto.
2. Definir el estilo gráfico con esa manzana y generar los primeros edificios con Gemini.
3. Sitios nuevos: hospitales, iglesias, teatros y estaciones de servicio.
4. Herramienta de diagnóstico visual (superposiciones, objetos sobre la calle, manzanas incompletas, escala).
5. Biblioteca `Prometheus-Urban-Assets`.

**Prompt de continuidad:** «Leé `docs/BITACORA.md` del repo `city-cruise-84-tucuman`. Seguimos con la etapa 1: proponé la manzana piloto. Probar en el link de prueba antes de subir».

## 2026-12-12 · Peatonales, flechas por cuadra y cortes (publicado)

**Pedido:** agregar las peatonales que faltan, sin nada encima, y como mucho 2 flechas y 2 nombres de calle por cuadra.

**Cuadras verificadas** (aprobadas por el autor antes de programar):
- Muñecas (Gelsi): Córdoba → 24 de Setiembre, 3 cuadras. Ord. 1542/90, texto según Ord. 2911/00.
- Mendoza (Isauro Martínez): 25 de Mayo → Junín, 3 cuadras. Ord. 2346/95.
- Siguen con autos (semipeatonales o fuera de ordenanza): Mendoza al 800, 25 de Mayo, San Martín y Muñecas al norte de Córdoba.
- Sin confirmar ubicación: Paseo de los Próceres y Paseo Argüello (figuran en el digesto municipal).

**Cómo se hizo:**
- `index.html`: `PEATONALES_DEF`, definidas antes que `LANDMARKS`, para que ningún edificio emblemático quede encima.
- `maps/vector-city.js`: `peatonal()` va de esquina a esquina y queda registrada; las manzanas se parten por la peatonal (`splitBox`); no se pintan sendas, flechas, nombres ni línea amarilla encima; cada peatonal lleva su nombre.
- Flechas y nombres: ver «Ajustes tras la prueba».
- El auto no entra a las peatonales (igual que Congreso).
- `sw.js`: caché `v11`.

**Ajustes tras la prueba** (pedido del autor, 12/12/2026):
- Flechas y nombres por cuadra, de cruce vehicular a cruce vehicular (`markings()`; una peatonal que cruza no corta la cuadra de una calle). Cuadra corta: una flecha al entrar y el nombre después. Larga (más de `LONG` = 280 px): flecha y nombre al empezar, nombre y flecha al terminar. Doble mano: solo nombre.
- Avenidas o calzadas gemelas comparten un nombre.
- Cortes: solo se veían ferias porque marcha y procesión tenían una sola calle posible y, si estaba a la vista, pasaban a feria. Ahora se turnan (marcha, procesión, feria); si la calle del edificio está a la vista, van a otra cercana. Primero a los 30 s, duran 90 s, el siguiente a los 30 a 60 s.

**Verificado:** `node --test tests/vector.test.js`, 5 de 5 (se agregó la prueba de peatonales). Vista en navegador a tamaño celular. `tests/browser.mjs` falla en la línea 89 (palanca `'N' !== '1'`) con y sin estos cambios: queda por revisar.

**Aprobado:** El autor lo probó y el 12/12/2026 pidió commit y subida a `main`.

**Pendiente:** revisar `tests/browser.mjs`. El link de prueba se arma aplicando el diff de `index.html` sobre su propia copia (usa la fuente de Google) y subiendo `maps/vector-city.js`.

**Próxima sesión:** el aspecto de las manzanas vistas desde arriba (etapas 1 y 2: manzana piloto y estilo gráfico).

**Prompt de continuidad:** «Leé `docs/BITACORA.md` del repo `city-cruise-84-tucuman`. Vamos a trabajar el aspecto de las cuadras vistas desde arriba. Proponé una manzana piloto y el estilo antes de programar, probá en el link de prueba y subí a `main` solo con mi OK».

## 2026-12-12 · Manzanas de ciudad en todo el plano (publicado)

**Pedido:** que las cuadras parezcan de ciudad. Se probaron cuatro estilos en la manzana piloto (San Martín, Laprida, 24 de Setiembre y Virgen de la Merced). El autor eligió A como base con torres de B en algunas manzanas, con variaciones, y pidió dejar código y método registrados para otros proyectos.

**Cómo se hizo:**
- `maps/manzanas.js` (generador) y `docs/MANZANAS.md` (método y uso).
- `maps/vector-city.js`: `paint` reemplaza edificios sueltos, casas, playas y plazoletas por las manzanas nuevas; también llena las grises vacías. `markBox()` calcula dónde va cada edificio emblemático para rodearlo.
- `index.html` carga `manzanas.js`; `sw.js` caché `v12`; `tools/package_pages.py` incluye el archivo.

**Verificado:** `node --test tests/vector.test.js`, 6 de 6. Vista del plano completo en navegador. El autor lo probó el 12/12/2026, lo aprobó y pidió subirlo a `main`.

**Pendiente:** revisar `tests/browser.mjs`.

**Pedidos del autor para la próxima sesión:**
1. Más autos y más colectivos, con colectivos de otros colores (hoy se ven pocos de ambos).
2. Con el semáforo en rojo, el auto del jugador frena solo, como el tráfico, y espera el verde.
3. Empezar a sumar puntos clave: Hospital del Niño Jesús, Hospital Padilla y Centro de Salud. Antes de dibujar, verificar la ubicación con fuentes oficiales, ver si caen dentro del plano y confirmarla con el autor.

**Prompt de continuidad:** «Leé `docs/BITACORA.md` y `docs/MANZANAS.md` del repo `city-cruise-84-tucuman`. Sigamos con los pedidos anotados: más autos y colectivos de otros colores, que mi auto frene solo en rojo, y los hospitales y el Centro de Salud (confirmame las ubicaciones antes de programar). Corré `node --test tests/vector.test.js`, pasame el link de prueba y subí a `main` solo con mi OK».

## 12/12/2026 · Privacidad de la bitácora

**Qué se hizo:** se reemplazó el apodo del autor por "el autor" en esta bitácora, porque el repositorio es público. Surgió de la auditoría de repositorios de PrometheusIALab del 12/12/2026. No cambió el juego.

**Completado el mismo día:** también se reemplazó el apodo en `docs/MANZANAS.md` (línea 16). El repositorio ya no nombra al autor.

## 12/12/2026 · Cambio de nombre de la cuenta de GitHub a PrometheusIALab

**Qué se hizo:** la cuenta de GitHub pasó de `Chatgpt-Prometheus` a `PrometheusIALab`, igual a la marca. En este repositorio se reemplazó el nombre viejo en enlaces, rutas de repositorio e instrucciones. En las entradas que cuentan lo que pasó antes de este día quedó escrito "Chatgpt-Prometheus (hoy PrometheusIALab)" para no cambiar el historial. No cambió el código.

**Cómo:** script de reemplazo sobre los archivos de texto (`github.com/Chatgpt-Prometheus/` y `Chatgpt-Prometheus/<repo>` pasan a `PrometheusIALab`), conservando los finales de línea de cada archivo. Hecho por Claude desde la nube.

**Pendiente en cada PC con un clon de este repo:** `git remote set-url origin https://github.com/PrometheusIALab/<repo>.git` (GitHub redirige la dirección vieja, pero conviene actualizarla).

## 12/12/2026 · Más tráfico, colectivos de colores y freno en rojo (publicado)

**Pedido:** más autos y colectivos de otros colores; que el auto del jugador frene solo en rojo.

**Cómo se hizo:**
- Tráfico: de 25 a 80 vehículos, 16 de ellos colectivos (la siesta sigue guardando la mitad).
- Colectivos en 5 colores: se repinta por píxeles lo verde de `maps/colectivo.png` (`BUS_TINTS`).
- Destrabe: si un auto queda bloqueado 4 s por otro (no por semáforo), pasa. Nunca a través del jugador.
- `city.redAhead()` (`maps/vector-city.js`): distancia a la línea de frenado con luz roja. `updatePlayer` limita la velocidad. Con amarillo no frena; si el rojo aparece cuando ya no alcanza, sigue.
- `sw.js`: caché `v13`.

**Verificado:** `node --test tests/vector.test.js`, 7 de 7 (nueva prueba de `redAhead`). En navegador a tamaño celular: el auto frena y arranca con el verde.

**Pendiente:** OK del autor para commit y subida a `main`. Hospitales: falta confirmar ubicaciones antes de dibujar:
- Hospital Padilla, Alberdi 550: manzana Alberdi, Lamadrid, La Rioja, Lavalle.
- Hospital del Niño Jesús, Pje. Hungría 750: manzana Ayacucho, Chacabuco, Rondeau, Pje. Hungría.
- Centro de Salud Zenón J. Santillán, Av. Avellaneda 750: entre Santa Fe y Marcos Paz (deducido de coordenadas).

**Prompt de continuidad:** «Leé `docs/BITACORA.md` del repo `city-cruise-84-tucuman`. Con el OK de la prueba, subí a `main`; después, los tres hospitales en las ubicaciones confirmadas».

## 12/12/2026 · Instituciones y plazas ilustradas (publicado)

**Qué se hizo**
- 9 edificios nuevos (Hospital Padilla, Hospital de Niños, Centro de Salud, Teatro Alberdi, Automóvil Club, Correo, Colegio Nacional, Tribunales, Estación Mitre) y 5 plazas (Urquiza, San Martín, Alberdi, Yrigoyen, Rivadavia), con imágenes generadas por el autor en Gemini (originales en su Drive, carpeta "imagenes city cruise").
- El pasajero del taxi ahora dice "al Correo" / "al Teatro San Martín" en lugar de "a el".

**Cómo**
- Fondo gris quitado desde los bordes (OpenCV) y reducción a 256 px; las plazas se recortan al borde de la vereda. Archivos en `maps/`.
- `LANDMARKS` y `PLAZAS` en `index.html`; rutas en `sw.js` (caché v14) y `tools/package_pages.py`.
- Las coordenadas geográficas se pasan a píxeles del juego aplicando el giro y la escala de `VectorCity.create` (no usar las de `tucuman.json` sin convertir).

**Ubicaciones usadas (a confirmar por el autor en la prueba)**
- Con dirección publicada: Teatro Alberdi (Jujuy y C. Álvarez), ACA (C. Álvarez 901), Correo (25 de Mayo y Córdoba), Colegio Nacional (Muñecas 850), Tribunales (Pje. Vélez Sársfield 450), Estación Mitre (Corrientes 1045).
- Inferido por la numeración de la calle: qué esquina ocupan el Teatro Alberdi, el ACA y el Correo.

**Verificación**
- `node --test tests/vector.test.js`: 7/7. Carga sin errores en navegador sin pantalla y revisión visual de cada lugar en el plano.

**Pendiente**
- OK del autor para subir a `main` (junto con tráfico, colectivos y freno en rojo).
- Hospital de Niños (46 px) y Tribunales (91×52 px) quedan chicos porque un pasaje parte su manzana. Se pueden agrandar cerrando ese tramo del pasaje.

**Prompt de continuidad**
> Leé `docs/BITACORA.md`. Hay cambios en prueba sin subir a `main`. Con el OK del autor y sus correcciones de ubicación, corré `node --test tests/vector.test.js`, hacé commit y push.

## 12/12/2026 · Correcciones de la primera prueba de instituciones (publicado)

**Qué se hizo**
- Pasajes Albert Sabín y Vélez Sársfield más angostos (ya eran de una mano) y con el eje corrido al norte: crecen el Hospital de Niños, Tribunales y las plazas Rivadavia e Yrigoyen.
- La calle Congreso de Tucumán se rotula "CONGRESO".
- Correo girado 90° y Colegio Nacional 180°, según las marcas del autor.

**Cómo**
- `ajustes` en `VectorCity.create` (ancho, vereda y corrimiento por nombre de calle), cargados desde `index.html`. Los lugares con `encima: true` se dibujan sobre la vereda. Caché v15.

**Verificación**
- `node --test tests/vector.test.js`: 8/8 (prueba nueva para `ajustes`) y revisión visual en navegador sin pantalla.

**Continuidad**
> Falta el OK del autor para subir a `main` todo lo que está en prueba.

## 12/12/2026 · Publicación en `main` y cierre de la tanda

**Qué se hizo:** con el OK del autor se subió a `main` todo lo que estaba en prueba: más tráfico, colectivos de colores, freno en rojo, 9 instituciones, 5 plazas, pasajes angostados, rótulo "CONGRESO" y giro del Correo y del Colegio Nacional. Las notas de "pendiente el OK" de las entradas anteriores quedan resueltas.

**Código reutilizable**
- `tools/recortar_ilustracion.py`: quita el fondo y recorta las ilustraciones generadas (edificios y plazas). Reproduce byte a byte los archivos probados con el Hospital Padilla y la Plaza Urquiza.
- `ajustes` en `maps/vector-city.js`: ancho, vereda y corrimiento de una calle por nombre, para cualquier ciudad de OpenStreetMap.
- `redAhead` en `maps/vector-city.js`: distancia de frenado ante un semáforo en rojo.
- `LANDMARKS` con `rect`, `face` y `encima` en `index.html`: ubicar y girar un edificio respecto de una esquina real.

**Cómo agregar otro edificio:** pedir la vista cenital con el frente hacia abajo, pasarla por el script, guardarla en `maps/`, sumar la entrada en `LANDMARKS` y la ruta en `sw.js` y `tools/package_pages.py`, y subir la versión de caché.

**Pendiente:** que el autor lo pruebe en el celular. `tests/browser.mjs` mantiene la falla anterior ya documentada.

**Prompt de continuidad**
> Leé `docs/BITACORA.md` y `docs/MANZANAS.md` del repo PrometheusIALab/city-cruise-84-tucuman. Está todo publicado. Esperá las observaciones de la prueba; verificá con `node --test tests/vector.test.js` y subí a `main` solo con el OK del autor.

## 13/12/2026 · Música de Chaikovski: notas revisadas contra la partitura y crédito nuevo

**Qué se hizo:** Edu eligió mantener el tema de Chaikovski. Las notas del tema se compararon con la reducción para dos pianos de la edición de P. Jurgenson (Moscú, plancha 2592, 3.ª edición revisada por el autor, dominio público, IMSLP n.º 932412), pentagrama superior del piano II (cuerdas), páginas 2 y 5.
- Compases 0 a 17 (primera vuelta): coinciden nota por nota con la partitura. Diferencias que son del arreglo y se dejan: el re bemol agudo al comienzo de la vuelta (hace de acorde inicial y de cierre al repetir) y el último re bemol, que en el juego dura una negra y en la partitura una corchea.
- Compases 18 a 26 (segunda vuelta): tenían adornos (apoyaturas, semicorcheas y tresillos) que no están en la partitura; venían del MIDI de flutetunes.com. Se quitaron y la segunda vuelta repite el tema como lo escribe Chaikovski (en la partitura, la segunda vuelta de las cuerdas, en la letra A, arranca con las mismas notas que la primera y sin esos adornos; se revisaron sus primeros compases). Compases 27 a 34 sin cambios. La melodía pasó de 156 a 142 notas; tempo, acordes, bajo, batería y duración del loop siguen iguales.
- Crédito: el comentario del código y el README ya no citan flutetunes.com. Ahora citan la partitura de Jurgenson en IMSLP.
- No se tocó nada más del juego.

**Cómo:** se leyó el PDF de IMSLP en el navegador y se comparó compás por compás con `CHAI_MEL`. Los cambios se hicieron con un script que verifica que no haya notas superpuestas y que los compases 19 a 26 queden iguales a los 1 a 8. Se aplicó lo mismo en `city-cruise-84` y `city-cruise-84-privado`. En este repo además se subió la caché del service worker a `v16` para que los celulares bajen el `index.html` nuevo. Hecho por Claude desde la nube, firmado como PrometheusIALab.

**Pruebas:** `node --test tests/vector.test.js` pasa (8 de 8) y la sintaxis de los scripts y del service worker también. La prueba con navegador (`tests/browser.mjs`) no se pudo correr en la nube porque no hay navegador instalado; conviene que Edu escuche la música en el celular.

**Pendiente:** escuchar la segunda vuelta del tema en el celular y confirmar que suena bien.

**Prompt de continuidad**
> Leé esta entrada de `docs/BITACORA.md`. Cloudflare Pages publica solo con cada push a `main`. La música de Chaikovski ya usa las notas de la partitura de Jurgenson (IMSLP n.º 932412) y no depende de flutetunes.com. Si Edu escucha algo raro en la segunda vuelta del tema (compases 18 a 34 de `CHAI_MEL` en `index.html`), comparalo con la página 2 de esa partitura antes de cambiar notas, y no agregues adornos que no estén escritos.

## 13/12/2026 · Gente caminando, cruces con semáforo, ambulancias y patrulleros

**Qué se hizo** (pedido de Edu, solo en la edición Tucumán)
- Peatones que caminan por las veredas y las peatonales (antes la edición Tucumán no tenía).
- En dos de cada tres esquinas con semáforo, grupos de 1 a 3 personas esperan en el cordón y cruzan por la senda cuando los autos de esa calle tienen rojo. El tráfico los espera. Si el auto del jugador les tapa el paso, a los 2 segundos vuelven atrás.
- Ambulancias y patrulleros entre el tráfico, con balizas que alternan. Dibujo propio en píxeles; las imágenes que mandó Edu se usaron solo como referencia y no se copiaron al juego. La ambulancia lleva una cruz azul (se evitó la cruz roja, que es un emblema protegido).

**Cómo**
- `maps/gente.js` (nuevo, reutilizable con cualquier mapa de `vector-city.js`) y `maps/vehiculos.js` (nuevo).
- En `index.html`: carga de los dos archivos, reparto de ambulancias y patrulleros en el tráfico y espera de los autos ante quien está cruzando.
- `sw.js` (caché `v17`) y `tools/package_pages.py` incluyen los archivos nuevos.

**Pruebas:** `node --test tests/vector.test.js` pasa (8 de 8). Prueba en Chrome de la nube, vista de celular 390 × 780: sin errores; unas 90 personas completaron el cruce en 35 segundos, ninguna empezó a cruzar sin rojo ni quedó caminando sobre el asfalto. No se probó en un teléfono real.

**Publicación:** Edu dio el OK y se subió a `main` el 13/12/2026. Antes de subir: `vector.test.js` 8 de 8; `tests/browser.mjs` falla en el cambio a primera con la palanca táctil (queda en N), igual sin este cambio. Salteando esa línea, el resto pasa.

**Pendiente:** prueba en el celular y revisar esa falla de la palanca táctil.

**Prompt de continuidad**
> Leé esta entrada de `docs/BITACORA.md`. La cantidad de gente se ajusta con `WALKERS` y `PROMENADE` en `maps/gente.js`, y en qué semáforos cruzan, con el filtro `L.id % 3`. Para publicar cambios nuevos en `main`, pedí el OK de Edu.

## 13/12/2026 · Portada que saltaba a la ciudad clásica y auto trabado entre peatones

**Qué se hizo** (dos fallas que informó Edu con capturas)
- Portada: un doble toque sobre "Tocá para empezar" abría la ciudad clásica, porque el segundo toque caía en el enlace "Cambiar a ciudad clásica", que está debajo. La portada ahora ataja los toques hasta los 900 ms.
- Peatones (Tucumán): quien quedaba parado adelante o detrás del auto lo trababa. Ahora, si el auto quiere moverse y está frenado, el peatón se corre al costado.

**Cómo:** `index.html` (portada y aviso `driving` a `gente.update`), `maps/gente.js` (`dodge` y `reanchor`), `sw.js` (caché `v18`).

**Pruebas:** en Chrome de la nube se reprodujeron las dos fallas antes del cambio y no se repitieron después (marcha atrás y primera; peatones de peatonal, vereda y cruce). `vector.test.js` 8 de 8. La ciudad clásica no se modificó en sus peatones.

**Publicación:** Edu dio el OK y se subió a `main` el 13/12/2026.

**Pendiente:** prueba en el celular.

**Prompt de continuidad**
> Leé esta entrada de `docs/BITACORA.md`. Preguntale a Edu cómo le fue en el celular con la portada y el auto entre peatones.

## 13/12/2026 · Menos gente y sin amontonamientos

**Qué se hizo** (pedido de Edu, con capturas de Av. Roca)
- Máximo de caminantes: de 130 a 60 en veredas y de 45 a 22 en peatonales; menos en los bordes del plano.
- Los que terminan de cruzar ya no se acumulan: el excedente sale fuera de la pantalla.
- Grupos de cruce de 1 o 2 personas, uno por esquina y 12 como máximo. Cada sentido camina por su carril.

**Cómo:** `maps/gente.js` (constantes `WALKERS`, `PROMENADE`, `METROS`, `ESPACIO`, `MAX_CRUCE`) y `sw.js` (caché `v19`).

**Medición** (auto quieto 90 s en Roca y Congreso, Chrome de la nube): antes 189 personas, 42 en pantalla y 12 pares encimados; después 63, 13 y 0. `vector.test.js` 8 de 8.

**Publicación:** Edu dio el OK y se subió a `main` el 13/12/2026.

**Segunda medición** (seis puntos de la ciudad, auto quieto 75 s): antes 132 a 247 personas cargadas y hasta 8 pares encimados; después 62 a 81 y 0.

**Pendiente:** prueba en el celular.

**Prompt de continuidad**
> Leé esta entrada de `docs/BITACORA.md`. Si Edu pide más o menos gente, ajustá las constantes de `maps/gente.js`.

## 13/12/2026 · Tres estaciones de servicio nuevas

**Qué se hizo** (pedido de Edu): ahora hay cuatro, una hacia cada extremo.
- Sureste (ya estaba): Av. Roca y 9 de Julio.
- Noroeste: Av. Mitre y Santa Fe.
- Noreste: Av. Sarmiento y Balcarce.
- Suroeste: Av. Roca y Av. Alem.

Son ubicaciones de juego; no se verificó que haya estaciones reales en esas esquinas.

**Cómo:** `LOTS` en `index.html`, con `cornerLot` (reutilizable para sumar más). `sw.js` caché `v20`.

**Pruebas:** en Chrome de la nube se cargó nafta en las cuatro; `vector.test.js` 8 de 8. Publicado en `main` con el OK de Edu.

**Pendiente:** prueba en el celular.

## 13/12/2026 · Menú a medio cargar al abrir la app

**Qué se hizo** (Edu vio un menú oscuro, sin mapa ni enlaces, antes de la portada)
- Era la página a medio cargar: el menú está en el HTML y la portada aparecía recién al correr el juego. Probablemente lo disparaba la recarga automática al instalar cada versión nueva.
- La portada se ve ahora desde el primer instante, con "Cargando…" hasta que el juego está listo.
- La recarga por versión nueva solo ocurre si todavía no se tocó la pantalla.

**Cómo:** `index.html` (`#cover` visible desde el HTML y registro del service worker) y `sw.js` (caché `v21`).

**Pruebas:** frenando la carga en Chrome de la nube se reprodujo la pantalla de Edu; con el cambio se ve la portada. La recarga al actualizar no se probó con dos versiones reales. `vector.test.js` 8 de 8.

**Publicación:** Edu dio el OK y se subió a `main` el 13/12/2026.

**Pendiente:** prueba en el celular.

**Prompt de continuidad**
> Leé esta entrada de `docs/BITACORA.md`. Preguntale a Edu si al abrir la app todavía ve el menú a medio cargar.
