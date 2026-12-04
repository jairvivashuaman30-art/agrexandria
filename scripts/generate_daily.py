"""Generación diaria de tarjetas agronómicas estructuradas con OpenAlex + Gemini.

Etapa 3 del proyecto "Paper del día":
- Lee data/historial.json (creándolo vacío si no existe) para evitar duplicados
  por ID de OpenAlex o DOI.
- Reutiliza scripts/fetch_openalex.py para extraer artículos recientes de acceso
  abierto en las 10 áreas de agronomía (2 por área = 20 en modo normal; 5 áreas
  x 1 artículo = 5 con --prueba).
- Envía únicamente el título original y el abstract reconstruido a Gemini
  (gemini-3.5-flash-lite) con salida JSON estricta validada mediante Pydantic.
- Aplica pausas de 4 segundos entre llamadas y reintento con backoff ante 429.
- Guarda data/hoy.json, data/archivo/YYYY-MM-DD.json y actualiza data/historial.json.
"""

from __future__ import annotations

import argparse
import json
import os
import re
import sys
import time
from datetime import date, timedelta
from pathlib import Path
from typing import Any

import requests
from google import genai
from google.genai import errors as genai_errors
from google.genai import types as genai_types
from pydantic import BaseModel, Field, field_validator

# Permite ejecutar tanto `python scripts/generate_daily.py` como `python generate_daily.py`.
PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from scripts.fetch_openalex import (  # noqa: E402
    AGRONOMY_AREAS,
    build_http_session,
    configure_console_utf8,
    fetch_articles_for_area,
    load_env_var,
    normalize_doi,
    sanitize_error_message,
)

DATA_DIR = PROJECT_ROOT / "data"
ARCHIVE_DIR = DATA_DIR / "archivo"
HOY_PATH = DATA_DIR / "hoy.json"
HISTORIAL_PATH = DATA_DIR / "historial.json"

GEMINI_MODEL = "gemini-3.5-flash-lite"
GEMINI_FALLBACK_MODELS = ("gemini-3.5-flash",)
GEMINI_CALL_DELAY_SECONDS = 4.0
GEMINI_MAX_RETRIES = 4
DEFAULT_DAYS_BACK = 365

ALLOWED_CROP_GROUPS = (
    "tuberosas y raices",
    "cereales y granos",
    "frutales y berries",
    "hortalizas",
    "leguminosas",
    "industriales y agroexportacion",
)

SYSTEM_INSTRUCTION = f"""Eres un editor científico especializado en agronomía práctica para agricultores, asesores técnicos y estudiantes de ciencias agrarias.

Reglas estrictas:
1. Basa toda tu respuesta EXCLUSIVAMENTE en el título y el abstract entregados. NO busques en internet ni inventes datos, tratamientos o resultados que no estén en el texto.
2. Responde en español claro, técnico pero directo, en el esquema JSON solicitado.
3. Para `cultivos_relacionados`:
   - Devuelve una lista de etiquetas SEPARADAS en minúsculas (NO combines cultivo y grupo con paréntesis ni dos puntos en el mismo elemento).
   - Incluye cada cultivo específico mencionado en español (p. ej. "papa", "trigo", "tomate", "citricos", "arandano", "soya", "cafe") como elemento individual, seguido de su grupo amplio como otro elemento individual usando EXCLUSIVAMENTE estos grupos cuando apliquen:
     {", ".join(f'"{g}"' for g in ALLOWED_CROP_GROUPS)}
   - Ejemplo válido: ["trigo", "cereales y granos"] o ["citricos", "frutales y berries"].
   - No inventes otros nombres de grupo.
   - Si el estudio es transversal o no se enfoca en cultivos específicos, devuelve exactamente ["general"].
4. Para `problema_real`: explica en 1 a 2 líneas qué problema productivo o agronómico busca resolver el estudio.
5. Para `jugada_experimental`: resume qué tratamientos probaron y bajo qué condiciones (campo, invernadero, maceta, laboratorio, simulación, etc.) según lo que indique el abstract.
6. Para `dato_duro`: extrae UNA SOLA cifra o porcentaje que aparezca LITERALMENTE en el abstract, redactada en español con contexto muy breve (p. ej. "reducción de 24.5% en incidencia de enfermedad" o "rendimiento máximo de 5905.50 kg/ha"). No incluyas dos cifras distintas ni texto en inglés. Si el abstract no contiene ninguna cifra ni porcentaje de resultado, escribe exactamente: "sin cifra en el abstract".
7. Para `pregunta_criterio`: formula 1 pregunta corta de criterio agronómico que invite a evaluar críticamente el hallazgo o el diseño experimental.
8. Para `opinion_ia_limitaciones`: escribe 1 a 2 líneas sobre límites prácticos para llevar esto a campo real (escala, clima, costos, mano de obra o diseño), aclarando explícitamente que se trata de una lectura crítica externa y no de un dato del paper (por ejemplo, iniciando con "Lectura crítica externa (no es dato del paper): ...").
"""


