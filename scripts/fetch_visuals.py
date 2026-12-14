"""Extracción gratuita de tablas y figuras reales desde Europe PMC (JATS XML).

Módulo v4.0 Parte 1 para Agrexandria (costo $0, sin API key):
- Usa exclusivamente `requests` y `xml.etree.ElementTree` de la biblioteca estándar.
- Resuelve el PMCID desde el propio artículo (campo `pmcid` o enlace PMC) o consultando
  la API REST pública de Europe PMC por DOI (verificando `isOpenAccess == "Y"`).
- Descarga el JATS XML completo (`/<PMCID>/fullTextXML`) y extrae:
  * Hasta 2 tablas reales (`<table-wrap>`), limitadas a 8 filas y 6 columnas.
  * Hasta 3 figuras reales (`<fig>`), intentando resolver y validar con HEAD (4 s)
    una `imagen_url` válida (`HTTP 200` y `Content-Type: image/*`), conservando siempre
    `pagina_url` en Europe PMC como respaldo limpio.
- Procesa lotes con `ThreadPoolExecutor(max_workers=4)`, timeout de 10 s y tolerancia
  estricta a fallos para que ningún error externo rompa la generación diaria.
"""

from __future__ import annotations

import argparse
from concurrent.futures import ThreadPoolExecutor, as_completed
import json
from pathlib import Path
import re
import sys
import threading
import time
from typing import Any
from urllib.parse import quote
import xml.etree.ElementTree as ET

import requests
from requests.adapters import HTTPAdapter

PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

EPMC_SEARCH_URL = "https://www.ebi.ac.uk/europepmc/webservices/rest/search"
EPMC_FULLTEXT_URL_TMPL = "https://www.ebi.ac.uk/europepmc/webservices/rest/{pmcid}/fullTextXML"
EPMC_ARTICLE_URL_TMPL = "https://europepmc.org/articles/{pmcid}"
NCBI_IDCONV_URL = "https://www.ncbi.nlm.nih.gov/pmc/utils/idconv/v1.0/"
NCBI_EFETCH_URL = "https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi"

REQUEST_TIMEOUT_SECONDS = 10
IMAGE_HEAD_TIMEOUT_SECONDS = 4
DEFAULT_MAX_WORKERS = 4

MAX_TABLES = 2
MAX_TABLE_ROWS = 8
MAX_TABLE_COLS = 6
MAX_TABLE_CAPTION_CHARS = 180
MAX_CELL_CHARS = 90

MAX_FIGURES = 3
MAX_FIG_CAPTION_CHARS = 200
IMAGE_EXTENSIONS = (".jpg", ".jpeg", ".png", ".webp", ".gif", ".svg")

_THREAD_LOCAL = threading.local()


def configure_console_utf8() -> None:
    """Evita errores de codificación en consolas Windows al imprimir tildes o símbolos."""
    for stream in (sys.stdout, sys.stderr):
        reconfigure = getattr(stream, "reconfigure", None)
        if callable(reconfigure):
            try:
                reconfigure(encoding="utf-8", errors="replace")
            except Exception:
                pass


def build_epmc_session() -> requests.Session:
    """Crea una sesión HTTP liviana para Europe PMC / PMC."""
    session = requests.Session()
    adapter = HTTPAdapter(pool_connections=8, pool_maxsize=8)
    session.mount("https://", adapter)
    session.mount("http://", adapter)
    session.headers.update(
        {
            "User-Agent": "Agrexandria-Agronomia/4.0 (EuropePMC open-access visuals fetcher)",
            "Accept": "application/json, application/xml, text/xml, */*",
        }
    )
    return session


def _get_thread_session() -> requests.Session:
    session = getattr(_THREAD_LOCAL, "session", None)
    if session is None:
        session = build_epmc_session()
        _THREAD_LOCAL.session = session
    return session


def normalize_doi(raw_doi: Any) -> str:
    """Normaliza un DOI eliminando prefijos URL o 'doi:'."""
    if not raw_doi or not isinstance(raw_doi, str):
        return ""
    cleaned = raw_doi.strip()
    if not cleaned or cleaned.lower() == "no disponible":
        return ""
    cleaned = re.sub(r"^https?://(dx\.)?doi\.org/", "", cleaned, flags=re.IGNORECASE)
    cleaned = re.sub(r"^doi:\s*", "", cleaned, flags=re.IGNORECASE)
    return cleaned.strip()


