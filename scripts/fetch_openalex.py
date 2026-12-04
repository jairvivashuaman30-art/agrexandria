"""Extracción de artículos científicos recientes de agronomía desde OpenAlex.

Etapa 1 del proyecto "Paper del día":
- Consulta el endpoint Works de OpenAlex usando OPENALEX_API_KEY desde .env.
- Filtra artículos de acceso abierto (is_oa:true), tipo article, publicados en los
  últimos 12 meses y en revistas indexadas en DOAJ (con fallback controlado).
- Mapea 10 áreas de agronomía a IDs reales de subfields/topics de OpenAlex
  (verificados directamente contra los endpoints /subfields y /topics).
- Reconstruye el abstract desde abstract_inverted_index y descarta artículos
  sin abstract o sin enlace abierto válido.
"""

from __future__ import annotations

import os
import random
import re
import sys
from datetime import date, timedelta
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

import requests
from dotenv import load_dotenv
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry

PROJECT_ROOT = Path(__file__).resolve().parent.parent
OPENALEX_WORKS_URL = "https://api.openalex.org/works"

# Filtro oficial de OpenAlex para revistas indexadas en DOAJ
# (verificado en documentación y respuesta OQL real de /works).
DOAJ_SOURCE_FILTER = "primary_location.source.is_in_doaj:true"

# Campos mínimos necesarios para mantener respuestas ligeras y rápidas.
OPENALEX_SELECT_FIELDS = ",".join(
    [
        "id",
        "doi",
        "title",
        "display_name",
        "publication_year",
        "publication_date",
        "authorships",
        "primary_location",
        "best_oa_location",
        "open_access",
        "abstract_inverted_index",
        "primary_topic",
    ]
)