class TarjetaGemini(BaseModel):
    """Esquema JSON estricto que debe devolver Gemini para cada paper."""

    titulo_es: str = Field(
        description="Traducción natural al español del título original del artículo."
    )
    cultivos_relacionados: list[str] = Field(
        description=(
            "Lista en minúsculas con cultivos específicos mencionados y su grupo amplio "
            "(solo entre: 'tuberosas y raices', 'cereales y granos', 'frutales y berries', "
            "'hortalizas', 'leguminosas', 'industriales y agroexportacion'), o ['general'] "
            "si es transversal."
        )
    )
    problema_real: str = Field(
        description="Qué problema productivo o agronómico busca resolver (1-2 líneas)."
    )
    jugada_experimental: str = Field(
        description=(
            "Qué tratamientos probaron y bajo qué condiciones (campo, invernadero, "
            "maceta, laboratorio)."
        )
    )
    dato_duro: str = Field(
        description=(
            "UNA sola cifra o porcentaje que aparezca literalmente en el abstract; "
            "si no hay cifras, escribir exactamente 'sin cifra en el abstract'."
        )
    )
    pregunta_criterio: str = Field(
        description="1 pregunta corta de criterio agronómico sobre el hallazgo o diseño experimental."
    )
    opinion_ia_limitaciones: str = Field(
        description=(
            "1-2 líneas sobre límites para llevarlo a campo real (escala, clima, costos "
            "o diseño), aclarando explícitamente que es una lectura crítica externa y no "
            "un dato del paper."
        )
    )

    @field_validator(
        "titulo_es",
        "problema_real",
        "jugada_experimental",
        "dato_duro",
        "pregunta_criterio",
        "opinion_ia_limitaciones",
        mode="before",
    )
    @classmethod
    def _clean_text(cls, value: Any) -> str:
        text = re.sub(r"\s+", " ", str(value or "")).strip()
        if not text:
            raise ValueError("El campo de texto no puede estar vacío.")
        return text

    @field_validator("cultivos_relacionados", mode="before")
    @classmethod
    def _normalize_crops(cls, value: Any) -> list[str]:
        if isinstance(value, str):
            raw_items = [value]
        elif isinstance(value, list):
            raw_items = value
        else:
            raw_items = []

        cleaned: list[str] = []
        seen: set[str] = set()
        for item in raw_items:
            token = re.sub(r"\s+", " ", str(item or "")).strip().lower()
            if token and token not in seen:
                cleaned.append(token)
                seen.add(token)

        if not cleaned:
            return ["general"]
        if "general" in cleaned and len(cleaned) > 1:
            cleaned = [c for c in cleaned if c != "general"]
        return cleaned


def load_or_init_history(
    path: Path = HISTORIAL_PATH,
) -> tuple[list[dict[str, str]], set[str], set[str]]:
    """Lee data/historial.json o lo crea como lista vacía si no existe."""
    path.parent.mkdir(parents=True, exist_ok=True)
    if not path.exists():
        path.write_text("[]\n", encoding="utf-8")
        return [], set(), set()

    raw_text = path.read_text(encoding="utf-8").strip()
    if not raw_text:
        return [], set(), set()

    data = json.loads(raw_text)
    if not isinstance(data, list):
        raise ValueError(f"Formato inválido en {path}: se esperaba una lista JSON.")

    entries: list[dict[str, str]] = []
    known_ids: set[str] = set()
    known_dois: set[str] = set()

    for item in data:
        if isinstance(item, dict):
            oa_id = str(item.get("id_openalex") or item.get("openalex_id") or "").strip()
            doi = str(item.get("doi") or "").strip()
            fecha = str(item.get("fecha") or "").strip()
            entries.append({"id_openalex": oa_id, "doi": doi, "fecha": fecha})
            if oa_id:
                known_ids.add(oa_id)
            norm_doi = normalize_doi(doi)
            if norm_doi:
                known_dois.add(norm_doi)
        elif isinstance(item, str) and item.strip():
            token = item.strip()
            if "openalex.org/" in token.lower():
                known_ids.add(token)
                entries.append({"id_openalex": token, "doi": "", "fecha": ""})
            else:
                norm_doi = normalize_doi(token)
                if norm_doi:
                    known_dois.add(norm_doi)
                entries.append({"id_openalex": "", "doi": token, "fecha": ""})

    return entries, known_ids, known_dois


