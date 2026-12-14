# Hoja de Ruta — Agrexandria

> **Agrexandria** (evolución de *Paper del día · Agronomía*) es una biblioteca diaria viva de literatura científica agronómica de acceso abierto, filtrada por rigor técnico y sintetizada para agricultores, asesores, estudiantes e investigadores.

---

## v1 — Base funcional *(Completada)*
- Extracción diaria automatizada desde OpenAlex (acceso abierto, prioridad DOAJ) en 10 áreas agronómicas.
- Generación de 20 tarjetas diarias estructuradas con Gemini y publicación estática vía GitHub Actions + GitHub Pages (PWA instalable).
- Archivo histórico diario (`data/archivo/YYYY-MM-DD.json`) y deduplicación persistente (`data/historial.json`).

---

## v2 — Agrexandria: Calidad editorial, cobertura ampliada y escala *(Completada)*

### v2.0 — Parte A: Motor de extracción, blindaje anti-ruido y batching *(Completada)*
- **Rebranding a Agrexandria**: nueva identidad para la plataforma y su arquitectura de curación científica.
- **Blindaje anti-ruido de 3 capas** para eliminar intrusos de veterinaria, zootecnia/ciencia animal, medicina humana o ciencias acuáticas:
  1. **Capa 1 (OpenAlex)**: exigencia estricta de tema/subcampo agronómico en `primary_topic` y exclusión explícita de campos/subcampos de Veterinaria, Ciencia Animal/Zootecnia, Medicina y Ciencias Acuáticas.
  2. **Capa 2 (Filtro previo en Python)**: lista negra de términos en revista y título antes de invocar al modelo de lenguaje.
  3. **Capa 3 (Editor en Gemini)**: validación semántica (`es_pertinente`) con descarte automático y reposición desde candidatos de reserva por área.
- **15 áreas agronómicas desdobladas** (con foco especial en Fitomejoramiento, Ecofisiología y Sanidad vegetal):
  1. Fitomejoramiento y genética cuantitativa
  2. Genómica, marcadores y edición génica
  3. Ecofisiología vegetal y estrés abiótico
  4. Fitopatología agrícola
  5. Entomología agrícola y ácaros
  6. Control químico y resistencia
  7. Control biológico, MIP y malezas
  8. Fertilidad y nutrición vegetal
  9. Física, química y conservación de suelos
  10. Riego y manejo hídrico
  11. Horticultura
  12. Fruticultura
  13. Poscosecha y calidad
  14. Agroecología y sistemas sostenibles
  15. Agricultura digital y fenotipado
- **Lote diario de 60 tarjetas con batching**: 4 tarjetas válidas por área procesadas en lotes de 5 artículos por llamada a Gemini (~12 llamadas diarias, respetando la cuota gratuita), incorporando `tipo_estudio`, `entorno_ensayo` y `microtemas`.
- **Automatización optimizada**: ejecución programada fuera de la hora en punto (`17 9 * * *`, 04:17 AM hora de Lima) y acciones actualizadas a Node 24.

### v2.0 — Parte B: Interfaz Agrexandria *(Completada)*
- Rebranding visual a **Agrexandria**, soporte para las 15 áreas desdobladas y nuevos filtros por `tipo_estudio`, `entorno_ensayo` y `microtemas`.

### v2.1 — Notificaciones Web Push nativas con Supabase *(Completada)*
- Implementación de **Web Push nativo con VAPID + Supabase + GitHub Actions** (`scripts/send_push.py` y `sw.js`), con almacenamiento de suscripciones y preferencias de área en Supabase y limpieza automática de suscripciones expiradas (404/410).

---

## v3 — Flujo de estudio, archivo vivo y accesibilidad *(Completada)*

### v3.0 — Parte A: Metadatos enriquecidos, índice histórico y mejoras PWA *(Completada)*
- **Metadatos enriquecidos de OpenAlex (sin llamadas extra)**: extracción y guardado de `url_pdf` (enlace directo al PDF), `licencia`, `idioma`, `paises` (ISO-2 deduplicados) y bandera regional `es_latam` en cada tarjeta diaria y archivada.
- **Índice histórico acumulado ligero (`data/indice.json`)**: generado automáticamente tras cada lote diario mediante `scripts/build_index.py`, deduplicado por `id_openalex`/`doi`, compatible con esquemas históricos v1/v2/v3 y optimizado para carga rápida en navegador.
- **Íconos PNG para PWA y notificaciones Android**: generación de `assets/icon-192.png` y `assets/icon-512.png` desde `assets/icon.svg`, registrados en `manifest.webmanifest` y usados por `sw.js` en las notificaciones Web Push.