def normalize_pmcid(raw_value: Any) -> str:
    """Extrae y normaliza un PMCID al formato 'PMC1234567'."""
    if not raw_value or not isinstance(raw_value, str):
        return ""
    text = raw_value.strip()
    if not text:
        return ""
    match = re.search(r"\b(PMC\d+)\b", text, flags=re.IGNORECASE)
    if match:
        return match.group(1).upper()
    num_match = re.search(r"/pmc/articles/(\d+)", text, flags=re.IGNORECASE)
    if num_match:
        return f"PMC{num_match.group(1)}"
    return ""


def _local_name(tag: str) -> str:
    """Devuelve el nombre local de una etiqueta o atributo XML ignorando namespaces."""
    if "}" in tag:
        return tag.rsplit("}", 1)[1]
    return tag


def _extract_text(elem: ET.Element | None) -> str:
    """Extrae texto limpio y colapsado de un nodo XML."""
    if elem is None:
        return ""
    raw = "".join(elem.itertext())
    return re.sub(r"\s+", " ", raw).strip()


def _truncate_text(text: str, max_chars: int) -> str:
    """Recorta texto limpio respetando límites de palabra cuando sea posible."""
    clean = re.sub(r"\s+", " ", text or "").strip()
    if len(clean) <= max_chars:
        return clean
    clipped = clean[: max_chars - 1].rstrip()
    if " " in clipped and clipped.rfind(" ") >= int(max_chars * 0.65):
        clipped = clipped.rsplit(" ", 1)[0].rstrip(" ,;:-")
    return f"{clipped}…"


def _find_first_child(parent: ET.Element, local_tag: str) -> ET.Element | None:
    for child in parent:
        if _local_name(child.tag) == local_tag:
            return child
    return None


def _find_children(parent: ET.Element, local_tag: str) -> list[ET.Element]:
    return [child for child in parent if _local_name(child.tag) == local_tag]


def _iter_descendants(parent: ET.Element, local_tag: str) -> list[ET.Element]:
    return [node for node in parent.iter() if _local_name(node.tag) == local_tag]


def _extract_caption_text(container: ET.Element) -> str:
    caption_el = _find_first_child(container, "caption")
    if caption_el is None:
        return ""
    parts: list[str] = []
    for child in caption_el:
        part = _extract_text(child)
        if part:
            parts.append(part)
    if parts:
        return " ".join(parts).strip()
    return _extract_text(caption_el)


def _lookup_pmcid_ncbi_fallback(session: requests.Session, clean_doi: str) -> str:
    """Respaldo gratuito vía NCBI PMC ID Converter solo si Europe PMC no responde."""
    try:
        resp = session.get(
            NCBI_IDCONV_URL,
            params={
                "ids": clean_doi,
                "format": "json",
                "tool": "agrexandria",
                "email": "agrexandria@users.noreply.github.com",
            },
            timeout=REQUEST_TIMEOUT_SECONDS,
        )
        if resp.status_code != 200:
            return ""
        records = resp.json().get("records") or []
        if isinstance(records, list) and records and isinstance(records[0], dict):
            return normalize_pmcid(records[0].get("pmcid"))
    except Exception:
        return ""
    return ""


def lookup_open_pmcid_by_doi(session: requests.Session, doi: str) -> str:
    """Consulta Europe PMC por DOI y devuelve PMCID solo si `isOpenAccess == 'Y'`."""
    clean_doi = normalize_doi(doi)
    if not clean_doi:
        return ""

    params = {
        "query": f'DOI:"{clean_doi}"',
        "format": "json",
        "resultType": "core",
        "pageSize": "1",
    }
    epmc_unavailable = False
    try:
        response = session.get(
            EPMC_SEARCH_URL,
            params=params,
            timeout=REQUEST_TIMEOUT_SECONDS,
        )
        if response.status_code == 200:
            payload = response.json()
            results = ((payload.get("resultList") or {}).get("result")) or []
            if not isinstance(results, list) or not results:
                return ""
            hit = results[0]
            if not isinstance(hit, dict):
                return ""
            is_oa = str(hit.get("isOpenAccess") or "").strip().upper()
            pmcid = normalize_pmcid(hit.get("pmcid"))
            return pmcid if (pmcid and is_oa == "Y") else ""
        if response.status_code >= 500 or response.status_code == 429:
            epmc_unavailable = True
        else:
            return ""
    except Exception:
        epmc_unavailable = True

    if epmc_unavailable:
        return _lookup_pmcid_ncbi_fallback(session, clean_doi)
    return ""


