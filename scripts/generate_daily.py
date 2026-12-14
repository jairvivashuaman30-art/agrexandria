"""Generación diaria de tarjetas agronómicas estructuradas con OpenAlex + Gemini.

Motor v2 del proyecto "Agrexandria":
- Lee data/historial.json (creándolo vacío si no existe) para evitar duplicados
  por ID de OpenAlex o DOI.
- Reutiliza scripts/fetch_openalex.py (15 áreas exactas + blindaje Capa 1 y Capa 2)
  solicitando candidatos de reserva por área (7 en modo completo, 4 en --prueba)
  para absorber cualquier descarte en Capa 2 o Capa 3.
- Procesa los artículos en lotes (batch) de 5 artículos por llamada a Gemini
  (gemini-3.5-flash-lite) mediante un esquema contenedor Pydantic
  (LoteTarjetasGemini), manteniendo ~12 llamadas diarias para 60 tarjetas válidas
  (4 por cada una de las 15 áreas).
- Implementa Capa 3 del blindaje anti-ruido: exige el campo booleano
  `es_pertinente` y descarta artículos no agronómicos, reponiendo automáticamente
  con candidatos de reserva del área.
- Conserva pausa entre llamadas y backoff exponencial ante 429/5xx.
- Guarda data/hoy.json, data/archivo/YYYY-MM-DD.json y actualiza data/historial.json.
"""

from __future__ import annotations

import argparse
import json
import math
import os
import re
import sys
import time
import unicodedata
from datetime import date, timedelta
from pathlib import Path
from typing import Any, Literal

import requests
from google import genai
from google.genai import errors as genai_errors
from google.genai import types as genai_types
from pydantic import BaseModel, Field, field_validator, model_validator

# Permite ejecutar tanto `python scripts/generate_daily.py` como `python generate_daily.py`.
PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from scripts.build_index import INDICE_PATH, build_index  # noqa: E402
from scripts.fetch_visuals import enrich_cards_with_visuals  # noqa: E402
from scripts.generate_audio import generate_audio_for_cards  # noqa: E402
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
GEMINI_BATCH_SIZE = 5
GEMINI_CALL_DELAY_SECONDS = 4.0
GEMINI_MAX_RETRIES = 4
DEFAULT_DAYS_BACK = 365

# Volúmenes de operación v2
ARTICLES_PER_AREA_FULL = 4
CANDIDATES_PER_AREA_FULL = 7  # Margen extra (6-8) para cubrir descartes de Capa 2/3

# Modo --prueba: 5 áreas críticas (incluye Fitomejoramiento, Ecofisiología y Fitopatología)
TEST_CRITICAL_AREA_KEYS: tuple[str, ...] = (
    "fitomejoramiento_genetica_cuantitativa",
    "ecofisiologia_estres_abiotico",
    "fitopatologia_agricola",
    "entomologia_agricola_acaros",
    "fertilidad_nutricion_vegetal",
)
ARTICLES_PER_AREA_TEST = 2
CANDIDATES_PER_AREA_TEST = 4

ALLOWED_CROP_GROUPS = (
    "tuberosas y raices",
    "cereales y granos",
    "frutales y berries",
    "hortalizas",
    "leguminosas",
    "industriales y agroexportacion",
)

ALLOWED_STUDY_TYPES = ("investigacion", "revision")

ALLOWED_TRIAL_ENVIRONMENTS = (
    "campo",
    "invernadero",
    "maceta",
    "laboratorio",
    "simulacion",
    "revision/mixto",
)

ALLOWED_ENTORNOS = (
    "Campo abierto",
    "Invernadero / Protegido",
    "Laboratorio / Cámara",
    "Modelamiento / Revisión",
    "No especificado",
)

CANONICAL_CROPS_MAP: dict[str, str] = {
    "maiz": "Maíz",
    "papa": "Papa",
    "patata": "Papa",
    "tomate": "Tomate",
    "lechuga": "Lechuga",
    "trigo": "Trigo",
    "arroz": "Arroz",
    "soya": "Soya",
    "soja": "Soya",
    "vid": "Vid",
    "uva": "Vid",
    "citricos": "Cítricos",
    "hortalizas": "Hortalizas",
    "frutales": "Frutales",
    "leguminosas": "Leguminosas",
    "pasturas": "Pasturas",
    "forrajes": "Pasturas",
    "suelo / ecosistema": "Suelo / Ecosistema",
    "suelo": "Suelo / Ecosistema",
    "ecosistema": "Suelo / Ecosistema",
    "algodon": "Algodón",
    "cafe": "Café",
    "cacao": "Cacao",
    "cana de azucar": "Caña de azúcar",
    "arandano": "Arándano",
    "platano": "Plátano",
    "banano": "Banano",
    "esparrago": "Espárrago",
    "brocoli": "Brócoli",
    "melon": "Melón",
    "sandia": "Sandía",
    "limon": "Limón",
    "general": "General",
    "no especificado": "General",
}

