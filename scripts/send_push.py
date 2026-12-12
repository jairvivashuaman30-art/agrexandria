"""Envío diario de notificaciones Web Push nativas (VAPID) para Agrexandria v2.1.

Flujo de ejecución (pensado para GitHub Actions y ejecución manual local):
- Carga variables de entorno (.env si existe): SUPABASE_URL, SUPABASE_SECRET_KEY,
  VAPID_PRIVATE_KEY y VAPID_EMAIL.
- Si falta alguna variable de entorno, imprime un aviso claro y sale con código 0
  para no romper el workflow diario.
- Normaliza SUPABASE_URL eliminando barras finales y sufijos /rest/v1.
- Valida VAPID_PRIVATE_KEY con py_vapid (PKCS8 DER en base64url, raw o PEM),
  limpiando el prefijo accidental `VAPID_PRIVATE_KEY=`.
- Consulta las suscripciones en Supabase vía REST usando `apikey` (y solo agrega
  `Authorization: Bearer` si la llave comienza con `eyJ`).
- Lee data/hoy.json para construir el payload en español con el total de artículos
  y un titulo_es destacado (priorizando las áreas favoritas del suscriptor).
- Envía cada notificación con pywebpush.webpush() y elimina automáticamente de
  Supabase las suscripciones expiradas que respondan 404 o 410.
"""

from __future__ import annotations

import json
import os
import re
import sys
from pathlib import Path
from typing import Any
from urllib.parse import quote, urlparse

import requests
from dotenv import load_dotenv
from py_vapid import Vapid
from pywebpush import WebPushException, webpush

PROJECT_ROOT = Path(__file__).resolve().parent.parent
HOY_PATH = PROJECT_ROOT / "data" / "hoy.json"

APP_PUBLIC_URL = "https://jairvivashuaman30-art.github.io/agrexandria/"
PUSH_TITLE = "Agrexandria · Nuevos papers de hoy"
MAX_FEATURED_TITLE_CHARS = 95
PUSH_TTL_SECONDS = 43200  # 12 horas para entregar si el móvil estuvo sin red
REQUEST_TIMEOUT_SECONDS = 15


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
    """Elimina barras finales y cualquier sufijo `/rest/v1` de SUPABASE_URL."""
    cleaned = raw_url.strip().rstrip("/")
    cleaned = re.sub(r"/rest/v1/?$", "", cleaned, flags=re.IGNORECASE)
    return cleaned.rstrip("/")


def build_supabase_headers(secret_key: str) -> dict[str, str]:
    """Construye headers compatibles con llaves Supabase 2026 (`sb_secret_`) y JWT legacy (`eyJ`)."""
    headers = {
        "apikey": secret_key,
        "Accept": "application/json",
    }
    if secret_key.startswith("eyJ"):
        headers["Authorization"] = f"Bearer {secret_key}"
    return headers


def clean_vapid_private_key(raw_key: str) -> str:
    """Limpia espacios, comillas y un posible prefijo accidental `VAPID_PRIVATE_KEY=`."""
    cleaned = raw_key.strip()
    if cleaned.startswith("VAPID_PRIVATE_KEY="):
        cleaned = cleaned[len("VAPID_PRIVATE_KEY=") :].strip()
    if len(cleaned) >= 2 and cleaned[0] == cleaned[-1] and cleaned[0] in ("'", '"'):
        cleaned = cleaned[1:-1].strip()
    if "\\n" in cleaned and "-----BEGIN" in cleaned:
        cleaned = cleaned.replace("\\n", "\n")
    return cleaned


def normalize_vapid_email(raw_email: str) -> str:
    """Normaliza VAPID_EMAIL para cumplir el claim `sub` exigido por VAPID (`mailto:` o URL)."""
    cleaned = raw_email.strip()
    if cleaned.startswith("VAPID_EMAIL="):
        cleaned = cleaned[len("VAPID_EMAIL=") :].strip()
    if not cleaned.startswith(("mailto:", "https://", "http://")):
        cleaned = f"mailto:{cleaned}"
    return cleaned


def verify_vapid_private_key(private_key: str, vapid_email: str) -> str | Vapid:
    """Verifica con py_vapid que la llave privada (PKCS8 DER base64url, raw o PEM) firme sin errores."""
    if "-----BEGIN" in private_key:
        vapid_obj = Vapid.from_pem(private_key.encode("utf-8"))
        vapid_obj.sign({"sub": vapid_email, "aud": "https://example.com"})
        return vapid_obj

    vapid_obj = Vapid.from_string(private_key)
    vapid_obj.sign({"sub": vapid_email, "aud": "https://example.com"})
    return private_key