### v3.0 — Parte B: Interfaz de archivo vivo, estudio, audio y apariencia *(Completada)*
- **Estudio de Apariencia**: 4 estilos (`botanico`, `cientifico`, `neon`, `espacial`), selector Claro/Oscuro, 4 tipografías (`moderna`, `editorial`, `amigable`, `tecnica`) y 5 fondos ambientales CSS/SVG puros (`liso`, `galaxia`, `cuadricula`, `botanico`, `aura`) con alto contraste AA/AAA y vista previa instantánea.
- **Buscador histórico acumulado en Explorar**: conmutador `Hoy` vs. `Histórico` con carga bajo demanda de `data/indice.json` y `data/archivo/<fecha>.json`, filtros combinables de 1 toque (`Solo Campo`, `LatAm`, `PDF directo`, `CC-BY`, tipo de estudio, área y microtemas).
- **Embudo de estudio con Radar y Comparador**: migración automática de ideas previas a 3 etapas (*Guardados* → *Favoritos de la semana* → *Finalistas de tesis*), comparador lado a lado (2-3 artículos), radar agronómico semanal, exportación en bloque `.bib`, `.ris`, `.md` y respaldo completo `.json`.
- **Hoja rápida Compartir / Citar y enlaces directos (`?paper=...&fecha=...`)**: citas APA (7ª ed.) y BibTeX en 1 toque, compartir por WhatsApp y generación de tarjeta visual PNG (1080×1350) en HTML5 `<canvas>`.
- **Modo audio (Web Speech API)** y **aprendizaje local**: mini reproductor flotante (Play/Pausa, 1x/1.25x/1.5x, siguiente ficha) y botones discretos *Me sirvió / Menos de esto* para ajustar pesos locales del motor 2+1.

### v3.1 — Audio neuronal Edge TTS, fondos HD `.webp` y refuerzo push Android *(Completada)*
- **Audio neuronal en español con Edge TTS y Supabase Storage**: generación paralela (`asyncio.Semaphore(4)`) de guiones hablados concisos en MP3 con `es-PE-CamilaNeural` (respaldo `es-MX-DaliaNeural`) mediante `scripts/generate_audio.py`, subida pública al bucket `agrexandria-audio` (`<YYYY-MM-DD>/<slug>.mp3`) integrada en `scripts/generate_daily.py` (con bandera `--sin-audio` y tolerancia a fallos), campo `url_audio` en `data/hoy.json` y `data/archivo/*.json`, y rotación automática de 2 días (conservando hoy y ayer).
- **Reproductor HTML5 Audio real**: reemplazo completo de `window.speechSynthesis` por `new Audio()` con barra de progreso interactiva, velocidad (`1x`/`1.25x`/`1.5x`), siguiente ficha y aviso limpio para lotes históricos fuera de la ventana de 2 días.
- **Fondos HD `.webp` y "Tu foto"**: incorporación de fondos fotográficos optimizados (`botanico.webp`, `paisaje.webp`, `nebulosa.webp`, `galaxia.webp`) en capa fija con velo de contraste equilibrado AA/AAA, más carga de foto propia comprimida en el cliente con `<canvas>` y guardada solo en `localStorage`.
- **Refuerzo Web Push Android y caché PWA (`agrexandria-v5`)**: `renotify: true`, `vibrate: [200, 100, 200]`, `tag` dinámico con fecha del lote en `sw.js` y precaché ligero de los fondos `.webp`.

---

## v4 — Lectura profunda de evidencia, filtros agronómicos finos y plataforma de estudio *(v4.0 Completada)*

