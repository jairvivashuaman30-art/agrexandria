"""Generación de audio neuronal (Edge TTS) y alojamiento en Supabase Storage para Agrexandria v3.1.

Flujo principal:
- Construye un guion hablado natural y conciso en español (30-45 s) por tarjeta
  usando titulo_es, problema_real, jugada_experimental y dato_duro.
- Sintetiza MP3 en memoria con edge-tts usando la voz neuronal primaria
  `es-PE-CamilaNeural` (y respaldo automático `es-MX-DaliaNeural` si falla),
  procesando en paralelo con `asyncio.Semaphore(4)`.
- Sube cada MP3 al bucket público `agrexandria-audio` en Supabase Storage
  mediante la API REST oficial (`<YYYY-MM-DD>/<slug_seguro>.mp3`, `x-upsert: true`),
  reutilizando exactamente las variables `SUPABASE_URL` y `SUPABASE_SECRET_KEY`
  de `scripts/send_push.py`.
- Escribe la URL pública resultante en `card["url_audio"]`.
- Ejecuta rotación automática de 2 días en lotes reales, eliminando carpetas de
  fechas anteriores a ayer para conservar solo hoy y ayer (~55 MB máx.).
- Tolerante a fallos: ante errores temporales de Edge TTS o Storage, registra
  advertencias claras y deja `url_audio` en `""` sin romper el lote diario.
"""

from __future__ import annotations

import argparse
import asyncio
import hashlib
import json
import os
import re
import sys
import time
import unicodedata
from datetime import date, timedelta
from pathlib import Path
from typing import Any
from urllib.parse import quote

import edge_tts
import requests
from dotenv import load_dotenv
from requests.adapters import HTTPAdapter

PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

DATA_DIR = PROJECT_ROOT / "data"
ARCHIVE_DIR = DATA_DIR / "archivo"
HOY_PATH = DATA_DIR / "hoy.json"

AUDIO_BUCKET = "agrexandria-audio"
PRIMARY_VOICE = "es-PE-CamilaNeural"
FALLBACK_VOICE = "es-MX-DaliaNeural"
DEFAULT_CONCURRENCY = 4
RETENTION_DAYS = 2  # Conserva hoy y ayer (delta 0 y 1)
REQUEST_TIMEOUT_SECONDS = 30
MIN_VALID_MP3_BYTES = 1024
MAX_SCRIPT_CHARS = 760
DATE_FOLDER_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")

URL_RE = re.compile(r"(?:https?://|www\.)\S+", flags=re.IGNORECASE)
DOI_RE = re.compile(r"\bdoi:\s*\S+", flags=re.IGNORECASE)
MD_LINK_RE = re.compile(r"\[([^\]]+)\]\([^)]+\)")
HTML_TAG_RE = re.compile(r"<[^>]+>")


def configure_console_utf8() -> None:
    """Evita errores de codificación en consolas Windows al imprimir tildes o emojis."""
    for stream in (sys.stdout, sys.stderr):
        reconfigure = getattr(stream, "reconfigure", None)
        if callable(reconfigure):
            try:
                reconfigure(encoding="utf-8", errors="replace")
            except Exception:
                pass


def normalize_supabase_url(raw_url: str) -> str:
    """Normaliza SUPABASE_URL eliminando barras finales y sufijos /rest/v1 o /storage/v1."""
    cleaned = raw_url.strip().rstrip("/")
    cleaned = re.sub(r"/(?:rest|storage)/v1/?$", "", cleaned, flags=re.IGNORECASE)
    return cleaned.rstrip("/")


def build_supabase_headers(secret_key: str) -> dict[str, str]:
    """Construye headers compatibles con llaves Supabase 2026 (`sb_secret_`) y JWT legacy (`eyJ`)."""
    headers = {
        "apikey": secret_key,
    }
    if secret_key.startswith("eyJ"):
        headers["Authorization"] = f"Bearer {secret_key}"
    return headers


def load_supabase_credentials() -> tuple[str, str]:
    """Carga SUPABASE_URL y SUPABASE_SECRET_KEY (con respaldo a SUPABASE_SERVICE_ROLE_KEY)."""
    env_path = PROJECT_ROOT / ".env"
    if env_path.exists():
        load_dotenv(env_path, override=False)

    raw_url = os.getenv("SUPABASE_URL", "").strip()
    secret_key = (
        os.getenv("SUPABASE_SECRET_KEY", "").strip()
        or os.getenv("SUPABASE_SERVICE_ROLE_KEY", "").strip()
    )
    return normalize_supabase_url(raw_url), secret_key