def truncate_cleanly(text: str, max_chars: int = MAX_FEATURED_TITLE_CHARS) -> str:
    """Trunca un título largo sin cortar palabras a la mitad."""
    clean = re.sub(r"\s+", " ", text or "").strip()
    if len(clean) <= max_chars:
        return clean
    clipped = clean[: max_chars - 1].rstrip()
    if " " in clipped:
        clipped = clipped.rsplit(" ", 1)[0].rstrip(" ,;:-")
    return f"{clipped}…"


def load_today_cards(hoy_path: Path = HOY_PATH) -> list[dict[str, Any]]:
    """Lee data/hoy.json y devuelve las tarjetas pertinentes disponibles."""
    if not hoy_path.exists():
        return []

    raw_data = json.loads(hoy_path.read_text(encoding="utf-8"))
    raw_cards = raw_data.get("tarjetas", []) if isinstance(raw_data, dict) else []
    if not isinstance(raw_cards, list):
        return []

    return [
        card
        for card in raw_cards
        if isinstance(card, dict) and card.get("es_pertinente") is not False
    ]


def build_notification_payload(
    cards: list[dict[str, Any]],
    subscriber_areas: Any = None,
    batch_date: str = "",
) -> dict[str, str]:
    """Arma el payload en español con el conteo del lote y un titulo_es destacado."""
    total = len(cards)
    preferred_set = {
        str(area).strip()
        for area in (subscriber_areas if isinstance(subscriber_areas, list) else [])
        if str(area).strip()
    }

    featured_card = None
    if preferred_set:
        for card in cards:
            if str(card.get("area") or "").strip() in preferred_set:
                featured_card = card
                break

    if featured_card is None:
        featured_card = cards[0]

    raw_title = (
        featured_card.get("titulo_es")
        or featured_card.get("titulo_original")
        or "Nuevos hallazgos agronómicos"
    )
    featured_title = truncate_cleanly(str(raw_title), MAX_FEATURED_TITLE_CHARS)
    noun = "artículo nuevo" if total == 1 else "artículos nuevos"
    body = f"{total} {noun} hoy. Destacado: {featured_title}"

    payload = {
        "title": PUSH_TITLE,
        "body": body,
        "url": APP_PUBLIC_URL,
    }
    if batch_date:
        payload["fecha"] = batch_date
    return payload


def fetch_subscriptions(
    session: requests.Session,
    supabase_url: str,
    secret_key: str,
) -> list[dict[str, Any]]:
    """Consulta todas las suscripciones registradas en Supabase."""
    url = f"{supabase_url}/rest/v1/push_subscriptions?select=endpoint,p256dh,auth,areas"
    response = session.get(
        url,
        headers=build_supabase_headers(secret_key),
        timeout=REQUEST_TIMEOUT_SECONDS,
    )
    response.raise_for_status()
    data = response.json()
    if not isinstance(data, list):
        raise ValueError("Respuesta inesperada al consultar push_subscriptions en Supabase.")
    return data


def delete_expired_subscription(
    session: requests.Session,
    supabase_url: str,
    secret_key: str,
    endpoint: str,
) -> bool:
    """Elimina una suscripción expirada (404/410) de Supabase para mantener limpia la tabla."""
    encoded_endpoint = quote(endpoint, safe="")
    url = f"{supabase_url}/rest/v1/push_subscriptions?endpoint=eq.{encoded_endpoint}"
    try:
        response = session.delete(
            url,
            headers=build_supabase_headers(secret_key),
            timeout=REQUEST_TIMEOUT_SECONDS,
        )
        response.raise_for_status()
        return True
    except requests.RequestException as exc:
        print(f"  [aviso] No se pudo limpiar suscripción expirada en Supabase: {exc}")
        return False


def endpoint_host_label(endpoint: str) -> str:
    """Devuelve solo el host del endpoint para logs limpios sin exponer tokens."""
    try:
        return urlparse(endpoint).netloc or "endpoint-desconocido"
    except Exception:
        return "endpoint-desconocido"