# Configuración de las 10 áreas de agronomía con IDs verificados en OpenAlex:
# - subfield_ids: usa primary_topic.subfield.id
# - topic_ids: usa primary_topic.id (separados por | para OR)
# - keywords: opcional, usa title_and_abstract.search para acotar áreas sin
#   subcampo exclusivo o transversales.
AGRONOMY_AREAS: dict[str, dict[str, Any]] = {
    "suelos_fertilidad": {
        "nombre": "Suelos y fertilidad",
        # Subfield 1111: Soil Science
        "subfield_ids": ["1111"],
    },
    "ecofisiologia_manejo_cultivos": {
        "nombre": "Ecofisiología y manejo de cultivos",
        # Subfield 1102: Agronomy and Crop Science
        "subfield_ids": ["1102"],
    },
    "fitomejoramiento_genetica": {
        "nombre": "Fitomejoramiento y genética",
        # T11229: Genetics and Plant Breeding
        # T12828: Plant Genetic and Mutation Studies
        # T10733: Wheat and Barley Genetics and Pathology
        # T12115: Genetic and Environmental Crop Studies
        # T12858: Plant Disease Resistance and Genetics
        "topic_ids": ["T11229", "T12828", "T10733", "T12115", "T12858"],
    },
    "biotecnologia": {
        "nombre": "Biotecnología",
        # T12856: Transgenic Plants and Applications (subfield 1305 Biotechnology)
        # T10240: Plant tissue culture and regeneration (subfield 1110 Plant Science)
        # T11426: Genetically Modified Organisms Research (subfield 1110)
        # T10184: Plant Molecular Biology Research (subfield 1110)
        "topic_ids": ["T12856", "T10240", "T11426", "T10184"],
        "keywords": (
            'biotechnology OR transgenic OR CRISPR OR "tissue culture" '
            'OR "gene editing" OR transformation OR micropropagation'
        ),
    },
    "sanidad_vegetal": {
        "nombre": "Sanidad vegetal",
        # T10825: Plant Pathogens and Fungal Diseases
        # T10076: Plant-Microbe Interactions and Immunity
        # T10494: Plant Virus Research Studies
        # T11578: Plant Pathogenic Bacteria Studies
        # T11900: Fungal Plant Pathogen Control
        # T12660: Plant Disease Management Techniques
        # T11179: Nematode management and characterization studies
        # T11065: Insect Pest Control Strategies
        # T10774: Weed Control and Herbicide Applications
        # T10135: Insect-Plant Interactions and Control
        # T11436: Entomopathogenic Microorganisms in Pest Control
        # T13125: Agricultural pest management studies
        "topic_ids": [
            "T10825",
            "T10076",
            "T10494",
            "T11578",
            "T11900",
            "T12660",
            "T11179",
            "T11065",
            "T10774",
            "T10135",
            "T11436",
            "T13125",
        ],
    },
    "riego_clima": {
        "nombre": "Riego y clima",
        # T11404: Irrigation Practices and Water Management
        # T10439: Climate change impacts on agriculture
        # T12472: Plant responses to water stress
        # T12093: Greenhouse Technology and Climate Control
        "topic_ids": ["T11404", "T10439", "T12472", "T12093"],
        "keywords": (
            'irrigation OR evapotranspiration OR "water use efficiency" '
            'OR "water stress" OR agrometeorology OR "deficit irrigation" '
            'OR "crop water" OR drought'
        ),
    },
    "horticultura_fruticultura": {
        "nombre": "Horticultura y fruticultura",
        # Subfield 1108 (Horticulture) solo agrupa T13069 en OpenAlex; los temas
        # hortícolas y frutícolas principales se distribuyen también en 1110 y 1106:
        # T11796: Horticultural and Viticultural Research
        # T11546: Plant Physiology and Cultivation Studies
        # T12605: Berry genetics and cultivation research
        # T12795: Banana Cultivation and Research
        # T11979: Garlic and Onion Studies
        # T11745: Potato Plant Research
        # T12894: Date Palm Research Studies
        # T13069: Cocoa and Sweet Potato Agronomy (subfield 1108)
        "topic_ids": [
            "T11796",
            "T11546",
            "T12605",
            "T12795",
            "T11979",
            "T11745",
            "T12894",
            "T13069",
        ],
        "keywords": (
            "horticulture OR orchard OR fruit OR vegetable OR tomato OR citrus "
            "OR apple OR grapevine OR strawberry OR banana OR potato OR greenhouse"
        ),
    },
    "poscosecha": {
        "nombre": "Poscosecha",
        # T10473: Postharvest Quality and Shelf Life Management
        "topic_ids": ["T10473"],
        "keywords": (
            'postharvest OR "shelf life" OR "cold storage" '
            'OR ripening OR "modified atmosphere" OR storage'
        ),
    },
    "agroecologia": {
        "nombre": "Agroecología",
        # T12896: Sustainable Agricultural Systems Analysis
        # T12436: Agronomic Practices and Intercropping Systems
        # T13009: Agroforestry and silvopastoral systems
        # T10451: Mycorrhizal Fungi and Plant Interactions
        # T11275: Composting and Vermicomposting Techniques
        "topic_ids": ["T12896", "T12436", "T13009", "T10451", "T11275"],
        "keywords": (
            'agroecology OR "organic farming" OR "organic agriculture" '
            'OR intercropping OR agroforestry OR "cover crop" '
            'OR "conservation agriculture" OR "regenerative agriculture" '
            "OR compost OR biofertilizer"
        ),
    },
    "agricultura_digital": {
        "nombre": "Agricultura digital",
        # T10616: Smart Agriculture and AI
        "topic_ids": ["T10616"],
        "keywords": (
            '"precision agriculture" OR "smart agriculture" OR "remote sensing" '
            'OR UAV OR drone OR "machine learning" OR "deep learning" OR IoT OR sensor'
        ),
    },
}


def configure_console_utf8() -> None:
    """Evita errores de codificación en consolas Windows con títulos científicos."""
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    if hasattr(sys.stderr, "reconfigure"):
        sys.stderr.reconfigure(encoding="utf-8", errors="replace")


def load_env_var(var_name: str) -> str:
    """Carga una variable desde os.environ y, si existe .env local, la complementa."""
    env_path = PROJECT_ROOT / ".env"
    if env_path.is_file():
        load_dotenv(env_path, override=False)
    value = os.environ.get(var_name, "").strip()
    if not value:
        raise RuntimeError(
            f"No se encontró {var_name} en las variables de entorno del sistema ni en .env. "
            "Configúrala en GitHub Secrets o en el archivo .env en la raíz del proyecto."
        )
    return value


def load_api_key() -> str:
    """Carga OPENALEX_API_KEY desde el archivo .env en la raíz del proyecto."""
    return load_env_var("OPENALEX_API_KEY")