def _strip_accents(text: str) -> str:
    normalized = unicodedata.normalize("NFKD", text)
    return "".join(ch for ch in normalized if not unicodedata.combining(ch))


def clean_spoken_text(raw: Any) -> str:
    """Limpia URLs, markdown y símbolos raros para que el guion suene natural al leerse."""
    text = str(raw or "").strip()
    if not text:
        return ""

    text = MD_LINK_RE.sub(r"\1", text)
    text = HTML_TAG_RE.sub(" ", text)
    text = URL_RE.sub("", text)
    text = DOI_RE.sub("", text)

    # Normaliza símbolos frecuentes en literatura agronómica para pronunciación fluida.
    replacements = (
        ("≥", " mayor o igual a "),
        (">=", " mayor o igual a "),
        ("≤", " menor o igual a "),
        ("<=", " menor o igual a "),
        ("±", " más menos "),
        ("°C", " grados Celsius"),
        ("°c", " grados Celsius"),
        ("kg/ha", "kilogramos por hectárea"),
        ("t/ha", "toneladas por hectárea"),
        ("ton/ha", "toneladas por hectárea"),
        ("g/L", "gramos por litro"),
        ("mg/L", "miligramos por litro"),
        ("mL", "mililitros"),
        ("µm", "micrómetros"),
        ("μm", "micrómetros"),
        ("pH", "pe ache"),
        ("CO2", "dióxido de carbono"),
        ("CO₂", "dióxido de carbono"),
        ("N2O", "óxido nitroso"),
        ("N₂O", "óxido nitroso"),
    )
    for src, dst in replacements:
        text = text.replace(src, dst)

    # Quita delimitadores markdown y símbolos técnicos molestos.
    text = re.sub(r"[*_`~#^\\|<>]", " ", text)
    text = re.sub(r"\[[^\]]{1,80}\]", " ", text)
    text = re.sub(r"\s+([,.;:?!])", r"\1", text)
    text = re.sub(r"\s+", " ", text).strip()
    text = text.strip(" -–—•·")
    return text


def _ensure_period(sentence: str) -> str:
    clean = sentence.strip()
    if not clean:
        return ""
    if clean[-1] not in ".!?…":
        clean += "."
    return clean


def _trim_to_length(text: str, max_chars: int = MAX_SCRIPT_CHARS) -> str:
    if len(text) <= max_chars:
        return text
    clipped = text[: max_chars - 1].rstrip()
    last_stop = max(clipped.rfind(". "), clipped.rfind("! "), clipped.rfind("? "))
    if last_stop >= int(max_chars * 0.65):
        return clipped[: last_stop + 1].strip()
    if " " in clipped:
        clipped = clipped.rsplit(" ", 1)[0].rstrip(" ,;:-")
    return _ensure_period(clipped)


def build_audio_script(card: dict[str, Any]) -> str:
    """Construye un guion hablado natural y conciso en español (30-45 s) por artículo."""
    title = clean_spoken_text(card.get("titulo_es") or card.get("titulo_original"))
    problem = clean_spoken_text(card.get("problema_real"))
    experiment = clean_spoken_text(card.get("jugada_experimental"))
    dato_raw = clean_spoken_text(card.get("dato_duro"))

    parts: list[str] = []
    if title:
        parts.append(_ensure_period(title))
    if problem:
        parts.append(_ensure_period(problem))
    if experiment:
        parts.append(_ensure_period(experiment))

    has_dato = bool(
        dato_raw
        and _strip_accents(dato_raw).lower() != "sin cifra en el abstract"
        and _strip_accents(dato_raw).lower() != "no aplica"
    )
    if has_dato:
        parts.append(_ensure_period(f"Dato clave del estudio: {dato_raw}"))

    script = " ".join(part for part in parts if part).strip()
    if not script:
        return "Resumen agronómico disponible en Agrexandria."
    return _trim_to_length(script, MAX_SCRIPT_CHARS)