### v4.0 — Parte 1: Filtros agronómicos finos, mini gráficos SVG y cuadros/tablas/figuras con Europe PMC *(Completada)*
- **Metadatos agronómicos finos y datos cuantitativos en `scripts/generate_daily.py`**: extensión del esquema estructurado de Gemini con `cultivo` normalizado en español, `entorno` controlado (`Campo abierto`, `Invernadero / Protegido`, `Laboratorio / Cámara`, `Modelamiento / Revisión`, `No especificado`), `microetiquetas` técnicas clicables (2–4 en minúsculas sin tildes) y `datos_grafico` opcional (2–5 barras con cifras reales presentes en el abstract, sin invención). Conservación de `ids.pmcid` desde OpenAlex e indexado ligero de `cultivo`, `entorno` y `microetiquetas` en `data/indice.json`.
- **Extracción gratuita de tablas y figuras reales con Europe PMC (`scripts/fetch_visuals.py`)**: módulo Python puro (`requests` + `xml.etree.ElementTree`, costo \$0, sin API key) con `ThreadPoolExecutor(max_workers=4)`, timeouts de 10 s y tolerancia estricta a fallos. Resuelve PMCID abierto (`isOpenAccess == "Y"`), descarga el JATS XML (`/fullTextXML`), extrae hasta 2 tablas reales (`<table-wrap>`, máx. 8 filas × 6 columnas) y hasta 3 figuras (`<fig>`) con validación rápida `HEAD` (4 s) y respaldo limpio `pagina_url` en Europe PMC. Integrado en `scripts/generate_daily.py` con bandera `--sin-visuales`.
- **Interfaz visual en tarjetas y filtros dinámicos (`index.html`, `styles.css`, `app.js`, `sw.js`)**:
  * Badges compactos de `cultivo` y `entorno` + chips clicables de `microetiquetas` en Hoy, Explorar y Embudo (100% retrocompatible con lotes históricos sin cajas vacías).
  * Bloque desplegable **"Cuadros, tablas y figuras"** con contador dinámico (`gráfico · tablas · figuras`), mini gráfico SVG horizontal responsivo adaptado a temas/modos/fondos `.webp`, tablas scrolleables con encabezado resaltado y galería de figuras con zoom simple y respaldo automático `onerror` hacia Europe PMC.
  * Selectores dinámicos combinables de **Cultivo** y **Entorno** en Explorar (Hoy e Histórico) y caché PWA actualizada a `agrexandria-v6`.

### v4.0 — Parte 2: Áreas ilimitadas, buscador en vivo OpenAlex y Embudo nivel tesista *(Completada)*
- **Selección ilimitada de áreas temáticas (1 a 15) + chips rápidos en Hoy**: eliminación del tope de 3 áreas en Onboarding y Ajustes (con contador claro y atajos *"Seleccionar todas"* / *"Solo mis principales (3)"*) y barra horizontal scrolleable de chips discretos en **Hoy** (`Todas` + cada área favorita con contador) para filtrar al instante sin saturar la vista.
- **Buscador en vivo hacia OpenAlex en Explorar**: tercera vista `OpenAlex` junto a `Lote de hoy` e `Histórico`, con consulta directa desde el navegador (polite pool sin API key), rango de años (`Desde` / `Hasta`), interruptor `Solo acceso abierto`, reconstrucción de `abstract_inverted_index`, citas APA/BibTeX integradas y guardado compatible en el Embudo (`origen: "openalex_live"`).
- **Embudo nivel tesista**:
  * Bloque compacto **"Mis notas"** en cada tarjeta con auto-guardado en `localStorage` (debounce ~400 ms e indicador `Guardado`), 100% retrocompatible con tarjetas previas.
  * **Matriz comparativa lado a lado (2 a 3 artículos)** en modal responsivo con tabla estructurada (`Título y año`, `Cultivo / Entorno`, `Problema real`, `Jugada experimental`, `Dato duro`, `Mis notas` y `Enlace al paper`), con respaldo limpio para fichas `openalex_live`.
  * **Exportación en bloque** (sobre seleccionados o todo el Embudo): `agrexandria-embudo.bib` (Zotero/Mendeley), `agrexandria-embudo.csv` con BOM UTF-8 (`\uFEFF`) para Excel y **"Copiar para NotebookLM"** con texto estructurado listo para pegar.

### v4.x – v5 — Próximos pasos
- **Base de datos en la nube (Supabase)**: migración desde almacenamiento local a sincronización multi-dispositivo de favoritos, notas, colecciones y progreso.
- **Análisis profundo del PDF completo bajo demanda**: lectura dirigida del artículo completo (métodos, diseño estadístico, tablas y discusión) cuando una tarjeta despierta interés investigativo.

---

## v6 – v7 — Comunidad técnica y semilleros de investigación
- **Comunidad de debate técnico anclada a cada paper**: hilos de discusión verificables por DOI/artículo sobre aplicabilidad en campo, diseño experimental y replicabilidad local.
- **Salas privadas para semilleros de investigación**: espacios colaborativos para laboratorios, cátedras y equipos técnicos con listas compartidas, anotaciones conjuntas y seguimiento de tesis.