def save_json_file(path: Path, payload: Any) -> None:
    """Guarda un archivo JSON en UTF-8 con formato legible."""
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(
        json.dumps(payload, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )


def _is_rate_limit_error(exc: Exception) -> bool:
    code = getattr(exc, "code", None)
    status = str(getattr(exc, "status", "") or "").upper()
    message = str(exc).upper()
    return code == 429 or "429" in message or "RESOURCE_EXHAUSTED" in status or "RESOURCE_EXHAUSTED" in message


def _is_transient_server_error(exc: Exception) -> bool:
    code = getattr(exc, "code", None)
    return code in {500, 502, 503, 504}


def _is_model_not_found_error(exc: Exception) -> bool:
    code = getattr(exc, "code", None)
    status = str(getattr(exc, "status", "") or "").upper()
    return code == 404 or status == "NOT_FOUND"


def _extract_retry_seconds(exc: Exception, default_wait: float) -> float:
    """Si Gemini sugiere un tiempo de espera en el mensaje de error, lo respeta."""
    match = re.search(r"retry in (\d+(?:\.\d+)?)s", str(exc), flags=re.IGNORECASE)
    if match:
        return max(default_wait, float(match.group(1)) + 1.0)
    return default_wait


def generate_card_with_gemini(
    client: genai.Client,
    titulo_original: str,
    abstract_original: str,
    model_name: str = GEMINI_MODEL,
) -> tuple[TarjetaGemini, str]:
    """Envía solo título y abstract a Gemini y devuelve (TarjetaGemini, modelo_usado).

    Si el modelo principal devuelve 404 (no disponible para cuentas nuevas),
    aplica fallback controlado a GEMINI_FALLBACK_MODELS.
    """
    user_prompt = (
        f"Título original:\n{titulo_original}\n\n"
        f"Abstract:\n{abstract_original}"
    )

    config = genai_types.GenerateContentConfig(
        system_instruction=SYSTEM_INSTRUCTION,
        temperature=0.2,
        response_mime_type="application/json",
        response_schema=TarjetaGemini,
    )

    candidate_models: list[str] = [model_name]
    for fb in GEMINI_FALLBACK_MODELS:
        if fb not in candidate_models:
            candidate_models.append(fb)

    last_error: Exception | None = None
    for idx_m, current_model in enumerate(candidate_models):
        for attempt in range(1, GEMINI_MAX_RETRIES + 1):
            try:
                response = client.models.generate_content(
                    model=current_model,
                    contents=user_prompt,
                    config=config,
                )

                parsed = getattr(response, "parsed", None)
                if isinstance(parsed, TarjetaGemini):
                    return parsed, current_model

                raw_text = (response.text or "").strip()
                if not raw_text:
                    raise ValueError("Gemini devolvió una respuesta vacía.")
                return TarjetaGemini.model_validate_json(raw_text), current_model

            except genai_errors.APIError as exc:
                last_error = exc
                if _is_model_not_found_error(exc) and idx_m + 1 < len(candidate_models):
                    next_model = candidate_models[idx_m + 1]
                    print(
                        f"  [AVISO] Modelo '{current_model}' no disponible para esta cuenta "
                        f"(404). Cambiando a '{next_model}'..."
                    )
                    break
                if _is_rate_limit_error(exc) and attempt < GEMINI_MAX_RETRIES:
                    wait_s = _extract_retry_seconds(
                        exc, default_wait=15.0 * (2 ** (attempt - 1))
                    )
                    print(
                        f"  [429] Límite por minuto en Gemini "
                        f"(intento {attempt}/{GEMINI_MAX_RETRIES}). "
                        f"Reintentando en {wait_s:.1f}s..."
                    )
                    time.sleep(wait_s)
                    continue
                if _is_transient_server_error(exc) and attempt < GEMINI_MAX_RETRIES:
                    wait_s = 5.0 * (2 ** (attempt - 1))
                    print(
                        f"  [AVISO] Error temporal de Gemini ({getattr(exc, 'code', '5xx')}). "
                        f"Reintentando en {wait_s:.1f}s..."
                    )
                    time.sleep(wait_s)
                    continue
                raise
            except Exception as exc:
                last_error = exc
                if attempt < GEMINI_MAX_RETRIES:
                    wait_s = 4.0 * attempt
                    print(
                        f"  [AVISO] Respuesta no válida o error de red en Gemini "
                        f"(intento {attempt}/{GEMINI_MAX_RETRIES}): {type(exc).__name__}. "
                        f"Reintentando en {wait_s:.1f}s..."
                    )
                    time.sleep(wait_s)
                    continue
                raise

    assert last_error is not None
    raise last_error


def build_combined_card(article: dict[str, Any], gemini_card: TarjetaGemini) -> dict[str, Any]:
    """Combina los metadatos reales de OpenAlex con los campos generados por Gemini."""
    return {
        # Metadatos reales de OpenAlex
        "id_openalex": article["openalex_id"],
        "area": article["area"],
        "titulo_original": article["titulo"],
        "revista": article["revista"],
        "anio": article["anio"],
        "autores": article["autores"],
        "doi": article["doi"],
        "enlace_abierto": article["enlace_abierto"],
        "abstract_original": article["abstract"],
        "en_doaj": bool(article["is_in_doaj"]),
        # Campos estructurados generados por Gemini
        "titulo_es": gemini_card.titulo_es,
        "cultivos_relacionados": gemini_card.cultivos_relacionados,
        "problema_real": gemini_card.problema_real,
        "jugada_experimental": gemini_card.jugada_experimental,
        "dato_duro": gemini_card.dato_duro,
        "pregunta_criterio": gemini_card.pregunta_criterio,
        "opinion_ia_limitaciones": gemini_card.opinion_ia_limitaciones,
    }


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Genera las tarjetas diarias de Paper del día (OpenAlex + Gemini)."
    )
    parser.add_argument(
        "--prueba",
        action="store_true",
        help="Modo prueba rápido: procesa solo 5 áreas con 1 artículo cada una (5 tarjetas).",
    )
    parser.add_argument(
        "--modelo",
        default=None,
        help=(
            f"Modelo Gemini a usar (por defecto: variable GEMINI_MODEL o '{GEMINI_MODEL}', "
            f"con fallback automático ante 404)."
        ),
    )
    return parser.parse_args()