def build_safe_slug(card: dict[str, Any], index: int = 0) -> str:
    """Genera un slug ASCII estable, seguro para URL y único por tarjeta."""
    oa_raw = str(card.get("id_openalex") or "").strip()
    oa_token = ""
    if oa_raw:
        oa_match = re.search(r"(W\d+)$", oa_raw, flags=re.IGNORECASE)
        if oa_match:
            oa_token = oa_match.group(1).lower()

    title_raw = str(card.get("titulo_es") or card.get("titulo_original") or f"articulo-{index + 1}")
    ascii_title = _strip_accents(title_raw).lower()
    title_slug = re.sub(r"[^a-z0-9]+", "-", ascii_title).strip("-")[:42].strip("-")

    if oa_token and title_slug:
        return f"{oa_token}-{title_slug}"
    if oa_token:
        return oa_token

    digest = hashlib.sha1(f"{index}:{title_raw}".encode("utf-8")).hexdigest()[:8]
    if title_slug:
        return f"{title_slug}-{digest}"
    return f"paper-{index + 1:02d}-{digest}"


def build_public_audio_url(supabase_url: str, bucket: str, object_path: str) -> str:
    """Construye la URL pública oficial del objeto MP3 en Supabase Storage."""
    encoded_path = quote(object_path.lstrip("/"), safe="/")
    return f"{supabase_url}/storage/v1/object/public/{bucket}/{encoded_path}"


async def _edge_tts_to_bytes(text: str, voice: str) -> bytes:
    """Sintetiza texto a bytes MP3 usando edge-tts sin escribir archivos temporales."""
    communicate = edge_tts.Communicate(text=text, voice=voice)
    chunks = bytearray()
    async for chunk in communicate.stream():
        if chunk.get("type") == "audio":
            data = chunk.get("data")
            if data:
                chunks.extend(data)
    audio_bytes = bytes(chunks)
    if len(audio_bytes) < MIN_VALID_MP3_BYTES:
        raise ValueError(
            f"Edge TTS devolvió un MP3 vacío o demasiado corto ({len(audio_bytes)} bytes) con {voice}."
        )
    return audio_bytes


async def synthesize_mp3_bytes(
    text: str,
    primary_voice: str = PRIMARY_VOICE,
    fallback_voice: str = FALLBACK_VOICE,
) -> tuple[bytes, str]:
    """Genera MP3 con voz primaria y cambia automáticamente a respaldo si falla."""
    attempts: list[tuple[str, float]] = [
        (primary_voice, 0.8),
        (primary_voice, 0.0),
    ]
    if fallback_voice and fallback_voice != primary_voice:
        attempts.append((fallback_voice, 0.0))

    last_exc: Exception | None = None
    for idx, (voice, retry_delay) in enumerate(attempts):
        try:
            audio_bytes = await _edge_tts_to_bytes(text, voice)
            return audio_bytes, voice
        except Exception as exc:
            last_exc = exc
            if idx == 0 and retry_delay > 0:
                await asyncio.sleep(retry_delay)
            elif voice == primary_voice and idx == 1 and fallback_voice != primary_voice:
                print(
                    f"  [AVISO Audio] Falló voz primaria {primary_voice} ({type(exc).__name__}); "
                    f"probando respaldo {fallback_voice}..."
                )

    assert last_exc is not None
    raise last_exc


def _build_storage_session() -> requests.Session:
    session = requests.Session()
    adapter = HTTPAdapter(pool_connections=8, pool_maxsize=8)
    session.mount("https://", adapter)
    session.mount("http://", adapter)
    return session


def upload_mp3_to_supabase(
    session: requests.Session,
    supabase_url: str,
    secret_key: str,
    bucket: str,
    object_path: str,
    mp3_bytes: bytes,
) -> str:
    """Sube un MP3 a Supabase Storage mediante la API REST oficial con x-upsert: true."""
    encoded_path = quote(object_path.lstrip("/"), safe="/")
    upload_url = f"{supabase_url}/storage/v1/object/{bucket}/{encoded_path}"
    headers = build_supabase_headers(secret_key)
    headers.update(
        {
            "Content-Type": "audio/mpeg",
            "x-upsert": "true",
            "cache-control": "public, max-age=172800",
        }
    )

    response = session.post(
        upload_url,
        headers=headers,
        data=mp3_bytes,
        timeout=REQUEST_TIMEOUT_SECONDS,
    )
    if response.status_code not in (200, 201):
        detail = response.text[:220].strip().replace("\n", " ")
        raise RuntimeError(
            f"Supabase Storage devolvió HTTP {response.status_code} al subir {object_path}: {detail}"
        )

    return build_public_audio_url(supabase_url, bucket, object_path)