def resolve_pmcid_for_article(session: requests.Session, article: dict[str, Any]) -> str:
    """Obtiene el PMCID desde los metadatos del artículo o vía API pública de Europe PMC."""
    # 1. PMCID ya presente en el artículo (OpenAlex ids.pmcid o campo previo).
    direct = normalize_pmcid(article.get("pmcid"))
    if direct:
        return direct

    # 2. PMCID embebido en enlaces PMC del propio registro (ej. url_pdf / enlace_abierto).
    for field_name in ("url_pdf", "enlace_abierto"):
        inferred = normalize_pmcid(article.get(field_name))
        if inferred:
            return inferred

    # 3. Consulta pública a Europe PMC por DOI verificando isOpenAccess == "Y".
    doi = article.get("doi")
    if doi:
        return lookup_open_pmcid_by_doi(session, str(doi))

    return ""


def fetch_fulltext_xml(session: requests.Session, pmcid: str) -> ET.Element | None:
    """Descarga y parsea el JATS XML completo desde Europe PMC (con respaldo NCBI PMC ante 5xx/timeout)."""
    clean_pmcid = normalize_pmcid(pmcid)
    if not clean_pmcid:
        return None

    url = EPMC_FULLTEXT_URL_TMPL.format(pmcid=quote(clean_pmcid, safe=""))
    epmc_unavailable = False
    try:
        response = session.get(url, timeout=REQUEST_TIMEOUT_SECONDS)
        if response.status_code == 200 and response.content:
            return ET.fromstring(response.content)
        if response.status_code >= 500 or response.status_code == 429:
            epmc_unavailable = True
        else:
            return None
    except Exception:
        epmc_unavailable = True

    if epmc_unavailable:
        try:
            fallback_resp = session.get(
                NCBI_EFETCH_URL,
                params={"db": "pmc", "id": clean_pmcid, "retmode": "xml"},
                timeout=REQUEST_TIMEOUT_SECONDS,
            )
            if fallback_resp.status_code == 200 and fallback_resp.content:
                return ET.fromstring(fallback_resp.content)
        except Exception:
            return None
    return None


def _extract_row_cells(tr_elem: ET.Element, max_cols: int = MAX_TABLE_COLS) -> list[str]:
    cells: list[str] = []
    for child in tr_elem:
        lname = _local_name(child.tag)
        if lname not in ("th", "td"):
            continue
        cell_text = _truncate_text(_extract_text(child), MAX_CELL_CHARS)
        cells.append(cell_text)
        if len(cells) >= max_cols:
            break
    return cells


def extract_tables_from_xml(root: ET.Element) -> list[dict[str, Any]]:
    """Extrae hasta 2 tablas reales (<table-wrap>) limitadas a 8 filas y 6 columnas."""
    tables: list[dict[str, Any]] = []
    seen_keys: set[str] = set()

    for tw in _iter_descendants(root, "table-wrap"):
        if len(tables) >= MAX_TABLES:
            break

        table_nodes = _iter_descendants(tw, "table")
        if not table_nodes:
            continue
        table_el = table_nodes[0]

        headers: list[str] = []
        rows: list[list[str]] = []

        thead = _find_first_child(table_el, "thead")
        if thead is not None:
            thead_trs = _find_children(thead, "tr")
            # Usa la fila de encabezado más informativa (preferiblemente la última con mayor # de celdas).
            best_hdr: list[str] = []
            for tr in thead_trs:
                candidate = _extract_row_cells(tr, MAX_TABLE_COLS)
                if any(candidate) and len(candidate) >= len(best_hdr):
                    best_hdr = candidate
            headers = best_hdr

        tbody = _find_first_child(table_el, "tbody")
        body_trs = _find_children(tbody, "tr") if tbody is not None else _find_children(table_el, "tr")

        if not headers and body_trs:
            first_tr = body_trs[0]
            has_th = any(_local_name(c.tag) == "th" for c in first_tr)
            first_cells = _extract_row_cells(first_tr, MAX_TABLE_COLS)
            if has_th and any(first_cells):
                headers = first_cells
                body_trs = body_trs[1:]

        for tr in body_trs:
            if len(rows) >= MAX_TABLE_ROWS:
                break
            cells = _extract_row_cells(tr, MAX_TABLE_COLS)
            if any(cells):
                rows.append(cells)

        if not rows:
            continue

        # Normaliza ancho de filas al número de columnas efectivo (máx. 6).
        col_count = min(
            MAX_TABLE_COLS,
            max([len(headers)] + [len(r) for r in rows]),
        )
        if col_count <= 0:
            continue

        if headers:
            headers = (headers + [""] * col_count)[:col_count]
        normalized_rows = [(r + [""] * col_count)[:col_count] for r in rows]

        label = _extract_text(_find_first_child(tw, "label")) or f"Tabla {len(tables) + 1}"
        caption = _truncate_text(_extract_caption_text(tw), MAX_TABLE_CAPTION_CHARS)

        dedup_key = f"{label.lower()}|{caption[:60].lower()}|{len(normalized_rows)}"
        if dedup_key in seen_keys:
            continue
        seen_keys.add(dedup_key)

        tables.append(
            {
                "label": label,
                "caption": caption,
                "headers": headers,
                "rows": normalized_rows,
            }
        )

    return tables


