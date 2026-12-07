# Hoja de Ruta — Agrexandria

> **Agrexandria** (evolución de *Paper del día · Agronomía*) es una biblioteca diaria viva de literatura científica agronómica de acceso abierto, filtrada por rigor técnico y sintetizada para agricultores, asesores, estudiantes e investigadores.

---

## v1 — Base funcional *(Completada)*
- Extracción diaria automatizada desde OpenAlex (acceso abierto, prioridad DOAJ) en 10 áreas agronómicas.
- Generación de 20 tarjetas diarias estructuradas con Gemini y publicación estática vía GitHub Actions + GitHub Pages (PWA instalable).
- Archivo histórico diario (`data/archivo/YYYY-MM-DD.json`) y deduplicación persistente (`data/historial.json`).

---

## v2 — Agrexandria: Calidad editorial, cobertura ampliada y escala *(En progreso)*

### v2.0 — Parte A: Motor de extracción, blindaje anti-ruido y batching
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

### v2.0 — Parte B: Interfaz Agrexandria
- Rebranding visual a **Agrexandria**, soporte para las 15 áreas desdobladas y nuevos filtros por `tipo_estudio`, `entorno_ensayo` y `microtemas`.

### v2.1 — Notificaciones push
- Integración de **notificaciones push con OneSignal** para avisar cuando el lote diario esté listo y destacar lecturas clave según preferencias de área.

---

## v3 — Flujo de estudio, archivo vivo y accesibilidad
- **Embudo mensual**: selección de *favoritos de la semana* y curación de *finalistas de tesis* para transformar la lectura diaria en marco teórico accionable.
- **Buscador histórico acumulado**: búsqueda rápida por texto, cultivo, área, microtema y entorno sobre todo el histórico de tarjetas generadas.
- **Citas APA y BibTeX**: copiado y exportación en un clic para gestores bibliográficos (Zotero, Mendeley, LaTeX).
- **Modo audio**: síntesis de voz optimizada para escuchar el resumen técnico del día en campo o en traslado.

---

## v4 – v5 — Plataforma en la nube y lectura profunda de evidencia
- **Base de datos en la nube (Supabase)**: migración desde almacenamiento local a sincronización multi-dispositivo de favoritos, notas, colecciones y progreso.
- **Extracción de gráficos y tablas de artículos CC-BY**: recuperación de figuras clave y tablas experimentales de papers con licencia abierta compatible.
- **Análisis profundo del PDF completo bajo demanda**: lectura dirigida del artículo completo (métodos, diseño estadístico, tablas y discusión) cuando una tarjeta despierta interés investigativo.

---

## v6 – v7 — Comunidad técnica y semilleros de investigación
- **Comunidad de debate técnico anclada a cada paper**: hilos de discusión verificables por DOI/artículo sobre aplicabilidad en campo, diseño experimental y replicabilidad local.
- **Salas privadas para semilleros de investigación**: espacios colaborativos para laboratorios, cátedras y equipos técnicos con listas compartidas, anotaciones conjuntas y seguimiento de tesis.