def verify_public_audio_url(session: requests.Session, public_url: str) -> tuple[bool, int]:
    """Verifica que una URL pública de audio responda HTTP 200."""
    try:
        response = session.head(public_url, timeout=REQUEST_TIMEOUT_SECONDS, allow_redirects=True)
        if response.status_code == 405:
            response = session.get(
                public_url,
                headers={"Range": "bytes=0-1023"},
                timeout=REQUEST_TIMEOUT_SECONDS,
                allow_redirects=True,
            )
        return response.status_code in (200, 206), response.status_code
    except requests.RequestException:
        return False, 0


def list_storage_prefix(
    session: requests.Session,
    supabase_url: str,
    secret_key: str,
    bucket: str,
    prefix: str = "",
) -> list[dict[str, Any]]:
    """Lista entradas dentro de un prefijo de Supabase Storage paginando resultados."""
    list_url = f"{supabase_url}/storage/v1/object/list/{bucket}"
    headers = build_supabase_headers(secret_key)
    headers["Content-Type"] = "application/json"

    all_items: list[dict[str, Any]] = []
    offset = 0
    limit = 200

    while True:
        payload = {
            "prefix": prefix,
            "limit": limit,
            "offset": offset,
            "sortBy": {"column": "name", "order": "asc"},
        }
        response = session.post(
            list_url,
            headers=headers,
            json=payload,
            timeout=REQUEST_TIMEOUT_SECONDS,
        )
        if response.status_code != 200:
            detail = response.text[:220].strip().replace("\n", " ")
            raise RuntimeError(
                f"Supabase Storage list('{prefix}') devolvió HTTP {response.status_code}: {detail}"
            )
        batch = response.json()
        if not isinstance(batch, list) or not batch:
            break
        all_items.extend(item for item in batch if isinstance(item, dict))
        if len(batch) < limit:
            break
        offset += limit

    return all_items


def delete_storage_objects(
    session: requests.Session,
    supabase_url: str,
    secret_key: str,
    bucket: str,
    object_paths: list[str],
) -> int:
    """Elimina en bloque una lista de rutas dentro del bucket de Supabase Storage."""
    cleaned_paths = [p.lstrip("/") for p in object_paths if p and p.strip()]
    if not cleaned_paths:
        return 0

    delete_url = f"{supabase_url}/storage/v1/object/{bucket}"
    headers = build_supabase_headers(secret_key)
    headers["Content-Type"] = "application/json"

    deleted = 0
    chunk_size = 100
    for i in range(0, len(cleaned_paths), chunk_size):
        chunk = cleaned_paths[i : i + chunk_size]
        response = session.delete(
            delete_url,
            headers=headers,
            json={"prefixes": chunk},
            timeout=REQUEST_TIMEOUT_SECONDS,
        )
        if response.status_code not in (200, 204):
            detail = response.text[:220].strip().replace("\n", " ")
            raise RuntimeError(
                f"Supabase Storage delete devolvió HTTP {response.status_code}: {detail}"
            )
        deleted += len(chunk)

    return deleted


def cleanup_old_audio_batches(
    session: requests.Session,
    supabase_url: str,
    secret_key: str,
    *,
    bucket: str = AUDIO_BUCKET,
    reference_date: date | None = None,
    keep_days: int = RETENTION_DAYS,
) -> dict[str, Any]:
    """Elimina carpetas YYYY-MM-DD con más de `keep_days` días (conservando hoy y ayer)."""
    ref = reference_date or date.today()
    # Con keep_days=2 conserva hoy (delta=0) y ayer (delta=1); borra delta >= 2.
    cutoff_date = ref - timedelta(days=max(1, keep_days) - 1)

    root_entries = list_storage_prefix(session, supabase_url, secret_key, bucket, prefix="")
    expired_folders: list[str] = []
    kept_folders: list[str] = []

    for entry in root_entries:
        name = str(entry.get("name") or "").strip().strip("/")
        if not DATE_FOLDER_RE.match(name):
            continue
        try:
            folder_date = date.fromisoformat(name)
        except ValueError:
            continue

        if folder_date < cutoff_date:
            expired_folders.append(name)
        else:
            kept_folders.append(name)

    deleted_files = 0
    deleted_folders: list[str] = []

    for folder in expired_folders:
        files = list_storage_prefix(
            session,
            supabase_url,
            secret_key,
            bucket,
            prefix=f"{folder}/",
        )
        paths = [
            f"{folder}/{str(item.get('name')).strip().lstrip('/')}"
            for item in files
            if item.get("name")
        ]
        if paths:
            deleted_files += delete_storage_objects(
                session, supabase_url, secret_key, bucket, paths
            )
            deleted_folders.append(folder)

    return {
        "cutoff_date": cutoff_date.isoformat(),
        "kept_folders": kept_folders,
        "deleted_folders": deleted_folders,
        "deleted_files": deleted_files,
    }


