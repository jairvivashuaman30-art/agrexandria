"""Genera el índice histórico acumulado ligero de Agrexandria en data/indice.json.

Recorre todos los archivos diarios en data/archivo/YYYY-MM-DD.json (compatibles
con esquemas v1, v2 y v3), deduplica por id_openalex/doi priorizando la versión
más reciente y conserva únicamente los campos ligeros necesarios para búsqueda y
filtrado instantáneo en el navegador.
"""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path
from typing import Any

# Permite ejecutar tanto `python scripts/build_index.py` como `python build_index.py`.
PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from scripts.fetch_openalex import (  # noqa: E402
    configure_console_utf8,
    normalize_doi,
)

DATA_DIR = PROJECT_ROOT / "data"
ARCHIVE_DIR = DATA_DIR / "archivo"
INDICE_PATH = DATA_DIR / "indice.json"

DATE_FILENAME_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")


def _clean_str(value: Any) -> str:
    if value is None:
        return ""
    return str(value).strip()


def _clean_str_list(value: Any, *, uppercase: bool = False) -> list[str]:
    if not isinstance(value, list):
        return []
    cleaned: list[str] = []
    seen: set[str] = set()
    for item in value:
        token = str(item or "").strip()
        if uppercase:
            token = token.upper()
        if token and token not in seen:
            cleaned.append(token)
            seen.add(token)
    return cleaned


def _build_light_article(card: dict[str, Any], fecha: str) -> dict[str, Any]:
    """Construye la entrada ligera de un artículo con valores seguros por defecto."""
    anio_raw = card.get("anio")
    if isinstance(anio_raw, int):
        anio: int | str = anio_raw
    else:
        anio = _clean_str(anio_raw)

    return {
        "fecha": fecha,
        "id_openalex": _clean_str(card.get("id_openalex")),
        "area": _clean_str(card.get("area")),
        "titulo_es": _clean_str(card.get("titulo_es")),
        "titulo_original": _clean_str(card.get("titulo_original")),
        "cultivo": _clean_str(card.get("cultivo")),
        "entorno": _clean_str(card.get("entorno")),
        "microetiquetas": _clean_str_list(card.get("microetiquetas")),
        "cultivos_relacionados": _clean_str_list(card.get("cultivos_relacionados")),
        "microtemas": _clean_str_list(card.get("microtemas")),
        "entorno_ensayo": _clean_str(card.get("entorno_ensayo")),
        "tipo_estudio": _clean_str(card.get("tipo_estudio")),
        "dato_duro": _clean_str(card.get("dato_duro")),
        "revista": _clean_str(card.get("revista")),
        "anio": anio,
        "autores": _clean_str(card.get("autores")),
        "doi": _clean_str(card.get("doi")),
        "enlace_abierto": _clean_str(card.get("enlace_abierto")),
        "url_pdf": _clean_str(card.get("url_pdf")),
        "licencia": _clean_str(card.get("licencia")),
        "idioma": _clean_str(card.get("idioma")).lower(),
        "paises": _clean_str_list(card.get("paises"), uppercase=True),
        "es_latam": bool(card.get("es_latam", False)),
    }


def build_index(
    archive_dir: Path = ARCHIVE_DIR,
    output_path: Path = INDICE_PATH,
) -> dict[str, Any]:
    """Construye y guarda data/indice.json recorriendo data/archivo/YYYY-MM-DD.json."""
    archive_files: list[tuple[str, Path]] = []
    if archive_dir.is_dir():
        for path in archive_dir.glob("*.json"):
            if DATE_FILENAME_RE.match(path.stem):
                archive_files.append((path.stem, path))

    # Orden descendente: fecha más reciente primero.
    archive_files.sort(key=lambda item: item[0], reverse=True)

    fechas_disponibles: list[str] = []
    articulos: list[dict[str, Any]] = []
    seen_ids: set[str] = set()
    seen_dois: set[str] = set()
    duplicados_omitidos = 0
    dias_leidos = 0

    for file_date, file_path in archive_files:
        try:
            payload = json.loads(file_path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError) as exc:
            print(f"[AVISO] No se pudo leer {file_path.name}: {exc}")
            continue

        if not isinstance(payload, dict):
            continue

        tarjetas = payload.get("tarjetas")
        if not isinstance(tarjetas, list):
            continue

        dias_leidos += 1
        raw_fecha = _clean_str(payload.get("fecha_generacion"))
        fecha = raw_fecha if DATE_FILENAME_RE.match(raw_fecha) else file_date
        if fecha not in fechas_disponibles:
            fechas_disponibles.append(fecha)

        for card in tarjetas:
            if not isinstance(card, dict):
                continue
            if card.get("es_pertinente") is False:
                continue

            oa_id = _clean_str(card.get("id_openalex"))
            oa_key = oa_id.lower()
            norm_doi = normalize_doi(card.get("doi"))

            if oa_key and oa_key in seen_ids:
                duplicados_omitidos += 1
                continue
            if norm_doi and norm_doi in seen_dois:
                duplicados_omitidos += 1
                continue

            articulos.append(_build_light_article(card, fecha))
            if oa_key:
                seen_ids.add(oa_key)
            if norm_doi:
                seen_dois.add(norm_doi)

    fechas_disponibles.sort(reverse=True)
    actualizado = fechas_disponibles[0] if fechas_disponibles else ""

    index_payload = {
        "actualizado": actualizado,
        "total_articulos": len(articulos),
        "fechas_disponibles": fechas_disponibles,
        "articulos": articulos,
    }

    output_path.parent.mkdir(parents=True, exist_ok=True)
    serialized = json.dumps(
        index_payload,
        ensure_ascii=False,
        separators=(",", ":"),
    ) + "\n"
    output_path.write_text(serialized, encoding="utf-8")

    size_bytes = output_path.stat().st_size
    size_kb = size_bytes / 1024.0

    return {
        "actualizado": actualizado,
        "dias_leidos": dias_leidos,
        "total_articulos": len(articulos),
        "duplicados_omitidos": duplicados_omitidos,
        "tamano_bytes": size_bytes,
        "tamano_kb": size_kb,
        "output_path": output_path,
    }


def main() -> None:
    configure_console_utf8()
    summary = build_index()
    try:
        rel_path = summary["output_path"].relative_to(PROJECT_ROOT)
    except ValueError:
        rel_path = summary["output_path"]

    print(
        f"Índice histórico generado en {rel_path}: "
        f"{summary['dias_leidos']} día(s) leído(s), "
        f"{summary['total_articulos']} artículo(s) indexado(s), "
        f"{summary['tamano_kb']:.1f} KB "
        f"(actualizado: {summary['actualizado'] or 'sin fechas'}, "
        f"duplicados omitidos: {summary['duplicados_omitidos']})."
    )


if __name__ == "__main__":
    main()
