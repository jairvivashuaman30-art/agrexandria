"""Extracción de artículos científicos recientes de agronomía desde OpenAlex.

Motor de extracción v2 del proyecto "Agrexandria":
- Consulta el endpoint Works de OpenAlex usando OPENALEX_API_KEY desde .env.
- Filtra artículos de acceso abierto (is_oa:true), tipo article, publicados en los
  últimos 12 meses y en revistas indexadas en DOAJ (con fallback controlado).
- Mapea 15 áreas agronómicas exactas a IDs reales de topics de OpenAlex
  (verificados directamente contra /topics y /subfields) exigiendo coincidencia
  en primary_topic.
- Implementa las Capas 1 y 2 del blindaje anti-ruido:
  * Capa 1 (OpenAlex): exige primary_topic agronómico y excluye explícitamente
    Veterinaria (field 34), Medicina (field 27), Ciencia Animal/Zootecnia
    (subfield 1103) y Ciencias Acuáticas (subfield 1104).
  * Capa 2 (Python): lista negra de términos en revista o título para descartar
    intrusos antes de llamar a Gemini.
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

# Capa 1 del blindaje anti-ruido en OpenAlex:
# Excluye Veterinaria (34), Medicina (27), Ciencia Animal/Zootecnia (1103)
# y Ciencias Acuáticas (1104), tanto en primary_topic como en topics asociados.
CAPA1_EXCLUSION_FILTERS: tuple[str, ...] = (
    "primary_topic.field.id:!34",
    "primary_topic.field.id:!27",
    "primary_topic.subfield.id:!1103",
    "primary_topic.subfield.id:!1104",
    "topics.field.id:!34",
    "topics.field.id:!27",
    "topics.subfield.id:!1103",
    "topics.subfield.id:!1104",
)

# Capa 2 del blindaje anti-ruido en Python:
# Lista negra de términos (con límites de palabra para evitar falsos positivos
# como "cowpea", "goatgrass", "pigment", "medicinal" o "milk stage") evaluada
# sobre el nombre de la revista y el título antes de invocar a Gemini.
CAPA2_BLACKLIST_TERMS: tuple[tuple[str, str], ...] = (
    ("veterinary", r"\bveterinar[a-z\u00e1\u00e9\u00ed\u00f3\u00fa]*\b"),
    ("animal science", r"\banimal\s+(?:science|production|nutrition|husbandry|health|welfare)\b"),
    ("zootechnics", r"\bzootech\w*\b|\bzootecni\w*\b"),
    ("livestock", r"\blivestock\b|\bganader[i\u00ed]a\b|\bganado\b"),
    ("dairy", r"\bdairy\b|\bmilk\s+(?:yield|production|quality|fat)\b|\blactating\b"),
    ("cattle", r"\bcattle\b|\bbovine\b|\bbovinos?\b|\bheifers?\b|\bcalves\b|\bcalf\b"),
    ("cow", r"\bcows?\b"),
    ("sheep", r"\bsheep\b|\bovine\b|\bovinos?\b"),
    ("goat", r"\bgoats?\b|\bcaprine\b|\bcaprinos?\b"),
    ("poultry", r"\bpoultry\b|\bavicultura\b|\blaying\s+hens?\b|\bchickens?\b"),
    ("swine", r"\bswine\b|\bporcine\b|\bporcinos?\b|\bpigs?\b|\bpiglets?\b"),
    ("broiler", r"\bbroilers?\b"),
    ("rumen", r"\brumen\b|\bruminants?\b|\brumiantes?\b"),
    ("equine", r"\bequine\b|\bhorses?\b"),
    (
        "aquaculture",
        r"\baquaculture\b|\bacuicultura\b|\bfisheries\b|\bfish\s+farming\b"
        r"|\bshrimp\b|\btilapia\b|\bsalmon\b|\bcatfish\b|\btrout\b"
        r"|\bbudidaya\s+perairan\b|\bperikanan\b",
    ),
    ("clinical", r"\bclinical\b|\bcl[i\u00ed]nic[oa]s?\b"),
    ("patient", r"\bpatients?\b|\bpacientes?\b"),
    (
        "medicine",
        r"\bmedicine\b|\bmedical\b|\bhospital\b|\bsurgery\b|\bpediatric\b"
        r"|\boncology\b|\bcarcinoma\b|\btumou?r\b|\bcancer\b|\bdental\b"
        r"|\bpharmacology\b|\bpharmacological\b",
    ),
    ("animal_model", r"\bmice\b|\brats?\b|\bzebrafish\b"),
)

_COMPILED_BLACKLIST: tuple[tuple[str, re.Pattern[str]], ...] = tuple(
    (label, re.compile(pattern, flags=re.IGNORECASE))
    for label, pattern in CAPA2_BLACKLIST_TERMS
)

# Códigos ISO-2 de países de Latinoamérica para clasificación regional (es_latam).
LATAM_COUNTRY_CODES: frozenset[str] = frozenset(
    {
        "PE",
        "CO",
        "MX",
        "CL",
        "AR",
        "BR",
        "EC",
        "BO",
        "UY",
        "PY",
        "VE",
        "CR",
        "PA",
        "GT",
        "HN",
        "SV",
        "NI",
        "DO",
        "CU",
        "PR",
    }
)

# Campos mínimos necesarios para mantener respuestas ligeras y rápidas.
OPENALEX_SELECT_FIELDS = ",".join(
    [
        "id",
        "ids",
        "doi",
        "title",
        "display_name",
        "publication_year",
        "publication_date",
        "language",
        "authorships",
        "primary_location",
        "best_oa_location",
        "locations",
        "open_access",
        "abstract_inverted_index",
        "primary_topic",
    ]
)

# Configuración de las 15 áreas exactas de Agrexandria con IDs reales verificados
# directamente contra los endpoints /topics y /subfields de OpenAlex:
# - topic_ids: filtra por primary_topic.id (separados por | para OR).
# - subfield_ids: alternativa por primary_topic.subfield.id.
# - keywords: usa title_and_abstract.search para acotar cada área con precisión.
AGRONOMY_AREAS: dict[str, dict[str, Any]] = {
    "fitomejoramiento_genetica_cuantitativa": {
        "nombre": "Fitomejoramiento y genética cuantitativa",
        # T11229: Genetics and Plant Breeding (1110)
        # T12115: Genetic and Environmental Crop Studies (1110)
        # T10733: Wheat and Barley Genetics and Pathology (1110)
        # T12828: Plant Genetic and Mutation Studies (1110)
        # T12858: Plant Disease Resistance and Genetics (1110)
        # T12571: Soybean genetics and cultivation (1110)
        # T13008: Agricultural Practices and Plant Genetics (1110)
        "topic_ids": [
            "T11229",
            "T12115",
            "T10733",
            "T12828",
            "T12858",
            "T12571",
            "T13008",
        ],
        "keywords": (
            'breeding OR cultivar OR heritability OR QTL OR "combining ability" '
            'OR heterosis OR "genomic selection" OR "genotype by environment" '
            "OR hybrid OR landrace OR germplasm"
        ),
    },
    "genomica_marcadores_edicion_genica": {
        "nombre": "Genómica, marcadores y edición génica",
        # T10184: Plant Molecular Biology Research (1110)
        # T12856: Transgenic Plants and Applications (1305)
        # T11426: Genetically Modified Organisms Research (1110)
        # T10240: Plant tissue culture and regeneration (1110)
        # T11229: Genetics and Plant Breeding (1110)
        # T10733: Wheat and Barley Genetics and Pathology (1110)
        # T12828: Plant Genetic and Mutation Studies (1110)
        "topic_ids": [
            "T10184",
            "T12856",
            "T11426",
            "T10240",
            "T11229",
            "T10733",
            "T12828",
        ],
        "keywords": (
            'CRISPR OR "gene editing" OR "genome editing" OR GWAS '
            'OR "molecular marker" OR SNP OR transcriptome OR "RNA-seq" '
            'OR transgenic OR "marker-assisted" OR pangenome OR genomics'
        ),
    },
    "ecofisiologia_estres_abiotico": {
        "nombre": "Ecofisiología vegetal y estrés abiótico",
        # T10014: Plant Stress Responses and Tolerance (1110)
        # T12472: Plant responses to water stress (1110)
        # T11760: Plant responses to elevated CO2 (1110)
        # T11268: Light effects on plants (1110)
        # T10266: Plant Water Relations and Carbon Dynamics (2306)
        # T11098: Seed Germination and Physiology (1110)
        "topic_ids": [
            "T10014",
            "T12472",
            "T11760",
            "T11268",
            "T10266",
            "T11098",
        ],
        "keywords": (
            'drought OR salinity OR "heat stress" OR "cold stress" '
            'OR "abiotic stress" OR photosynthesis OR stomatal OR transpiration '
            'OR chlorophyll OR "water deficit" OR "oxidative stress" OR ecophysiology'
        ),
    },
    "fitopatologia_agricola": {
        "nombre": "Fitopatología agrícola",
        # T10825: Plant Pathogens and Fungal Diseases (1110)
        # T10076: Plant-Microbe Interactions and Immunity (1110)
        # T10494: Plant Virus Research Studies (1110)
        # T11578: Plant Pathogenic Bacteria Studies (1110)
        # T11771: Plant Pathogens and Resistance (1110)
        # T12660: Plant Disease Management Techniques (1110)
        # T11179: Nematode management and characterization studies (1110)
        # T11750: Phytoplasmas and Hemiptera pathogens (1110)
        # T13214: Powdery Mildew Fungal Diseases (1110)
        # T12771: Plant pathogens and resistance mechanisms (1110)
        "topic_ids": [
            "T10825",
            "T10076",
            "T10494",
            "T11578",
            "T11771",
            "T12660",
            "T11179",
            "T11750",
            "T13214",
            "T12771",
        ],
        "keywords": (
            "pathogen OR disease OR fungal OR virus OR viral OR bacterial "
            "OR nematode OR blight OR wilt OR rust OR mildew OR rot "
            "OR anthracnose OR Fusarium OR Phytophthora OR phytoplasma"
        ),
    },
    "entomologia_agricola_acaros": {
        "nombre": "Entomología agrícola y ácaros",
        # T10135: Insect-Plant Interactions and Control (1109)
        # T11065: Insect Pest Control Strategies (1110)
        # T12043: Insect behavior and control techniques (1109)
        # T12321: Insect Pheromone Research and Control (1109)
        # T12968: Research on scale insects (1109)
        # T13125: Agricultural pest management studies (1110)
        # T12361: Study of Mite Species (1105)
        "topic_ids": [
            "T10135",
            "T11065",
            "T12043",
            "T12321",
            "T12968",
            "T13125",
            "T12361",
        ],
        "keywords": (
            'pest OR insect OR mite OR "spider mite" OR Tetranychus OR aphid '
            'OR whitefly OR thrips OR weevil OR moth OR caterpillar OR beetle '
            'OR "fruit fly" OR leafhopper OR psyllid OR "scale insect" OR infestation'
        ),
    },
    "control_quimico_resistencia": {
        "nombre": "Control químico y resistencia",
        # T11900: Fungal Plant Pathogen Control (1110)
        # T11641: Insect and Pesticide Research (1109)
        # T10774: Weed Control and Herbicide Applications (1110)
        # T11065: Insect Pest Control Strategies (1110)
        # T10135: Insect-Plant Interactions and Control (1109)
        # T10825: Plant Pathogens and Fungal Diseases (1110)
        # T13125: Agricultural pest management studies (1110)
        "topic_ids": [
            "T11900",
            "T11641",
            "T10774",
            "T11065",
            "T10135",
            "T10825",
            "T13125",
        ],
        "keywords": (
            "fungicide OR insecticide OR acaricide OR nematicide OR pesticide "
            'OR "herbicide resistance" OR "fungicide resistance" '
            'OR "insecticide resistance" OR "resistance management" OR "spray application"'
        ),
    },
    "control_biologico_mip_malezas": {
        "nombre": "Control biológico, MIP y malezas",
        # T11436: Entomopathogenic Microorganisms in Pest Control (1109)
        # T10774: Weed Control and Herbicide Applications (1110)
        # T12701: Biological Control of Invasive Species (1109)
        # T12058: Allelopathy and phytotoxic interactions (1110)
        # T12475: Plant Parasitism and Resistance (1110)
        # T13125: Agricultural pest management studies (1110)
        # T10135: Insect-Plant Interactions and Control (1109)
        # T11900: Fungal Plant Pathogen Control (1110)
        "topic_ids": [
            "T11436",
            "T10774",
            "T12701",
            "T12058",
            "T12475",
            "T13125",
            "T10135",
            "T11900",
        ],
        "keywords": (
            '"biological control" OR biocontrol OR "integrated pest management" '
            "OR IPM OR parasitoid OR predator OR Trichoderma OR Bacillus "
            "OR Beauveria OR Metarhizium OR biopesticide OR weed OR allelopathy"
        ),
    },
    "fertilidad_nutricion_vegetal": {
        "nombre": "Fertilidad y nutrición vegetal",
        # T12294: Agricultural Science and Fertilization (1111)
        # T12310: Crop Yield and Soil Fertility (1102)
        # T11247: Plant nutrient uptake and metabolism (1110)
        # T11418: Plant Micronutrient Interactions and Effects (1110)
        # T11470: Legume Nitrogen Fixing Symbiosis (1110)
        # T12113: Growth and nutrition in plants (1110)
        # T12407: Plant Growth Enhancement Techniques (1110)
        # T12344: Silicon Effects in Agriculture (1110)
        "topic_ids": [
            "T12294",
            "T12310",
            "T11247",
            "T11418",
            "T11470",
            "T12113",
            "T12407",
            "T12344",
        ],
        "keywords": (
            'fertilizer OR fertilization OR "nutrient uptake" '
            'OR "nitrogen use efficiency" OR phosphorus OR potassium '
            'OR micronutrient OR "foliar application" OR fertigation '
            'OR "soil fertility" OR biostimulant OR rhizobium'
        ),
    },
    "fisica_quimica_conservacion_suelos": {
        "nombre": "Física, química y conservación de suelos",
        # T10004: Soil Carbon and Nitrogen Dynamics (1111)
        # T10889: Soil erosion and sediment transport (1111)
        # T12792: Soil Management and Crop Yield (1111)
        # T10770: Soil Geostatistics and Mapping (1111)
        # T13102: Soil and Environmental Studies (1111)
        # T13740: Soil Science and Environmental Management (1111)
        # T14054: Humic Substances and Bio-Organic Studies (1111)
        "topic_ids": [
            "T10004",
            "T10889",
            "T12792",
            "T10770",
            "T13102",
            "T13740",
            "T14054",
        ],
        "keywords": (
            '"soil organic carbon" OR tillage OR compaction OR "soil erosion" '
            'OR "soil acidity" OR "soil salinity" OR "soil structure" '
            'OR aggregate OR biochar OR "soil moisture" OR "cation exchange" '
            'OR "soil conservation" OR "soil pH"'
        ),
    },
    "riego_manejo_hidrico": {
        "nombre": "Riego y manejo hídrico",
        # T11404: Irrigation Practices and Water Management (1111)
        # T10439: Climate change impacts on agriculture (1102)
        # T12472: Plant responses to water stress (1110)
        # T11312: Soil Moisture and Remote Sensing (2305)
        "topic_ids": ["T11404", "T10439", "T12472", "T11312"],
        "keywords": (
            'irrigation OR "drip irrigation" OR "deficit irrigation" '
            'OR evapotranspiration OR "water use efficiency" OR "crop water" '
            'OR "irrigation scheduling" OR fertigation OR "water productivity"'
        ),
    },
    "horticultura": {
        "nombre": "Horticultura",
        # T11745: Potato Plant Research (1106)
        # T11979: Garlic and Onion Studies (1110)
        # T13688: Shallot Cultivation and Analysis (1110)
        # T12093: Greenhouse Technology and Climate Control (1110)
        # T11546: Plant Physiology and Cultivation Studies (1110)
        # T11796: Horticultural and Viticultural Research (1110)
        # T13069: Cocoa and Sweet Potato Agronomy (1108)
        # T12754: Plant Growth and Agriculture Techniques (1111)
        "topic_ids": [
            "T11745",
            "T11979",
            "T13688",
            "T12093",
            "T11546",
            "T11796",
            "T13069",
            "T12754",
        ],
        "keywords": (
            '(horticulture OR vegetable OR tomato OR pepper OR lettuce OR cucumber '
            'OR onion OR garlic OR potato OR "sweet potato" OR cabbage OR broccoli '
            "OR carrot OR eggplant OR melon OR watermelon OR spinach OR greenhouse "
            "OR hydroponic) AND (cultivation OR yield OR growth OR seedling "
            "OR cultivar OR crop OR greenhouse OR field)"
        ),
    },
    "fruticultura": {
        "nombre": "Fruticultura",
        # T11796: Horticultural and Viticultural Research (1110)
        # T11546: Plant Physiology and Cultivation Studies (1110)
        # T12605: Berry genetics and cultivation research (1110)
        # T12795: Banana Cultivation and Research (1110)
        # T12894: Date Palm Research Studies (1110)
        # T12834: Flowering Plant Growth and Cultivation (1110)
        "topic_ids": [
            "T11796",
            "T11546",
            "T12605",
            "T12795",
            "T12894",
            "T12834",
        ],
        "keywords": (
            "orchard OR citrus OR apple OR grapevine OR vineyard OR blueberry "
            "OR strawberry OR avocado OR mango OR peach OR pear OR cherry OR plum "
            "OR banana OR olive OR kiwifruit OR pomegranate OR rootstock OR pruning"
        ),
    },
    "poscosecha_calidad": {
        "nombre": "Poscosecha y calidad",
        # T10473: Postharvest Quality and Shelf Life Management (1110)
        "topic_ids": ["T10473"],
        "keywords": (
            'postharvest OR "shelf life" OR "cold storage" OR ripening '
            'OR "modified atmosphere" OR ethylene OR "chilling injury" '
            'OR "edible coating" OR "fruit quality" OR firmness'
        ),
    },
    "agroecologia_sistemas_sostenibles": {
        "nombre": "Agroecología y sistemas sostenibles",
        # T12896: Sustainable Agricultural Systems Analysis (1102)
        # T12436: Agronomic Practices and Intercropping Systems (1102)
        # T13009: Agroforestry and silvopastoral systems (1107)
        # T10451: Mycorrhizal Fungi and Plant Interactions (1110)
        # T11275: Composting and Vermicomposting Techniques (1111)
        "topic_ids": ["T12896", "T12436", "T13009", "T10451", "T11275"],
        "keywords": (
            'agroecology OR "organic farming" OR "organic agriculture" '
            'OR intercropping OR agroforestry OR "cover crop" '
            'OR "conservation agriculture" OR "regenerative agriculture" '
            'OR "crop rotation" OR compost OR vermicompost OR mycorrhiza'
        ),
    },
    "agricultura_digital_fenotipado": {
        "nombre": "Agricultura digital y fenotipado",
        # T10616: Smart Agriculture and AI (1110)
        # T10111: Remote Sensing in Agriculture (2303)
        # T12201: Agricultural Engineering and Mechanization (2210)
        "topic_ids": ["T10616", "T10111", "T12201"],
        "keywords": (
            '"precision agriculture" OR "smart agriculture" OR phenotyping '
            'OR "high-throughput" OR "remote sensing" OR UAV OR drone '
            'OR hyperspectral OR multispectral OR "deep learning" '
            'OR "computer vision" OR "yield prediction"'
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


def find_blacklist_match(title: str, journal: str) -> str | None:
    """Capa 2 anti-ruido: detecta términos prohibidos en título o nombre de revista."""
    combined = f"{title} || {journal}"
    for label, pattern in _COMPILED_BLACKLIST:
        if pattern.search(combined):
            return label
    return None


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


def extract_pdf_url(work: dict[str, Any]) -> str:
    """Obtiene el enlace directo al PDF desde best_oa_location o locations."""
    best_oa = work.get("best_oa_location") or {}
    best_pdf = best_oa.get("pdf_url")
    if is_valid_http_url(best_pdf):
        return best_pdf.strip()  # type: ignore[union-attr]

    for location in work.get("locations") or []:
        if not isinstance(location, dict):
            continue
        loc_pdf = location.get("pdf_url")
        if is_valid_http_url(loc_pdf):
            return loc_pdf.strip()  # type: ignore[union-attr]

    primary_pdf = (work.get("primary_location") or {}).get("pdf_url")
    if is_valid_http_url(primary_pdf):
        return primary_pdf.strip()  # type: ignore[union-attr]

    return ""


def extract_license(work: dict[str, Any]) -> str:
    """Obtiene la licencia abierta desde best_oa_location o primary_location."""
    for loc_key in ("best_oa_location", "primary_location"):
        location = work.get(loc_key) or {}
        raw_license = location.get("license")
        if isinstance(raw_license, str) and raw_license.strip():
            return raw_license.strip().lower()
    return ""


def extract_language(work: dict[str, Any]) -> str:
    """Extrae el código de idioma del artículo (o cadena vacía si no consta)."""
    raw_lang = work.get("language")
    if isinstance(raw_lang, str):
        return raw_lang.strip().lower()
    return ""


def extract_countries(work: dict[str, Any]) -> list[str]:
    """Extrae códigos ISO-2 deduplicados de país en mayúsculas desde authorships."""
    countries: list[str] = []
    seen: set[str] = set()

    for entry in work.get("authorships") or []:
        if not isinstance(entry, dict):
            continue

        for raw_code in entry.get("countries") or []:
            code = str(raw_code or "").strip().upper()
            if len(code) == 2 and code.isalpha() and code not in seen:
                countries.append(code)
                seen.add(code)

        for institution in entry.get("institutions") or []:
            if not isinstance(institution, dict):
                continue
            code = str(institution.get("country_code") or "").strip().upper()
            if len(code) == 2 and code.isalpha() and code not in seen:
                countries.append(code)
                seen.add(code)

    return countries


def is_latam_work(idioma: str, paises: list[str]) -> bool:
    """Retorna True si el artículo está en español o incluye autores de Latinoamérica."""
    if idioma.strip().lower() == "es":
        return True
    return any(code in LATAM_COUNTRY_CODES for code in paises)


def extract_pmcid(work: dict[str, Any]) -> str:
    """Extrae y normaliza el PMCID (formato PMC1234567) desde ids.pmcid de OpenAlex."""
    ids = work.get("ids")
    raw_pmcid = ""
    if isinstance(ids, dict):
        raw_pmcid = str(ids.get("pmcid") or "").strip()

    if raw_pmcid:
        match = re.search(r"\b(PMC\d+)\b", raw_pmcid, flags=re.IGNORECASE)
        if match:
            return match.group(1).upper()
        num_match = re.search(r"/pmc/articles/(\d+)", raw_pmcid, flags=re.IGNORECASE)
        if num_match:
            return f"PMC{num_match.group(1)}"

    return ""


def build_filter_string(
    area_cfg: dict[str, Any],
    from_date: str,
    require_doaj: bool = True,
) -> str:
    """Construye el parámetro filter de OpenAlex con Capa 1 anti-ruido."""
    filters = [
        "type:article",
        "is_oa:true",
        f"from_publication_date:{from_date}",
    ]

    if require_doaj:
        filters.append(DOAJ_SOURCE_FILTER)

    # Capa 1: exigencia estricta sobre primary_topic (nunca solo tema secundario).
    subfield_ids = area_cfg.get("subfield_ids")
    topic_ids = area_cfg.get("topic_ids")
    if subfield_ids:
        filters.append(f"primary_topic.subfield.id:{'|'.join(subfield_ids)}")
    elif topic_ids:
        filters.append(f"primary_topic.id:{'|'.join(topic_ids)}")

    # Capa 1: exclusión explícita de Veterinaria, Medicina, Ciencia Animal y Acuicultura.
    filters.extend(CAPA1_EXCLUSION_FILTERS)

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
    stats: dict[str, int] | None = None,
) -> dict[str, Any] | None:
    """Valida, filtra (Capa 2) y normaliza un trabajo de OpenAlex.

    Descarta el artículo si no tiene título, abstract reconstruible, enlace
    de acceso abierto válido o si activa la lista negra de Capa 2.
    """
    title = re.sub(
        r"\s+", " ", (work.get("title") or work.get("display_name") or "")
    ).strip()
    if not title:
        return None

    journal = extract_journal_name(work)
    blacklist_hit = find_blacklist_match(title, journal)
    if blacklist_hit is not None:
        if stats is not None:
            stats["capa2_descartados"] = stats.get("capa2_descartados", 0) + 1
        return None

    abstract = reconstruct_abstract(work.get("abstract_inverted_index"))
    if not abstract:
        return None

    oa_url = extract_open_access_url(work)
    if not oa_url:
        return None

    primary_source = (work.get("primary_location") or {}).get("source") or {}
    doi = (work.get("doi") or "").strip() or "No disponible"
    pmcid = extract_pmcid(work)
    url_pdf = extract_pdf_url(work)
    licencia = extract_license(work)
    idioma = extract_language(work)
    paises = extract_countries(work)
    es_latam = is_latam_work(idioma, paises)

    return {
        "openalex_id": work.get("id", ""),
        "pmcid": pmcid,
        "area_key": area_key,
        "area": area_name,
        "titulo": title,
        "revista": journal,
        "anio": work.get("publication_year") or "No disponible",
        "fecha_publicacion": work.get("publication_date") or "No disponible",
        "autores": extract_main_authors(work),
        "doi": doi,
        "enlace_abierto": oa_url,
        "url_pdf": url_pdf,
        "licencia": licencia,
        "idioma": idioma,
        "paises": paises,
        "es_latam": es_latam,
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
    stats: dict[str, int] | None = None,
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
            work,
            area_key,
            area_name,
            used_doaj_fallback=used_doaj_fallback,
            stats=stats,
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
    stats: dict[str, int] | None = None,
) -> tuple[list[dict[str, Any]], bool]:
    """Obtiene artículos válidos no repetidos para un área, con fallback sin DOAJ."""
    area_name = area_cfg["nombre"]
    excluded_ids = exclude_ids if exclude_ids is not None else set()
    excluded_dois = exclude_dois if exclude_dois is not None else set()
    collected: list[dict[str, Any]] = []
    effective_sample = min(max(sample_size, count * 12), 100)

    # Intento 1: con filtro de revistas indexadas en DOAJ (hasta 2 muestras si hay repetidos/descartes).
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
            stats=stats,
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
        stats=stats,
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
    session.headers.update({"User-Agent": "Agrexandria-Agronomia/2.0 (OpenAlex fetcher)"})
    return session


def sanitize_error_message(error: Exception) -> str:
    """Oculta cualquier api_key en mensajes de error antes de imprimir en consola."""
    return re.sub(r"(api_key=)[^&\s'\"]+", r"\1***", str(error))


def fetch_sample_all_areas(per_area: int = 1, days_back: int = 365) -> list[dict[str, Any]]:
    """Trae artículos válidos de prueba para cada una de las 15 áreas de Agrexandria."""
    api_key = load_api_key()
    from_date = (date.today() - timedelta(days=days_back)).isoformat()
    seen_ids: set[str] = set()
    seen_dois: set[str] = set()
    stats: dict[str, int] = {"capa2_descartados": 0}
    results: list[dict[str, Any]] = []

    print(
        f"Consultando OpenAlex Works (desde {from_date}, type:article, is_oa:true, "
        f"DOAJ={DOAJ_SOURCE_FILTER}, blindaje Capa 1 + Capa 2, 15 áreas)...\n"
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
                    exclude_dois=seen_dois,
                    stats=stats,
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

    if stats["capa2_descartados"]:
        print(
            f"[Capa 2] Artículos descartados por lista negra antes de Gemini: "
            f"{stats['capa2_descartados']}"
        )

    return results


def print_articles_report(articles: list[dict[str, Any]]) -> None:
    """Imprime de forma ordenada los artículos recuperados en modo prueba."""
    separator = "=" * 88
    print(separator)
    print(f"RESULTADOS DE PRUEBA - AGREXANDRIA ({len(articles)} artículos válidos)")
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
        print(f"     PDF directo:       {art.get('url_pdf') or 'No disponible'}")
        print(
            f"     Licencia / Idioma: {art.get('licencia') or 'No consta'} / "
            f"{art.get('idioma') or 'No consta'}"
        )
        paises_str = ", ".join(art.get("paises") or []) or "No consta"
        latam_str = "Sí" if art.get("es_latam") else "No"
        print(f"     Países / LATAM:    {paises_str} [LATAM: {latam_str}]")
        print(f"     Abstract (300 c.): {abstract_preview}")

    print(f"\n{separator}")


def main() -> None:
    configure_console_utf8()
    articles = fetch_sample_all_areas(per_area=1)
    print_articles_report(articles)


if __name__ == "__main__":
    main()