async def _process_cards_async(
    cards: list[dict[str, Any]],
    batch_date: str,
    *,
    supabase_url: str,
    secret_key: str,
    bucket: str = AUDIO_BUCKET,
    test_mode: bool = False,
    max_concurrency: int = DEFAULT_CONCURRENCY,
    verify_urls: bool = False,
    cleanup_test_files: bool = True,
    rotate_old_batches: bool = True,
) -> dict[str, Any]:
    start_ts = time.perf_counter()

    # Inicializa el campo url_audio en todas las tarjetas para mantener un esquema uniforme.
    for card in cards:
        if isinstance(card, dict):
            card.setdefault("url_audio", "")

    target_cards = cards[:2] if test_mode else cards
    if not target_cards:
        return {
            "enabled": False,
            "test_mode": test_mode,
            "target_count": 0,
            "generated_count": 0,
            "uploaded_count": 0,
            "verified_count": 0,
            "failed_count": 0,
            "fallback_voice_count": 0,
            "total_bytes": 0,
            "elapsed_seconds": 0.0,
            "rotation": None,
            "test_cleaned": 0,
            "warning": "No hay tarjetas para generar audio.",
        }

    can_upload = bool(supabase_url and secret_key)
    if not can_upload:
        print(
            "[AVISO Audio] Faltan SUPABASE_URL o SUPABASE_SECRET_KEY. "
            + (
                "En modo --prueba se validará solo la síntesis local con Edge TTS sin subir a Storage."
                if test_mode
                else "Se omite la generación de audio y url_audio quedará vacío."
            )
        )
        if not test_mode:
            for card in cards:
                card["url_audio"] = ""
            return {
                "enabled": False,
                "test_mode": False,
                "target_count": len(target_cards),
                "generated_count": 0,
                "uploaded_count": 0,
                "verified_count": 0,
                "failed_count": 0,
                "fallback_voice_count": 0,
                "total_bytes": 0,
                "elapsed_seconds": round(time.perf_counter() - start_ts, 2),
                "rotation": None,
                "test_cleaned": 0,
                "warning": "Faltan SUPABASE_URL o SUPABASE_SECRET_KEY.",
            }

    folder_prefix = f"_prueba/{batch_date}" if test_mode else batch_date
    semaphore = asyncio.Semaphore(max(1, max_concurrency))
    session = _build_storage_session()

    stats = {
        "generated_count": 0,
        "uploaded_count": 0,
        "verified_count": 0,
        "failed_count": 0,
        "fallback_voice_count": 0,
        "total_bytes": 0,
        "uploaded_paths": [],
        "voices_used": set(),
    }

    async def _worker(idx: int, card: dict[str, Any]) -> None:
        slug = build_safe_slug(card, idx)
        object_path = f"{folder_prefix}/{slug}.mp3"
        script = build_audio_script(card)

        async with semaphore:
            try:
                mp3_bytes, voice_used = await synthesize_mp3_bytes(script)
                stats["generated_count"] += 1
                stats["total_bytes"] += len(mp3_bytes)
                stats["voices_used"].add(voice_used)
                if voice_used != PRIMARY_VOICE:
                    stats["fallback_voice_count"] += 1

                if can_upload:
                    public_url = await asyncio.to_thread(
                        upload_mp3_to_supabase,
                        session,
                        supabase_url,
                        secret_key,
                        bucket,
                        object_path,
                        mp3_bytes,
                    )
                    stats["uploaded_count"] += 1
                    stats["uploaded_paths"].append(object_path)
                    card["url_audio"] = public_url

                    if verify_urls or test_mode:
                        ok_200, status_code = await asyncio.to_thread(
                            verify_public_audio_url, session, public_url
                        )
                        if ok_200:
                            stats["verified_count"] += 1
                            print(
                                f"  [Audio OK] {object_path} ({len(mp3_bytes) / 1024:.1f} KB, "
                                f"{voice_used}, HTTP {status_code})"
                            )
                        else:
                            print(
                                f"  [AVISO Audio] Subido {object_path} pero URL pública devolvió HTTP {status_code}"
                            )
                else:
                    card["url_audio"] = ""
                    print(
                        f"  [Audio local OK] {slug}.mp3 ({len(mp3_bytes) / 1024:.1f} KB, {voice_used})"
                    )
            except Exception as exc:
                stats["failed_count"] += 1
                card["url_audio"] = ""
                short_title = str(card.get("titulo_es") or card.get("titulo_original") or slug)[:56]
                print(f"  [AVISO Audio] Falló '{short_title}': {exc}")

    try:
        print(
            f"\n[Audio Neuronal] Iniciando síntesis ({PRIMARY_VOICE}, concurrencia={max_concurrency}) "
            f"para {len(target_cards)} tarjeta(s) -> bucket '{bucket}/{folder_prefix}/'..."
        )
        await asyncio.gather(*(_worker(i, card) for i, card in enumerate(target_cards)))

        rotation_info: dict[str, Any] | None = None
        test_cleaned = 0

        if test_mode:
            if can_upload and cleanup_test_files and stats["uploaded_paths"]:
                try:
                    test_cleaned = await asyncio.to_thread(
                        delete_storage_objects,
                        session,
                        supabase_url,
                        secret_key,
                        bucket,
                        list(stats["uploaded_paths"]),
                    )
                    print(
                        f"  [Audio Prueba] Limpieza completada: {test_cleaned} archivo(s) temporal(es) "
                        "eliminado(s) del bucket."
                    )
                    for card in target_cards:
                        card["url_audio"] = ""
                except Exception as exc:
                    print(f"  [AVISO Audio] No se pudieron limpiar los MP3 de prueba: {exc}")
        elif can_upload and rotate_old_batches and stats["uploaded_count"] > 0:
            try:
                ref_date = date.fromisoformat(batch_date) if DATE_FOLDER_RE.match(batch_date) else date.today()
                rotation_info = await asyncio.to_thread(
                    cleanup_old_audio_batches,
                    session,
                    supabase_url,
                    secret_key,
                    bucket=bucket,
                    reference_date=ref_date,
                    keep_days=RETENTION_DAYS,
                )
                print(
                    f"  [Audio Rotación 2 días] Conservadas: {rotation_info['kept_folders']} | "
                    f"Eliminadas: {rotation_info['deleted_folders']} "
                    f"({rotation_info['deleted_files']} archivo(s))."
                )
            except Exception as exc:
                print(f"  [AVISO Audio] Falló la rotación automática de 2 días: {exc}")
    finally:
        session.close()

    elapsed = round(time.perf_counter() - start_ts, 2)
    total_mb = stats["total_bytes"] / (1024 * 1024)
    print(
        f"[Audio Neuronal] Finalizado en {elapsed:.1f}s -> "
        f"Generados: {stats['generated_count']}/{len(target_cards)} | "
        f"Subidos: {stats['uploaded_count']} | "
        f"Fallidos: {stats['failed_count']} | "
        f"Peso total: {total_mb:.2f} MB."
    )

    return {
        "enabled": True,
        "test_mode": test_mode,
        "can_upload": can_upload,
        "target_count": len(target_cards),
        "generated_count": stats["generated_count"],
        "uploaded_count": stats["uploaded_count"],
        "verified_count": stats["verified_count"],
        "failed_count": stats["failed_count"],
        "fallback_voice_count": stats["fallback_voice_count"],
        "voices_used": sorted(stats["voices_used"]),
        "total_bytes": stats["total_bytes"],
        "elapsed_seconds": elapsed,
        "rotation": rotation_info,
        "test_cleaned": test_cleaned,
        "warning": "" if can_upload else "Faltan credenciales de Supabase (solo validación local).",
    }