def _get_graphic_href(fig_elem: ET.Element) -> str:
    """Busca el atributo xlink:href dentro de un <graphic> descendiente de <fig>."""
    for graphic in _iter_descendants(fig_elem, "graphic"):
        for attr_key, attr_val in graphic.attrib.items():
            if _local_name(attr_key) == "href" and str(attr_val or "").strip():
                return str(attr_val).strip()
    return ""


def build_candidate_image_urls(pmcid: str, href: str) -> list[str]:
    """Construye URLs públicas candidatas en Europe PMC / PMC a partir de xlink:href."""
    clean_href = str(href or "").strip().lstrip("./")
    if not clean_href:
        return []

    candidates: list[str] = []
    if re.match(r"^https?://", clean_href, flags=re.IGNORECASE):
        candidates.append(clean_href)
        return candidates

    lower_href = clean_href.lower()
    has_ext = any(lower_href.endswith(ext) for ext in IMAGE_EXTENSIONS)
    if has_ext:
        filenames = [clean_href]
    else:
        filenames = [f"{clean_href}.jpg", f"{clean_href}.png"]

    encoded_pmcid = quote(pmcid, safe="")
    for fname in filenames:
        encoded_fname = quote(fname, safe="/._-")
        candidates.append(f"https://europepmc.org/articles/{encoded_pmcid}/bin/{encoded_fname}")
        candidates.append(f"https://www.ncbi.nlm.nih.gov/pmc/articles/{encoded_pmcid}/bin/{encoded_fname}")

    # Deduplicar preservando orden y acotar a máximo 4 pruebas por figura para mantener rapidez.
    unique: list[str] = []
    seen: set[str] = set()
    for url in candidates:
        if url not in seen:
            unique.append(url)
            seen.add(url)
        if len(unique) >= 4:
            break
    return unique


def validate_image_url(session: requests.Session, url: str) -> str:
    """Valida rápidamente con HEAD (4 s) que la URL devuelva HTTP 200 y content-type image/*."""
    try:
        resp = session.head(
            url,
            timeout=IMAGE_HEAD_TIMEOUT_SECONDS,
            allow_redirects=True,
        )
        if resp.status_code == 405:
            with session.get(
                url,
                timeout=IMAGE_HEAD_TIMEOUT_SECONDS,
                allow_redirects=True,
                stream=True,
            ) as get_resp:
                ctype = str(get_resp.headers.get("Content-Type") or "").lower()
                if get_resp.status_code == 200 and ctype.startswith("image/"):
                    return str(get_resp.url or url)
            return ""

        ctype = str(resp.headers.get("Content-Type") or "").lower()
        if resp.status_code == 200 and ctype.startswith("image/"):
            return str(resp.url or url)
    except Exception:
        return ""
    return ""