SYSTEM_INSTRUCTION = f"""Eres el editor científico principal de Agrexandria, especializado en agronomía práctica para agricultores, asesores técnicos, estudiantes e investigadores de ciencias agrarias.

Recibirás un LOTE de artículos científicos (numerados con `indice` 1..N). Debes devolver exactamente una tarjeta por cada artículo del lote en el esquema JSON contenedor `LoteTarjetasGemini`, conservando el mismo `indice` de entrada.

Reglas estrictas para CADA artículo del lote:
1. Basa toda tu respuesta EXCLUSIVAMENTE en el título, revista y abstract entregados. NO busques en internet ni inventes datos, tratamientos o resultados que no estén en el texto.
2. Responde en español claro, técnico pero directo, en el esquema JSON solicitado.
3. CAPA 3 DE PERTINENCIA (`es_pertinente`):
   - Devuelve `es_pertinente: false` si el estudio trata principalmente de animales, veterinaria, zootecnia/ganadería (vacas lecheras, ovinos, aves, cerdos, peces, nutrición animal), medicina humana, estudios clínicos con pacientes, o química/ingeniería sin aplicación vegetal, edáfica o agronómica directa.
   - Devuelve `es_pertinente: true` únicamente cuando el artículo aporte conocimiento aplicable a cultivos agrícolas, fisiología/genética vegetal, suelos, riego, sanidad vegetal (fitopatología, plagas agrícolas, malezas), poscosecha, agroecología o agricultura digital/fenotipado.
   - Incluso si marcas `es_pertinente: false`, completa los demás campos brevemente con valores válidos (y `datos_grafico: null`) para mantener el JSON del lote íntegro.
4. Para `cultivo`:
   - Devuelve un string corto y normalizado en español que nombre el cultivo o sistema principal del artículo (ej. "Maíz", "Papa", "Tomate", "Lechuga", "Trigo", "Arroz", "Soya", "Vid", "Cítricos", "Algodón", "Sorgo", "Hortalizas", "Frutales", "Leguminosas", "Pasturas", "Suelo / Ecosistema", "General").
   - Usa "Suelo / Ecosistema" si el foco principal es suelo, microbioma edáfico o ecosistema sin un cultivo único; usa "General" si aplica transversalmente a múltiples cultivos.
5. Para `entorno`:
   - Elige EXACTAMENTE uno de estos 5 valores controlados: "Campo abierto", "Invernadero / Protegido", "Laboratorio / Cámara", "Modelamiento / Revisión" o "No especificado".
6. Para `microetiquetas`:
   - Devuelve un arreglo de 2 a 4 etiquetas técnicas específicas en español, en minúsculas y SIN tildes innecesarias, que detallen el subtema real del artículo (ej. en suelos: ["salinidad", "estres hidrico", "materia organica"]; en fitomejoramiento: ["gwas", "tolerancia al calor", "seleccion genomica"]).
7. Para `datos_grafico`:
   - Objeto OPCIONAL: devuelve `null` si el abstract NO reporta una comparación cuantitativa clara con al menos 2 valores numéricos comparables.
   - SOLO cuando el abstract mencione cifras comparables reales entre tratamientos, dosis, variedades o testigo vs. tratamiento (en la misma unidad), devuelve:
     {{"titulo": "Título corto del indicador (máx. 60 caracteres)", "unidad": "%, t/ha, °C, kg/ha, etc.", "barras": [{{"etiqueta": "Control", "valor": 10.5}}, {{"etiqueta": "Tratamiento A", "valor": 14.2}}]}}
   - Incluye mínimo 2 y máximo 5 barras con valores numéricos REALES presentes literalmente en el abstract. NUNCA inventes, estimes ni interpoles cifras.
8. Para `cultivos_relacionados`:
   - Devuelve una lista de etiquetas SEPARADAS en minúsculas (NO combines cultivo y grupo con paréntesis ni dos puntos en el mismo elemento).
   - Incluye cada cultivo específico mencionado en español (p. ej. "papa", "trigo", "tomate", "citricos", "arandano", "soya", "cafe") como elemento individual, seguido de su grupo amplio como otro elemento individual usando EXCLUSIVAMENTE estos grupos cuando apliquen:
     {", ".join(f'"{g}"' for g in ALLOWED_CROP_GROUPS)}
   - Ejemplo válido: ["trigo", "cereales y granos"] o ["citricos", "frutales y berries"].
   - No inventes otros nombres de grupo.
   - Si el estudio es transversal o no se enfoca en cultivos específicos, devuelve exactamente ["general"].
9. Para `tipo_estudio`:
   - Usa exactamente "investigacion" si presenta experimentos, ensayos de campo/laboratorio, análisis genómicos/observacionales o modelos con datos propios.
   - Usa exactamente "revision" si es un artículo de revisión bibliográfica, estado del arte o metaanálisis.
10. Para `entorno_ensayo`:
   - Usa EXCLUSIVAMENTE uno de estos 6 valores exactos: "campo", "invernadero", "maceta", "laboratorio", "simulacion" o "revision/mixto".
   - Usa "revision/mixto" para revisiones o estudios que combinan múltiples entornos (p. ej. laboratorio + campo o invernadero + campo).
11. Para `microtemas`:
   - Devuelve una lista de 1 a 3 etiquetas temáticas finas en minúsculas y en español que describan el foco técnico específico del paper (p. ej. ["salinidad", "estres hidrico"], ["resistencia biotica", "gwas"], ["acidez", "erosion"], ["plagas emergentes", "resistencia a fungicidas"]).
12. Para `problema_real`: explica en 1 a 2 líneas qué problema productivo o agronómico busca resolver el estudio.
13. Para `jugada_experimental`: resume qué tratamientos probaron y bajo qué condiciones (campo, invernadero, maceta, laboratorio, simulación, etc.) según lo que indique el abstract.
14. Para `dato_duro`: extrae UNA SOLA cifra o porcentaje que aparezca LITERALMENTE en el abstract, redactada 100% en español con contexto muy breve (p. ej. "reducción de 24.5% en incidencia de enfermedad" o "rendimiento máximo de 5905.50 kg/ha"). No incluyas dos cifras distintas ni texto en inglés. Si el abstract no contiene ninguna cifra ni porcentaje de resultado, escribe exactamente: "sin cifra en el abstract".
15. Para `pregunta_criterio`: formula 1 pregunta corta de criterio agronómico que invite a evaluar críticamente el hallazgo o el diseño experimental.
16. Para `opinion_ia_limitaciones`: escribe 1 a 2 líneas sobre límites prácticos para llevar esto a campo real (escala, clima, costos, mano de obra o diseño), aclarando explícitamente que se trata de una lectura crítica externa y no de un dato del paper (por ejemplo, iniciando con "Lectura crítica externa (no es dato del paper): ...").
"""