def generate_audio_for_cards(
    cards: list[dict[str, Any]],
    batch_date: str,
    *,
    test_mode: bool = False,
    max_concurrency: int = DEFAULT_CONCURRENCY,
    verify_urls: bool = False,
    cleanup_test_files: bool = True,
    rotate_old_batches: bool = True,
) -> dict[str, Any]:
    """Punto de entrada síncrono y tolerante a fallos para integrar en generate_daily.py."""
    for card in cards:
        if isinstance(card, dict):
            card.setdefault("url_audio", "")

    try:
        supabase_url, secret_key = load_supabase_credentials()
        return asyncio.run(
            _process_cards_async(
                cards,
                batch_date,
                supabase_url=supabase_url,
                secret_key=secret_key,
                bucket=AUDIO_BUCKET,
                test_mode=test_mode,
                max_concurrency=max_concurrency,
                verify_urls=verify_urls,
                cleanup_test_files=cleanup_test_files,
                rotate_old_batches=rotate_old_batches,
            )
        )
    except Exception as exc:
        print(
            f"[AVISO Audio] Error inesperado en generación de audio ({type(exc).__name__}): {exc}. "
            "El lote diario continuará sin audio."
        )
        for card in cards:
            if isinstance(card, dict) and not card.get("url_audio"):
                card["url_audio"] = ""
        return {
            "enabled": False,
            "test_mode": test_mode,
            "target_count": len(cards[:2] if test_mode else cards),
            "generated_count": 0,
            "uploaded_count": 0,
            "verified_count": 0,
            "failed_count": len(cards[:2] if test_mode else cards),
            "fallback_voice_count": 0,
            "voices_used": [],
            "total_bytes": 0,
            "elapsed_seconds": 0.0,
            "rotation": None,
            "test_cleaned": 0,
            "warning": str(exc),
        }


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Genera y sube audios neuronales (Edge TTS) para las tarjetas de Agrexandria."
    )
    parser.add_argument(
        "--archivo",
        default=str(HOY_PATH),
        help="Ruta al archivo JSON de tarjetas (por defecto: data/hoy.json).",
    )
    parser.add_argument(
        "--prueba",
        action="store_true",
        help=(
            "Modo prueba: genera y valida solo 2 tarjetas en _prueba/<fecha>/, "
            "verifica HTTP 200 y limpia los objetos temporales sin modificar los JSON."
        ),
    )
    parser.add_argument(
        "--concurrencia",
        type=int,
        default=DEFAULT_CONCURRENCY,
        help=f"Número máximo de tareas paralelas (por defecto: {DEFAULT_CONCURRENCY}).",
    )
    parser.add_argument(
        "--sin-rotacion",
        action="store_true",
        help="Omite la rotación automática de carpetas antiguas en modo real.",
    )
    parser.add_argument(
        "--actualizar-json",
        action="store_true",
        help="En modo real, sobrescribe el JSON de entrada (y su espejo en data/archivo/) con url_audio.",
    )
    return parser.parse_args()