def normalize_doi(doi: str | None) -> str:
    """Normaliza un DOI para comparaciones consistentes (minúsculas y sin prefijo URL)."""
    if not doi or not isinstance(doi, str):
        return ""
    cleaned = doi.strip().lower()
    if not cleaned or cleaned == "no disponible":
        return ""
    cleaned = re.sub(r"^https?://(dx\.)?doi\.org/", "", cleaned)
    cleaned = re.sub(r"^doi:\s*", "", cleaned)
    return cleaned.strip()


def reconstruct_abstract(abstract_inverted_index: dict[str, list[int]] | None) -> str:
    """Reconstruye el texto plano del abstract desde abstract_inverted_index."""
    if not abstract_inverted_index or not isinstance(abstract_inverted_index, dict):
        return ""

    positioned_words: list[tuple[int, str]] = []
    for word, positions in abstract_inverted_index.items():
        if not isinstance(positions, list):
            continue
        for pos in positions:
            if isinstance(pos, int):
                positioned_words.append((pos, word))

    if not positioned_words:
        return ""

    positioned_words.sort(key=lambda item: item[0])
    raw_text = " ".join(word for _, word in positioned_words)
    return re.sub(r"\s+", " ", raw_text).strip()


def is_valid_http_url(url: str | None) -> bool:
    """Valida que el enlace sea una URL HTTP/HTTPS bien formada."""
    if not url or not isinstance(url, str):
        return False
    parsed = urlparse(url.strip())
    return parsed.scheme in {"http", "https"} and bool(parsed.netloc)


def extract_open_access_url(work: dict[str, Any]) -> str | None:
    """Obtiene el mejor enlace de acceso abierto válido disponible para el artículo."""
    open_access = work.get("open_access") or {}
    best_oa = work.get("best_oa_location") or {}
    primary_loc = work.get("primary_location") or {}

    candidates: list[str | None] = [
        open_access.get("oa_url"),
        best_oa.get("pdf_url"),
        best_oa.get("landing_page_url"),
    ]

    if primary_loc.get("is_oa"):
        candidates.extend(
            [
                primary_loc.get("pdf_url"),
                primary_loc.get("landing_page_url"),
            ]
        )

    for candidate in candidates:
        if is_valid_http_url(candidate):
            return candidate.strip()  # type: ignore[union-attr]
    return None


def extract_main_authors(work: dict[str, Any], max_authors: int = 5) -> str:
    """Extrae los autores principales del artículo."""
    authorships = work.get("authorships") or []
    names: list[str] = []
    for entry in authorships:
        author = (entry or {}).get("author") or {}
        name = (author.get("display_name") or "").strip()
        if name:
            names.append(name)

    if not names:
        return "No disponible"
    if len(names) > max_authors:
        return f"{', '.join(names[:max_authors])} et al."
    return ", ".join(names)


def extract_journal_name(work: dict[str, Any]) -> str:
    """Obtiene el nombre de la revista de la ubicación primaria o mejor ubicación OA."""
    for loc_key in ("primary_location", "best_oa_location"):
        location = work.get(loc_key) or {}
        source = location.get("source") or {}
        name = (source.get("display_name") or "").strip()
        if name:
            return name
    return "No disponible"


def build_filter_string(
    area_cfg: dict[str, Any],
    from_date: str,
    require_doaj: bool = True,
) -> str:
    """Construye el parámetro filter de OpenAlex para un área agronómica."""
    filters = [
        "type:article",
        "is_oa:true",
        f"from_publication_date:{from_date}",
    ]

    if require_doaj:
        filters.append(DOAJ_SOURCE_FILTER)

    subfield_ids = area_cfg.get("subfield_ids")
    topic_ids = area_cfg.get("topic_ids")
    if subfield_ids:
        filters.append(f"primary_topic.subfield.id:{'|'.join(subfield_ids)}")
    elif topic_ids:
        filters.append(f"primary_topic.id:{'|'.join(topic_ids)}")

    keywords = (area_cfg.get("keywords") or "").strip()
    if keywords:
        filters.append(f"title_and_abstract.search:{keywords}")

    return ",".join(filters)