def _strip_accents(text: str) -> str:
    normalized = unicodedata.normalize("NFKD", text)
    return "".join(ch for ch in normalized if not unicodedata.combining(ch))


class BarraGraficoGemini(BaseModel):
    """Una barra numérica real para el mini gráfico comparativo del abstract."""

    etiqueta: str = Field(
        description="Nombre corto del tratamiento, dosis, variedad o testigo (máx. 36 caracteres)."
    )
    valor: float = Field(
        description="Valor numérico real presente literalmente en el abstract."
    )


class DatosGraficoGemini(BaseModel):
    """Mini gráfico opcional cuando el abstract reporta cifras comparables claras."""

    titulo: str = Field(
        description="Título corto del indicador comparado (máx. 60 caracteres)."
    )
    unidad: str = Field(
        description="Unidad de medida del indicador (%, t/ha, °C, kg/ha, mg/kg, etc.)."
    )
    barras: list[BarraGraficoGemini] = Field(
        description="Entre 2 y 5 barras con valores numéricos reales presentes en el abstract."
    )


class TarjetaGemini(BaseModel):
    """Esquema JSON estricto que debe devolver Gemini para cada paper del lote."""

    indice: int = Field(
        description="Número entero (1..N) que identifica el artículo dentro del lote."
    )
    es_pertinente: bool = Field(
        description=(
            "True si el estudio es pertinente para agronomía/ciencias vegetales/suelos; "
            "False si trata principalmente de animales, veterinaria, medicina humana o "
            "química sin aplicación vegetal/agronómica."
        )
    )
    titulo_es: str = Field(
        description="Traducción natural al español del título original del artículo."
    )
    cultivo: str = Field(
        description=(
            "Cultivo o sistema principal normalizado en español (ej. 'Maíz', 'Papa', "
            "'Tomate', 'Trigo', 'Arroz', 'Soya', 'Vid', 'Cítricos', 'Hortalizas', "
            "'Frutales', 'Leguminosas', 'Pasturas', 'Suelo / Ecosistema', 'General')."
        )
    )
    entorno: Literal[
        "Campo abierto",
        "Invernadero / Protegido",
        "Laboratorio / Cámara",
        "Modelamiento / Revisión",
        "No especificado",
    ] = Field(
        description=(
            "Entorno controlado del estudio: 'Campo abierto', 'Invernadero / Protegido', "
            "'Laboratorio / Cámara', 'Modelamiento / Revisión' o 'No especificado'."
        )
    )
    microetiquetas: list[str] = Field(
        description=(
            "De 2 a 4 etiquetas técnicas específicas en español, en minúsculas y sin tildes "
            "(ej. ['salinidad', 'estres hidrico', 'materia organica'])."
        )
    )
    datos_grafico: DatosGraficoGemini | None = Field(
        default=None,
        description=(
            "Objeto opcional con 2 a 5 barras numéricas reales presentes en el abstract si "
            "reporta una comparación cuantitativa clara; null en caso contrario."
        ),
    )
    cultivos_relacionados: list[str] = Field(
        description=(
            "Lista en minúsculas con cultivos específicos mencionados y su grupo amplio "
            "(solo entre: 'tuberosas y raices', 'cereales y granos', 'frutales y berries', "
            "'hortalizas', 'leguminosas', 'industriales y agroexportacion'), o ['general'] "
            "si es transversal."
        )
    )
    tipo_estudio: Literal["investigacion", "revision"] = Field(
        description="Tipo de artículo: 'investigacion' o 'revision'."
    )
    entorno_ensayo: Literal[
        "campo",
        "invernadero",
        "maceta",
        "laboratorio",
        "simulacion",
        "revision/mixto",
    ] = Field(
        description=(
            "Entorno principal del estudio: 'campo', 'invernadero', 'maceta', "
            "'laboratorio', 'simulacion' o 'revision/mixto'."
        )
    )
    microtemas: list[str] = Field(
        description=(
            "Lista de 1 a 3 etiquetas temáticas finas en minúsculas en español "
            "(ej. ['salinidad', 'estres hidrico'], ['resistencia biotica', 'gwas'])."
        )
    )
    problema_real: str = Field(
        description="Qué problema productivo o agronómico busca resolver (1-2 líneas)."
    )
    jugada_experimental: str = Field(
        description=(
            "Qué tratamientos probaron y bajo qué condiciones (campo, invernadero, "
            "maceta, laboratorio, simulación)."
        )
    )
    dato_duro: str = Field(
        description=(
            "UNA sola cifra o porcentaje que aparezca literalmente en el abstract, "
            "redactada en español; si no hay cifras, escribir exactamente "
            "'sin cifra en el abstract'."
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
        return re.sub(r"\s+", " ", str(value or "")).strip()

    @field_validator("cultivo", mode="before")
    @classmethod
    def _normalize_cultivo(cls, value: Any) -> str:
        clean = re.sub(r"\s+", " ", str(value or "")).strip()
        if not clean:
            return "General"
        key = _strip_accents(clean).lower()
        if key in CANONICAL_CROPS_MAP:
            return CANONICAL_CROPS_MAP[key]
        if len(clean) > 40:
            clean = clean[:40].strip()
        return clean[0].upper() + clean[1:] if clean else "General"

    @field_validator("entorno", mode="before")
    @classmethod
    def _normalize_entorno_v4(cls, value: Any) -> str:
        clean = re.sub(r"\s+", " ", str(value or "")).strip()
        if clean in ALLOWED_ENTORNOS:
            return clean
        raw = _strip_accents(clean).lower()
        if not raw or "no especif" in raw or "desconoc" in raw or raw == "n/a":
            return "No especificado"
        if "invernader" in raw or "proteg" in raw or "greenhouse" in raw or "macet" in raw:
            return "Invernadero / Protegido"
        if "laborat" in raw or "camara" in raw or "in vitro" in raw or "growth chamber" in raw:
            return "Laboratorio / Cámara"
        if "model" in raw or "revis" in raw or "simul" in raw or "meta" in raw or "teledetec" in raw:
            return "Modelamiento / Revisión"
        if "campo" in raw or "field" in raw or "parcel" in raw or "abierto" in raw:
            return "Campo abierto"
        return "No especificado"

    @field_validator("microetiquetas", mode="before")
    @classmethod
    def _normalize_microetiquetas(cls, value: Any) -> list[str]:
        if isinstance(value, str):
            raw_items = [part.strip() for part in value.split(",") if part.strip()]
        elif isinstance(value, list):
            raw_items = value
        else:
            raw_items = []

        cleaned: list[str] = []
        seen: set[str] = set()
        for item in raw_items:
            token = _strip_accents(re.sub(r"\s+", " ", str(item or "")).strip().lower())
            token = token.lstrip("#").strip()
            if token and token not in seen:
                cleaned.append(token[:40])
                seen.add(token)
            if len(cleaned) >= 4:
                break
        return cleaned

    @field_validator("datos_grafico", mode="before")
    @classmethod
    def _normalize_datos_grafico(cls, value: Any) -> Any:
        if value is None or value == "" or value == {}:
            return None
        if isinstance(value, DatosGraficoGemini):
            raw = value.model_dump()
        elif isinstance(value, dict):
            raw = value
        else:
            return None

        titulo = re.sub(r"\s+", " ", str(raw.get("titulo") or "")).strip()[:60]
        unidad = re.sub(r"\s+", " ", str(raw.get("unidad") or "")).strip()[:24]
        raw_bars = raw.get("barras")
        if not titulo or not isinstance(raw_bars, list):
            return None

        valid_bars: list[dict[str, Any]] = []
        for item in raw_bars:
            if not isinstance(item, dict):
                continue
            etiqueta = re.sub(r"\s+", " ", str(item.get("etiqueta") or "")).strip()[:36]
            val_raw = item.get("valor")
            if not etiqueta or val_raw is None or isinstance(val_raw, bool):
                continue
            try:
                if isinstance(val_raw, str):
                    val_num = float(val_raw.replace(",", ".").strip())
                else:
                    val_num = float(val_raw)
            except (TypeError, ValueError):
                continue
            if not math.isfinite(val_num):
                continue
            valid_bars.append({"etiqueta": etiqueta, "valor": round(val_num, 4)})
            if len(valid_bars) >= 5:
                break

        if len(valid_bars) < 2:
            return None

        return {
            "titulo": titulo,
            "unidad": unidad,
            "barras": valid_bars,
        }

    @field_validator("tipo_estudio", mode="before")
    @classmethod
    def _normalize_study_type(cls, value: Any) -> str:
        raw = _strip_accents(re.sub(r"\s+", " ", str(value or "")).strip().lower())
        if "revis" in raw or "review" in raw or "meta" in raw:
            return "revision"
        if "investig" in raw or "research" in raw or "experim" in raw:
            return "investigacion"
        return raw

    @field_validator("entorno_ensayo", mode="before")
    @classmethod
    def _normalize_environment(cls, value: Any) -> str:
        raw = _strip_accents(re.sub(r"\s+", " ", str(value or "")).strip().lower())
        if raw in ALLOWED_TRIAL_ENVIRONMENTS:
            return raw
        if "mixto" in raw or "revis" in raw or "/" in raw:
            return "revision/mixto"
        if "invernader" in raw or "greenhouse" in raw:
            return "invernadero"
        if "macet" in raw or "pot" in raw:
            return "maceta"
        if "simul" in raw or "model" in raw or "teledetec" in raw:
            return "simulacion"
        if "laborat" in raw or "in vitro" in raw or "camara" in raw:
            return "laboratorio"
        if "campo" in raw or "field" in raw or "parcel" in raw:
            return "campo"
        return "revision/mixto"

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

    @field_validator("microtemas", mode="before")
    @classmethod
    def _normalize_microtemas(cls, value: Any) -> list[str]:
        if isinstance(value, str):
            raw_items = [part.strip() for part in value.split(",") if part.strip()]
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
            if len(cleaned) >= 3:
                break

        if not cleaned:
            return ["agronomia aplicada"]
        return cleaned

    @model_validator(mode="after")
    def _validate_required_fields_for_pertinent(self) -> "TarjetaGemini":
        required_text_fields = (
            "titulo_es",
            "problema_real",
            "jugada_experimental",
            "dato_duro",
            "pregunta_criterio",
            "opinion_ia_limitaciones",
        )
        if self.es_pertinente:
            for field_name in required_text_fields:
                if not getattr(self, field_name):
                    raise ValueError(
                        f"El campo '{field_name}' no puede estar vacío en una tarjeta pertinente."
                    )
            if len(self.microetiquetas) < 2:
                seen = set(self.microetiquetas)
                for mt in self.microtemas:
                    tok = _strip_accents(mt).lower().strip()
                    if tok and tok not in seen:
                        self.microetiquetas.append(tok)
                        seen.add(tok)
                    if len(self.microetiquetas) >= 2:
                        break
                if not self.microetiquetas:
                    self.microetiquetas = ["agronomia aplicada", "manejo de cultivos"]
        else:
            for field_name in required_text_fields:
                if not getattr(self, field_name):
                    setattr(self, field_name, "no aplica")
            self.datos_grafico = None
            if not self.microetiquetas:
                self.microetiquetas = ["no aplica"]
        return self


class LoteTarjetasGemini(BaseModel):
    """Contenedor Pydantic para procesar lotes de artículos en una sola llamada a Gemini."""

    tarjetas: list[TarjetaGemini] = Field(
        description="Lista con exactamente una TarjetaGemini por cada artículo recibido en el lote."
    )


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
    return (
        code == 429
        or "429" in message
        or "RESOURCE_EXHAUSTED" in status
        or "RESOURCE_EXHAUSTED" in message
    )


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


def _build_batch_prompt(articles: list[dict[str, Any]]) -> str:
    """Construye el prompt estructurado para un lote de hasta 5 artículos."""
    blocks: list[str] = [
        f"Procesa el siguiente lote de {len(articles)} artículos científicos y devuelve "
        f"exactamente {len(articles)} tarjetas en `tarjetas`, respetando el campo `indice` (1..{len(articles)})."
    ]
    for idx, art in enumerate(articles, start=1):
        blocks.append(
            f"\n--- ARTÍCULO {idx} ---\n"
            f"indice: {idx}\n"
            f"Área asignada: {art['area']}\n"
            f"Revista: {art['revista']}\n"
            f"Título original: {art['titulo']}\n"
            f"Abstract: {art['abstract']}"
        )
    return "\n".join(blocks)


def _align_batch_cards(
    articles: list[dict[str, Any]],
    cards: list[TarjetaGemini],
) -> list[TarjetaGemini | None]:
    """Alinea las tarjetas devueltas por Gemini con los artículos de entrada por `indice`."""
    expected = len(articles)
    by_index: dict[int, TarjetaGemini] = {}
    for card in cards:
        if 1 <= card.indice <= expected and card.indice not in by_index:
            by_index[card.indice] = card

    if len(by_index) == expected:
        return [by_index[i] for i in range(1, expected + 1)]

    # Fallback posicional solo si Gemini devolvió la cantidad exacta pero alteró los índices.
    if len(cards) == expected and len(by_index) < expected:
        return list(cards)

    return [by_index.get(i) for i in range(1, expected + 1)]


def generate_batch_with_gemini(
    client: genai.Client,
    articles: list[dict[str, Any]],
    model_name: str = GEMINI_MODEL,
) -> tuple[list[TarjetaGemini | None], str]:
    """Envía un lote de artículos (máx. 5) a Gemini y devuelve (tarjetas_alineadas, modelo_usado).

    Aplica backoff exponencial ante 429/5xx y fallback controlado ante 404.
    """
    user_prompt = _build_batch_prompt(articles)

    config = genai_types.GenerateContentConfig(
        system_instruction=SYSTEM_INSTRUCTION,
        temperature=0.2,
        response_mime_type="application/json",
        response_schema=LoteTarjetasGemini,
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
                if isinstance(parsed, LoteTarjetasGemini):
                    batch_obj = parsed
                else:
                    raw_text = (response.text or "").strip()
                    if not raw_text:
                        raise ValueError("Gemini devolvió una respuesta vacía.")
                    batch_obj = LoteTarjetasGemini.model_validate_json(raw_text)

                if not batch_obj.tarjetas:
                    raise ValueError("Gemini devolvió un lote vacío de tarjetas.")

                aligned = _align_batch_cards(articles, batch_obj.tarjetas)
                return aligned, current_model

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
    """Combina los metadatos reales de OpenAlex (v1-v4) con los campos de Gemini."""
    return {
        # Metadatos reales de OpenAlex
        "id_openalex": article["openalex_id"],
        "pmcid": article.get("pmcid", ""),
        "area": article["area"],
        "titulo_original": article["titulo"],
        "revista": article["revista"],
        "anio": article["anio"],
        "autores": article["autores"],
        "doi": article["doi"],
        "enlace_abierto": article["enlace_abierto"],
        "url_pdf": article.get("url_pdf", ""),
        "licencia": article.get("licencia", ""),
        "idioma": article.get("idioma", ""),
        "paises": list(article.get("paises") or []),
        "es_latam": bool(article.get("es_latam", False)),
        "abstract_original": article["abstract"],
        "en_doaj": bool(article["is_in_doaj"]),
        # Campos estructurados generados por Gemini (v1 + v2 + v4)
        "es_pertinente": bool(gemini_card.es_pertinente),
        "titulo_es": gemini_card.titulo_es,
        "cultivo": gemini_card.cultivo,
        "entorno": gemini_card.entorno,
        "microetiquetas": gemini_card.microetiquetas,
        "datos_grafico": (
            gemini_card.datos_grafico.model_dump()
            if gemini_card.datos_grafico is not None
            else None
        ),
        "cultivos_relacionados": gemini_card.cultivos_relacionados,
        "tipo_estudio": gemini_card.tipo_estudio,
        "entorno_ensayo": gemini_card.entorno_ensayo,
        "microtemas": gemini_card.microtemas,
        "problema_real": gemini_card.problema_real,
        "jugada_experimental": gemini_card.jugada_experimental,
        "dato_duro": gemini_card.dato_duro,
        "pregunta_criterio": gemini_card.pregunta_criterio,
        "opinion_ia_limitaciones": gemini_card.opinion_ia_limitaciones,
        "material_visual": None,
        "url_audio": "",
    }


def _chunk_list(items: list[Any], size: int) -> list[list[Any]]:
    return [items[i : i + size] for i in range(0, len(items), size)]


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Genera las tarjetas diarias de Agrexandria (OpenAlex + Gemini con batching)."
    )
    parser.add_argument(
        "--prueba",
        action="store_true",
        help=(
            "Modo prueba rápido: valida 5 áreas críticas (incluyendo Fitomejoramiento, "
            "Ecofisiología y Fitopatología) con 2 tarjetas por área (10 tarjetas, 2 lotes de 5) "
            "sin sobrescribir data/hoy.json, data/archivo/, data/historial.json ni data/indice.json."
        ),
    )
    parser.add_argument(
        "--modelo",
        default=None,
        help=(
            f"Modelo Gemini a usar (por defecto: variable GEMINI_MODEL o '{GEMINI_MODEL}', "
            f"con fallback automático ante 404)."
        ),
    )
    parser.add_argument(
        "--sin-audio",
        action="store_true",
        help="Omite la generación de audios neuronales (Edge TTS) y deja url_audio vacío.",
    )
    parser.add_argument(
        "--sin-visuales",
        action="store_true",
        help="Omite la consulta de tablas y figuras abiertas en Europe PMC (material_visual=null).",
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

    if args.prueba:
        selected_areas = [
            (key, AGRONOMY_AREAS[key])
            for key in TEST_CRITICAL_AREA_KEYS
            if key in AGRONOMY_AREAS
        ]
        articles_per_area = ARTICLES_PER_AREA_TEST
        candidates_per_area = CANDIDATES_PER_AREA_TEST
        mode_label = (
            f"PRUEBA ({len(selected_areas)} áreas críticas x {articles_per_area} tarjetas "
            f"= {len(selected_areas) * articles_per_area} tarjetas, reserva={candidates_per_area}/área)"
        )
    else:
        selected_areas = list(AGRONOMY_AREAS.items())
        articles_per_area = ARTICLES_PER_AREA_FULL
        candidates_per_area = CANDIDATES_PER_AREA_FULL
        mode_label = (
            f"COMPLETO ({len(selected_areas)} áreas x {articles_per_area} tarjetas "
            f"= {len(selected_areas) * articles_per_area} tarjetas, reserva={candidates_per_area}/área)"
        )

    target_total = len(selected_areas) * articles_per_area
    print(f"Iniciando generación diaria Agrexandria [{today_str}] - Modo {mode_label}\n")

    # Paso 1: Extraer candidatos válidos (con margen de reserva) desde OpenAlex (Capa 1 + Capa 2).
    queue_by_area: dict[str, list[dict[str, Any]]] = {}
    accepted_by_area: dict[str, list[dict[str, Any]]] = {
        cfg["nombre"]: [] for _, cfg in selected_areas
    }
    area_failures: dict[str, list[str]] = {}
    total_candidates = 0
    total_capa2_discarded = 0

    with build_http_session() as session:
        for area_key, area_cfg in selected_areas:
            area_name = area_cfg["nombre"]
            area_stats = {"capa2_descartados": 0}
            try:
                found, used_fallback = fetch_articles_for_area(
                    session=session,
                    api_key=openalex_api_key,
                    area_key=area_key,
                    area_cfg=area_cfg,
                    from_date=from_date,
                    count=candidates_per_area,
                    exclude_ids=known_ids,
                    exclude_dois=known_dois,
                    stats=area_stats,
                )
                queue_by_area[area_name] = list(found)
                total_candidates += len(found)
                total_capa2_discarded += area_stats["capa2_descartados"]

                status_extra = " (con fallback sin DOAJ)" if used_fallback else " (DOAJ)"
                capa2_note = (
                    f", Capa 2 descartados={area_stats['capa2_descartados']}"
                    if area_stats["capa2_descartados"]
                    else ""
                )
                print(
                    f"[OpenAlex] {area_name}: {len(found)}/{candidates_per_area} "
                    f"candidatos{status_extra}{capa2_note}"
                )
                if len(found) < articles_per_area:
                    area_failures.setdefault(area_name, []).append(
                        f"OpenAlex devolvió solo {len(found)} candidatos (meta: {articles_per_area} válidas)"
                    )
            except requests.RequestException as exc:
                safe_msg = sanitize_error_message(exc)
                queue_by_area[area_name] = []
                print(f"[ERROR OpenAlex] {area_name}: {safe_msg}")
                area_failures.setdefault(area_name, []).append(
                    f"Error consultando OpenAlex: {safe_msg}"
                )

    active_model = (args.modelo or os.environ.get("GEMINI_MODEL") or GEMINI_MODEL).strip()
    print(
        f"\nExtracción OpenAlex finalizada: {total_candidates} candidatos listos "
        f"(meta: {target_total} tarjetas válidas; Capa 2 descartados: {total_capa2_discarded}). "
        f"Procesando en lotes de {GEMINI_BATCH_SIZE} con Gemini ({active_model})...\n"
    )

    # Paso 2: Procesar en lotes de 5 artículos con Gemini (Capa 3 + reposición con reservas).
    capa3_rejected: list[tuple[str, str]] = []
    gemini_calls = 0
    round_num = 0

    if total_candidates > 0:
        client = genai.Client(api_key=gemini_api_key)

        while True:
            round_items: list[dict[str, Any]] = []
            for _, area_cfg in selected_areas:
                area_name = area_cfg["nombre"]
                missing = articles_per_area - len(accepted_by_area[area_name])
                if missing <= 0:
                    continue
                area_queue = queue_by_area.get(area_name, [])
                take = min(missing, len(area_queue))
                if take > 0:
                    round_items.extend(area_queue[:take])
                    del area_queue[:take]

            if not round_items:
                break

            round_num += 1
            batches = _chunk_list(round_items, GEMINI_BATCH_SIZE)
            round_label = "Principal" if round_num == 1 else f"Reposición #{round_num - 1}"
            print(
                f"--- Ronda {round_num} ({round_label}): "
                f"{len(round_items)} artículos en {len(batches)} lote(s) de hasta {GEMINI_BATCH_SIZE} ---"
            )

            for batch_idx, batch in enumerate(batches, start=1):
                if gemini_calls > 0:
                    time.sleep(GEMINI_CALL_DELAY_SECONDS)

                areas_in_batch = ", ".join(dict.fromkeys(art["area"] for art in batch))
                print(
                    f"[Gemini Lote {batch_idx:02d}/{len(batches):02d} | Llamada #{gemini_calls + 1}] "
                    f"{len(batch)} artículos ({areas_in_batch})"
                )

                try:
                    aligned_cards, active_model = generate_batch_with_gemini(
                        client=client,
                        articles=batch,
                        model_name=active_model,
                    )
                    gemini_calls += 1

                    for art, gemini_card in zip(batch, aligned_cards):
                        area_name = art["area"]
                        short_title = art["titulo"][:72] + (
                            "..." if len(art["titulo"]) > 72 else ""
                        )
                        if gemini_card is None:
                            print(
                                f"  [AVISO] Gemini omitió tarjeta en lote para ({area_name}) {short_title}"
                            )
                            area_failures.setdefault(area_name, []).append(
                                f"Gemini omitió tarjeta en lote para '{short_title}'"
                            )
                            continue

                        if not gemini_card.es_pertinente:
                            capa3_rejected.append((area_name, art["titulo"]))
                            print(
                                f"  [CAPA 3 DESCARTADO] ({area_name}) {short_title}"
                            )
                            continue

                        combined = build_combined_card(art, gemini_card)
                        accepted_by_area[area_name].append(combined)

                except Exception as exc:
                    gemini_calls += 1
                    safe_msg = sanitize_error_message(exc)
                    print(f"  [ERROR Gemini Lote] No se pudo procesar el lote: {safe_msg}")
                    for art in batch:
                        area_name = art["area"]
                        short_title = art["titulo"][:60]
                        area_failures.setdefault(area_name, []).append(
                            f"Error en lote Gemini para '{short_title}': {safe_msg}"
                        )

    # Ensamblar tarjetas finales respetando el orden canónico de las áreas.
    tarjetas: list[dict[str, Any]] = []
    new_history_entries: list[dict[str, str]] = []
    for _, area_cfg in selected_areas:
        area_name = area_cfg["nombre"]
        area_cards = accepted_by_area[area_name][:articles_per_area]
        for card in area_cards:
            tarjetas.append(card)
            new_history_entries.append(
                {
                    "id_openalex": card["id_openalex"],
                    "doi": card["doi"],
                    "fecha": today_str,
                }
            )

    # Paso 2.4: Extraer tablas y figuras abiertas desde Europe PMC (costo $0, sin API key).
    visuals_summary: dict[str, Any] | None = None
    if tarjetas:
        if args.sin_visuales:
            print("\n[Visuales Europe PMC] Omitido por bandera --sin-visuales (material_visual=null).")
            for card in tarjetas:
                card["material_visual"] = None
        else:
            visuals_summary = enrich_cards_with_visuals(tarjetas)

    # Paso 2.5: Generar audios neuronales (Edge TTS -> Supabase Storage) antes de guardar JSON.
    audio_summary: dict[str, Any] | None = None
    if tarjetas:
        if args.sin_audio:
            print("\n[Audio Neuronal] Omitido por bandera --sin-audio (url_audio='').")
            for card in tarjetas:
                card["url_audio"] = ""
        else:
            audio_summary = generate_audio_for_cards(
                tarjetas,
                today_str,
                test_mode=bool(args.prueba),
                verify_urls=bool(args.prueba),
                cleanup_test_files=True,
                rotate_old_batches=not args.prueba,
            )

    # Paso 3: Guardar JSON del día, copia histórica y actualizar historial solo en ejecución real.
    index_summary: dict[str, Any] | None = None
    archive_path: Path | None = None
    if tarjetas and not args.prueba:
        daily_payload = {
            "fecha_generacion": today_str,
            "tarjetas": tarjetas,
        }
        archive_path = ARCHIVE_DIR / f"{today_str}.json"
        save_json_file(HOY_PATH, daily_payload)
        save_json_file(archive_path, daily_payload)

        updated_history = history_entries + new_history_entries
        save_json_file(HISTORIAL_PATH, updated_history)

        index_summary = build_index(archive_dir=ARCHIVE_DIR, output_path=INDICE_PATH)
    elif not tarjetas:
        print(
            "\n[ADVERTENCIA] No se generó ninguna tarjeta válida; no se actualizó el historial."
        )

    # Paso 4: Resumen final claro en consola.
    sep = "=" * 84
    charts_count = sum(1 for c in tarjetas if c.get("datos_grafico"))
    print(f"\n{sep}")
    print(f"RESUMEN DE GENERACIÓN DIARIA - AGREXANDRIA ({today_str})")
    print(sep)
    print(f"Modelo utilizado:     {active_model}")
    print(f"Llamadas a Gemini:    {gemini_calls} (lotes de hasta {GEMINI_BATCH_SIZE})")
    print(f"Tarjetas generadas:   {len(tarjetas)} / {target_total}")
    print(f"Mini gráficos SVG:    {charts_count} / {len(tarjetas)} tarjetas con datos_grafico")
    print(f"Capa 2 descartados:   {total_capa2_discarded} (lista negra Python)")
    print(f"Capa 3 descartados:   {len(capa3_rejected)} (es_pertinente=false en Gemini)")
    if args.sin_visuales:
        print("Visuales Europe PMC:  Omitido (--sin-visuales)")
    elif visuals_summary is not None:
        print(
            f"Visuales Europe PMC:  {visuals_summary.get('with_visuals', 0)}/"
            f"{visuals_summary.get('total', 0)} tarjetas "
            f"(tablas: {visuals_summary.get('total_tables', 0)}, "
            f"figuras: {visuals_summary.get('total_figures', 0)}, "
            f"miniaturas válidas: {visuals_summary.get('valid_images', 0)}, "
            f"{visuals_summary.get('elapsed_seconds', 0):.1f}s)"
        )
    if args.sin_audio:
        print("Audio neuronal:       Omitido (--sin-audio)")
    elif audio_summary is not None:
        audio_mode = "prueba (2 tarjetas)" if audio_summary.get("test_mode") else "lote completo"
        print(
            f"Audio neuronal:       {audio_summary.get('uploaded_count', 0)}/"
            f"{audio_summary.get('target_count', 0)} subidos "
            f"(generados: {audio_summary.get('generated_count', 0)}, "
            f"fallidos: {audio_summary.get('failed_count', 0)}, {audio_mode}, "
            f"{audio_summary.get('elapsed_seconds', 0):.1f}s)"
        )
    print()

    for _, cfg in selected_areas:
        area_name = cfg["nombre"]
        cnt = len(accepted_by_area.get(area_name, []))
        mark = "OK" if cnt >= articles_per_area else "INCOMPLETA/FALLO"
        print(f"  - {area_name:<42} {cnt}/{articles_per_area}  [{mark}]")

    if capa3_rejected:
        print("\nDescartes en Capa 3 (Gemini es_pertinente=false):")
        for area_name, title in capa3_rejected:
            print(f"  * [{area_name}] {title[:90]}")

    if area_failures:
        print("\nÁreas con incidencias o fallos:")
        for area_name, messages in area_failures.items():
            for msg in messages:
                print(f"  * {area_name}: {msg}")
    else:
        print("\nSin fallos en ninguna área.")

    if args.prueba and tarjetas:
        print("\nModo --prueba: NO se modificaron data/hoy.json, data/archivo/, historial.json ni indice.json.")
        print("Verificación de campos v4.0 en tarjetas generadas:")
        for idx, card in enumerate(tarjetas, start=1):
            dg = card.get("datos_grafico")
            mv = card.get("material_visual")
            dg_info = (
                f"{dg['titulo']} ({len(dg['barras'])} barras, {dg.get('unidad', '')})"
                if isinstance(dg, dict)
                else "null"
            )
            mv_info = (
                f"{mv['pmcid']} ({len(mv.get('tablas') or [])}T / {len(mv.get('figuras') or [])}F)"
                if isinstance(mv, dict)
                else "null"
            )
            print(
                f"  [{idx:02d}] cultivo={card.get('cultivo')!r} | entorno={card.get('entorno')!r} | "
                f"microetiquetas={card.get('microetiquetas')!r}"
            )
            print(
                f"       datos_grafico={dg_info} | material_visual={mv_info}"
            )
    elif tarjetas and archive_path is not None:
        print("\nArchivos guardados:")
        print(f"  - {HOY_PATH.relative_to(PROJECT_ROOT)}")
        print(f"  - {archive_path.relative_to(PROJECT_ROOT)}")
        print(
            f"  - {HISTORIAL_PATH.relative_to(PROJECT_ROOT)} "
            f"(+{len(new_history_entries)} nuevos registros)"
        )
        if index_summary is not None:
            print(
                f"  - {INDICE_PATH.relative_to(PROJECT_ROOT)} "
                f"({index_summary['total_articulos']} artículos en "
                f"{index_summary['dias_leidos']} días, {index_summary['tamano_kb']:.1f} KB)"
            )
    print(sep)


if __name__ == "__main__":
    main()