def main() -> int:
    configure_console_utf8()

    env_path = PROJECT_ROOT / ".env"
    if env_path.exists():
        load_dotenv(env_path, override=False)

    required_vars = (
        "SUPABASE_URL",
        "SUPABASE_SECRET_KEY",
        "VAPID_PRIVATE_KEY",
        "VAPID_EMAIL",
    )
    env_values = {name: os.getenv(name, "").strip() for name in required_vars}
    missing = [name for name, val in env_values.items() if not val]

    if missing:
        print(
            "[aviso] Envío Web Push omitido: faltan variables de entorno -> "
            + ", ".join(missing)
        )
        return 0

    supabase_url = normalize_supabase_url(env_values["SUPABASE_URL"])
    supabase_secret_key = env_values["SUPABASE_SECRET_KEY"]
    vapid_private_key = clean_vapid_private_key(env_values["VAPID_PRIVATE_KEY"])
    vapid_email = normalize_vapid_email(env_values["VAPID_EMAIL"])

    if not supabase_url:
        print("[aviso] SUPABASE_URL quedó vacía tras normalizar. Se omite el envío Web Push.")
        return 0

    try:
        verified_vapid_key = verify_vapid_private_key(vapid_private_key, vapid_email)
    except Exception as exc:
        print(
            f"[error] VAPID_PRIVATE_KEY o VAPID_EMAIL inválidos al verificar con py_vapid: {exc}"
        )
        return 1

    try:
        raw_hoy = json.loads(HOY_PATH.read_text(encoding="utf-8")) if HOY_PATH.exists() else {}
        batch_date = (
            str(raw_hoy.get("fecha_generacion") or "").strip()
            if isinstance(raw_hoy, dict)
            else ""
        )
        cards = load_today_cards(HOY_PATH)
    except Exception as exc:
        print(f"[error] No se pudo leer {HOY_PATH}: {exc}")
        return 1

    if not cards:
        print("[aviso] No hay tarjetas válidas en data/hoy.json. Se omite el envío Web Push.")
        return 0

    supabase_session = requests.Session()
    push_session = requests.Session()

    try:
        subscriptions = fetch_subscriptions(supabase_session, supabase_url, supabase_secret_key)
    except Exception as exc:
        print(f"[error] No se pudieron consultar las suscripciones en Supabase: {exc}")
        return 1

    if not subscriptions:
        print("No hay suscripciones Web Push registradas en Supabase.")
        print("Resumen Web Push -> Enviadas: 0 | Expiradas limpiadas: 0 | Fallidas: 0")
        return 0

    print(
        f"Iniciando envío Web Push para {len(subscriptions)} suscripción(es) "
        f"con {len(cards)} artículos en data/hoy.json..."
    )

    sent_count = 0
    expired_cleaned_count = 0
    failed_count = 0

    for sub in subscriptions:
        endpoint = str(sub.get("endpoint") or "").strip()
        p256dh = str(sub.get("p256dh") or "").strip()
        auth = str(sub.get("auth") or "").strip()

        if not endpoint or not p256dh or not auth:
            failed_count += 1
            print("  [aviso] Suscripción incompleta omitida (faltan endpoint/p256dh/auth).")
            continue

        subscription_info = {
            "endpoint": endpoint,
            "keys": {
                "p256dh": p256dh,
                "auth": auth,
            },
        }
        payload = build_notification_payload(cards, sub.get("areas"), batch_date=batch_date)
        payload_json = json.dumps(payload, ensure_ascii=False)
        host = endpoint_host_label(endpoint)

        try:
            webpush(
                subscription_info=subscription_info,
                data=payload_json,
                vapid_private_key=verified_vapid_key,
                vapid_claims={"sub": vapid_email},
                ttl=PUSH_TTL_SECONDS,
                timeout=REQUEST_TIMEOUT_SECONDS,
                requests_session=push_session,
            )
            sent_count += 1
        except WebPushException as exc:
            status_code = exc.response.status_code if exc.response is not None else None
            if status_code in (404, 410):
                print(
                    f"  [expirada {status_code}] Limpiando suscripción revocada ({host})..."
                )
                if delete_expired_subscription(
                    supabase_session, supabase_url, supabase_secret_key, endpoint
                ):
                    expired_cleaned_count += 1
                else:
                    failed_count += 1
            else:
                failed_count += 1
                print(f"  [error] Falló envío a {host} (HTTP {status_code or 'desconocido'}): {exc}")
        except Exception as exc:
            failed_count += 1
            print(f"  [error] Error inesperado enviando a {host}: {exc}")

    print(
        f"Resumen Web Push -> Enviadas: {sent_count} | "
        f"Expiradas limpiadas: {expired_cleaned_count} | "
        f"Fallidas: {failed_count}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