def query_openalex_works(
    session: requests.Session,
    api_key: str,
    filter_str: str,
    sample_size: int = 25,
    seed: int | None = None,
    timeout: int = 25,
) -> list[dict[str, Any]]:
    """Ejecuta una consulta con muestreo aleatorio contra el endpoint /works."""
    if seed is None:
        seed = random.randint(1, 1_000_000)

    params: dict[str, Any] = {
        "filter": filter_str,
        "sample": sample_size,
        "per-page": min(sample_size, 200),
        "seed": seed,
        "select": OPENALEX_SELECT_FIELDS,
        "api_key": api_key,
    }

    response = session.get(OPENALEX_WORKS_URL, params=params, timeout=timeout)
    response.raise_for_status()
    payload = response.json()
    return payload.get("results") or []


def parse_valid_work(
    work: dict[str, Any],
    area_key: str,
    area_name: str,
    used_doaj_fallback: bool,
) -> dict[str, Any] | None:
    """Valida y normaliza un trabajo de OpenAlex.

    Descarta el artículo si no tiene título, abstract reconstruible o enlace
    de acceso abierto válido.
    """
    title = re.sub(r"\s+", " ", (work.get("title") or work.get("display_name") or "")).strip()
    if not title:
        return None

    abstract = reconstruct_abstract(work.get("abstract_inverted_index"))
    if not abstract:
        return None

    oa_url = extract_open_access_url(work)
    if not oa_url:
        return None

    primary_source = (work.get("primary_location") or {}).get("source") or {}
    doi = (work.get("doi") or "").strip() or "No disponible"

    return {
        "openalex_id": work.get("id", ""),
        "area_key": area_key,
        "area": area_name,
        "titulo": title,
        "revista": extract_journal_name(work),
        "anio": work.get("publication_year") or "No disponible",
        "fecha_publicacion": work.get("publication_date") or "No disponible",
        "autores": extract_main_authors(work),
        "doi": doi,
        "enlace_abierto": oa_url,
        "abstract": abstract,
        "is_in_doaj": bool(primary_source.get("is_in_doaj")),
        "fallback_sin_doaj": used_doaj_fallback,
    }


def _collect_valid_works(
    works: list[dict[str, Any]],
    area_key: str,
    area_name: str,
    used_doaj_fallback: bool,
    target_count: int,
    collected: list[dict[str, Any]],
    excluded_ids: set[str],
    excluded_dois: set[str],
) -> None:
    """Agrega artículos válidos no repetidos (por ID de OpenAlex o DOI) a collected."""
    for work in works:
        work_id = (work.get("id") or "").strip()
        norm_doi = normalize_doi(work.get("doi"))

        if work_id and work_id in excluded_ids:
            continue
        if norm_doi and norm_doi in excluded_dois:
            continue

        parsed = parse_valid_work(
            work, area_key, area_name, used_doaj_fallback=used_doaj_fallback
        )
        if not parsed:
            continue

        collected.append(parsed)
        if work_id:
            excluded_ids.add(work_id)
        if norm_doi:
            excluded_dois.add(norm_doi)

        if len(collected) >= target_count:
            break


def fetch_articles_for_area(
    session: requests.Session,
    api_key: str,
    area_key: str,
    area_cfg: dict[str, Any],
    from_date: str,
    count: int = 1,
    sample_size: int = 25,
    exclude_ids: set[str] | None = None,
    exclude_dois: set[str] | None = None,
) -> tuple[list[dict[str, Any]], bool]:
    """Obtiene artículos válidos no repetidos para un área, con fallback sin DOAJ."""
    area_name = area_cfg["nombre"]
    excluded_ids = exclude_ids if exclude_ids is not None else set()
    excluded_dois = exclude_dois if exclude_dois is not None else set()
    collected: list[dict[str, Any]] = []
    effective_sample = max(sample_size, count * 15)

    # Intento 1: con filtro de revistas indexadas en DOAJ (hasta 2 muestras si hay repetidos).
    filter_with_doaj = build_filter_string(area_cfg, from_date, require_doaj=True)
    for _ in range(2):
        works = query_openalex_works(
            session, api_key, filter_with_doaj, sample_size=effective_sample
        )
        _collect_valid_works(
            works=works,
            area_key=area_key,
            area_name=area_name,
            used_doaj_fallback=False,
            target_count=count,
            collected=collected,
            excluded_ids=excluded_ids,
            excluded_dois=excluded_dois,
        )
        if len(collected) >= count or len(works) < effective_sample:
            break

    if len(collected) >= count:
        return collected, False

    # Intento 2: fallback controlado sin filtro DOAJ si faltan resultados válidos.
    print(
        f"[AVISO] Área '{area_name}': no se encontraron suficientes artículos válidos "
        f"con filtro DOAJ ({DOAJ_SOURCE_FILTER}). Aplicando fallback controlado sin DOAJ..."
    )
    filter_without_doaj = build_filter_string(area_cfg, from_date, require_doaj=False)
    fallback_works = query_openalex_works(
        session, api_key, filter_without_doaj, sample_size=effective_sample
    )
    _collect_valid_works(
        works=fallback_works,
        area_key=area_key,
        area_name=area_name,
        used_doaj_fallback=True,
        target_count=count,
        collected=collected,
        excluded_ids=excluded_ids,
        excluded_dois=excluded_dois,
    )

    return collected, True