def main() -> None:
    configure_console_utf8()
    args = parse_args()

    openalex_api_key = load_env_var("OPENALEX_API_KEY")
    gemini_api_key = load_env_var("GEMINI_API_KEY")

    today_str = date.today().isoformat()
    from_date = (date.today() - timedelta(days=DEFAULT_DAYS_BACK)).isoformat()

    history_entries, known_ids, known_dois = load_or_init_history(HISTORIAL_PATH)
    print(
        f"Historial cargado: {len(history_entries)} registros previos "
        f"({len(known_ids)} IDs, {len(known_dois)} DOIs)."
    )

    all_areas = list(AGRONOMY_AREAS.items())
    if args.prueba:
        selected_areas = all_areas[:5]
        articles_per_area = 1
        mode_label = "PRUEBA (5 áreas x 1 artículo = 5 tarjetas)"
    else:
        selected_areas = all_areas
        articles_per_area = 2
        mode_label = "COMPLETO (10 áreas x 2 artículos = 20 tarjetas)"

    target_total = len(selected_areas) * articles_per_area
    print(f"Iniciando generación diaria [{today_str}] - Modo {mode_label}\n")

    # Paso 1: Extraer artículos válidos no repetidos desde OpenAlex.
    extracted_articles: list[dict[str, Any]] = []
    area_failures: dict[str, list[str]] = {}
    area_counts: dict[str, int] = {cfg["nombre"]: 0 for _, cfg in selected_areas}

    with build_http_session() as session:
        for area_key, area_cfg in selected_areas:
            area_name = area_cfg["nombre"]
            try:
                found, used_fallback = fetch_articles_for_area(
                    session=session,
                    api_key=openalex_api_key,
                    area_key=area_key,
                    area_cfg=area_cfg,
                    from_date=from_date,
                    count=articles_per_area,
                    exclude_ids=known_ids,
                    exclude_dois=known_dois,
                )
                extracted_articles.extend(found)
                status_extra = " (con fallback sin DOAJ)" if used_fallback else " (DOAJ)"
                print(
                    f"[OpenAlex] {area_name}: {len(found)}/{articles_per_area} "
                    f"artículos válidos{status_extra}"
                )
                if len(found) < articles_per_area:
                    area_failures.setdefault(area_name, []).append(
                        f"OpenAlex devolvió solo {len(found)}/{articles_per_area} artículos válidos"
                    )
            except requests.RequestException as exc:
                safe_msg = sanitize_error_message(exc)
                print(f"[ERROR OpenAlex] {area_name}: {safe_msg}")
                area_failures.setdefault(area_name, []).append(
                    f"Error consultando OpenAlex: {safe_msg}"
                )

    active_model = (args.modelo or os.environ.get("GEMINI_MODEL") or GEMINI_MODEL).strip()
    print(
        f"\nExtracción OpenAlex finalizada: {len(extracted_articles)}/{target_total} "
        f"artículos listos para procesar con Gemini ({active_model}).\n"
    )

    # Paso 2: Generar tarjetas estructuradas con Gemini (pausa de 4s entre llamadas).
    tarjetas: list[dict[str, Any]] = []
    new_history_entries: list[dict[str, str]] = []

    if extracted_articles:
        client = genai.Client(api_key=gemini_api_key)
        for idx, article in enumerate(extracted_articles, start=1):
            area_name = article["area"]
            if idx > 1:
                time.sleep(GEMINI_CALL_DELAY_SECONDS)

            short_title = article["titulo"][:75] + ("..." if len(article["titulo"]) > 75 else "")
            print(f"[Gemini {idx:02d}/{len(extracted_articles):02d}] ({area_name}) {short_title}")

            try:
                gemini_card, active_model = generate_card_with_gemini(
                    client=client,
                    titulo_original=article["titulo"],
                    abstract_original=article["abstract"],
                    model_name=active_model,
                )
                combined = build_combined_card(article, gemini_card)
                tarjetas.append(combined)
                area_counts[area_name] = area_counts.get(area_name, 0) + 1
                new_history_entries.append(
                    {
                        "id_openalex": combined["id_openalex"],
                        "doi": combined["doi"],
                        "fecha": today_str,
                    }
                )
            except Exception as exc:
                safe_msg = sanitize_error_message(exc)
                print(f"  [ERROR Gemini] No se pudo generar tarjeta: {safe_msg}")
                area_failures.setdefault(area_name, []).append(
                    f"Error en Gemini para '{short_title}': {safe_msg}"
                )

    # Paso 3: Guardar JSON del día, copia histórica y actualizar historial si hubo éxito.
    if tarjetas:
        daily_payload = {
            "fecha_generacion": today_str,
            "tarjetas": tarjetas,
        }
        archive_path = ARCHIVE_DIR / f"{today_str}.json"
        save_json_file(HOY_PATH, daily_payload)
        save_json_file(archive_path, daily_payload)

        updated_history = history_entries + new_history_entries
        save_json_file(HISTORIAL_PATH, updated_history)
    else:
        archive_path = None
        print("\n[ADVERTENCIA] No se generó ninguna tarjeta válida; no se actualizó el historial.")

    # Paso 4: Resumen final claro en consola.
    sep = "=" * 80
    print(f"\n{sep}")
    print(f"RESUMEN DE GENERACIÓN DIARIA ({today_str})")
    print(sep)
    print(f"Tarjetas generadas: {len(tarjetas)} / {target_total}")
    for _, cfg in selected_areas:
        area_name = cfg["nombre"]
        cnt = area_counts.get(area_name, 0)
        mark = "OK" if cnt == articles_per_area else "INCOMPLETA/FALLO"
        print(f"  - {area_name:<36} {cnt}/{articles_per_area}  [{mark}]")

    if area_failures:
        print("\nÁreas con incidencias o fallos:")
        for area_name, messages in area_failures.items():
            for msg in messages:
                print(f"  * {area_name}: {msg}")
    else:
        print("\nSin fallos en ninguna área.")

    if tarjetas and archive_path is not None:
        print("\nArchivos guardados:")
        print(f"  - {HOY_PATH.relative_to(PROJECT_ROOT)}")
        print(f"  - {archive_path.relative_to(PROJECT_ROOT)}")
        print(
            f"  - {HISTORIAL_PATH.relative_to(PROJECT_ROOT)} "
            f"(+{len(new_history_entries)} nuevos registros)"
        )
    print(sep)


if __name__ == "__main__":
    main()
