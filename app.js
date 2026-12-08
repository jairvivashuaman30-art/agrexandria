/* ==========================================================================
   Agrexandria · Biblioteca abierta de agronomía (PWA estática v2 en JS puro)
   ========================================================================== */

(() => {
  "use strict";

  const DATA_URL = "./data/hoy.json";

  // Constantes públicas para Web Push nativo (VAPID) y almacén de suscripciones en Supabase
  const SUPABASE_URL = "https://hcclqrdksuotilqephkn.supabase.co";
  const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_5sE92J5ZATXBuOIuI-7-mA_Xgd2jqwS";
  const VAPID_PUBLIC_KEY =
    "BE480afbdhIdSjJP4YOqARNSdvBDlCQPDZ6IbByC_rj7Q2MGNWZnv5gTdxjbwiocdqkkJWlXscWmP-EhF4c-mfE";

  // Claves de almacenamiento local:
  // - Conserva IDEAS y THEME de v1 para no perder notas ni apariencia del usuario.
  // - Usa PREFS_V2 y migra de forma segura desde PREFS_V1 si existen áreas antiguas.
  const STORAGE_KEYS = {
    PREFS_V2: "agrexandria_prefs_v2",
    PREFS_V1: "paperDelDia_prefs_v1",
    IDEAS: "paperDelDia_ideas_v1",
    THEME: "paperDelDia_theme_v1",
    PUSH_BANNER_DISMISSED: "agrexandria_push_banner_dismissed_v1",
  };

  // Las 15 áreas exactas definidas en scripts/fetch_openalex.py (Agrexandria v2)
  const AREAS_CATALOG = [
    {
      name: "Fitomejoramiento y genética cuantitativa",
      emoji: "🧬",
      color: "#4F46E5",
      softLight: "#EEF0FF",
      softDark: "rgba(79, 70, 229, 0.24)",
      border: "rgba(79, 70, 229, 0.32)",
    },
    {
      name: "Genómica, marcadores y edición génica",
      emoji: "🔬",
      color: "#7C3AED",
      softLight: "#F3ECFF",
      softDark: "rgba(124, 58, 237, 0.24)",
      border: "rgba(124, 58, 237, 0.32)",
    },
    {
      name: "Ecofisiología vegetal y estrés abiótico",
      emoji: "🌿",
      color: "#168A4A",
      softLight: "#E7F7EE",
      softDark: "rgba(22, 138, 74, 0.24)",
      border: "rgba(22, 138, 74, 0.32)",
    },
    {
      name: "Fitopatología agrícola",
      emoji: "🍄",
      color: "#DC2645",
      softLight: "#FEECEF",
      softDark: "rgba(220, 38, 69, 0.24)",
      border: "rgba(220, 38, 69, 0.32)",
    },
    {
      name: "Entomología agrícola y ácaros",
      emoji: "🪲",
      color: "#B91C1C",
      softLight: "#FDECEC",
      softDark: "rgba(185, 28, 28, 0.24)",
      border: "rgba(185, 28, 28, 0.32)",
    },
    {
      name: "Control químico y resistencia",
      emoji: "🧪",
      color: "#C026D3",
      softLight: "#FCEBFF",
      softDark: "rgba(192, 38, 211, 0.24)",
      border: "rgba(192, 38, 211, 0.32)",
    },
    {
      name: "Control biológico, MIP y malezas",
      emoji: "🐞",
      color: "#65A30D",
      softLight: "#F1F9E2",
      softDark: "rgba(101, 163, 13, 0.24)",
      border: "rgba(101, 163, 13, 0.32)",
    },
    {
      name: "Fertilidad y nutrición vegetal",
      emoji: "🌱",
      color: "#D97706",
      softLight: "#FEF4E1",
      softDark: "rgba(217, 119, 6, 0.24)",
      border: "rgba(217, 119, 6, 0.32)",
    },
    {
      name: "Física, química y conservación de suelos",
      emoji: "🪨",
      color: "#9A5226",
      softLight: "#FAEEE6",
      softDark: "rgba(154, 82, 38, 0.25)",
      border: "rgba(154, 82, 38, 0.32)",
    },
    {
      name: "Riego y manejo hídrico",
      emoji: "💧",
      color: "#0891B2",
      softLight: "#E6F7FB",
      softDark: "rgba(8, 145, 178, 0.24)",
      border: "rgba(8, 145, 178, 0.32)",
    },
    {
      name: "Horticultura",
      emoji: "🥬",
      color: "#0D9488",
      softLight: "#E6F7F5",
      softDark: "rgba(13, 148, 136, 0.24)",
      border: "rgba(13, 148, 136, 0.32)",
    },
    {
      name: "Fruticultura",
      emoji: "🍊",
      color: "#E11D6D",
      softLight: "#FDEBF3",
      softDark: "rgba(225, 29, 109, 0.24)",
      border: "rgba(225, 29, 109, 0.32)",
    },
    {
      name: "Poscosecha y calidad",
      emoji: "📦",
      color: "#EA580C",
      softLight: "#FFF0E5",
      softDark: "rgba(234, 88, 12, 0.24)",
      border: "rgba(234, 88, 12, 0.32)",
    },
    {
      name: "Agroecología y sistemas sostenibles",
      emoji: "🐝",
      color: "#059669",
      softLight: "#E6F8F1",
      softDark: "rgba(5, 150, 105, 0.24)",
      border: "rgba(5, 150, 105, 0.32)",
    },
    {
      name: "Agricultura digital y fenotipado",
      emoji: "🛰️",
      color: "#2563EB",
      softLight: "#EAF1FF",
      softDark: "rgba(37, 99, 235, 0.25)",
      border: "rgba(37, 99, 235, 0.32)",
    },
  ];

  // Los 6 grupos de cultivos exactos usados por scripts/generate_daily.py
  const CROP_GROUPS = [
    {
      tag: "tuberosas y raices",
      label: "Tuberosas y raíces",
      examples: "Papa, yuca, camote",
      emoji: "🥔",
    },
    {
      tag: "cereales y granos",
      label: "Cereales y granos",
      examples: "Maíz, trigo, arroz, cebada",
      emoji: "🌾",
    },
    {
      tag: "frutales y berries",
      label: "Frutales y berries",
      examples: "Cítricos, arándano, uva, palto",
      emoji: "🫐",
    },
    {
      tag: "hortalizas",
      label: "Hortalizas",
      examples: "Tomate, pimiento, cebolla, lechuga",
      emoji: "🍅",
    },
    {
      tag: "leguminosas",
      label: "Leguminosas",
      examples: "Soya, frijol, lenteja, arveja",
      emoji: "🫘",
    },
    {
      tag: "industriales y agroexportacion",
      label: "Industriales y agroexportación",
      examples: "Café, cacao, caña, algodón",
      emoji: "☕",
    },
  ];

  // Catálogos de metadatos v2 (tipo_estudio y entorno_ensayo)
  const STUDY_TYPES = [
    {
      value: "investigacion",
      label: "Investigación",
      emoji: "🔬",
      badgeClass: "badge-study",
    },
    {
      value: "revision",
      label: "Revisión",
      emoji: "📚",
      badgeClass: "badge-study-review",
    },
  ];

  const TRIAL_ENVIRONMENTS = [
    {
      value: "campo",
      label: "Campo",
      emoji: "🌾",
      badgeClass: "badge-env-campo",
      chipClass: "filter-chip-campo",
    },
    {
      value: "invernadero",
      label: "Invernadero",
      emoji: "🏡",
      badgeClass: "badge-env",
      chipClass: "",
    },
    {
      value: "maceta",
      label: "Maceta",
      emoji: "🪴",
      badgeClass: "badge-env",
      chipClass: "",
    },
    {
      value: "laboratorio",
      label: "Laboratorio",
      emoji: "🧪",
      badgeClass: "badge-env",
      chipClass: "",
    },
    {
      value: "simulacion",
      label: "Simulación",
      emoji: "💻",
      badgeClass: "badge-env",
      chipClass: "",
    },
    {
      value: "revision/mixto",
      label: "Revisión / Mixto",
      emoji: "🔀",
      badgeClass: "badge-env",
      chipClass: "",
    },
  ];

  const AREA_MAP = new Map(AREAS_CATALOG.map((item) => [item.name, item]));
  const CROP_MAP = new Map(CROP_GROUPS.map((item) => [item.tag, item]));
  const STUDY_TYPE_MAP = new Map(STUDY_TYPES.map((item) => [item.value, item]));
  const ENV_MAP = new Map(TRIAL_ENVIRONMENTS.map((item) => [item.value, item]));

  const DEFAULT_AREA_STYLE = {
    name: "Agronomía",
    emoji: "🌱",
    color: "#15803D",
    softLight: "#E9F7EE",
    softDark: "rgba(21, 128, 61, 0.24)",
    border: "rgba(21, 128, 61, 0.3)",
  };

  // Respaldo en memoria por si localStorage falla (navegación privada restrictiva, etc.)
  const memoryStorage = new Map();

  function safeStorageGet(key) {
    try {
      const value = window.localStorage.getItem(key);
      return value !== null ? value : memoryStorage.get(key) ?? null;
    } catch {
      return memoryStorage.get(key) ?? null;
    }
  }

  function safeStorageSet(key, value) {
    memoryStorage.set(key, value);
    try {
      window.localStorage.setItem(key, value);
      return true;
    } catch {
      return false;
    }
  }

  function safeJsonParse(raw, fallback) {
    if (!raw) return fallback;
    try {
      return JSON.parse(raw);
    } catch {
      return fallback;
    }
  }

  // Estado global de la aplicación
  const state = {
    theme: "light",
    batchDate: "",
    allCards: [],
    dailyPicks: [], // [{ card, isSurprise, score }]
    currentPickIndex: 0,
    activeView: "hoy", // "hoy" | "explorar" | "ideas" | "ajustes"
    prefs: null, // { areas: string[3], crops: string[0..3] }
    needsAreaMigration: false,
    migratedCrops: [],
    migratedAreas: [],
    ideas: [],
    ideasSearch: "",
    // Estado de la pestaña Explorar (filtros combinables + detalle)
    exploreArea: "todas", // "todas" | "mis_areas" | <areaName>
    exploreEnv: "todos", // "todos" | "campo" | ...
    exploreStudyType: "todos", // "todos" | "investigacion" | "revision"
    exploreSearch: "",
    exploreActiveMicrotema: "",
    exploreSelectedCard: null,
    exploreScrollY: 0,
    // Estado temporal del onboarding
    onboardingEditing: false,
    onboardingStep: 1,
    draftAreas: [],
    draftCrops: [],
    // Modal de idea
    modalCard: null,
    // Notificaciones Web Push (VAPID)
    push: {
      status: "checking", // "checking" | "ios_install" | "unsupported" | "blocked" | "subscribed" | "unsubscribed"
      busy: false,
      bannerDismissed: false,
    },
  };

  // Referencias al DOM
  const els = {
    metaThemeColor: document.getElementById("meta-theme-color"),
    batchDate: document.getElementById("batch-date"),
    themeToggleBtn: document.getElementById("theme-toggle-btn"),
    themeToggleIcon: document.getElementById("theme-toggle-icon"),
    loadingState: document.getElementById("loading-state"),
    errorState: document.getElementById("error-state"),
    errorTitle: document.getElementById("error-title"),
    errorMessage: document.getElementById("error-message"),
    fileProtocolHint: document.getElementById("file-protocol-hint"),
    retryLoadBtn: document.getElementById("retry-load-btn"),

    onboardingView: document.getElementById("onboarding-view"),
    onboardingStepBadge: document.getElementById("onboarding-step-badge"),
    stepDot1: document.getElementById("step-dot-1"),
    stepDot2: document.getElementById("step-dot-2"),
    migrationBanner: document.getElementById("migration-banner"),
    onboardingStep1: document.getElementById("onboarding-step-1"),
    onboardingStep2: document.getElementById("onboarding-step-2"),
    areasCounter: document.getElementById("areas-counter"),
    areasChoiceGrid: document.getElementById("areas-choice-grid"),
    cropsCounter: document.getElementById("crops-counter"),
    cropsChoiceGrid: document.getElementById("crops-choice-grid"),
    onboardingCancelBtn: document.getElementById("onboarding-cancel-btn"),
    onboardingNextBtn: document.getElementById("onboarding-next-btn"),
    onboardingBackBtn: document.getElementById("onboarding-back-btn"),
    onboardingFinishBtn: document.getElementById("onboarding-finish-btn"),

    viewHoy: document.getElementById("view-hoy"),
    pushPromoBanner: document.getElementById("push-promo-banner"),
    pushBannerTitle: document.getElementById("push-banner-title"),
    pushBannerDesc: document.getElementById("push-banner-desc"),
    pushBannerEnableBtn: document.getElementById("push-banner-enable-btn"),
    pushBannerDismissBtn: document.getElementById("push-banner-dismiss-btn"),
    dailyProgressPanel: document.getElementById("daily-progress-panel"),
    progressLabel: document.getElementById("progress-label"),
    progressTrack: document.getElementById("progress-track"),
    progressFill: document.getElementById("progress-fill"),
    dailyTabs: document.getElementById("daily-tabs"),
    cardStage: document.getElementById("card-stage"),
    cardNavControls: document.getElementById("card-nav-controls"),
    prevCardBtn: document.getElementById("prev-card-btn"),
    nextCardBtn: document.getElementById("next-card-btn"),
    exploreAllBtn: document.getElementById("explore-all-btn"),

    viewExplorar: document.getElementById("view-explorar"),
    exploreBrowsePanel: document.getElementById("explore-browse-panel"),
    exploreCountLabel: document.getElementById("explore-count-label"),
    exploreClearFiltersBtn: document.getElementById("explore-clear-filters-btn"),
    exploreSearchInput: document.getElementById("explore-search-input"),
    exploreSearchClearBtn: document.getElementById("explore-search-clear-btn"),
    exploreAreaSelect: document.getElementById("explore-area-select"),
    exploreEnvFilters: document.getElementById("explore-env-filters"),
    exploreStudyFilters: document.getElementById("explore-study-filters"),
    exploreActiveTagBar: document.getElementById("explore-active-tag-bar"),
    exploreActiveTagText: document.getElementById("explore-active-tag-text"),
    exploreClearTagBtn: document.getElementById("explore-clear-tag-btn"),
    exploreList: document.getElementById("explore-list"),
    exploreDetailPanel: document.getElementById("explore-detail-panel"),
    exploreBackBtn: document.getElementById("explore-back-btn"),
    exploreDetailContext: document.getElementById("explore-detail-context"),
    exploreCardStage: document.getElementById("explore-card-stage"),

    viewIdeas: document.getElementById("view-ideas"),
    ideasSubtitle: document.getElementById("ideas-subtitle"),
    ideasSearchInput: document.getElementById("ideas-search-input"),
    copyIdeasBtn: document.getElementById("copy-ideas-btn"),
    exportIdeasBtn: document.getElementById("export-ideas-btn"),
    ideasList: document.getElementById("ideas-list"),

    viewAjustes: document.getElementById("view-ajustes"),
    settingsAreasPills: document.getElementById("settings-areas-pills"),
    settingsCropsPills: document.getElementById("settings-crops-pills"),
    editPrefsBtn: document.getElementById("edit-prefs-btn"),
    pushStatusBadge: document.getElementById("push-status-badge"),
    pushStatusHelp: document.getElementById("push-status-help"),
    pushToggleBtn: document.getElementById("push-toggle-btn"),
    settingsThemeSwitch: document.getElementById("settings-theme-switch"),
    settingsBatchInfo: document.getElementById("settings-batch-info"),
    reloadBatchBtn: document.getElementById("reload-batch-btn"),

    bottomNav: document.getElementById("bottom-nav"),
    bottomNavItems: document.querySelectorAll(".bottom-nav-item"),
    exploreNavBadge: document.getElementById("explore-nav-badge"),
    ideasNavBadge: document.getElementById("ideas-nav-badge"),

    ideaModal: document.getElementById("idea-modal"),
    ideaModalTitle: document.getElementById("idea-modal-title"),
    ideaModalPaperRef: document.getElementById("idea-modal-paper-ref"),
    closeIdeaModalBtn: document.getElementById("close-idea-modal-btn"),
    cancelIdeaModalBtn: document.getElementById("cancel-idea-modal-btn"),
    deleteIdeaModalBtn: document.getElementById("delete-idea-modal-btn"),
    ideaForm: document.getElementById("idea-form"),
    ideaNoteInput: document.getElementById("idea-note-input"),
    ideaCharCount: document.getElementById("idea-char-count"),
    toast: document.getElementById("toast"),
  };

  /* ========================================================================
     UTILIDADES
     ======================================================================== */

  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function normalizeSearchText(value) {
    return String(value ?? "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/\s+/g, " ")
      .trim();
  }

  function sanitizeUrl(url) {
    if (!url || typeof url !== "string") return "";
    const trimmed = url.trim();
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    return "";
  }

  function getAreaMeta(areaName) {
    return AREA_MAP.get(areaName) || DEFAULT_AREA_STYLE;
  }

  function getAreaSoftColor(areaMeta) {
    return state.theme === "dark" ? areaMeta.softDark : areaMeta.softLight;
  }

  function normalizeStudyType(value) {
    const clean = normalizeSearchText(value);
    if (!clean) return "";
    if (clean.includes("revis")) return "revision";
    if (clean.includes("investig")) return "investigacion";
    return STUDY_TYPE_MAP.has(clean) ? clean : "";
  }

  function normalizeTrialEnv(value) {
    const clean = normalizeSearchText(value);
    if (!clean) return "";
    if (ENV_MAP.has(clean)) return clean;
    if (clean.includes("campo")) return "campo";
    if (clean.includes("invernader")) return "invernadero";
    if (clean.includes("macet")) return "maceta";
    if (clean.includes("laborat")) return "laboratorio";
    if (clean.includes("simul")) return "simulacion";
    if (clean.includes("mixt") || clean.includes("revis")) return "revision/mixto";
    return "";
  }

  function getCardMicrotemas(card) {
    if (!card || !Array.isArray(card.microtemas)) return [];
    const seen = new Set();
    const list = [];
    for (const raw of card.microtemas) {
      const clean = String(raw || "").replace(/\s+/g, " ").trim().toLowerCase();
      if (clean && !seen.has(clean)) {
        seen.add(clean);
        list.push(clean);
      }
      if (list.length >= 3) break;
    }
    return list;
  }

  function getCardId(card) {
    return String(card.id_openalex || card.doi || card.titulo_original || "").trim();
  }

  // Hash FNV-1a 32-bit determinístico para desempates estables en el mismo día
  function hashString(input) {
    let hash = 0x811c9dc5;
    const str = String(input);
    for (let i = 0; i < str.length; i += 1) {
      hash ^= str.charCodeAt(i);
      hash = Math.imul(hash, 0x01000193);
    }
    return hash >>> 0;
  }

  function parseIsoDateLocal(isoDate) {
    if (!isoDate || typeof isoDate !== "string") return null;
    const parts = isoDate.split("-");
    if (parts.length !== 3) return null;
    const dt = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    return Number.isNaN(dt.getTime()) ? null : dt;
  }

  function formatBatchDateShort(isoDate) {
    const dt = parseIsoDateLocal(isoDate);
    if (!dt) return isoDate || "Hoy";
    try {
      return new Intl.DateTimeFormat("es-ES", {
        day: "numeric",
        month: "short",
      }).format(dt);
    } catch {
      return isoDate;
    }
  }

  function formatBatchDateLong(isoDate) {
    const dt = parseIsoDateLocal(isoDate);
    if (!dt) return isoDate || "Lote de hoy";
    try {
      const formatted = new Intl.DateTimeFormat("es-ES", {
        day: "numeric",
        month: "short",
        year: "numeric",
      }).format(dt);
      return `Lote · ${formatted}`;
    } catch {
      return `Lote · ${isoDate}`;
    }
  }

  function formatDatoDuroHtml(datoText) {
    const raw = String(datoText || "").trim();
    if (!raw || raw.toLowerCase() === "sin cifra en el abstract") {
      return '<span class="dato-muted">Sin cifra numérica reportada en el abstract.</span>';
    }
    const safe = escapeHtml(raw);
    return safe.replace(
      /([+-]?\d+(?:[.,]\d+)?(?:\s*(?:±|&plusmn;)\s*\d+(?:[.,]\d+)?)?\s*(?:%|kg|t|ha|mm|cm|mg|g|L|°C|días|meses|años|veces|x)?)/i,
      '<mark class="dato-figure">$1</mark>'
    );
  }

  let toastTimer = null;
  function showToast(message) {
    if (!els.toast) return;
    els.toast.textContent = message;
    els.toast.classList.remove("hidden");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      els.toast.classList.add("hidden");
    }, 2600);
  }

  /* ========================================================================
     TEMA CLARO / MODO OSCURO SUAVE
     ======================================================================== */

  function loadTheme() {
    const saved = safeStorageGet(STORAGE_KEYS.THEME);
    if (saved === "dark" || saved === "light") {
      applyTheme(saved, false);
      return;
    }
    const prefersDark =
      window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
    applyTheme(prefersDark ? "dark" : "light", false);
  }

  function applyTheme(theme, persist = true) {
    state.theme = theme === "dark" ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", state.theme);

    if (els.metaThemeColor) {
      els.metaThemeColor.setAttribute(
        "content",
        state.theme === "dark" ? "#141922" : "#FAF9F5"
      );
    }
    if (els.themeToggleIcon) {
      els.themeToggleIcon.textContent = state.theme === "dark" ? "☀️" : "🌙";
    }
    if (els.settingsThemeSwitch) {
      els.settingsThemeSwitch.setAttribute(
        "aria-checked",
        state.theme === "dark" ? "true" : "false"
      );
    }
    if (persist) {
      safeStorageSet(STORAGE_KEYS.THEME, state.theme);
    }

    // Actualiza tonos suaves dependientes del tema si ya hay vistas renderizadas
    if (state.allCards.length > 0 && state.prefs) {
      renderTodayView();
      renderExploreView();
      renderIdeasView();
      renderSettingsView();
    }
    if (!els.onboardingView.classList.contains("hidden")) {
      renderOnboardingChoices();
    }
  }

  /* ========================================================================
     PREFERENCIAS, MIGRACIÓN SEGURA DESDE V1 E IDEAS EN LOCALSTORAGE
     ======================================================================== */

  function loadPreferencesWithMigration() {
    // 1. Intentar leer preferencias v2
    const parsedV2 = safeJsonParse(safeStorageGet(STORAGE_KEYS.PREFS_V2), null);
    if (parsedV2 && Array.isArray(parsedV2.areas)) {
      const validAreas = Array.from(
        new Set(parsedV2.areas.filter((a) => AREA_MAP.has(a)))
      );
      const validCrops = Array.isArray(parsedV2.crops)
        ? Array.from(new Set(parsedV2.crops.filter((c) => CROP_MAP.has(c)))).slice(0, 3)
        : [];
      if (validAreas.length === 3) {
        return {
          prefs: { areas: validAreas, crops: validCrops },
          needsMigration: false,
          migratedAreas: [],
          migratedCrops: [],
        };
      }
    }

    // 2. Fallback seguro a preferencias v1 (conservando Banco de ideas y cultivos)
    const parsedV1 = safeJsonParse(safeStorageGet(STORAGE_KEYS.PREFS_V1), null);
    if (parsedV1 && Array.isArray(parsedV1.areas) && parsedV1.areas.length > 0) {
      const validAreas = Array.from(
        new Set(parsedV1.areas.filter((a) => AREA_MAP.has(a)))
      ).slice(0, 3);
      const validCrops = Array.isArray(parsedV1.crops)
        ? Array.from(new Set(parsedV1.crops.filter((c) => CROP_MAP.has(c)))).slice(0, 3)
        : [];

      if (validAreas.length === 3) {
        const migrated = { areas: validAreas, crops: validCrops };
        safeStorageSet(STORAGE_KEYS.PREFS_V2, JSON.stringify(migrated));
        return {
          prefs: migrated,
          needsMigration: false,
          migratedAreas: [],
          migratedCrops: [],
        };
      }

      // Áreas v1 ya no coinciden con el catálogo de 15 áreas:
      // solicitar reelegir 3 áreas sin errores y manteniendo intacto el Banco de ideas.
      return {
        prefs: null,
        needsMigration: true,
        migratedAreas: validAreas,
        migratedCrops: validCrops,
      };
    }

    return {
      prefs: null,
      needsMigration: false,
      migratedAreas: [],
      migratedCrops: [],
    };
  }

  function savePreferences(prefs) {
    state.prefs = {
      areas: prefs.areas.slice(0, 3),
      crops: prefs.crops.slice(0, 3),
    };
    state.needsAreaMigration = false;
    state.migratedAreas = [];
    state.migratedCrops = [];
    safeStorageSet(STORAGE_KEYS.PREFS_V2, JSON.stringify(state.prefs));
    if (state.push.status === "subscribed") {
      pushHelper.syncAreas(state.prefs.areas).catch(() => {
        // Sincronización silenciosa de áreas favoritas
      });
    }
  }

  function loadIdeas() {
    const parsed = safeJsonParse(safeStorageGet(STORAGE_KEYS.IDEAS), []);
    state.ideas = Array.isArray(parsed) ? parsed : [];
    updateIdeasBadge();
  }

  function persistIdeas() {
    safeStorageSet(STORAGE_KEYS.IDEAS, JSON.stringify(state.ideas));
    updateIdeasBadge();
  }

  function findIdeaForCard(card) {
    const id = getCardId(card);
    return state.ideas.find((item) => item.id === id) || null;
  }

  function updateIdeasBadge() {
    const count = state.ideas.length;
    if (count > 0) {
      els.ideasNavBadge.textContent = count > 99 ? "99+" : String(count);
      els.ideasNavBadge.classList.remove("hidden");
    } else {
      els.ideasNavBadge.classList.add("hidden");
    }
  }

  function updateExploreBadge() {
    const count = state.allCards.length;
    if (count > 0) {
      els.exploreNavBadge.textContent = count > 99 ? "99+" : String(count);
      els.exploreNavBadge.classList.remove("hidden");
    } else {
      els.exploreNavBadge.classList.add("hidden");
    }
  }

  /* ========================================================================
     CARGA DE ./data/hoy.json
     ======================================================================== */

  async function loadTodayBatch() {
    els.loadingState.classList.remove("hidden");
    els.errorState.classList.add("hidden");
    els.onboardingView.classList.add("hidden");
    els.viewHoy.classList.add("hidden");
    els.viewExplorar.classList.add("hidden");
    els.viewIdeas.classList.add("hidden");
    els.viewAjustes.classList.add("hidden");
    els.bottomNav.classList.add("hidden");

    try {
      const response = await fetch(DATA_URL, { cache: "no-cache" });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status} al leer ${DATA_URL}`);
      }
      const data = await response.json();
      const rawCards = Array.isArray(data?.tarjetas) ? data.tarjetas : [];
      // Filtro defensivo por si llegara alguna tarjeta con es_pertinente: false
      const validCards = rawCards.filter((card) => card && card.es_pertinente !== false);

      if (validCards.length === 0) {
        throw new Error("El archivo data/hoy.json no contiene tarjetas válidas.");
      }

      state.batchDate = String(data.fecha_generacion || "");
      state.allCards = validCards;
      state.exploreSelectedCard = null;
      els.batchDate.textContent = formatBatchDateShort(state.batchDate);
      els.batchDate.title = formatBatchDateLong(state.batchDate);
      updateExploreBadge();

      els.loadingState.classList.add("hidden");

      if (!state.prefs) {
        openOnboarding(false);
      } else {
        computeDailyRecommendations();
        showMainApp();
      }
    } catch (error) {
      els.loadingState.classList.add("hidden");
      els.batchDate.textContent = "Sin lote";
      els.batchDate.title = "No se pudo cargar ./data/hoy.json";
      els.errorState.classList.remove("hidden");

      const isFileProtocol = window.location.protocol === "file:";
      els.fileProtocolHint.classList.toggle("hidden", !isFileProtocol);

      if (isFileProtocol) {
        els.errorTitle.textContent = "Abre la app desde un servidor HTTP local";
        els.errorMessage.textContent =
          "Al abrir index.html directamente desde el disco, el navegador bloquea la lectura de ./data/hoy.json.";
      } else {
        els.errorTitle.textContent = "No se pudo cargar el lote de hoy";
        els.errorMessage.textContent = `Detalle: ${error.message || "Error de red o formato JSON."}`;
      }
    }
  }

  /* ========================================================================
     MOTOR DE RECOMENDACIÓN EN EL CLIENTE (2 + 1 DETERMINÍSTICO)
     ======================================================================== */

  function computeDailyRecommendations() {
    if (!state.prefs || state.allCards.length === 0) {
      state.dailyPicks = [];
      return;
    }

    const favAreas = new Set(state.prefs.areas);
    const favCrops = new Set(state.prefs.crops.map((c) => c.toLowerCase().trim()));
    const seedDate = state.batchDate || "sin-fecha";

    const scored = state.allCards.map((card) => {
      let score = 0;
      if (favAreas.has(card.area)) {
        score += 2;
      }
      const cardCrops = Array.isArray(card.cultivos_relacionados)
        ? card.cultivos_relacionados.map((c) => String(c).toLowerCase().trim())
        : [];
      if (favCrops.size > 0 && cardCrops.some((tag) => favCrops.has(tag))) {
        score += 2;
      }

      const tieHash = hashString(`${seedDate}|${getCardId(card)}`);
      return { card, score, tieHash };
    });

    // 1) Top 2 tarjetas por puntaje + desempate determinístico (fecha + ID)
    scored.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return a.tieHash - b.tieHash;
    });

    const topTwo = scored.slice(0, 2).map((item) => ({
      card: item.card,
      score: item.score,
      isSurprise: false,
    }));

    const pickedIds = new Set(topTwo.map((item) => getCardId(item.card)));

    // 2) +1 tarjeta "Fuera de tu zona" de un área NO favorita
    const outsideCandidates = state.allCards
      .filter((card) => !pickedIds.has(getCardId(card)) && !favAreas.has(card.area))
      .map((card) => ({
        card,
        surpriseHash: hashString(`${seedDate}|sorpresa|${getCardId(card)}`),
      }))
      .sort((a, b) => a.surpriseHash - b.surpriseHash);

    let surprisePick = null;
    if (outsideCandidates.length > 0) {
      surprisePick = {
        card: outsideCandidates[0].card,
        score: 0,
        isSurprise: true,
      };
    } else {
      const remaining = state.allCards
        .filter((card) => !pickedIds.has(getCardId(card)))
        .map((card) => ({
          card,
          surpriseHash: hashString(`${seedDate}|sorpresa-fb|${getCardId(card)}`),
        }))
        .sort((a, b) => a.surpriseHash - b.surpriseHash);

      if (remaining.length > 0) {
        surprisePick = {
          card: remaining[0].card,
          score: 0,
          isSurprise: true,
        };
      }
    }

    state.dailyPicks = surprisePick ? [...topTwo, surprisePick] : topTwo;
    state.currentPickIndex = 0;
  }

  /* ========================================================================
     ONBOARDING EN 2 PASOS (15 ÁREAS + 6 GRUPOS DE CULTIVOS)
     ======================================================================== */

  function openOnboarding(isEditing) {
    state.onboardingEditing = Boolean(isEditing);
    state.onboardingStep = 1;
    if (state.prefs) {
      state.draftAreas = [...state.prefs.areas];
      state.draftCrops = [...state.prefs.crops];
    } else {
      state.draftAreas = [...state.migratedAreas];
      state.draftCrops = [...state.migratedCrops];
    }

    els.viewHoy.classList.add("hidden");
    els.viewExplorar.classList.add("hidden");
    els.viewIdeas.classList.add("hidden");
    els.viewAjustes.classList.add("hidden");
    els.bottomNav.classList.add("hidden");
    els.onboardingView.classList.remove("hidden");

    const canCancel = state.onboardingEditing && Boolean(state.prefs);
    els.onboardingCancelBtn.classList.toggle("hidden", !canCancel);
    els.migrationBanner.classList.toggle(
      "hidden",
      !state.needsAreaMigration || state.onboardingEditing
    );

    renderOnboardingStep();
    renderOnboardingChoices();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function renderOnboardingStep() {
    const isStep1 = state.onboardingStep === 1;
    els.onboardingStepBadge.textContent = isStep1 ? "Paso 1 de 2" : "Paso 2 de 2";
    els.stepDot1.classList.toggle("active", isStep1);
    els.stepDot2.classList.toggle("active", !isStep1);
    els.onboardingStep1.classList.toggle("hidden", !isStep1);
    els.onboardingStep2.classList.toggle("hidden", isStep1);
  }

  function renderOnboardingChoices() {
    // Paso 1: 15 áreas exactas de Agrexandria
    const areasCount = state.draftAreas.length;
    els.areasCounter.textContent = `${areasCount} de 3 seleccionadas${areasCount === 3 ? " ✓" : ""}`;
    els.areasCounter.classList.toggle("complete", areasCount === 3);
    els.onboardingNextBtn.disabled = areasCount !== 3;

    els.areasChoiceGrid.innerHTML = AREAS_CATALOG.map((area) => {
      const selected = state.draftAreas.includes(area.name);
      const soft = getAreaSoftColor(area);
      return `
        <button
          type="button"
          class="choice-tile ${selected ? "selected" : ""}"
          data-area="${escapeHtml(area.name)}"
          aria-pressed="${selected}"
          style="--tile-color: ${area.color}; --tile-soft: ${soft};"
        >
          <div class="choice-tile-top">
            <span class="choice-emoji" aria-hidden="true">${area.emoji}</span>
            <span class="choice-check" aria-hidden="true">✓</span>
          </div>
          <span class="choice-label">${escapeHtml(area.name)}</span>
        </button>
      `;
    }).join("");

    // Paso 2: 6 grupos de cultivos exactos
    const cropsCount = state.draftCrops.length;
    els.cropsCounter.textContent = `${cropsCount} de 3 seleccionados`;
    els.cropsCounter.classList.toggle("complete", cropsCount > 0);
    els.onboardingFinishBtn.textContent =
      cropsCount === 0 ? "Omitir y ver mis 3 papers" : "Guardar y ver mis 3 papers";

    els.cropsChoiceGrid.innerHTML = CROP_GROUPS.map((crop) => {
      const selected = state.draftCrops.includes(crop.tag);
      return `
        <button
          type="button"
          class="choice-tile ${selected ? "selected" : ""}"
          data-crop="${escapeHtml(crop.tag)}"
          aria-pressed="${selected}"
          style="--tile-color: var(--brand); --tile-soft: var(--brand-soft);"
        >
          <div class="choice-tile-top">
            <span class="choice-emoji" aria-hidden="true">${crop.emoji}</span>
            <span class="choice-check" aria-hidden="true">✓</span>
          </div>
          <div>
            <span class="choice-label">${escapeHtml(crop.label)}</span>
            <div class="choice-examples">${escapeHtml(crop.examples)}</div>
          </div>
        </button>
      `;
    }).join("");
  }

  function handleAreaChoiceClick(areaName) {
    const idx = state.draftAreas.indexOf(areaName);
    if (idx >= 0) {
      state.draftAreas.splice(idx, 1);
    } else {
      if (state.draftAreas.length >= 3) {
        showToast("Ya elegiste 3 áreas. Toca una seleccionada para cambiarla.");
        return;
      }
      state.draftAreas.push(areaName);
    }
    renderOnboardingChoices();
  }

  function handleCropChoiceClick(cropTag) {
    const idx = state.draftCrops.indexOf(cropTag);
    if (idx >= 0) {
      state.draftCrops.splice(idx, 1);
    } else {
      if (state.draftCrops.length >= 3) {
        showToast("Puedes elegir máximo 3 grupos de cultivos.");
        return;
      }
      state.draftCrops.push(cropTag);
    }
    renderOnboardingChoices();
  }

  function finishOnboarding() {
    if (state.draftAreas.length !== 3) return;
    savePreferences({
      areas: state.draftAreas,
      crops: state.draftCrops,
    });
    computeDailyRecommendations();
    els.onboardingView.classList.add("hidden");
    els.migrationBanner.classList.add("hidden");
    showMainApp();
    switchView("hoy");
    showToast("Preferencias guardadas en este dispositivo");
  }

  /* ========================================================================
     NAVEGACIÓN ENTRE LAS 4 PESTAÑAS PRINCIPALES
     ======================================================================== */

  function showMainApp() {
    els.bottomNav.classList.remove("hidden");
    renderTodayView();
    renderExploreView();
    renderIdeasView();
    renderSettingsView();
    switchView(state.activeView, false);
  }

  function switchView(viewName, shouldScrollTop = true) {
    // Si el usuario vuelve a tocar "Explorar" estando en el detalle de un paper, regresa al listado
    if (viewName === "explorar" && state.activeView === "explorar" && state.exploreSelectedCard) {
      closeExploreDetail();
      return;
    }

    state.activeView = viewName;
    els.viewHoy.classList.toggle("hidden", viewName !== "hoy");
    els.viewExplorar.classList.toggle("hidden", viewName !== "explorar");
    els.viewIdeas.classList.toggle("hidden", viewName !== "ideas");
    els.viewAjustes.classList.toggle("hidden", viewName !== "ajustes");

    els.bottomNavItems.forEach((btn) => {
      const isActive = btn.dataset.view === viewName;
      btn.classList.toggle("active", isActive);
      if (isActive) {
        btn.setAttribute("aria-current", "page");
      } else {
        btn.removeAttribute("aria-current");
      }
    });

    if (viewName === "hoy") renderTodayView();
    if (viewName === "explorar") renderExploreView();
    if (viewName === "ideas") renderIdeasView();
    if (viewName === "ajustes") renderSettingsView();

    if (shouldScrollTop) {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  /* ========================================================================
     TARJETA ENRIQUECIDA REUTILIZABLE (HOY + DETALLE DE EXPLORAR)
     ======================================================================== */

  function buildV2MetaBadgesHtml(card) {
    const studyKey = normalizeStudyType(card.tipo_estudio);
    const envKey = normalizeTrialEnv(card.entorno_ensayo);
    const badges = [];

    if (studyKey && STUDY_TYPE_MAP.has(studyKey)) {
      const s = STUDY_TYPE_MAP.get(studyKey);
      badges.push(
        `<span class="meta-badge ${s.badgeClass}"><span aria-hidden="true">${s.emoji}</span><span>${escapeHtml(s.label)}</span></span>`
      );
    }

    if (envKey && ENV_MAP.has(envKey)) {
      const e = ENV_MAP.get(envKey);
      badges.push(
        `<span class="meta-badge ${e.badgeClass}"><span aria-hidden="true">${e.emoji}</span><span>${escapeHtml(e.label)}</span></span>`
      );
    }

    if (badges.length === 0) return "";
    return `<div class="card-meta-badges" aria-label="Tipo de estudio y entorno">${badges.join("")}</div>`;
  }

  function buildMicrotemasHtml(card, compact = false) {
    const tags = getCardMicrotemas(card);
    if (tags.length === 0) return "";

    const chips = tags
      .map(
        (tag) => `
          <button
            type="button"
            class="microtema-chip ${compact ? "microtema-chip-sm" : ""}"
            data-microtema="${escapeHtml(tag)}"
            title="Explorar más papers sobre ${escapeHtml(tag)}"
          >
            <span class="microtema-hash" aria-hidden="true">#</span><span>${escapeHtml(tag)}</span>
          </button>
        `
      )
      .join("");

    if (compact) {
      return `<div class="explorer-item-tags">${chips}</div>`;
    }

    return `
      <div class="card-microtemas" aria-label="Microtemas del artículo">
        <span class="microtemas-label">Temas:</span>
        ${chips}
      </div>
    `;
  }

  function renderCardIntoStage(stageEl, card, isSurprise) {
    if (!stageEl || !card) return;
    const areaMeta = getAreaMeta(card.area);
    const areaSoft = getAreaSoftColor(areaMeta);
    const savedIdea = findIdeaForCard(card);
    const openUrl = sanitizeUrl(card.enlace_abierto);
    const doiUrl = sanitizeUrl(card.doi);

    const cropsPills =
      Array.isArray(card.cultivos_relacionados) && card.cultivos_relacionados.length > 0
        ? card.cultivos_relacionados
            .map((tag) => {
              const pretty = CROP_MAP.get(tag)?.label || tag;
              return `<span class="pill pill-neutral">${escapeHtml(pretty)}</span>`;
            })
            .join("")
        : '<span class="pill pill-neutral">general</span>';

    const metaBadgesHtml = buildV2MetaBadgesHtml(card);
    const microtemasHtml = buildMicrotemasHtml(card, false);

    stageEl.innerHTML = `
      <article
        class="paper-card"
        style="--area-color: ${areaMeta.color}; --area-soft: ${areaSoft}; --area-border: ${areaMeta.border};"
      >
        <div class="paper-card-accent" aria-hidden="true"></div>
        <div class="paper-card-body">
          <div class="card-pills">
            <span class="pill pill-area">
              <span aria-hidden="true">${areaMeta.emoji}</span>
              <span>${escapeHtml(card.area)}</span>
            </span>
            <span class="pill pill-neutral">${escapeHtml(card.anio || "Reciente")}</span>
            <span class="pill pill-oa">Open Access</span>
            ${card.en_doaj ? '<span class="pill pill-doaj">DOAJ</span>' : ""}
            ${
              isSurprise
                ? '<span class="pill pill-surprise">✨ Fuera de tu zona</span>'
                : ""
            }
          </div>

          ${metaBadgesHtml}

          <h2 class="paper-title-es">${escapeHtml(card.titulo_es || card.titulo_original)}</h2>
          <p class="paper-title-orig">${escapeHtml(card.titulo_original)}</p>

          <div class="card-blocks">
            <section class="info-block block-problem">
              <div class="info-block-header">
                <span class="info-block-label">🎯 El problema real</span>
              </div>
              <p class="info-block-text">${escapeHtml(card.problema_real)}</p>
            </section>

            <section class="info-block block-experimental">
              <div class="info-block-header">
                <span class="info-block-label">🧪 La jugada experimental</span>
              </div>
              <p class="info-block-text">${escapeHtml(card.jugada_experimental)}</p>
            </section>

            <section class="info-block block-dato">
              <div class="info-block-header">
                <span class="info-block-label">📊 El dato duro</span>
              </div>
              <p class="dato-duro-text">${formatDatoDuroHtml(card.dato_duro)}</p>
            </section>

            <section class="info-block block-ai">
              <div class="info-block-header">
                <span class="info-block-label">Posibles limitaciones</span>
                <span class="ai-explicit-badge">✨ Opinión de la IA</span>
              </div>
              <p class="info-block-text">${escapeHtml(card.opinion_ia_limitaciones)}</p>
            </section>
          </div>

          <details class="quiz-block">
            <summary class="quiz-summary">
              <span class="quiz-summary-left">
                <span aria-hidden="true" style="font-size: 1.25rem;">💭</span>
                <span>
                  <span class="quiz-title">Piensa en 10 segundos</span>
                  <span class="quiz-sub">Toca para abrir la pregunta de criterio</span>
                </span>
              </span>
              <span class="quiz-chevron" aria-hidden="true">▾</span>
            </summary>
            <div class="quiz-content">
              <p class="quiz-question">${escapeHtml(card.pregunta_criterio)}</p>
              <button type="button" class="quiz-reflect-btn" data-action="open-idea-modal">
                ✏️ Anotar mi reflexión como idea
              </button>
            </div>
          </details>

          <details class="details-accordion">
            <summary class="details-summary">
              <span>Ver detalles y abstract original</span>
              <span class="details-chevron" aria-hidden="true">▾</span>
            </summary>
            <div class="details-body">
              <div class="meta-list">
                <div class="meta-row">
                  <span class="meta-key">Revista</span>
                  <span class="meta-val">${escapeHtml(card.revista || "No disponible")}</span>
                </div>
                <div class="meta-row">
                  <span class="meta-key">Autores</span>
                  <span class="meta-val">${escapeHtml(card.autores || "No disponible")}</span>
                </div>
                <div class="meta-row">
                  <span class="meta-key">DOI</span>
                  <span class="meta-val">
                    ${
                      doiUrl
                        ? `<a href="${escapeHtml(doiUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(card.doi)}</a>`
                        : escapeHtml(card.doi || "No disponible")
                    }
                  </span>
                </div>
                <div class="meta-row">
                  <span class="meta-key">Cultivos relacionados</span>
                  <div class="pill-wrap" style="margin-top: 4px;">${cropsPills}</div>
                </div>
              </div>
              <div class="meta-row">
                <span class="meta-key">Abstract original</span>
                <div class="abstract-box">${escapeHtml(card.abstract_original || "No disponible")}</div>
              </div>
            </div>
          </details>

          ${microtemasHtml}

          <div class="card-actions">
            ${
              openUrl
                ? `<a
                     href="${escapeHtml(openUrl)}"
                     target="_blank"
                     rel="noopener noreferrer"
                     class="btn btn-open-article"
                   >
                     Abrir artículo ↗
                   </a>`
                : `<button type="button" class="btn btn-open-article" disabled>
                     Sin enlace
                   </button>`
            }
            <button
              type="button"
              class="btn btn-save-idea ${savedIdea ? "saved" : ""}"
              data-action="open-idea-modal"
            >
              ${savedIdea ? "✓ Idea guardada" : "💡 Guardar idea"}
            </button>
          </div>
        </div>
      </article>
    `;
  }

  function getActiveDisplayedCard() {
    if (state.activeView === "explorar" && state.exploreSelectedCard) {
      return state.exploreSelectedCard;
    }
    const pick = state.dailyPicks[state.currentPickIndex];
    return pick ? pick.card : null;
  }

  /* ========================================================================
     VISTA 1: HOY (DOSIS DIARIA DE 3 TARJETAS)
     ======================================================================== */

  function renderTodayView() {
    renderPushBanner();

    const totalPicks = state.dailyPicks.length;
    const totalBatch = state.allCards.length;

    els.exploreAllBtn.textContent = `🧭 Explorar todo el lote de hoy (${totalBatch})`;
    els.cardNavControls.classList.toggle("hidden", totalPicks <= 1);

    if (totalPicks === 0) {
      els.cardStage.innerHTML =
        '<div class="state-card"><p>No hay tarjetas disponibles en el lote de hoy.</p></div>';
      return;
    }

    const pick = state.dailyPicks[state.currentPickIndex] || state.dailyPicks[0];
    const areaMeta = getAreaMeta(pick.card.area);
    const stepNum = state.currentPickIndex + 1;

    els.progressLabel.textContent = pick.isSurprise
      ? `${stepNum} de ${totalPicks} · Descubrimiento de hoy`
      : `${stepNum} de ${totalPicks} · Lectura de hoy`;
    els.progressTrack.setAttribute("aria-valuemax", String(totalPicks));
    els.progressTrack.setAttribute("aria-valuenow", String(stepNum));
    els.progressFill.style.width = `${(stepNum / totalPicks) * 100}%`;
    els.progressFill.style.backgroundColor = areaMeta.color;

    els.dailyTabs.innerHTML = state.dailyPicks
      .map((item, idx) => {
        const meta = getAreaMeta(item.card.area);
        const active = idx === state.currentPickIndex;
        const label = item.isSurprise ? "✨ Sorpresa" : `Paper ${idx + 1}`;
        return `
          <button
            type="button"
            role="tab"
            aria-selected="${active}"
            class="card-tab-btn ${active ? "active" : ""}"
            data-pick-index="${idx}"
            style="--tab-color: ${meta.color}; --tab-soft: ${getAreaSoftColor(meta)};"
          >
            <span class="tab-dot" aria-hidden="true"></span>
            <span>${label}</span>
          </button>
        `;
      })
      .join("");

    els.prevCardBtn.disabled = state.currentPickIndex === 0;
    els.nextCardBtn.disabled = state.currentPickIndex >= totalPicks - 1;
    els.nextCardBtn.textContent =
      state.currentPickIndex === totalPicks - 2 ? "Ver sorpresa →" : "Siguiente →";

    renderCardIntoStage(els.cardStage, pick.card, pick.isSurprise);
  }

  /* ========================================================================
     VISTA 2: EXPLORAR (HASTA 60 TARJETAS CON FILTROS COMBINABLES)
     ======================================================================== */

  function hasActiveExploreFilters() {
    return (
      state.exploreArea !== "todas" ||
      state.exploreEnv !== "todos" ||
      state.exploreStudyType !== "todos" ||
      state.exploreSearch.trim() !== ""
    );
  }

  function resetExploreFilters() {
    state.exploreArea = "todas";
    state.exploreEnv = "todos";
    state.exploreStudyType = "todos";
    state.exploreSearch = "";
    state.exploreActiveMicrotema = "";
    els.exploreSearchInput.value = "";
    renderExploreView();
  }

  function filterExploreByMicrotema(microtema) {
    const clean = String(microtema || "").trim().toLowerCase();
    if (!clean) return;

    state.exploreArea = "todas";
    state.exploreEnv = "todos";
    state.exploreStudyType = "todos";
    state.exploreSearch = clean;
    state.exploreActiveMicrotema = clean;
    state.exploreSelectedCard = null;
    els.exploreSearchInput.value = clean;

    switchView("explorar", true);
    showToast(`Filtrando en Explorar por #${clean}`);
  }

  function getFilteredExploreCards() {
    const favAreas = new Set(state.prefs ? state.prefs.areas : []);
    const query = normalizeSearchText(state.exploreSearch);

    return state.allCards.filter((card) => {
      if (state.exploreArea === "mis_areas") {
        if (!favAreas.has(card.area)) return false;
      } else if (state.exploreArea !== "todas") {
        if (card.area !== state.exploreArea) return false;
      }

      if (state.exploreEnv !== "todos") {
        if (normalizeTrialEnv(card.entorno_ensayo) !== state.exploreEnv) return false;
      }

      if (state.exploreStudyType !== "todos") {
        if (normalizeStudyType(card.tipo_estudio) !== state.exploreStudyType) return false;
      }

      if (query) {
        const haystack = normalizeSearchText(
          [
            card.titulo_es,
            card.titulo_original,
            card.area,
            card.revista,
            card.autores,
            card.problema_real,
            card.dato_duro,
            ...(Array.isArray(card.cultivos_relacionados) ? card.cultivos_relacionados : []),
            ...getCardMicrotemas(card),
          ].join(" ")
        );
        if (!haystack.includes(query)) return false;
      }

      return true;
    });
  }

  function openExploreDetail(card) {
    if (!card) return;
    state.exploreScrollY = window.scrollY;
    state.exploreSelectedCard = card;
    renderExploreView();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function closeExploreDetail() {
    state.exploreSelectedCard = null;
    renderExploreView();
    window.scrollTo({ top: state.exploreScrollY || 0, behavior: "instant" });
  }

  function renderExploreControls() {
    const total = state.allCards.length;
    const favAreas = new Set(state.prefs ? state.prefs.areas : []);
    const favCount = state.allCards.filter((c) => favAreas.has(c.area)).length;

    // 1. Selector de Área (15 áreas exactas + conteo en el lote actual)
    const countsByArea = new Map();
    for (const card of state.allCards) {
      countsByArea.set(card.area, (countsByArea.get(card.area) || 0) + 1);
    }

    const areaOptions = [
      `<option value="todas">Todas las áreas (${total})</option>`,
      `<option value="mis_areas">⭐ Mis 3 áreas favoritas (${favCount})</option>`,
      ...AREAS_CATALOG.map((area) => {
        const cnt = countsByArea.get(area.name) || 0;
        return `<option value="${escapeHtml(area.name)}">${area.emoji} ${escapeHtml(
          area.name
        )} (${cnt})</option>`;
      }),
    ];

    // Si existiera un área extra fuera del catálogo, incluirla sin fallar
    for (const [extraArea, cnt] of countsByArea.entries()) {
      if (!AREA_MAP.has(extraArea)) {
        areaOptions.push(
          `<option value="${escapeHtml(extraArea)}">🌱 ${escapeHtml(extraArea)} (${cnt})</option>`
        );
      }
    }

    els.exploreAreaSelect.innerHTML = areaOptions.join("");
    els.exploreAreaSelect.value = state.exploreArea;

    // 2. Chips de Entorno de ensayo (con conteo y destaque para Campo)
    const countsByEnv = new Map();
    for (const card of state.allCards) {
      const envKey = normalizeTrialEnv(card.entorno_ensayo);
      if (envKey) {
        countsByEnv.set(envKey, (countsByEnv.get(envKey) || 0) + 1);
      }
    }

    els.exploreEnvFilters.innerHTML = [
      `<button type="button" class="filter-chip ${
        state.exploreEnv === "todos" ? "active" : ""
      }" data-filter-env="todos">Todos (${total})</button>`,
      ...TRIAL_ENVIRONMENTS.map((env) => {
        const cnt = countsByEnv.get(env.value) || 0;
        const active = state.exploreEnv === env.value;
        return `
          <button
            type="button"
            class="filter-chip ${env.chipClass} ${active ? "active" : ""}"
            data-filter-env="${escapeHtml(env.value)}"
          >
            ${env.emoji} ${escapeHtml(env.label)} (${cnt})
          </button>
        `;
      }),
    ].join("");

    // 3. Chips de Tipo de estudio
    const countsByStudy = new Map();
    for (const card of state.allCards) {
      const sKey = normalizeStudyType(card.tipo_estudio);
      if (sKey) {
        countsByStudy.set(sKey, (countsByStudy.get(sKey) || 0) + 1);
      }
    }

    els.exploreStudyFilters.innerHTML = [
      `<button type="button" class="filter-chip ${
        state.exploreStudyType === "todos" ? "active" : ""
      }" data-filter-study="todos">Todos (${total})</button>`,
      ...STUDY_TYPES.map((st) => {
        const cnt = countsByStudy.get(st.value) || 0;
        const active = state.exploreStudyType === st.value;
        return `
          <button
            type="button"
            class="filter-chip ${active ? "active" : ""}"
            data-filter-study="${escapeHtml(st.value)}"
          >
            ${st.emoji} ${escapeHtml(st.label)} (${cnt})
          </button>
        `;
      }),
    ].join("");

    // Botones de limpiar búsqueda y limpiar filtros
    els.exploreSearchClearBtn.classList.toggle("hidden", state.exploreSearch.trim() === "");
    els.exploreClearFiltersBtn.classList.toggle("hidden", !hasActiveExploreFilters());

    // Barra de microtema activo si proviene de clic en etiqueta
    const showMicrotemaBar =
      Boolean(state.exploreActiveMicrotema) &&
      normalizeSearchText(state.exploreSearch) ===
        normalizeSearchText(state.exploreActiveMicrotema);
    els.exploreActiveTagBar.classList.toggle("hidden", !showMicrotemaBar);
    if (showMicrotemaBar) {
      els.exploreActiveTagText.textContent = `Microtema activo: #${state.exploreActiveMicrotema}`;
    }
  }

  function renderExploreView() {
    if (state.exploreSelectedCard) {
      els.exploreBrowsePanel.classList.add("hidden");
      els.exploreDetailPanel.classList.remove("hidden");

      const isOutside =
        state.prefs && !state.prefs.areas.includes(state.exploreSelectedCard.area);
      els.exploreDetailContext.textContent = state.exploreSelectedCard.area || "Lote de hoy";
      renderCardIntoStage(els.exploreCardStage, state.exploreSelectedCard, isOutside);
      return;
    }

    els.exploreDetailPanel.classList.add("hidden");
    els.exploreBrowsePanel.classList.remove("hidden");

    renderExploreControls();

    const filtered = getFilteredExploreCards();
    const total = state.allCards.length;

    els.exploreCountLabel.textContent =
      filtered.length === total
        ? `${total} artículos disponibles en el lote de hoy.`
        : `Mostrando ${filtered.length} de ${total} artículos de hoy.`;

    if (filtered.length === 0) {
      els.exploreList.innerHTML = `
        <div class="state-card">
          <div class="state-emoji" aria-hidden="true">🔎</div>
          <h3 class="state-title">Sin artículos con esos filtros</h3>
          <p class="state-desc">
            Prueba ampliando el área, el entorno de ensayo o borrando el término de búsqueda.
          </p>
          <button type="button" class="btn btn-soft btn-sm" data-action="reset-explore-filters">
            Limpiar todos los filtros
          </button>
        </div>
      `;
      return;
    }

    els.exploreList.innerHTML = filtered
      .map((card) => {
        const meta = getAreaMeta(card.area);
        const soft = getAreaSoftColor(meta);
        const cardId = getCardId(card);
        const isSaved = Boolean(findIdeaForCard(card));
        const studyKey = normalizeStudyType(card.tipo_estudio);
        const envKey = normalizeTrialEnv(card.entorno_ensayo);
        const studyMeta = STUDY_TYPE_MAP.get(studyKey);
        const envMeta = ENV_MAP.get(envKey);
        const microtemasHtml = buildMicrotemasHtml(card, true);

        return `
          <div
            class="explorer-item"
            role="button"
            tabindex="0"
            data-open-card-id="${escapeHtml(cardId)}"
            style="--area-color: ${meta.color}; --area-soft: ${soft}; --area-border: ${meta.border};"
          >
            <div class="card-pills" style="margin-bottom: 0;">
              <span class="pill pill-area">${meta.emoji} ${escapeHtml(card.area)}</span>
              ${
                envMeta
                  ? `<span class="meta-badge ${envMeta.badgeClass}">${envMeta.emoji} ${escapeHtml(
                      envMeta.label
                    )}</span>`
                  : ""
              }
              ${
                studyMeta
                  ? `<span class="meta-badge ${studyMeta.badgeClass}">${studyMeta.emoji} ${escapeHtml(
                      studyMeta.label
                    )}</span>`
                  : ""
              }
              ${isSaved ? '<span class="pill pill-oa">💡 Guardado</span>' : ""}
            </div>
            <p class="explorer-item-title">${escapeHtml(card.titulo_es || card.titulo_original)}</p>
            ${microtemasHtml}
            <div class="explorer-item-meta">
              <span>${escapeHtml(card.revista || "")}${card.anio ? ` · ${escapeHtml(card.anio)}` : ""}</span>
              <span class="explorer-item-read">Leer →</span>
            </div>
          </div>
        `;
      })
      .join("");
  }

  /* ========================================================================
     MODAL GUARDAR / EDITAR IDEA
     ======================================================================== */

  function openIdeaModal(card) {
    if (!card) return;
    state.modalCard = card;
    const existing = findIdeaForCard(card);

    els.ideaModalTitle.textContent = existing ? "Editar idea guardada" : "Guardar idea";
    els.ideaModalPaperRef.textContent = `${getAreaMeta(card.area).emoji} ${card.area} · ${
      card.titulo_es || card.titulo_original
    }`;
    els.ideaNoteInput.value = existing ? existing.nota : "";
    els.ideaCharCount.textContent = `${els.ideaNoteInput.value.length} / 280`;
    els.deleteIdeaModalBtn.classList.toggle("hidden", !existing);

    els.ideaModal.classList.remove("hidden");
    window.setTimeout(() => els.ideaNoteInput.focus(), 60);
  }

  function closeIdeaModal() {
    els.ideaModal.classList.add("hidden");
    state.modalCard = null;
  }

  function saveIdeaFromModal(event) {
    event.preventDefault();
    if (!state.modalCard) return;

    const note = els.ideaNoteInput.value.trim();
    if (!note) {
      showToast("Escribe una nota breve antes de guardar.");
      return;
    }

    const card = state.modalCard;
    const id = getCardId(card);
    const nowIso = new Date().toISOString().slice(0, 10);

    const record = {
      id,
      id_openalex: card.id_openalex || "",
      doi: card.doi || "",
      titulo_es: card.titulo_es || card.titulo_original || "",
      titulo_original: card.titulo_original || "",
      area: card.area || "",
      revista: card.revista || "",
      anio: card.anio || "",
      enlace_abierto: card.enlace_abierto || "",
      cultivos_relacionados: Array.isArray(card.cultivos_relacionados)
        ? card.cultivos_relacionados
        : [],
      microtemas: getCardMicrotemas(card),
      nota: note,
      fecha_guardado: nowIso,
    };

    const existingIdx = state.ideas.findIndex((item) => item.id === id);
    if (existingIdx >= 0) {
      state.ideas[existingIdx] = record;
    } else {
      state.ideas.unshift(record);
    }

    persistIdeas();
    closeIdeaModal();
    renderTodayView();
    renderExploreView();
    renderIdeasView();
    showToast(existingIdx >= 0 ? "Idea actualizada ✓" : "Idea guardada en tu Banco ✓");
  }

  function deleteIdeaById(ideaId) {
    state.ideas = state.ideas.filter((item) => item.id !== ideaId);
    persistIdeas();
    renderTodayView();
    renderExploreView();
    renderIdeasView();
    showToast("Idea eliminada");
  }

  /* ========================================================================
     VISTA 3: BANCO DE IDEAS + EXPORTAR / COPIAR MARKDOWN
     ======================================================================== */

  function renderIdeasView() {
    const total = state.ideas.length;
    els.ideasSubtitle.textContent =
      total === 0
        ? "Guarda notas de 1 línea desde cualquier paper para construir tu libreta."
        : `${total} ${total === 1 ? "idea guardada" : "ideas guardadas"} en este dispositivo.`;

    els.copyIdeasBtn.disabled = total === 0;
    els.exportIdeasBtn.disabled = total === 0;

    if (total === 0) {
      els.ideasList.innerHTML = `
        <div class="state-card">
          <div class="state-emoji" aria-hidden="true">💡</div>
          <h3 class="state-title">Tu Banco de ideas está vacío</h3>
          <p class="state-desc">
            Cuando leas un paper en <strong>Hoy</strong> o <strong>Explorar</strong>, toca
            <strong>Guardar idea</strong> para anotar qué probarías en campo o laboratorio.
          </p>
        </div>
      `;
      return;
    }

    const q = normalizeSearchText(state.ideasSearch);
    const filtered = q
      ? state.ideas.filter((item) => {
          const haystack = normalizeSearchText(
            [
              item.nota,
              item.titulo_es,
              item.titulo_original,
              item.area,
              item.revista,
              ...(item.cultivos_relacionados || []),
              ...(item.microtemas || []),
            ].join(" ")
          );
          return haystack.includes(q);
        })
      : state.ideas;

    if (filtered.length === 0) {
      els.ideasList.innerHTML = `
        <div class="state-card">
          <div class="state-emoji" aria-hidden="true">🔎</div>
          <h3 class="state-title">Sin coincidencias</h3>
          <p class="state-desc">Prueba con otra palabra clave, cultivo, microtema o área.</p>
        </div>
      `;
      return;
    }

    els.ideasList.innerHTML = filtered
      .map((item) => {
        const meta = getAreaMeta(item.area);
        const soft = getAreaSoftColor(meta);
        const openUrl = sanitizeUrl(item.enlace_abierto);
        return `
          <article
            class="idea-card"
            style="--area-color: ${meta.color}; --area-soft: ${soft}; --area-border: ${meta.border};"
          >
            <div class="card-pills" style="margin-bottom: 0;">
              <span class="pill pill-area">${meta.emoji} ${escapeHtml(item.area)}</span>
              ${item.anio ? `<span class="pill pill-neutral">${escapeHtml(item.anio)}</span>` : ""}
            </div>

            <p class="idea-note-bubble">“${escapeHtml(item.nota)}”</p>
            <h3 class="idea-paper-title">${escapeHtml(item.titulo_es || item.titulo_original)}</h3>

            <div class="idea-card-footer">
              <span class="idea-date">Guardado: ${escapeHtml(item.fecha_guardado || "")}</span>
              <div class="idea-btn-group">
                ${
                  openUrl
                    ? `<a href="${escapeHtml(openUrl)}" target="_blank" rel="noopener noreferrer" class="tiny-action-btn">Abrir ↗</a>`
                    : ""
                }
                <button type="button" class="tiny-action-btn" data-edit-idea="${escapeHtml(item.id)}">
                  Editar
                </button>
                <button type="button" class="tiny-action-btn danger" data-delete-idea="${escapeHtml(item.id)}">
                  Borrar
                </button>
              </div>
            </div>
          </article>
        `;
      })
      .join("");
  }

  function buildIdeasMarkdown() {
    const header = [
      "# Banco de ideas · Agrexandria",
      `Exportado: ${new Date().toISOString().slice(0, 10)}`,
      `Total de ideas: ${state.ideas.length}`,
      "",
    ];

    const body = state.ideas.map((item, idx) => {
      const crops =
        item.cultivos_relacionados && item.cultivos_relacionados.length > 0
          ? item.cultivos_relacionados.join(", ")
          : "general";
      const microtemas =
        item.microtemas && item.microtemas.length > 0
          ? `\n- **Microtemas:** ${item.microtemas.map((t) => `#${t}`).join(" ")}`
          : "";
      return [
        `## ${idx + 1}. ${item.titulo_es || item.titulo_original}`,
        `- **Mi idea:** ${item.nota}`,
        `- **Área:** ${item.area} (${item.anio || "s/f"})`,
        `- **Revista:** ${item.revista || "No disponible"}`,
        `- **Cultivos:** ${crops}${microtemas}`,
        `- **Enlace:** ${item.enlace_abierto || item.doi || "No disponible"}`,
        `- **Guardado el:** ${item.fecha_guardado || ""}`,
        "",
      ].join("\n");
    });

    return [...header, ...body].join("\n");
  }

  async function copyIdeasToClipboard() {
    if (state.ideas.length === 0) return;
    const md = buildIdeasMarkdown();
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(md);
      } else {
        const tmp = document.createElement("textarea");
        tmp.value = md;
        tmp.style.position = "fixed";
        tmp.style.opacity = "0";
        document.body.appendChild(tmp);
        tmp.select();
        document.execCommand("copy");
        document.body.removeChild(tmp);
      }
      showToast("Ideas copiadas en formato Markdown 📋");
    } catch {
      showToast("No se pudo copiar automáticamente; usa Exportar .md");
    }
  }

  function downloadIdeasMarkdown() {
    if (state.ideas.length === 0) return;
    const md = buildIdeasMarkdown();
    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `agrexandria-ideas-${new Date().toISOString().slice(0, 10)}.md`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast("Archivo .md descargado ⬇️");
  }

  /* ========================================================================
     VISTA 4: AJUSTES
     ======================================================================== */

  function renderSettingsView() {
    if (!state.prefs) return;

    els.settingsAreasPills.innerHTML = state.prefs.areas
      .map((areaName) => {
        const meta = getAreaMeta(areaName);
        const soft = getAreaSoftColor(meta);
        return `
          <span
            class="pill pill-area"
            style="--area-color: ${meta.color}; --area-soft: ${soft}; --area-border: ${meta.border};"
          >
            ${meta.emoji} ${escapeHtml(areaName)}
          </span>
        `;
      })
      .join("");

    if (state.prefs.crops.length === 0) {
      els.settingsCropsPills.innerHTML =
        '<span class="pill pill-neutral">Todos los cultivos (sin filtro específico)</span>';
    } else {
      els.settingsCropsPills.innerHTML = state.prefs.crops
        .map((tag) => {
          const crop = CROP_MAP.get(tag);
          return `<span class="pill pill-oa">${
            crop ? `${crop.emoji} ${escapeHtml(crop.label)}` : escapeHtml(tag)
          }</span>`;
        })
        .join("");
    }

    const presentAreasCount = new Set(state.allCards.map((c) => c.area)).size;
    els.settingsBatchInfo.textContent = `Fecha del lote: ${state.batchDate || "—"} · ${
      state.allCards.length
    } artículos en ${presentAreasCount} áreas disponibles hoy.`;

    renderPushSettings();
  }

  /* ========================================================================
     NOTIFICACIONES WEB PUSH NATIVAS (VAPID + SUPABASE)
     ======================================================================== */

  let swRegistrationPromise = null;

  const pushHelper = (() => {
    const baseUrl = SUPABASE_URL.trim().replace(/\/+$/, "").replace(/\/rest\/v1$/i, "");

    function buildSupabaseHeaders(apiKey) {
      const headers = {
        apikey: apiKey,
        "Content-Type": "application/json",
      };
      // Importante (Supabase 2026): nunca enviar llaves sb_publishable_ en Authorization: Bearer
      if (typeof apiKey === "string" && apiKey.startsWith("eyJ")) {
        headers.Authorization = `Bearer ${apiKey}`;
      }
      return headers;
    }

    function isIosDevice() {
      const ua = navigator.userAgent || "";
      return (
        /iPad|iPhone|iPod/.test(ua) ||
        (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
      );
    }

    function isStandaloneMode() {
      return (
        (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) ||
        window.navigator.standalone === true
      );
    }

    function isIosOutsideStandalone() {
      return isIosDevice() && !isStandaloneMode();
    }

    function isBrowserSupported() {
      return (
        "Notification" in window &&
        "serviceWorker" in navigator &&
        "PushManager" in window
      );
    }

    function urlBase64ToUint8Array(base64String) {
      const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
      const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
      const rawData = window.atob(base64);
      const outputArray = new Uint8Array(rawData.length);
      for (let i = 0; i < rawData.length; i += 1) {
        outputArray[i] = rawData.charCodeAt(i);
      }
      return outputArray;
    }

    function arrayBufferToBase64Url(buffer) {
      if (!buffer) return "";
      const bytes = new Uint8Array(buffer);
      let binary = "";
      for (let i = 0; i < bytes.byteLength; i += 1) {
        binary += String.fromCharCode(bytes[i]);
      }
      return window.btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    }

    function extractSubscriptionData(subscription) {
      const json = typeof subscription.toJSON === "function" ? subscription.toJSON() : {};
      const endpoint = subscription.endpoint || json.endpoint || "";
      const p256dh =
        json.keys?.p256dh ||
        (typeof subscription.getKey === "function"
          ? arrayBufferToBase64Url(subscription.getKey("p256dh"))
          : "");
      const auth =
        json.keys?.auth ||
        (typeof subscription.getKey === "function"
          ? arrayBufferToBase64Url(subscription.getKey("auth"))
          : "");
      return { endpoint, p256dh, auth };
    }

    async function getExistingRegistration() {
      if (!("serviceWorker" in navigator)) return null;
      try {
        return (
          (await navigator.serviceWorker.getRegistration("./")) ||
          (await navigator.serviceWorker.getRegistration()) ||
          null
        );
      } catch {
        return null;
      }
    }

    async function ensureServiceWorkerReady() {
      if (!("serviceWorker" in navigator)) {
        throw new Error("Este navegador no soporta Service Workers.");
      }
      if (!swRegistrationPromise) {
        swRegistrationPromise = navigator.serviceWorker.register("./sw.js");
      }
      await swRegistrationPromise;
      return navigator.serviceWorker.ready;
    }

    async function postSupabaseRpc(rpcName, payload) {
      const response = await fetch(`${baseUrl}/rest/v1/rpc/${rpcName}`, {
        method: "POST",
        headers: buildSupabaseHeaders(SUPABASE_PUBLISHABLE_KEY),
        body: JSON.stringify(payload),
      });
      if (!response.ok) {
        const detail = await response.text().catch(() => "");
        throw new Error(`Supabase RPC ${rpcName} falló (${response.status}): ${detail}`);
      }
      return true;
    }

    async function detectStatus() {
      if (isIosOutsideStandalone()) {
        return "ios_install";
      }
      if (!window.isSecureContext || !isBrowserSupported()) {
        return "unsupported";
      }
      if (Notification.permission === "denied") {
        return "blocked";
      }

      const registration = await getExistingRegistration();
      if (!registration || !registration.pushManager) {
        return "unsubscribed";
      }

      try {
        const subscription = await registration.pushManager.getSubscription();
        if (subscription && Notification.permission === "granted") {
          return "subscribed";
        }
      } catch {
        // Ignorar errores transitorios al inspeccionar suscripción
      }
      return "unsubscribed";
    }

    async function subscribe(areas) {
      if (isIosOutsideStandalone()) {
        return { status: "ios_install" };
      }
      if (!window.isSecureContext || !isBrowserSupported()) {
        return { status: "unsupported" };
      }

      const permission = await Notification.requestPermission();
      if (permission === "denied") {
        return { status: "blocked" };
      }
      if (permission !== "granted") {
        return { status: "dismissed" };
      }

      const registration = await ensureServiceWorkerReady();
      let subscription = await registration.pushManager.getSubscription();
      let createdNow = false;

      if (!subscription) {
        const applicationServerKey = urlBase64ToUint8Array(VAPID_PUBLIC_KEY);
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey,
        });
        createdNow = true;
      }

      const { endpoint, p256dh, auth } = extractSubscriptionData(subscription);
      if (!endpoint || !p256dh || !auth) {
        if (createdNow) {
          await subscription.unsubscribe().catch(() => {});
        }
        throw new Error("La suscripción Web Push no devolvió claves completas.");
      }

      const safeAreas = Array.isArray(areas) ? areas : [];

      try {
        await postSupabaseRpc("register_push_subscription", {
          p_endpoint: endpoint,
          p_p256dh: p256dh,
          p_auth: auth,
          p_areas: safeAreas,
        });
      } catch (error) {
        if (createdNow) {
          await subscription.unsubscribe().catch(() => {});
        }
        throw error;
      }

      return { status: "subscribed" };
    }

    async function unsubscribe() {
      const registration = await getExistingRegistration();
      const subscription =
        registration && registration.pushManager
          ? await registration.pushManager.getSubscription()
          : null;

      const endpoint = subscription ? subscription.endpoint : "";

      if (subscription) {
        await subscription.unsubscribe();
      }

      if (endpoint) {
        await postSupabaseRpc("unregister_push_subscription", {
          p_endpoint: endpoint,
        });
      }

      return { status: "unsubscribed" };
    }

    async function syncAreas(areas) {
      if (!window.isSecureContext || !isBrowserSupported()) return;
      if (Notification.permission !== "granted") return;

      const registration = await getExistingRegistration();
      if (!registration || !registration.pushManager) return;

      const subscription = await registration.pushManager.getSubscription();
      if (!subscription) return;

      const { endpoint, p256dh, auth } = extractSubscriptionData(subscription);
      if (!endpoint || !p256dh || !auth) return;

      await postSupabaseRpc("register_push_subscription", {
        p_endpoint: endpoint,
        p_p256dh: p256dh,
        p_auth: auth,
        p_areas: Array.isArray(areas) ? areas : [],
      });
    }

    return {
      detectStatus,
      subscribe,
      unsubscribe,
      syncAreas,
    };
  })();

  function renderPushBanner() {
    if (!els.pushPromoBanner) return;

    const { status, busy, bannerDismissed } = state.push;
    const shouldShow =
      !bannerDismissed && (status === "unsubscribed" || status === "ios_install");

    els.pushPromoBanner.classList.toggle("hidden", !shouldShow);
    if (!shouldShow) return;

    if (status === "ios_install") {
      els.pushBannerTitle.textContent = "Activa alertas en tu iPhone";
      els.pushBannerDesc.textContent =
        "Usa Compartir → «Agregar a inicio» para habilitar avisos diarios.";
      els.pushBannerEnableBtn.textContent = "Ver cómo";
      els.pushBannerEnableBtn.disabled = false;
    } else {
      els.pushBannerTitle.textContent = "Recibe tu aviso diario";
      els.pushBannerDesc.textContent =
        "Te avisamos cada mañana cuando el nuevo lote agronómico esté listo.";
      els.pushBannerEnableBtn.textContent = busy ? "Activando..." : "Activar";
      els.pushBannerEnableBtn.disabled = busy;
    }
  }

  function renderPushSettings() {
    if (!els.pushStatusBadge || !els.pushStatusHelp || !els.pushToggleBtn) return;

    const { status, busy } = state.push;
    const badge = els.pushStatusBadge;
    const help = els.pushStatusHelp;
    const btn = els.pushToggleBtn;

    badge.className = "push-status-pill";
    btn.classList.remove("btn-primary", "btn-soft");

    if (status === "checking") {
      badge.classList.add("push-status-inactive");
      badge.textContent = "Comprobando...";
      help.textContent = "Verificando compatibilidad y estado de notificaciones en este dispositivo.";
      btn.classList.add("btn-soft");
      btn.textContent = "Comprobando...";
      btn.disabled = true;
      return;
    }

    if (status === "subscribed") {
      badge.classList.add("push-status-active");
      badge.textContent = "Activadas";
      help.textContent =
        "Recibirás un aviso diario en este dispositivo cuando se publique el nuevo lote de papers.";
      btn.classList.add("btn-soft");
      btn.textContent = busy ? "Desactivando..." : "Desactivar notificaciones";
      btn.disabled = busy;
      return;
    }

    if (status === "blocked") {
      badge.classList.add("push-status-blocked");
      badge.textContent = "Bloqueadas";
      help.textContent =
        "El navegador tiene bloqueadas las notificaciones para Agrexandria. Habilítalas desde los permisos del sitio y vuelve a intentarlo.";
      btn.classList.add("btn-soft");
      btn.textContent = "Notificaciones bloqueadas";
      btn.disabled = true;
      return;
    }

    if (status === "ios_install") {
      badge.classList.add("push-status-ios");
      badge.textContent = "Instala la app en iPhone para activar";
      help.textContent =
        "En Safari (iPhone/iPad), toca el botón Compartir y elige «Agregar a inicio». Luego abre Agrexandria desde tu pantalla de inicio para activar las alertas.";
      btn.classList.add("btn-soft");
      btn.textContent = "Agrega a inicio para activar";
      btn.disabled = true;
      return;
    }

    if (status === "unsupported") {
      badge.classList.add("push-status-unsupported");
      badge.textContent = "No compatible";
      help.textContent =
        "Este navegador o contexto no admite notificaciones Web Push (requiere HTTPS y un navegador moderno).";
      btn.classList.add("btn-soft");
      btn.textContent = "No disponible en este navegador";
      btn.disabled = true;
      return;
    }

    // Estado por defecto: "unsubscribed"
    badge.classList.add("push-status-inactive");
    badge.textContent = "Desactivadas";
    help.textContent =
      "Activa un aviso diario liviano para saber cuándo llegó el nuevo lote agronómico del día.";
    btn.classList.add("btn-primary");
    btn.textContent = busy ? "Activando..." : "Activar notificaciones";
    btn.disabled = busy;
  }

  function renderPushUI() {
    renderPushBanner();
    renderPushSettings();
  }

  async function refreshPushStatus() {
    try {
      state.push.status = await pushHelper.detectStatus();
    } catch {
      state.push.status = "unsupported";
    }
    renderPushUI();
  }

  async function handlePushEnable() {
    if (state.push.busy) return;
    if (state.push.status === "ios_install") {
      switchView("ajustes", true);
      return;
    }

    state.push.busy = true;
    renderPushUI();

    try {
      const areas = state.prefs && Array.isArray(state.prefs.areas) ? state.prefs.areas : [];
      const result = await pushHelper.subscribe(areas);

      if (result.status === "subscribed") {
        state.push.status = "subscribed";
        showToast("Alertas diarias activadas 🔔");
      } else if (result.status === "blocked") {
        state.push.status = "blocked";
        showToast("Permiso bloqueado en el navegador");
      } else if (result.status === "ios_install") {
        state.push.status = "ios_install";
        showToast("Agrega Agrexandria a inicio para activar alertas");
      } else if (result.status === "unsupported") {
        state.push.status = "unsupported";
        showToast("Tu navegador no admite notificaciones push");
      } else {
        state.push.status = "unsubscribed";
        showToast("No se otorgó permiso para notificaciones");
      }
    } catch {
      await refreshPushStatus();
      showToast("No se pudieron activar las alertas. Intenta de nuevo.");
    } finally {
      state.push.busy = false;
      renderPushUI();
    }
  }

  async function handlePushDisable() {
    if (state.push.busy) return;

    state.push.busy = true;
    renderPushUI();

    try {
      await pushHelper.unsubscribe();
      state.push.status = "unsubscribed";
      showToast("Alertas diarias desactivadas");
    } catch {
      await refreshPushStatus();
      showToast("Se desactivó en este dispositivo; verifica tu conexión.");
    } finally {
      state.push.busy = false;
      renderPushUI();
    }
  }

  function handlePushToggle() {
    if (state.push.status === "subscribed") {
      handlePushDisable();
    } else if (state.push.status === "unsubscribed") {
      handlePushEnable();
    }
  }

  function dismissPushBanner() {
    state.push.bannerDismissed = true;
    safeStorageSet(STORAGE_KEYS.PUSH_BANNER_DISMISSED, "1");
    renderPushBanner();
  }

  /* ========================================================================
     SWIPE TÁCTIL HORIZONTAL EN LAS 3 TARJETAS DE HOY
     ======================================================================== */

  function attachSwipeHandlers() {
    let startX = 0;
    let startY = 0;
    let tracking = false;

    els.cardStage.addEventListener(
      "touchstart",
      (e) => {
        if (e.touches.length !== 1) return;
        startX = e.touches[0].clientX;
        startY = e.touches[0].clientY;
        tracking = true;
      },
      { passive: true }
    );

    els.cardStage.addEventListener(
      "touchend",
      (e) => {
        if (!tracking || e.changedTouches.length !== 1) return;
        tracking = false;
        const dx = e.changedTouches[0].clientX - startX;
        const dy = e.changedTouches[0].clientY - startY;

        if (Math.abs(dx) > 52 && Math.abs(dx) > Math.abs(dy) * 1.4) {
          if (dx < 0 && state.currentPickIndex < state.dailyPicks.length - 1) {
            state.currentPickIndex += 1;
            renderTodayView();
          } else if (dx > 0 && state.currentPickIndex > 0) {
            state.currentPickIndex -= 1;
            renderTodayView();
          }
        }
      },
      { passive: true }
    );
  }

  /* ========================================================================
     DELEGACIÓN COMPARTIDA PARA TARJETAS PROTAGONISTAS
     ======================================================================== */

  function handleCardStageClick(event) {
    const microtemaBtn = event.target.closest("[data-microtema]");
    if (microtemaBtn) {
      filterExploreByMicrotema(microtemaBtn.dataset.microtema);
      return;
    }

    const trigger = event.target.closest('[data-action="open-idea-modal"]');
    if (trigger) {
      openIdeaModal(getActiveDisplayedCard());
    }
  }

  /* ========================================================================
     EVENTOS Y SERVICE WORKER
     ======================================================================== */

  function bindEvents() {
    // Tema claro / oscuro suave
    els.themeToggleBtn.addEventListener("click", () => {
      applyTheme(state.theme === "dark" ? "light" : "dark", true);
    });
    els.settingsThemeSwitch.addEventListener("click", () => {
      applyTheme(state.theme === "dark" ? "light" : "dark", true);
    });

    // Reintentar / recargar lote
    els.retryLoadBtn.addEventListener("click", loadTodayBatch);
    els.reloadBatchBtn.addEventListener("click", () => {
      loadTodayBatch();
      showToast("Recargando lote de hoy...");
    });

    // Onboarding
    els.areasChoiceGrid.addEventListener("click", (e) => {
      const tile = e.target.closest("[data-area]");
      if (tile) handleAreaChoiceClick(tile.dataset.area);
    });

    els.cropsChoiceGrid.addEventListener("click", (e) => {
      const tile = e.target.closest("[data-crop]");
      if (tile) handleCropChoiceClick(tile.dataset.crop);
    });

    els.onboardingNextBtn.addEventListener("click", () => {
      if (state.draftAreas.length !== 3) return;
      state.onboardingStep = 2;
      renderOnboardingStep();
      window.scrollTo({ top: 0, behavior: "smooth" });
    });

    els.onboardingBackBtn.addEventListener("click", () => {
      state.onboardingStep = 1;
      renderOnboardingStep();
      window.scrollTo({ top: 0, behavior: "smooth" });
    });

    els.onboardingCancelBtn.addEventListener("click", () => {
      if (!state.prefs) return;
      els.onboardingView.classList.add("hidden");
      showMainApp();
    });

    els.onboardingFinishBtn.addEventListener("click", finishOnboarding);

    // Pestañas y botones de las 3 tarjetas de Hoy
    els.dailyTabs.addEventListener("click", (e) => {
      const tab = e.target.closest("[data-pick-index]");
      if (!tab) return;
      state.currentPickIndex = Number(tab.dataset.pickIndex);
      renderTodayView();
    });

    els.prevCardBtn.addEventListener("click", () => {
      if (state.currentPickIndex > 0) {
        state.currentPickIndex -= 1;
        renderTodayView();
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    });

    els.nextCardBtn.addEventListener("click", () => {
      if (state.currentPickIndex < state.dailyPicks.length - 1) {
        state.currentPickIndex += 1;
        renderTodayView();
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    });

    // CTA en Hoy -> lleva directo a la pestaña Explorar
    els.exploreAllBtn.addEventListener("click", () => {
      state.exploreSelectedCard = null;
      switchView("explorar", true);
    });

    // Banner discreto y controles de notificaciones Web Push
    if (els.pushBannerEnableBtn) {
      els.pushBannerEnableBtn.addEventListener("click", handlePushEnable);
    }
    if (els.pushBannerDismissBtn) {
      els.pushBannerDismissBtn.addEventListener("click", dismissPushBanner);
    }
    if (els.pushToggleBtn) {
      els.pushToggleBtn.addEventListener("click", handlePushToggle);
    }

    // Delegación en tarjetas protagonistas (Hoy + Explorar detalle)
    els.cardStage.addEventListener("click", handleCardStageClick);
    els.exploreCardStage.addEventListener("click", handleCardStageClick);

    // Filtros combinables en Explorar
    els.exploreSearchInput.addEventListener("input", (e) => {
      state.exploreSearch = e.target.value;
      if (
        normalizeSearchText(state.exploreSearch) !==
        normalizeSearchText(state.exploreActiveMicrotema)
      ) {
        state.exploreActiveMicrotema = "";
      }
      renderExploreView();
    });

    els.exploreSearchClearBtn.addEventListener("click", () => {
      state.exploreSearch = "";
      state.exploreActiveMicrotema = "";
      els.exploreSearchInput.value = "";
      renderExploreView();
      els.exploreSearchInput.focus();
    });

    els.exploreAreaSelect.addEventListener("change", (e) => {
      state.exploreArea = e.target.value;
      renderExploreView();
    });

    els.exploreEnvFilters.addEventListener("click", (e) => {
      const chip = e.target.closest("[data-filter-env]");
      if (!chip) return;
      state.exploreEnv = chip.dataset.filterEnv;
      renderExploreView();
    });

    els.exploreStudyFilters.addEventListener("click", (e) => {
      const chip = e.target.closest("[data-filter-study]");
      if (!chip) return;
      state.exploreStudyType = chip.dataset.filterStudy;
      renderExploreView();
    });

    els.exploreClearFiltersBtn.addEventListener("click", resetExploreFilters);
    els.exploreClearTagBtn.addEventListener("click", () => {
      state.exploreSearch = "";
      state.exploreActiveMicrotema = "";
      els.exploreSearchInput.value = "";
      renderExploreView();
    });

    // Lista de Explorar (abrir detalle, filtrar por microtema o limpiar filtros)
    els.exploreList.addEventListener("click", (e) => {
      const resetBtn = e.target.closest('[data-action="reset-explore-filters"]');
      if (resetBtn) {
        resetExploreFilters();
        return;
      }

      const microtemaBtn = e.target.closest("[data-microtema]");
      if (microtemaBtn) {
        e.stopPropagation();
        filterExploreByMicrotema(microtemaBtn.dataset.microtema);
        return;
      }

      const item = e.target.closest("[data-open-card-id]");
      if (!item) return;
      const found = state.allCards.find((c) => getCardId(c) === item.dataset.openCardId);
      if (found) openExploreDetail(found);
    });

    els.exploreList.addEventListener("keydown", (e) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      const item = e.target.closest("[data-open-card-id]");
      if (!item || e.target.closest("[data-microtema]")) return;
      e.preventDefault();
      const found = state.allCards.find((c) => getCardId(c) === item.dataset.openCardId);
      if (found) openExploreDetail(found);
    });

    els.exploreBackBtn.addEventListener("click", closeExploreDetail);

    // Navegación inferior (4 pestañas)
    els.bottomNavItems.forEach((btn) => {
      btn.addEventListener("click", () => switchView(btn.dataset.view));
    });

    // Banco de ideas
    els.ideasSearchInput.addEventListener("input", (e) => {
      state.ideasSearch = e.target.value;
      renderIdeasView();
    });

    els.copyIdeasBtn.addEventListener("click", copyIdeasToClipboard);
    els.exportIdeasBtn.addEventListener("click", downloadIdeasMarkdown);

    els.ideasList.addEventListener("click", (e) => {
      const deleteBtn = e.target.closest("[data-delete-idea]");
      if (deleteBtn) {
        deleteIdeaById(deleteBtn.dataset.deleteIdea);
        return;
      }

      const editBtn = e.target.closest("[data-edit-idea]");
      if (editBtn) {
        const idea = state.ideas.find((item) => item.id === editBtn.dataset.editIdea);
        if (idea) {
          const matchedCard =
            state.allCards.find((c) => getCardId(c) === idea.id) || {
              id_openalex: idea.id_openalex || idea.id,
              doi: idea.doi,
              titulo_es: idea.titulo_es,
              titulo_original: idea.titulo_original,
              area: idea.area,
              revista: idea.revista,
              anio: idea.anio,
              enlace_abierto: idea.enlace_abierto,
              cultivos_relacionados: idea.cultivos_relacionados,
              microtemas: idea.microtemas || [],
            };
          openIdeaModal(matchedCard);
        }
      }
    });

    // Ajustes -> cambiar preferencias
    els.editPrefsBtn.addEventListener("click", () => openOnboarding(true));

    // Modal Guardar idea
    els.ideaNoteInput.addEventListener("input", () => {
      els.ideaCharCount.textContent = `${els.ideaNoteInput.value.length} / 280`;
    });

    els.ideaForm.addEventListener("submit", saveIdeaFromModal);
    els.closeIdeaModalBtn.addEventListener("click", closeIdeaModal);
    els.cancelIdeaModalBtn.addEventListener("click", closeIdeaModal);
    els.deleteIdeaModalBtn.addEventListener("click", () => {
      if (state.modalCard) {
        const id = getCardId(state.modalCard);
        closeIdeaModal();
        deleteIdeaById(id);
      }
    });

    els.ideaModal.addEventListener("click", (e) => {
      if (e.target === els.ideaModal) closeIdeaModal();
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !els.ideaModal.classList.contains("hidden")) {
        closeIdeaModal();
      }
    });

    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible" && !state.push.busy) {
        refreshPushStatus();
      }
    });

    attachSwipeHandlers();
  }

  function registerServiceWorker() {
    if (
      "serviceWorker" in navigator &&
      (window.location.protocol === "https:" || window.location.protocol === "http:")
    ) {
      const startRegister = () => {
        swRegistrationPromise = navigator.serviceWorker
          .register("./sw.js")
          .then((reg) => {
            refreshPushStatus();
            return reg;
          })
          .catch(() => {
            swRegistrationPromise = null;
            return null;
          });
      };

      if (document.readyState === "complete") {
        startRegister();
      } else {
        window.addEventListener("load", startRegister, { once: true });
      }
    }
  }

  function init() {
    loadTheme();
    const prefState = loadPreferencesWithMigration();
    state.prefs = prefState.prefs;
    state.needsAreaMigration = prefState.needsMigration;
    state.migratedAreas = prefState.migratedAreas;
    state.migratedCrops = prefState.migratedCrops;
    state.push.bannerDismissed = safeStorageGet(STORAGE_KEYS.PUSH_BANNER_DISMISSED) === "1";
    loadIdeas();
    bindEvents();
    registerServiceWorker();
    refreshPushStatus();
    loadTodayBatch();
  }

  init();
})();