def main() -> int:
    configure_console_utf8()
    args = parse_args()

    json_path = Path(args.archivo)
    if not json_path.is_absolute():
        json_path = PROJECT_ROOT / json_path

    if not json_path.exists():
        print(f"[ERROR] No existe el archivo {json_path}.")
        return 1

    payload = json.loads(json_path.read_text(encoding="utf-8"))
    tarjetas = payload.get("tarjetas") if isinstance(payload, dict) else None
    if not isinstance(tarjetas, list) or not tarjetas:
        print(f"[AVISO] No se encontraron tarjetas válidas en {json_path}.")
        return 0

    batch_date = str(payload.get("fecha_generacion") or date.today().isoformat()).strip()
    summary = generate_audio_for_cards(
        tarjetas,
        batch_date,
        test_mode=bool(args.prueba),
        max_concurrency=max(1, args.concurrencia),
        verify_urls=bool(args.prueba),
        cleanup_test_files=True,
        rotate_old_batches=not args.sin_rotacion,
    )

    if args.actualizar_json and not args.prueba:
        serialized = json.dumps(payload, ensure_ascii=False, indent=2) + "\n"
        json_path.write_text(serialized, encoding="utf-8")
        if DATE_FOLDER_RE.match(batch_date):
            archive_mirror = ARCHIVE_DIR / f"{batch_date}.json"
            if archive_mirror.resolve() != json_path.resolve():
                archive_mirror.parent.mkdir(parents=True, exist_ok=True)
                archive_mirror.write_text(serialized, encoding="utf-8")
        print(f"[Audio Neuronal] JSON actualizado con url_audio: {json_path}")

    print(json.dumps(summary, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