def build_http_session() -> requests.Session:
    """Crea una sesión HTTP con reintentos automáticos ante fallos transitorios."""
    retry = Retry(
        total=3,
        connect=3,
        read=3,
        status=3,
        backoff_factor=1.0,
        status_forcelist=(429, 500, 502, 503, 504),
        allowed_methods=("GET",),
    )
    adapter = HTTPAdapter(max_retries=retry)
    session = requests.Session()
    session.mount("https://", adapter)
    session.mount("http://", adapter)
    session.headers.update({"User-Agent": "PaperDelDia-Agronomia/0.1 (OpenAlex fetcher)"})
    return session


def sanitize_error_message(error: Exception) -> str:
    """Oculta cualquier api_key en mensajes de error antes de imprimir en consola."""
    return re.sub(r"(api_key=)[^&\s'\"]+", r"\1***", str(error))


def fetch_sample_all_areas(per_area: int = 1, days_back: int = 365) -> list[dict[str, Any]]:
    """Trae artículos válidos de prueba para cada una de las 10 áreas de agronomía."""
    api_key = load_api_key()
    from_date = (date.today() - timedelta(days=days_back)).isoformat()
    seen_ids: set[str] = set()
    results: list[dict[str, Any]] = []

    print(
        f"Consultando OpenAlex Works (desde {from_date}, type:article, is_oa:true, "
        f"DOAJ={DOAJ_SOURCE_FILTER}, muestreo aleatorio)...\n"
    )

    with build_http_session() as session:
        for area_key, area_cfg in AGRONOMY_AREAS.items():
            try:
                area_articles, _ = fetch_articles_for_area(
                    session=session,
                    api_key=api_key,
                    area_key=area_key,
                    area_cfg=area_cfg,
                    from_date=from_date,
                    count=per_area,
                    exclude_ids=seen_ids,
                )
                if not area_articles:
                    print(
                        f"[ADVERTENCIA] No se encontró ningún artículo válido "
                        f"para el área '{area_cfg['nombre']}' ni siquiera tras el fallback."
                    )
                results.extend(area_articles)
            except requests.RequestException as exc:
                safe_msg = sanitize_error_message(exc)
                print(f"[ERROR] Falló la consulta para '{area_cfg['nombre']}': {safe_msg}")

    return results


def print_articles_report(articles: list[dict[str, Any]]) -> None:
    """Imprime de forma ordenada los artículos recuperados en modo prueba."""
    separator = "=" * 88
    print(separator)
    print(f"RESULTADOS DE PRUEBA - PAPER DEL DÍA ({len(articles)} artículos válidos)")
    print(separator)

    for idx, art in enumerate(articles, start=1):
        abstract_preview = art["abstract"][:300]
        if len(art["abstract"]) > 300:
            abstract_preview += "..."

        doaj_note = "Sí (DOAJ)" if not art["fallback_sin_doaj"] else "No (fallback sin DOAJ)"

        print(f"\n[{idx:02d}] Área: {art['area']}")
        print(f"     Título:            {art['titulo']}")
        print(f"     Revista:           {art['revista']}  [DOAJ: {doaj_note}]")
        print(f"     Año:               {art['anio']} (Publicado: {art['fecha_publicacion']})")
        print(f"     Autores:           {art['autores']}")
        print(f"     DOI:               {art['doi']}")
        print(f"     Enlace abierto:    {art['enlace_abierto']}")
        print(f"     Abstract (300 c.): {abstract_preview}")

    print(f"\n{separator}")


def main() -> None:
    configure_console_utf8()
    articles = fetch_sample_all_areas(per_area=1)
    print_articles_report(articles)


if __name__ == "__main__":
    main()