def extract_figures_from_xml(
    root: ET.Element,
    pmcid: str,
    session: requests.Session,
    *,
    validate_images: bool = True,
) -> list[dict[str, Any]]:
    """Extrae hasta 3 figuras reales (<fig>) con pagina_url y validación rápida de imagen_url."""
    figures: list[dict[str, Any]] = []
    seen_ids: set[str] = set()
    base_article_url = EPMC_ARTICLE_URL_TMPL.format(pmcid=quote(pmcid, safe=""))

    for fig in _iter_descendants(root, "fig"):
        if len(figures) >= MAX_FIGURES:
            break

        fig_id = str(fig.attrib.get("id") or "").strip()
        label = _extract_text(_find_first_child(fig, "label")) or f"Figura {len(figures) + 1}"
        caption = _truncate_text(_extract_caption_text(fig), MAX_FIG_CAPTION_CHARS)

        if not label and not caption and not fig_id:
            continue

        dedup_key = fig_id.lower() or f"{label.lower()}|{caption[:50].lower()}"
        if dedup_key in seen_ids:
            continue
        seen_ids.add(dedup_key)

        pagina_url = f"{base_article_url}#{quote(fig_id, safe='-_:.')}" if fig_id else base_article_url

        imagen_url = ""
        href = _get_graphic_href(fig)
        if href and validate_images:
            for candidate_url in build_candidate_image_urls(pmcid, href):
                valid_url = validate_image_url(session, candidate_url)
                if valid_url:
                    imagen_url = valid_url
                    break

        figures.append(
            {
                "label": label,
                "caption": caption,
                "fig_id": fig_id,
                "pagina_url": pagina_url,
                "imagen_url": imagen_url,
            }
        )

    return figures


def fetch_visuals_for_article(
    article: dict[str, Any],
    *,
    session: requests.Session | None = None,
    validate_images: bool = True,
) -> dict[str, Any] | None:
    """Extrae el bloque `material_visual` desde Europe PMC para un artículo individual.

    Devuelve None si no tiene PMCID abierto, falla la descarga o no contiene tablas ni figuras.
    Nunca lanza excepciones hacia el llamador.
    """
    own_session = session is None
    active_session = session or build_epmc_session()
    try:
        pmcid = resolve_pmcid_for_article(active_session, article)
        if not pmcid:
            return None

        root = fetch_fulltext_xml(active_session, pmcid)
        if root is None:
            return None

        tablas = extract_tables_from_xml(root)
        figuras = extract_figures_from_xml(
            root,
            pmcid,
            active_session,
            validate_images=validate_images,
        )

        if not tablas and not figuras:
            return None

        return {
            "pmcid": pmcid,
            "fuente_url": EPMC_ARTICLE_URL_TMPL.format(pmcid=quote(pmcid, safe="")),
            "tablas": tablas,
            "figuras": figuras,
        }
    except Exception:
        return None
    finally:
        if own_session:
            try:
                active_session.close()
            except Exception:
                pass


def enrich_cards_with_visuals(
    cards: list[dict[str, Any]],
    *,
    max_workers: int = DEFAULT_MAX_WORKERS,
    validate_images: bool = True,
) -> dict[str, Any]:
    """Enriquece una lista de tarjetas con `material_visual` en paralelo (max_workers=4)."""
    start_ts = time.perf_counter()

    for card in cards:
        if isinstance(card, dict):
            card.setdefault("material_visual", None)

    if not cards:
        return {
            "total": 0,
            "with_visuals": 0,
            "total_tables": 0,
            "total_figures": 0,
            "valid_images": 0,
            "errors": 0,
            "elapsed_seconds": 0.0,
        }

    workers = max(1, min(int(max_workers or DEFAULT_MAX_WORKERS), 4))
    print(
        f"\n[Visuales Europe PMC] Consultando tablas y figuras abiertas para "
        f"{len(cards)} tarjeta(s) (hilos={workers}, timeout={REQUEST_TIMEOUT_SECONDS}s)..."
    )

    stats = {
        "total": len(cards),
        "with_visuals": 0,
        "total_tables": 0,
        "total_figures": 0,
        "valid_images": 0,
        "errors": 0,
    }

    def _worker(index: int, card: dict[str, Any]) -> tuple[int, dict[str, Any] | None]:
        sess = _get_thread_session()
        visual = fetch_visuals_for_article(
            card,
            session=sess,
            validate_images=validate_images,
        )
        return index, visual

    try:
        with ThreadPoolExecutor(max_workers=workers) as executor:
            futures = {
                executor.submit(_worker, idx, card): idx
                for idx, card in enumerate(cards)
                if isinstance(card, dict)
            }
            for future in as_completed(futures):
                idx = futures[future]
                card = cards[idx]
                try:
                    _, visual = future.result()
                    card["material_visual"] = visual
                    if visual:
                        stats["with_visuals"] += 1
                        t_count = len(visual.get("tablas") or [])
                        f_list = visual.get("figuras") or []
                        f_count = len(f_list)
                        img_count = sum(1 for fig in f_list if fig.get("imagen_url"))
                        stats["total_tables"] += t_count
                        stats["total_figures"] += f_count
                        stats["valid_images"] += img_count
                        if not card.get("pmcid") and visual.get("pmcid"):
                            card["pmcid"] = visual["pmcid"]
                        short_title = str(
                            card.get("titulo_es") or card.get("titulo_original") or ""
                        )[:52]
                        print(
                            f"  [EPMC OK] {visual['pmcid']} · {t_count} tabla(s), "
                            f"{f_count} figura(s) ({img_count} img) · {short_title}"
                        )
                except Exception as exc:
                    stats["errors"] += 1
                    card["material_visual"] = None
                    print(f"  [AVISO EPMC] Error en tarjeta #{idx + 1}: {type(exc).__name__}")
    except Exception as exc:
        stats["errors"] += 1
        print(
            f"[AVISO EPMC] Fallo inesperado en módulo visual ({type(exc).__name__}): {exc}. "
            "El lote continuará sin material visual adicional."
        )

    elapsed = round(time.perf_counter() - start_ts, 2)
    stats["elapsed_seconds"] = elapsed
    print(
        f"[Visuales Europe PMC] Finalizado en {elapsed:.1f}s -> "
        f"Tarjetas con material: {stats['with_visuals']}/{stats['total']} | "
        f"Tablas: {stats['total_tables']} | Figuras: {stats['total_figures']} "
        f"(miniaturas válidas: {stats['valid_images']})."
    )
    return stats


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Prueba la extracción de tablas y figuras desde Europe PMC (JATS XML)."
    )
    parser.add_argument(
        "--doi",
        action="append",
        default=[],
        help="DOI(s) a consultar directamente (puede repetirse).",
    )
    parser.add_argument(
        "--pmcid",
        action="append",
        default=[],
        help="PMCID(s) a consultar directamente (puede repetirse).",
    )
    parser.add_argument(
        "--archivo",
        default=None,
        help="Archivo JSON de tarjetas (ej. data/hoy.json) del cual tomar una muestra.",
    )
    parser.add_argument(
        "--limite",
        type=int,
        default=5,
        help="Máximo de artículos a probar cuando se usa --archivo (por defecto: 5).",
    )
    return parser.parse_args()


def main() -> int:
    configure_console_utf8()
    args = parse_args()

    items: list[dict[str, Any]] = []
    if args.archivo:
        path = Path(args.archivo)
        payload = json.loads(path.read_text(encoding="utf-8"))
        tarjetas = payload.get("tarjetas") if isinstance(payload, dict) else payload
        if isinstance(tarjetas, list):
            for card in tarjetas[: max(1, args.limite)]:
                if isinstance(card, dict):
                    items.append(dict(card))

    for doi in args.doi:
        items.append({"doi": doi, "titulo_original": doi})
    for pmcid in args.pmcid:
        items.append({"pmcid": pmcid, "titulo_original": pmcid})

    if not items:
        print("Indica al menos un --doi, --pmcid o --archivo para probar.")
        return 1

    summary = enrich_cards_with_visuals(items, max_workers=DEFAULT_MAX_WORKERS)
    print("\nDetalle por artículo:")
    for idx, item in enumerate(items, start=1):
        label = item.get("doi") or item.get("pmcid") or item.get("titulo_original")
        mv = item.get("material_visual")
        if mv:
            tablas = mv.get("tablas") or []
            figuras = mv.get("figuras") or []
            imgs = sum(1 for f in figuras if f.get("imagen_url"))
            print(
                f"  [{idx}] {label} -> {mv['pmcid']}: "
                f"{len(tablas)} tabla(s), {len(figuras)} figura(s) ({imgs} con imagen_url válida)"
            )
            for t in tablas:
                print(
                    f"       - Tabla: {t['label']} | cols={len(t.get('headers') or (t['rows'][0] if t['rows'] else []))} "
                    f"| filas={len(t['rows'])} | {t['caption'][:80]}"
                )
            for f in figuras:
                img_flag = "IMG OK" if f.get("imagen_url") else "solo enlace PMC"
                print(f"       - Figura: {f['label']} [{img_flag}] | {f['pagina_url']}")
        else:
            print(f"  [{idx}] {label} -> sin material visual abierto en Europe PMC")

    print(f"\nResumen: {json.dumps(summary, ensure_ascii=False)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
