/* ==========================================================================
   Agrexandria · Biblioteca abierta de agronomía (PWA estática v4 en JS puro)
   ========================================================================== */

(() => {
  "use strict";

  const DATA_URL = "./data/hoy.json";
  const INDEX_URL = "./data/indice.json";
  const ARCHIVE_BASE_URL = "./data/archivo/";

  // API pública de OpenAlex (polite pool sin API key)
  const OPENALEX_API_BASE = "https://api.openalex.org/works";
  const OPENALEX_MAILTO = "agrexandria@users.noreply.github.com";
  const OPENALEX_MIN_YEAR = 2000;
  const OPENALEX_MAX_YEAR = 2026;
  const OPENALEX_DEFAULT_FROM = 2022;
  const OPENALEX_DEFAULT_TO = 2026;

  // Constantes públicas para Web Push nativo (VAPID) y almacén de suscripciones en Supabase
  const SUPABASE_URL = "https://hcclqrdksuotilqephkn.supabase.co";
  const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_5sE92J5ZATXBuOIuI-7-mA_Xgd2jqwS";
  const VAPID_PUBLIC_KEY =
    "BE480afbdhIdSjJP4YOqARNSdvBDlCQPDZ6IbByC_rj7Q2MGNWZnv5gTdxjbwiocdqkkJWlXscWmP-EhF4c-mfE";

  // Claves de almacenamiento local (100% compatibles hacia atrás con v1, v2 y v3)
  const STORAGE_KEYS = {
    PREFS_V2: "agrexandria_prefs_v2",
    PREFS_V1: "paperDelDia_prefs_v1",
    IDEAS: "paperDelDia_ideas_v1",
    IDEAS_NOTES: "agrexandria_embudo_notes_v4",
    THEME: "paperDelDia_theme_v1",
    PUSH_BANNER_DISMISSED: "agrexandria_push_banner_dismissed_v1",
    APPEARANCE: "agrexandria_appearance_v3",
    AREA_WEIGHTS: "agrexandria_area_weights_v3",
    CARD_FEEDBACK: "agrexandria_card_feedback_v3",
    READING_STATS: "agrexandria_reading_stats_v3",
    CUSTOM_BG: "agrexandria_custom_bg_v31",
  };

  // Las 15 áreas exactas definidas en scripts/fetch_openalex.py
  const AREAS_CATALOG = [
    {
      name: "Fitomejoramiento y genética cuantitativa",
      emoji: "🧬",
      color: "#4F46E5",
      softLight: "#EEF0FF",
      softDark: "rgba(79, 70, 229, 0.24)",
      border: "rgba(79, 70, 229, 0.34)",
    },
    {
      name: "Genómica, marcadores y edición génica",
      emoji: "🔬",
      color: "#7C3AED",
      softLight: "#F3ECFF",
      softDark: "rgba(124, 58, 237, 0.24)",
      border: "rgba(124, 58, 237, 0.34)",
    },
    {
      name: "Ecofisiología vegetal y estrés abiótico",
      emoji: "🌿",
      color: "#168A4A",
      softLight: "#E7F7EE",
      softDark: "rgba(22, 138, 74, 0.24)",
      border: "rgba(22, 138, 74, 0.34)",
    },
    {
      name: "Fitopatología agrícola",
      emoji: "🍄",
      color: "#DC2645",
      softLight: "#FEECEF",
      softDark: "rgba(220, 38, 69, 0.24)",
      border: "rgba(220, 38, 69, 0.34)",
    },
    {
      name: "Entomología agrícola y ácaros",
      emoji: "🪲",
      color: "#B91C1C",
      softLight: "#FDECEC",
      softDark: "rgba(185, 28, 28, 0.24)",
      border: "rgba(185, 28, 28, 0.34)",
    },
    {
      name: "Control químico y resistencia",
      emoji: "🧪",
      color: "#C026D3",
      softLight: "#FCEBFF",
      softDark: "rgba(192, 38, 211, 0.24)",
      border: "rgba(192, 38, 211, 0.34)",
    },
    {
      name: "Control biológico, MIP y malezas",
      emoji: "🐞",
      color: "#65A30D",
      softLight: "#F1F9E2",
      softDark: "rgba(101, 163, 13, 0.24)",
      border: "rgba(101, 163, 13, 0.34)",
    },
    {
      name: "Fertilidad y nutrición vegetal",
      emoji: "🌱",
      color: "#D97706",
      softLight: "#FEF4E1",
      softDark: "rgba(217, 119, 6, 0.24)",
      border: "rgba(217, 119, 6, 0.34)",
    },
    {
      name: "Física, química y conservación de suelos",
      emoji: "🪨",
      color: "#9A5226",
      softLight: "#FAEEE6",
      softDark: "rgba(154, 82, 38, 0.25)",
      border: "rgba(154, 82, 38, 0.34)",
    },
    {
      name: "Riego y manejo hídrico",
      emoji: "💧",
      color: "#0891B2",
      softLight: "#E6F7FB",
      softDark: "rgba(8, 145, 178, 0.24)",
      border: "rgba(8, 145, 178, 0.34)",
    },
    {
      name: "Horticultura",
      emoji: "🥬",
      color: "#0D9488",
      softLight: "#E6F7F5",
      softDark: "rgba(13, 148, 136, 0.24)",
      border: "rgba(13, 148, 136, 0.34)",
    },
    {
      name: "Fruticultura",
      emoji: "🍊",
      color: "#E11D6D",
      softLight: "#FDEBF3",
      softDark: "rgba(225, 29, 109, 0.24)",
      border: "rgba(225, 29, 109, 0.34)",
    },
    {
      name: "Poscosecha y calidad",
      emoji: "📦",
      color: "#EA580C",
      softLight: "#FFF0E5",
      softDark: "rgba(234, 88, 12, 0.24)",
      border: "rgba(234, 88, 12, 0.34)",
    },
    {
      name: "Agroecología y sistemas sostenibles",
      emoji: "🐝",
      color: "#059669",
      softLight: "#E6F8F1",
      softDark: "rgba(5, 150, 105, 0.24)",
      border: "rgba(5, 150, 105, 0.34)",
    },
    {
      name: "Agricultura digital y fenotipado",
      emoji: "🛰️",
      color: "#2563EB",
      softLight: "#EAF1FF",
      softDark: "rgba(37, 99, 235, 0.25)",
      border: "rgba(37, 99, 235, 0.34)",
    },
  ];

  // Los 6 grupos de cultivos exactos usados por scripts/generate_daily.py
  const CROP_GROUPS = [
    { tag: "tuberosas y raices", label: "Tuberosas y raíces", examples: "Papa, yuca, camote", emoji: "🥔" },
    { tag: "cereales y granos", label: "Cereales y granos", examples: "Maíz, trigo, arroz, cebada", emoji: "🌾" },
    { tag: "frutales y berries", label: "Frutales y berries", examples: "Cítricos, arándano, uva, palto", emoji: "🫐" },
    { tag: "hortalizas", label: "Hortalizas", examples: "Tomate, pimiento, cebolla, lechuga", emoji: "🍅" },
    { tag: "leguminosas", label: "Leguminosas", examples: "Soya, frijol, lenteja, arveja", emoji: "🫘" },
    {
      tag: "industriales y agroexportacion",
      label: "Industriales y agroexportación",
      examples: "Café, cacao, caña, algodón",
      emoji: "☕",
    },
  ];

  const STUDY_TYPES = [
    { value: "investigacion", label: "Investigación", emoji: "🔬", badgeClass: "badge-study" },
    { value: "revision", label: "Revisión", emoji: "📚", badgeClass: "badge-study-review" },
  ];

  const TRIAL_ENVIRONMENTS = [
    { value: "campo", label: "Campo", emoji: "🌾", badgeClass: "badge-env-campo", chipClass: "filter-chip-campo" },
    { value: "invernadero", label: "Invernadero", emoji: "🏡", badgeClass: "badge-env-invernadero", chipClass: "" },
    { value: "maceta", label: "Maceta", emoji: "🪴", badgeClass: "badge-env-invernadero", chipClass: "" },
    { value: "laboratorio", label: "Laboratorio", emoji: "🧪", badgeClass: "badge-env-lab", chipClass: "" },
    { value: "simulacion", label: "Simulación", emoji: "💻", badgeClass: "badge-env-model", chipClass: "" },
    { value: "revision/mixto", label: "Revisión / Mixto", emoji: "🔀", badgeClass: "badge-env-model", chipClass: "" },
  ];

  // Entornos controlados Agrexandria v4.0
  const ENTORNO_V4_LIST = [
    { value: "Campo abierto", emoji: "🌾", badgeClass: "badge-env-campo" },
    { value: "Invernadero / Protegido", emoji: "🏡", badgeClass: "badge-env-invernadero" },
    { value: "Laboratorio / Cámara", emoji: "🧪", badgeClass: "badge-env-lab" },
    { value: "Modelamiento / Revisión", emoji: "💻", badgeClass: "badge-env-model" },
  ];

  const FUNNEL_STAGES = [
    { key: "guardado", label: "Guardados", shortLabel: "📥 Guardado" },
    { key: "favorito", label: "Favoritos de la semana", shortLabel: "⭐ Favorito" },
    { key: "finalista", label: "Finalistas de tesis", shortLabel: "🎓 Finalista" },
  ];

  const VALID_THEMES = new Set(["botanico", "cientifico", "neon", "espacial"]);
  const NATIVE_DARK_THEMES = new Set(["neon", "espacial"]);
  const VALID_MODES = new Set(["light", "dark"]);
  const VALID_FONTS = new Set(["moderna", "editorial", "amigable", "tecnica"]);
  const VALID_BGS = new Set([
    "liso",
    "botanico",
    "paisaje",
    "nebulosa",
    "galaxia",
    "cuadricula",
    "aura",
    "propia",
  ]);
  const VALID_STAGES = new Set(["guardado", "favorito", "finalista"]);
  const AUDIO_UNAVAILABLE_MSG = "Audio neuronal disponible para los lotes de los últimos 2 días";

  const THEME_LABELS = {
    botanico: "Botánico",
    cientifico: "Científico",
    neon: "Neón",
    espacial: "Espacial",
  };

  const THEME_META_COLORS = {
    botanico_light: "#FAF9F5",
    botanico_dark: "#131821",
    cientifico_light: "#F6F3EC",
    cientifico_dark: "#151619",
    neon_dark: "#090B10",
    espacial_dark: "#06091A",
  };

  const AUDIO_RATES = [1, 1.25, 1.5];
  const EXPLORE_PAGE_SIZE = 40;

  const AREA_MAP = new Map(AREAS_CATALOG.map((item) => [item.name, item]));
  const CROP_MAP = new Map(CROP_GROUPS.map((item) => [item.tag, item]));
  const STUDY_TYPE_MAP = new Map(STUDY_TYPES.map((item) => [item.value, item]));
  const ENV_MAP = new Map(TRIAL_ENVIRONMENTS.map((item) => [item.value, item]));
  const ENTORNO_V4_MAP = new Map(ENTORNO_V4_LIST.map((item) => [item.value, item]));
  const STAGE_MAP = new Map(FUNNEL_STAGES.map((item) => [item.key, item]));

  const DEFAULT_AREA_STYLE = {
    name: "Agronomía",
    emoji: "🌱",
    color: "#15803D",
    softLight: "#E9F7EE",
    softDark: "rgba(21, 128, 61, 0.24)",
    border: "rgba(21, 128, 61, 0.3)",
  };

  // Cachés en memoria para archivo histórico bajo demanda
  const archiveDayCache = new Map(); // fecha -> Array<card>

  // Respaldo en memoria si localStorage está bloqueado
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

  function safeStorageRemove(key) {
    memoryStorage.delete(key);
    try {
      window.localStorage.removeItem(key);
    } catch {
      // Ignora si localStorage no está disponible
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
    appearance: {
      theme: "botanico",
      mode: "light",
      font: "moderna",
      bg: "liso",
    },
    customBgDataUrl: "",
    batchDate: "",
    allCards: [],
    dailyPicks: [], // [{ card, isSurprise, score }]
    todayAreaFilter: "todas", // "todas" | nombre exacto de área
    currentPickIndex: 0,
    activeView: "hoy", // "hoy" | "explorar" | "embudo" | "ajustes"
    prefs: null, // { areas: string[1..15], crops: string[0..3] }
    needsAreaMigration: false,
    migratedCrops: [],
    migratedAreas: [],
    // Embudo / Banco de ideas
    ideas: [],
    ideaNotes: {}, // { [cardId]: string }
    funnelStage: "guardado", // "guardado" | "favorito" | "finalista"
    ideasSearch: "",
    compareIds: [],
    // Aprendizaje local (pesos por área y feedback por tarjeta)
    areaWeights: {},
    cardFeedback: {},
    // Radar agronómico (días activos y lecturas por área)
    readingStats: {
      days: [],
      areaReads: {},
      readIds: {},
    },
    // Pestaña Explorar unificada (Lote de hoy | Histórico | OpenAlex en vivo)
    exploreScope: "hoy", // "hoy" | "historico" | "openalex"
    historyIndex: null, // { actualizado, total_articulos, fechas_disponibles, articulos }
    historyLoading: false,
    historyError: "",
    exploreArea: "todas",
    exploreCrop: "todos",
    exploreEnv: "todos",
    exploreStudyType: "todos",
    exploreLatamOnly: false,
    explorePdfOnly: false,
    exploreCcByOnly: false,
    exploreSearch: "",
    exploreActiveMicrotema: "",
    exploreLimit: EXPLORE_PAGE_SIZE,
    exploreSelectedCard: null,
    exploreSelectedDate: "",
    exploreScrollY: 0,
    // Buscador en vivo hacia OpenAlex
    openalex: {
      query: "",
      yearFrom: OPENALEX_DEFAULT_FROM,
      yearTo: OPENALEX_DEFAULT_TO,
      oaOnly: true,
      loading: false,
      error: "",
      searched: false,
      totalCount: 0,
      results: [],
      abortController: null,
    },
    // Onboarding
    onboardingEditing: false,
    onboardingStep: 1,
    draftAreas: [],
    draftCrops: [],
    // Modales
    modalCard: null,
    modalStage: "guardado",
    shareCard: null,
    shareCardDate: "",
    detailModalCard: null,
    detailModalDate: "",
    // Notificaciones Web Push (VAPID + Supabase)
    push: {
      status: "checking",
      busy: false,
      bannerDismissed: false,
    },
    // Mini reproductor de audio neuronal (HTML5 Audio)
    audio: {
      active: false,
      loading: false,
      playing: false,
      paused: false,
      ended: false,
      currentTime: 0,
      duration: 0,
      rateIndex: 0,
      card: null,
      cardId: "",
      url: "",
      source: "other", // "hoy" | "other"
      unavailableUrls: new Set(),
    },
  };

  // Referencias al DOM
  const els = {
    metaThemeColor: document.getElementById("meta-theme-color"),
    batchDate: document.getElementById("batch-date"),
    themeToggleBtn: document.getElementById("theme-toggle-btn"),
    themeToggleIcon: document.getElementById("theme-toggle-icon"),
    mainContent: document.getElementById("main-content"),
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
    onboardingSelectAllBtn: document.getElementById("onboarding-select-all-btn"),
    onboardingSelectTop3Btn: document.getElementById("onboarding-select-top3-btn"),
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
    hoyAreaChipsWrap: document.getElementById("hoy-area-chips-wrap"),
    hoyAreaChips: document.getElementById("hoy-area-chips"),
    dailyLabel: document.getElementById("daily-label"),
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
    exploreScopeSwitch: document.getElementById("explore-scope-switch"),
    exploreScopeHoyBtn: document.getElementById("explore-scope-hoy-btn"),
    exploreScopeHistBtn: document.getElementById("explore-scope-hist-btn"),
    exploreScopeOpenAlexBtn: document.getElementById("explore-scope-openalex-btn"),
    exploreLocalFiltersPanel: document.getElementById("explore-local-filters-panel"),
    exploreOpenAlexPanel: document.getElementById("explore-openalex-panel"),
    openalexQueryInput: document.getElementById("openalex-query-input"),
    openalexQueryClearBtn: document.getElementById("openalex-query-clear-btn"),
    openalexYearFrom: document.getElementById("openalex-year-from"),
    openalexYearTo: document.getElementById("openalex-year-to"),
    openalexOaToggle: document.getElementById("openalex-oa-toggle"),
    openalexSearchBtn: document.getElementById("openalex-search-btn"),
    exploreSearchInput: document.getElementById("explore-search-input"),
    exploreSearchClearBtn: document.getElementById("explore-search-clear-btn"),
    exploreAreaSelect: document.getElementById("explore-area-select"),
    exploreCropSelect: document.getElementById("explore-crop-select"),
    exploreEnvSelect: document.getElementById("explore-env-select"),
    exploreQuickFilters: document.getElementById("explore-quick-filters"),
    exploreActiveTagBar: document.getElementById("explore-active-tag-bar"),
    exploreActiveTagText: document.getElementById("explore-active-tag-text"),
    exploreClearTagBtn: document.getElementById("explore-clear-tag-btn"),
    exploreList: document.getElementById("explore-list"),
    exploreLoadMoreWrap: document.getElementById("explore-load-more-wrap"),
    exploreLoadMoreBtn: document.getElementById("explore-load-more-btn"),
    exploreDetailPanel: document.getElementById("explore-detail-panel"),
    exploreBackBtn: document.getElementById("explore-back-btn"),
    exploreDetailContext: document.getElementById("explore-detail-context"),
    exploreCardStage: document.getElementById("explore-card-stage"),

    viewEmbudo: document.getElementById("view-embudo"),
    ideasSubtitle: document.getElementById("ideas-subtitle"),
    radarStreakText: document.getElementById("radar-streak-text"),
    radarStreakPill: document.getElementById("radar-streak-pill"),
    radarWeekDots: document.getElementById("radar-week-dots"),
    radarAreas: document.getElementById("radar-areas"),
    funnelStagesBar: document.getElementById("funnel-stages-bar"),
    funnelCountGuardado: document.getElementById("funnel-count-guardado"),
    funnelCountFavorito: document.getElementById("funnel-count-favorito"),
    funnelCountFinalista: document.getElementById("funnel-count-finalista"),
    compareBar: document.getElementById("compare-bar"),
    compareBarText: document.getElementById("compare-bar-text"),
    compareClearBtn: document.getElementById("compare-clear-btn"),
    compareOpenBtn: document.getElementById("compare-open-btn"),
    ideasSearchInput: document.getElementById("ideas-search-input"),
    funnelExportScopeLabel: document.getElementById("funnel-export-scope-label"),
    exportBibBtn: document.getElementById("export-bib-btn"),
    exportCsvBtn: document.getElementById("export-csv-btn"),
    copyNotebookLmBtn: document.getElementById("copy-notebooklm-btn"),
    exportBackupBtn: document.getElementById("export-backup-btn"),
    importBackupBtn: document.getElementById("import-backup-btn"),
    importBackupInput: document.getElementById("import-backup-input"),
    ideasList: document.getElementById("ideas-list"),

    viewAjustes: document.getElementById("view-ajustes"),
    studioActiveSummary: document.getElementById("studio-active-summary"),
    studioThemeGrid: document.getElementById("studio-theme-grid"),
    studioModeNote: document.getElementById("studio-mode-note"),
    studioModeSwitch: document.getElementById("studio-mode-switch"),
    studioModeLightBtn: document.getElementById("studio-mode-light-btn"),
    studioModeDarkBtn: document.getElementById("studio-mode-dark-btn"),
    studioFontGrid: document.getElementById("studio-font-grid"),
    studioBgGrid: document.getElementById("studio-bg-grid"),
    studioCustomBgSwatch: document.getElementById("studio-custom-bg-swatch"),
    studioCustomBgInput: document.getElementById("studio-custom-bg-input"),
    studioCustomBgBar: document.getElementById("studio-custom-bg-bar"),
    studioCustomBgMeta: document.getElementById("studio-custom-bg-meta"),
    studioCustomBgChangeBtn: document.getElementById("studio-custom-bg-change-btn"),
    studioCustomBgRemoveBtn: document.getElementById("studio-custom-bg-remove-btn"),
    settingsAreasCountBadge: document.getElementById("settings-areas-count-badge"),
    settingsAreasLabel: document.getElementById("settings-areas-label"),
    settingsAreasPills: document.getElementById("settings-areas-pills"),
    settingsSelectAllBtn: document.getElementById("settings-select-all-btn"),
    settingsSelectTop3Btn: document.getElementById("settings-select-top3-btn"),
    settingsCropsPills: document.getElementById("settings-crops-pills"),
    editPrefsBtn: document.getElementById("edit-prefs-btn"),
    pushStatusBadge: document.getElementById("push-status-badge"),
    pushStatusHelp: document.getElementById("push-status-help"),
    pushToggleBtn: document.getElementById("push-toggle-btn"),
    settingsBatchInfo: document.getElementById("settings-batch-info"),
    reloadBatchBtn: document.getElementById("reload-batch-btn"),

    audioPlayerBar: document.getElementById("audio-player-bar"),
    audioWaveIcon: document.getElementById("audio-wave-icon"),
    audioPlayerStatus: document.getElementById("audio-player-status"),
    audioPlayerTime: document.getElementById("audio-player-time"),
    audioPlayerTitle: document.getElementById("audio-player-title"),
    audioPlayPauseBtn: document.getElementById("audio-play-pause-btn"),
    audioRateBtn: document.getElementById("audio-rate-btn"),
    audioNextBtn: document.getElementById("audio-next-btn"),
    audioCloseBtn: document.getElementById("audio-close-btn"),
    audioProgressTrack: document.getElementById("audio-progress-track"),
    audioProgressFill: document.getElementById("audio-progress-fill"),

    bottomNav: document.getElementById("bottom-nav"),
    bottomNavItems: document.querySelectorAll(".bottom-nav-item"),
    exploreNavBadge: document.getElementById("explore-nav-badge"),
    ideasNavBadge: document.getElementById("ideas-nav-badge"),

    ideaModal: document.getElementById("idea-modal"),
    ideaModalTitle: document.getElementById("idea-modal-title"),
    ideaModalPaperRef: document.getElementById("idea-modal-paper-ref"),
    ideaStagePills: document.getElementById("idea-stage-pills"),
    closeIdeaModalBtn: document.getElementById("close-idea-modal-btn"),
    cancelIdeaModalBtn: document.getElementById("cancel-idea-modal-btn"),
    deleteIdeaModalBtn: document.getElementById("delete-idea-modal-btn"),
    ideaForm: document.getElementById("idea-form"),
    ideaNoteInput: document.getElementById("idea-note-input"),
    ideaCharCount: document.getElementById("idea-char-count"),

    shareModal: document.getElementById("share-modal"),
    shareModalPaperRef: document.getElementById("share-modal-paper-ref"),
    closeShareModalBtn: document.getElementById("close-share-modal-btn"),
    shareCopyApaBtn: document.getElementById("share-copy-apa-btn"),
    shareCopyBibtexBtn: document.getElementById("share-copy-bibtex-btn"),
    shareWhatsappBtn: document.getElementById("share-whatsapp-btn"),
    shareDownloadCardBtn: document.getElementById("share-download-card-btn"),

    compareModal: document.getElementById("compare-modal"),
    closeCompareModalBtn: document.getElementById("close-compare-modal-btn"),
    compareColumns: document.getElementById("compare-columns"),

    paperDetailModal: document.getElementById("paper-detail-modal"),
    paperDetailModalTitle: document.getElementById("paper-detail-modal-title"),
    closePaperDetailModalBtn: document.getElementById("close-paper-detail-modal-btn"),
    paperDetailModalStage: document.getElementById("paper-detail-modal-stage"),

    figureZoomModal: document.getElementById("figure-zoom-modal"),
    figureZoomTitle: document.getElementById("figure-zoom-title"),
    figureZoomImg: document.getElementById("figure-zoom-img"),
    figureZoomCaption: document.getElementById("figure-zoom-caption"),
    figureZoomLink: document.getElementById("figure-zoom-link"),
    closeFigureZoomBtn: document.getElementById("close-figure-zoom-btn"),
    figureZoomDoneBtn: document.getElementById("figure-zoom-done-btn"),

    toast: document.getElementById("toast"),
  };

  /* ========================================================================
     UTILIDADES GENERALES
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

  function isEffectiveDarkMode() {
    if (NATIVE_DARK_THEMES.has(state.appearance.theme)) return true;
    return state.appearance.mode === "dark";
  }

  function getAreaMeta(areaName) {
    return AREA_MAP.get(areaName) || DEFAULT_AREA_STYLE;
  }

  function getAreaSoftColor(areaMeta) {
    return isEffectiveDarkMode() ? areaMeta.softDark : areaMeta.softLight;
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

  function normalizeLicenseLabel(raw) {
    const clean = String(raw || "").trim();
    if (!clean) return "";
    return clean.toUpperCase();
  }

  function isCcByLicense(raw) {
    const clean = String(raw || "").trim().toLowerCase();
    return clean.startsWith("cc-by");
  }

  function getCardCultivoBadge(card) {
    if (!card || typeof card.cultivo !== "string") return "";
    const clean = card.cultivo.replace(/\s+/g, " ").trim();
    if (!clean) return "";
    const norm = normalizeSearchText(clean);
    if (!norm || norm === "no especificado" || norm === "n/a") return "";
    return clean;
  }

  function capitalizeCropLabel(raw) {
    const clean = String(raw || "").replace(/\s+/g, " ").trim();
    if (!clean) return "";
    return clean.charAt(0).toUpperCase() + clean.slice(1);
  }

  function getCardFilterCultivo(card) {
    const explicit = getCardCultivoBadge(card);
    if (explicit) return explicit;
    if (!card || !Array.isArray(card.cultivos_relacionados)) return "";
    for (const raw of card.cultivos_relacionados) {
      const token = String(raw || "").replace(/\s+/g, " ").trim();
      const norm = normalizeSearchText(token);
      if (!norm || norm === "general" || norm === "no especificado" || CROP_MAP.has(norm)) {
        continue;
      }
      return capitalizeCropLabel(token);
    }
    return "";
  }

  function cardMatchesCropFilter(card, selectedCrop) {
    const target = normalizeSearchText(selectedCrop);
    if (!target || target === "todos") return true;
    const explicit = normalizeSearchText(getCardCultivoBadge(card));
    if (explicit && explicit === target) return true;
    const derived = normalizeSearchText(getCardFilterCultivo(card));
    if (derived && derived === target) return true;
    if (Array.isArray(card?.cultivos_relacionados)) {
      return card.cultivos_relacionados.some((c) => normalizeSearchText(c) === target);
    }
    return false;
  }

  function normalizeEntornoV4(value) {
    const clean = String(value || "").replace(/\s+/g, " ").trim();
    if (!clean) return "";
    if (ENTORNO_V4_MAP.has(clean)) return clean;
    const norm = normalizeSearchText(clean);
    if (!norm || norm === "no especificado" || norm === "n/a") return "";
    if (norm.includes("invernader") || norm.includes("proteg") || norm.includes("macet")) {
      return "Invernadero / Protegido";
    }
    if (norm.includes("laborat") || norm.includes("camara") || norm.includes("in vitro")) {
      return "Laboratorio / Cámara";
    }
    if (norm.includes("model") || norm.includes("revis") || norm.includes("simul") || norm.includes("mixt")) {
      return "Modelamiento / Revisión";
    }
    if (norm.includes("campo") || norm.includes("abierto")) {
      return "Campo abierto";
    }
    return "";
  }

  function getCardEntornoV4(card, allowLegacyFallback = true) {
    if (!card) return "";
    if (typeof card.entorno === "string" && card.entorno.trim()) {
      return normalizeEntornoV4(card.entorno);
    }
    if (!allowLegacyFallback) return "";
    const legacy = normalizeTrialEnv(card.entorno_ensayo);
    if (legacy === "campo") return "Campo abierto";
    if (legacy === "invernadero" || legacy === "maceta") return "Invernadero / Protegido";
    if (legacy === "laboratorio") return "Laboratorio / Cámara";
    if (legacy === "simulacion" || legacy === "revision/mixto") return "Modelamiento / Revisión";
    return "";
  }

  function getCardMicrotemas(card) {
    if (!card) return [];
    const source =
      Array.isArray(card.microetiquetas) && card.microetiquetas.length > 0
        ? card.microetiquetas
        : Array.isArray(card.microtemas)
        ? card.microtemas
        : [];
    const seen = new Set();
    const list = [];
    for (const raw of source) {
      const clean = String(raw || "").replace(/\s+/g, " ").trim().toLowerCase().replace(/^#+/, "");
      if (clean && clean !== "no aplica" && !seen.has(clean)) {
        seen.add(clean);
        list.push(clean);
      }
      if (list.length >= 4) break;
    }
    return list;
  }

  function getValidDatosGrafico(card) {
    const raw = card && card.datos_grafico;
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
    const titulo = String(raw.titulo || "").replace(/\s+/g, " ").trim();
    const unidad = String(raw.unidad || "").replace(/\s+/g, " ").trim();
    if (!titulo || !Array.isArray(raw.barras)) return null;

    const barras = [];
    for (const item of raw.barras) {
      if (!item || typeof item !== "object") continue;
      const etiqueta = String(item.etiqueta || "").replace(/\s+/g, " ").trim();
      const num = Number(item.valor);
      if (!etiqueta || !Number.isFinite(num)) continue;
      barras.push({ etiqueta, valor: num });
      if (barras.length >= 5) break;
    }
    if (barras.length < 2) return null;
    return { titulo, unidad, barras };
  }

  function getValidMaterialVisual(card) {
    const raw = card && card.material_visual;
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
    const pmcid = String(raw.pmcid || "").trim();
    const fuenteUrl = sanitizeUrl(raw.fuente_url);
    const tablas = Array.isArray(raw.tablas)
      ? raw.tablas.filter(
          (t) =>
            t &&
            typeof t === "object" &&
            Array.isArray(t.rows) &&
            t.rows.length > 0
        )
      : [];
    const figuras = Array.isArray(raw.figuras)
      ? raw.figuras.filter(
          (f) =>
            f &&
            typeof f === "object" &&
            (String(f.label || "").trim() ||
              String(f.caption || "").trim() ||
              sanitizeUrl(f.imagen_url) ||
              sanitizeUrl(f.pagina_url))
        )
      : [];
    if (tablas.length === 0 && figuras.length === 0) return null;
    return { pmcid, fuente_url: fuenteUrl, tablas, figuras };
  }

  function cardHasVisuals(card) {
    return Boolean(getValidDatosGrafico(card) || getValidMaterialVisual(card));
  }

  function getCardId(card) {
    if (!card) return "";
    return String(card.id_openalex || card.id || card.doi || card.titulo_original || "").trim();
  }

  function getShortOpenAlexId(idStr) {
    const raw = String(idStr || "").trim();
    const match = raw.match(/openalex\.org\/(W\d+)/i);
    return match ? match[1] : raw;
  }

  function cardMatchesPaperParam(card, rawParam) {
    if (!card || !rawParam) return false;
    const target = String(rawParam).trim().toLowerCase();
    const targetShort = getShortOpenAlexId(target).toLowerCase();
    const id = String(card.id_openalex || card.id || "").trim().toLowerCase();
    const idShort = getShortOpenAlexId(id).toLowerCase();
    const doi = String(card.doi || "").trim().toLowerCase();
    return (
      (id && (id === target || idShort === targetShort)) ||
      (doi && doi === target)
    );
  }

  function getLocalIsoDate(dt = new Date()) {
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, "0");
    const d = String(dt.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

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

  async function copyTextSafe(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
    const tmp = document.createElement("textarea");
    tmp.value = text;
    tmp.style.position = "fixed";
    tmp.style.opacity = "0";
    document.body.appendChild(tmp);
    tmp.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(tmp);
    return ok;
  }

  function downloadTextFile(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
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
     ESTUDIO DE APARIENCIA (data-theme, data-mode, data-font, data-bg + Tu foto)
     ======================================================================== */

  function estimateDataUrlBytes(dataUrl) {
    if (!dataUrl || typeof dataUrl !== "string") return 0;
    const commaIdx = dataUrl.indexOf(",");
    if (commaIdx === -1) return dataUrl.length;
    const base64 = dataUrl.slice(commaIdx + 1);
    const padding = base64.endsWith("==") ? 2 : base64.endsWith("=") ? 1 : 0;
    return Math.max(0, Math.floor((base64.length * 3) / 4) - padding);
  }

  function applyCustomBgCssVar() {
    const root = document.documentElement;
    if (state.customBgDataUrl) {
      root.style.setProperty("--custom-bg-image", `url("${state.customBgDataUrl}")`);
    } else {
      root.style.removeProperty("--custom-bg-image");
    }
  }

  function loadAppearance() {
    const savedCustomBg = safeStorageGet(STORAGE_KEYS.CUSTOM_BG);
    state.customBgDataUrl =
      typeof savedCustomBg === "string" && savedCustomBg.startsWith("data:image/")
        ? savedCustomBg
        : "";
    applyCustomBgCssVar();

    const saved = safeJsonParse(safeStorageGet(STORAGE_KEYS.APPEARANCE), null);
    if (saved && typeof saved === "object") {
      let savedBg = VALID_BGS.has(saved.bg) ? saved.bg : "liso";
      if (savedBg === "propia" && !state.customBgDataUrl) {
        savedBg = "liso";
      }
      state.appearance = {
        theme: VALID_THEMES.has(saved.theme) ? saved.theme : "botanico",
        mode: VALID_MODES.has(saved.mode) ? saved.mode : "light",
        font: VALID_FONTS.has(saved.font) ? saved.font : "moderna",
        bg: savedBg,
      };
      applyAppearance({}, false);
      return;
    }

    // Migración transparente desde STORAGE_KEYS.THEME (v1/v2)
    const legacyTheme = safeStorageGet(STORAGE_KEYS.THEME);
    let initialMode = "light";
    if (legacyTheme === "dark" || legacyTheme === "light") {
      initialMode = legacyTheme;
    } else if (window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches) {
      initialMode = "dark";
    }
    state.appearance = {
      theme: "botanico",
      mode: initialMode,
      font: "moderna",
      bg: "liso",
    };
    applyAppearance({}, false);
  }

  function applyAppearance(patch = {}, persist = true) {
    if (patch.theme && VALID_THEMES.has(patch.theme)) {
      state.appearance.theme = patch.theme;
    }
    if (patch.mode && VALID_MODES.has(patch.mode)) {
      state.appearance.mode = patch.mode;
    }
    if (patch.font && VALID_FONTS.has(patch.font)) {
      state.appearance.font = patch.font;
    }
    if (patch.bg && VALID_BGS.has(patch.bg)) {
      state.appearance.bg = patch.bg === "propia" && !state.customBgDataUrl ? "liso" : patch.bg;
    }

    applyCustomBgCssVar();

    const { theme, mode, font, bg } = state.appearance;
    const effectiveMode = NATIVE_DARK_THEMES.has(theme) ? "dark" : mode;
    const root = document.documentElement;

    root.setAttribute("data-theme", theme);
    root.setAttribute("data-mode", effectiveMode);
    root.setAttribute("data-font", font);
    root.setAttribute("data-bg", bg);

    if (els.metaThemeColor) {
      const metaKey = `${theme}_${effectiveMode}`;
      els.metaThemeColor.setAttribute(
        "content",
        THEME_META_COLORS[metaKey] || (effectiveMode === "dark" ? "#131821" : "#FAF9F5")
      );
    }

    if (els.themeToggleIcon) {
      els.themeToggleIcon.textContent = NATIVE_DARK_THEMES.has(theme)
        ? "🎨"
        : effectiveMode === "dark"
        ? "☀️"
        : "🌙";
    }

    if (persist) {
      safeStorageSet(STORAGE_KEYS.APPEARANCE, JSON.stringify(state.appearance));
      safeStorageSet(STORAGE_KEYS.THEME, effectiveMode);
    }

    renderAppearanceStudioUI();

    if (state.allCards.length > 0 && state.prefs) {
      renderTodayView();
      renderExploreView();
      renderEmbudoView();
      renderSettingsView();
    }
    if (els.onboardingView && !els.onboardingView.classList.contains("hidden")) {
      renderOnboardingChoices();
    }
  }

  function renderAppearanceStudioUI() {
    const { theme, mode, font, bg } = state.appearance;
    const isNativeDark = NATIVE_DARK_THEMES.has(theme);
    const effectiveMode = isNativeDark ? "dark" : mode;

    if (els.studioActiveSummary) {
      const modeText = isNativeDark ? "Oscuro nativo" : effectiveMode === "dark" ? "Oscuro" : "Claro";
      els.studioActiveSummary.textContent = `${THEME_LABELS[theme] || "Botánico"} · ${modeText}`;
    }

    if (els.studioThemeGrid) {
      els.studioThemeGrid.querySelectorAll("[data-set-theme]").forEach((btn) => {
        const active = btn.dataset.setTheme === theme;
        btn.classList.toggle("active", active);
        btn.setAttribute("aria-pressed", String(active));
      });
    }

    if (els.studioModeNote) {
      els.studioModeNote.classList.toggle("hidden", !isNativeDark);
    }
    if (els.studioModeLightBtn && els.studioModeDarkBtn) {
      els.studioModeLightBtn.disabled = isNativeDark;
      els.studioModeDarkBtn.disabled = isNativeDark;
      els.studioModeLightBtn.classList.toggle("active", effectiveMode === "light");
      els.studioModeDarkBtn.classList.toggle("active", effectiveMode === "dark");
    }

    if (els.studioFontGrid) {
      els.studioFontGrid.querySelectorAll("[data-set-font]").forEach((btn) => {
        const active = btn.dataset.setFont === font;
        btn.classList.toggle("active", active);
        btn.setAttribute("aria-pressed", String(active));
      });
    }

    if (els.studioBgGrid) {
      els.studioBgGrid.querySelectorAll("[data-set-bg]").forEach((btn) => {
        const active = btn.dataset.setBg === bg;
        btn.classList.toggle("active", active);
        btn.setAttribute("aria-pressed", String(active));
      });
    }

    const hasCustomPhoto = Boolean(state.customBgDataUrl);
    if (els.studioCustomBgSwatch) {
      els.studioCustomBgSwatch.classList.toggle("has-custom-photo", hasCustomPhoto);
    }
    if (els.studioCustomBgBar) {
      els.studioCustomBgBar.classList.toggle("hidden", !hasCustomPhoto);
    }
    if (els.studioCustomBgMeta && hasCustomPhoto) {
      const kb = Math.max(1, Math.round(estimateDataUrlBytes(state.customBgDataUrl) / 1024));
      els.studioCustomBgMeta.textContent = `Tu foto guardada localmente (~${kb} KB)`;
    }
  }

  function compressCustomBackgroundImage(file) {
    return new Promise((resolve, reject) => {
      if (!file || !file.type || !file.type.startsWith("image/")) {
        reject(new Error("Selecciona una imagen válida (JPG, PNG o WebP)."));
        return;
      }

      const objectUrl = URL.createObjectURL(file);
      const img = new window.Image();

      img.onload = () => {
        URL.revokeObjectURL(objectUrl);
        try {
          const origW = img.naturalWidth || img.width;
          const origH = img.naturalHeight || img.height;
          if (!origW || !origH) {
            reject(new Error("No se pudieron leer las dimensiones de la imagen."));
            return;
          }

          const maxBytes = 350 * 1024;
          const tryEncode = (maxSide) => {
            const scale = Math.min(1, maxSide / Math.max(origW, origH));
            const width = Math.max(1, Math.round(origW * scale));
            const height = Math.max(1, Math.round(origH * scale));

            const canvas = document.createElement("canvas");
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext("2d");
            if (!ctx) {
              throw new Error("Tu navegador no pudo procesar la imagen.");
            }
            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = "high";
            ctx.drawImage(img, 0, 0, width, height);

            const probeWebp = canvas.toDataURL("image/webp", 0.8);
            const mime = probeWebp.startsWith("data:image/webp") ? "image/webp" : "image/jpeg";
            const qualities = [0.82, 0.74, 0.65, 0.56, 0.46];

            let bestUrl = "";
            let bestBytes = Infinity;
            for (const q of qualities) {
              const candidate = canvas.toDataURL(mime, q);
              const bytes = estimateDataUrlBytes(candidate);
              bestUrl = candidate;
              bestBytes = bytes;
              if (bytes <= maxBytes) {
                return { dataUrl: candidate, bytes };
              }
            }
            return { dataUrl: bestUrl, bytes: bestBytes };
          };

          let result = tryEncode(1280);
          if (result.bytes > maxBytes) {
            result = tryEncode(960);
          }
          resolve({
            dataUrl: result.dataUrl,
            sizeKb: Math.max(1, Math.round(result.bytes / 1024)),
          });
        } catch (err) {
          reject(err);
        }
      };

      img.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        reject(new Error("No se pudo cargar la imagen seleccionada."));
      };

      img.src = objectUrl;
    });
  }

  async function handleCustomBgFileSelected(file) {
    if (!file) return;
    try {
      showToast("Optimizando tu foto...");
      const { dataUrl, sizeKb } = await compressCustomBackgroundImage(file);
      const saved = safeStorageSet(STORAGE_KEYS.CUSTOM_BG, dataUrl);
      if (!saved) {
        showToast("Espacio local insuficiente para guardar esta foto.");
        return;
      }
      state.customBgDataUrl = dataUrl;
      applyAppearance({ bg: "propia" }, true);
      showToast(`Tu foto se guardó como fondo (~${sizeKb} KB) 🖼️`);
    } catch (err) {
      showToast(err && err.message ? err.message : "No se pudo procesar tu foto.");
    }
  }

  function removeCustomBackground() {
    safeStorageRemove(STORAGE_KEYS.CUSTOM_BG);
    state.customBgDataUrl = "";
    applyCustomBgCssVar();
    if (state.appearance.bg === "propia") {
      applyAppearance({ bg: "liso" }, true);
    } else {
      renderAppearanceStudioUI();
    }
    showToast("Foto propia eliminada");
  }

  /* ========================================================================
     PREFERENCIAS, EMBUDO (MIGRACIÓN v1/v2), PESOS Y RADAR EN LOCALSTORAGE
     ======================================================================== */

  function getTopThreeAreas(currentList = []) {
    const picked = [];
    const seen = new Set();
    const sources = [
      Array.isArray(currentList) ? currentList : [],
      state.prefs && Array.isArray(state.prefs.areas) ? state.prefs.areas : [],
      AREAS_CATALOG.map((a) => a.name),
    ];
    for (const src of sources) {
      for (const areaName of src) {
        if (AREA_MAP.has(areaName) && !seen.has(areaName)) {
          seen.add(areaName);
          picked.push(areaName);
          if (picked.length === 3) return picked;
        }
      }
    }
    return picked;
  }

  function loadPreferencesWithMigration() {
    const parsedV2 = safeJsonParse(safeStorageGet(STORAGE_KEYS.PREFS_V2), null);
    if (parsedV2 && Array.isArray(parsedV2.areas)) {
      const validAreas = Array.from(new Set(parsedV2.areas.filter((a) => AREA_MAP.has(a))));
      const validCrops = Array.isArray(parsedV2.crops)
        ? Array.from(new Set(parsedV2.crops.filter((c) => CROP_MAP.has(c)))).slice(0, 3)
        : [];
      if (validAreas.length >= 1) {
        return {
          prefs: { areas: validAreas, crops: validCrops },
          needsMigration: false,
          migratedAreas: [],
          migratedCrops: [],
        };
      }
    }

    const parsedV1 = safeJsonParse(safeStorageGet(STORAGE_KEYS.PREFS_V1), null);
    if (parsedV1 && Array.isArray(parsedV1.areas) && parsedV1.areas.length > 0) {
      const validAreas = Array.from(new Set(parsedV1.areas.filter((a) => AREA_MAP.has(a))));
      const validCrops = Array.isArray(parsedV1.crops)
        ? Array.from(new Set(parsedV1.crops.filter((c) => CROP_MAP.has(c)))).slice(0, 3)
        : [];

      if (validAreas.length >= 1) {
        const migrated = { areas: validAreas, crops: validCrops };
        safeStorageSet(STORAGE_KEYS.PREFS_V2, JSON.stringify(migrated));
        return {
          prefs: migrated,
          needsMigration: false,
          migratedAreas: [],
          migratedCrops: [],
        };
      }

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
    const validAreas = Array.from(
      new Set((Array.isArray(prefs.areas) ? prefs.areas : []).filter((a) => AREA_MAP.has(a)))
    );
    if (validAreas.length < 1) return;
    const validCrops = Array.from(
      new Set((Array.isArray(prefs.crops) ? prefs.crops : []).filter((c) => CROP_MAP.has(c)))
    ).slice(0, 3);

    state.prefs = {
      areas: validAreas,
      crops: validCrops,
    };
    if (state.todayAreaFilter !== "todas" && !validAreas.includes(state.todayAreaFilter)) {
      state.todayAreaFilter = "todas";
      state.currentPickIndex = 0;
    }
    state.needsAreaMigration = false;
    state.migratedAreas = [];
    state.migratedCrops = [];
    safeStorageSet(STORAGE_KEYS.PREFS_V2, JSON.stringify(state.prefs));
    if (state.push.status === "subscribed") {
      pushHelper.syncAreas(state.prefs.areas).catch(() => {});
    }
  }

  function normalizeIdeaRecord(raw) {
    if (!raw || typeof raw !== "object") return null;
    const etapa = VALID_STAGES.has(raw.etapa) ? raw.etapa : "guardado";
    return {
      ...raw,
      id: String(raw.id || raw.id_openalex || raw.doi || raw.titulo_original || "").trim(),
      etapa,
      cultivos_relacionados: Array.isArray(raw.cultivos_relacionados)
        ? raw.cultivos_relacionados
        : [],
      microtemas: Array.isArray(raw.microtemas) ? raw.microtemas : [],
      nota: String(raw.nota || ""),
    };
  }

  function loadIdeaNotes() {
    const parsed = safeJsonParse(safeStorageGet(STORAGE_KEYS.IDEAS_NOTES), {});
    state.ideaNotes =
      parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  }

  function persistIdeaNotesMap() {
    safeStorageSet(STORAGE_KEYS.IDEAS_NOTES, JSON.stringify(state.ideaNotes));
  }

  function getIdeaNote(item) {
    if (!item) return "";
    const id = item.id || getCardId(item);
    if (id && Object.prototype.hasOwnProperty.call(state.ideaNotes, id)) {
      return String(state.ideaNotes[id] ?? "");
    }
    return String(item.nota || "");
  }

  function persistIdeaNote(ideaId, noteText) {
    if (!ideaId) return;
    const cleanText = String(noteText ?? "");
    state.ideaNotes[ideaId] = cleanText;
    persistIdeaNotesMap();

    const item = state.ideas.find((i) => i.id === ideaId);
    if (item && item.nota !== cleanText) {
      item.nota = cleanText;
      persistIdeas();
    }
  }

  function loadIdeas() {
    loadIdeaNotes();
    const parsed = safeJsonParse(safeStorageGet(STORAGE_KEYS.IDEAS), []);
    let needsPersist = false;
    const list = Array.isArray(parsed)
      ? parsed
          .map((item) => {
            if (item && !VALID_STAGES.has(item.etapa)) {
              needsPersist = true;
            }
            const normalized = normalizeIdeaRecord(item);
            if (normalized && normalized.id) {
              if (Object.prototype.hasOwnProperty.call(state.ideaNotes, normalized.id)) {
                normalized.nota = String(state.ideaNotes[normalized.id] ?? "");
              } else if (normalized.nota) {
                state.ideaNotes[normalized.id] = normalized.nota;
              }
            }
            return normalized;
          })
          .filter((item) => item && item.id)
      : [];

    state.ideas = list;
    if (needsPersist && list.length > 0) {
      safeStorageSet(STORAGE_KEYS.IDEAS, JSON.stringify(state.ideas));
    }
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

  function loadAreaLearning() {
    const weights = safeJsonParse(safeStorageGet(STORAGE_KEYS.AREA_WEIGHTS), {});
    const feedback = safeJsonParse(safeStorageGet(STORAGE_KEYS.CARD_FEEDBACK), {});
    state.areaWeights = weights && typeof weights === "object" && !Array.isArray(weights) ? weights : {};
    state.cardFeedback = feedback && typeof feedback === "object" && !Array.isArray(feedback) ? feedback : {};
  }

  function persistAreaLearning() {
    safeStorageSet(STORAGE_KEYS.AREA_WEIGHTS, JSON.stringify(state.areaWeights));
    safeStorageSet(STORAGE_KEYS.CARD_FEEDBACK, JSON.stringify(state.cardFeedback));
  }

  function applyCardFeedback(card, direction) {
    if (!card || !card.area) return;
    const id = getCardId(card);
    const prev = state.cardFeedback[id] || "";
    let delta = 0;

    if (prev === direction) {
      // Revertir voto
      delete state.cardFeedback[id];
      delta = direction === "up" ? -1 : 1;
    } else {
      state.cardFeedback[id] = direction;
      if (prev === "up" && direction === "down") delta = -2;
      else if (prev === "down" && direction === "up") delta = 2;
      else delta = direction === "up" ? 1 : -1;
    }

    const currentWeight = Number(state.areaWeights[card.area] || 0);
    const nextWeight = Math.max(-4, Math.min(4, currentWeight + delta));
    state.areaWeights[card.area] = nextWeight;
    persistAreaLearning();

    if (state.cardFeedback[id] === "up") {
      showToast("Anotado 👍 Priorizaremos más de esta área");
    } else if (state.cardFeedback[id] === "down") {
      showToast("Anotado 👎 Reduciremos esta área en tu selección");
    } else {
      showToast("Preferencia restablecida");
    }

    if (state.activeView === "hoy") renderTodayView();
    if (state.activeView === "explorar" && state.exploreSelectedCard) renderExploreView();
    if (state.detailModalCard) {
      renderCardIntoStage(els.paperDetailModalStage, state.detailModalCard, false, {
        cardDate: state.detailModalDate,
        source: "modal",
      });
    }
  }

  function loadReadingStats() {
    const parsed = safeJsonParse(safeStorageGet(STORAGE_KEYS.READING_STATS), null);
    if (parsed && typeof parsed === "object") {
      state.readingStats = {
        days: Array.isArray(parsed.days) ? parsed.days : [],
        areaReads:
          parsed.areaReads && typeof parsed.areaReads === "object" ? parsed.areaReads : {},
        readIds: parsed.readIds && typeof parsed.readIds === "object" ? parsed.readIds : {},
      };
    }
  }

  function persistReadingStats() {
    safeStorageSet(STORAGE_KEYS.READING_STATS, JSON.stringify(state.readingStats));
  }

  function recordCardRead(card) {
    if (!card || !card.area) return;
    const id = getCardId(card);
    if (!id) return;
    const todayIso = getLocalIsoDate();

    let changed = false;
    if (!state.readingStats.days.includes(todayIso)) {
      state.readingStats.days.push(todayIso);
      if (state.readingStats.days.length > 60) {
        state.readingStats.days = state.readingStats.days.slice(-60);
      }
      changed = true;
    }

    if (state.readingStats.readIds[id] !== todayIso) {
      state.readingStats.readIds[id] = todayIso;
      state.readingStats.areaReads[card.area] =
        Number(state.readingStats.areaReads[card.area] || 0) + 1;

      const keys = Object.keys(state.readingStats.readIds);
      if (keys.length > 500) {
        delete state.readingStats.readIds[keys[0]];
      }
      changed = true;
    }

    if (changed) {
      persistReadingStats();
    }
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
     CARGA DE ./data/hoy.json, ./data/indice.json Y ./data/archivo/<fecha>.json
     ======================================================================== */

  async function loadTodayBatch() {
    els.loadingState.classList.remove("hidden");
    els.errorState.classList.add("hidden");
    els.onboardingView.classList.add("hidden");
    els.viewHoy.classList.add("hidden");
    els.viewExplorar.classList.add("hidden");
    els.viewEmbudo.classList.add("hidden");
    els.viewAjustes.classList.add("hidden");
    els.bottomNav.classList.add("hidden");

    try {
      const response = await fetch(DATA_URL, { cache: "no-cache" });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status} al leer ${DATA_URL}`);
      }
      const data = await response.json();
      const rawCards = Array.isArray(data?.tarjetas) ? data.tarjetas : [];
      const validCards = rawCards.filter((card) => card && card.es_pertinente !== false);

      if (validCards.length === 0) {
        throw new Error("El archivo data/hoy.json no contiene tarjetas válidas.");
      }

      state.batchDate = String(data.fecha_generacion || "");
      state.allCards = validCards;
      if (state.batchDate) {
        archiveDayCache.set(state.batchDate, validCards);
      }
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

      // Verificar si la URL trae enlace directo (?paper=...&fecha=...)
      await checkDeepLinkOnLoad();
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

  async function ensureHistoryIndexLoaded() {
    if (state.historyIndex) return state.historyIndex;
    if (state.historyLoading) return null;

    state.historyLoading = true;
    state.historyError = "";
    renderExploreView();

    try {
      const response = await fetch(INDEX_URL, { cache: "no-cache" });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status} al leer ${INDEX_URL}`);
      }
      const data = await response.json();
      if (!data || !Array.isArray(data.articulos)) {
        throw new Error("Formato inválido en data/indice.json");
      }
      state.historyIndex = data;
      return data;
    } catch (err) {
      state.historyError = err.message || "No se pudo cargar el índice histórico.";
      return null;
    } finally {
      state.historyLoading = false;
      renderExploreView();
    }
  }

  async function loadArchiveDayCards(fecha) {
    if (!fecha || !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return null;
    if (archiveDayCache.has(fecha)) return archiveDayCache.get(fecha);

    const response = await fetch(`${ARCHIVE_BASE_URL}${fecha}.json`, { cache: "no-cache" });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status} al leer ${fecha}.json`);
    }
    const data = await response.json();
    const cards = Array.isArray(data?.tarjetas) ? data.tarjetas : [];
    archiveDayCache.set(fecha, cards);
    return cards;
  }

  /* ========================================================================
     MOTOR DE RECOMENDACIÓN EN EL CLIENTE (2 + 1 CON PESOS LOCALES)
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
        score += 3;
      }
      const cardCrops = Array.isArray(card.cultivos_relacionados)
        ? card.cultivos_relacionados.map((c) => String(c).toLowerCase().trim())
        : [];
      if (favCrops.size > 0 && cardCrops.some((tag) => favCrops.has(tag))) {
        score += 2;
      }

      // Ajuste fino local por aprendizaje ("Me sirvió" / "Menos de esto")
      const areaWeight = Number(state.areaWeights[card.area] || 0);
      score += areaWeight * 0.75;

      const tieHash = hashString(`${seedDate}|${getCardId(card)}`);
      return { card, score, tieHash };
    });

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

    // +1 tarjeta "Fuera de tu zona" (evitando áreas con peso negativo si hay alternativas)
    const outsideCandidates = state.allCards
      .filter((card) => !pickedIds.has(getCardId(card)) && !favAreas.has(card.area))
      .map((card) => ({
        card,
        weight: Number(state.areaWeights[card.area] || 0),
        surpriseHash: hashString(`${seedDate}|sorpresa|${getCardId(card)}`),
      }))
      .sort((a, b) => {
        const aNeg = a.weight < 0 ? 1 : 0;
        const bNeg = b.weight < 0 ? 1 : 0;
        if (aNeg !== bNeg) return aNeg - bNeg;
        return a.surpriseHash - b.surpriseHash;
      });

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
    els.viewEmbudo.classList.add("hidden");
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
    const areasCount = state.draftAreas.length;
    const totalAreas = AREAS_CATALOG.length;
    els.areasCounter.textContent = `${areasCount} de ${totalAreas} áreas seleccionadas${
      areasCount >= 1 ? " ✓" : ""
    }`;
    els.areasCounter.classList.toggle("complete", areasCount >= 1);
    els.onboardingNextBtn.disabled = areasCount < 1;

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

    const cropsCount = state.draftCrops.length;
    els.cropsCounter.textContent = `${cropsCount} de 3 seleccionados`;
    els.cropsCounter.classList.toggle("complete", cropsCount > 0);
    els.onboardingFinishBtn.textContent =
      cropsCount === 0 ? "Omitir y ver mis lecturas" : "Guardar y ver mis lecturas";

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
    } else if (AREA_MAP.has(areaName)) {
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
    if (state.draftAreas.length < 1) return;
    savePreferences({
      areas: state.draftAreas,
      crops: state.draftCrops,
    });
    computeDailyRecommendations();
    els.onboardingView.classList.add("hidden");
    els.migrationBanner.classList.add("hidden");
    showMainApp();
    switchView("hoy");
    showToast(`${state.prefs.areas.length} de ${AREAS_CATALOG.length} áreas guardadas ✓`);
  }

  /* ========================================================================
     NAVEGACIÓN ENTRE LAS 4 PESTAÑAS PRINCIPALES (Hoy, Explorar, Embudo, Ajustes)
     ======================================================================== */

  function showMainApp() {
    els.bottomNav.classList.remove("hidden");
    renderTodayView();
    renderExploreView();
    renderEmbudoView();
    renderSettingsView();
    switchView(state.activeView, false);
  }

  function switchView(viewName, shouldScrollTop = true) {
    if (viewName === "explorar" && state.activeView === "explorar" && state.exploreSelectedCard) {
      closeExploreDetail();
      return;
    }

    state.activeView = viewName;
    els.viewHoy.classList.toggle("hidden", viewName !== "hoy");
    els.viewExplorar.classList.toggle("hidden", viewName !== "explorar");
    els.viewEmbudo.classList.toggle("hidden", viewName !== "embudo");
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
    if (viewName === "embudo") renderEmbudoView();
    if (viewName === "ajustes") renderSettingsView();

    if (shouldScrollTop) {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  /* ========================================================================
     TARJETA ENRIQUECIDA v3 (HOY, EXPLORAR DETALLE Y MODAL DIRECTO)
     ======================================================================== */

  function buildEntornoBadgeHtml(card) {
    const v4Env = getCardEntornoV4(card, false);
    if (v4Env && ENTORNO_V4_MAP.has(v4Env)) {
      const meta = ENTORNO_V4_MAP.get(v4Env);
      return `<span class="meta-badge ${meta.badgeClass}"><span aria-hidden="true">${meta.emoji}</span><span>${escapeHtml(meta.value)}</span></span>`;
    }
    // Si card.entorno vino explícitamente como "No especificado", omitir badge de entorno.
    if (typeof card?.entorno === "string" && card.entorno.trim()) {
      return "";
    }
    // Retrocompatibilidad para tarjetas v2/v3 que solo traen entorno_ensayo
    const legacyKey = normalizeTrialEnv(card?.entorno_ensayo);
    if (legacyKey && ENV_MAP.has(legacyKey)) {
      const e = ENV_MAP.get(legacyKey);
      return `<span class="meta-badge ${e.badgeClass}"><span aria-hidden="true">${e.emoji}</span><span>${escapeHtml(e.label)}</span></span>`;
    }
    return "";
  }

  function buildCultivoBadgeHtml(card) {
    const cultivo = getCardCultivoBadge(card);
    if (!cultivo) return "";
    return `<span class="meta-badge badge-cultivo"><span aria-hidden="true">🌱</span><span>${escapeHtml(cultivo)}</span></span>`;
  }

  function buildMetaBadgesHtml(card) {
    const studyKey = normalizeStudyType(card.tipo_estudio);
    const licenseLabel = normalizeLicenseLabel(card.licencia);
    const badges = [];

    const cropBadge = buildCultivoBadgeHtml(card);
    if (cropBadge) badges.push(cropBadge);

    const envBadge = buildEntornoBadgeHtml(card);
    if (envBadge) badges.push(envBadge);

    if (studyKey && STUDY_TYPE_MAP.has(studyKey)) {
      const s = STUDY_TYPE_MAP.get(studyKey);
      badges.push(
        `<span class="meta-badge ${s.badgeClass}"><span aria-hidden="true">${s.emoji}</span><span>${escapeHtml(s.label)}</span></span>`
      );
    }

    if (card.es_latam === true) {
      badges.push('<span class="pill pill-latam">🌎 LatAm</span>');
    }

    if (licenseLabel) {
      badges.push(`<span class="pill pill-license">${escapeHtml(licenseLabel)}</span>`);
    }

    if (badges.length === 0) return "";
    return `<div class="card-meta-badges" aria-label="Metadatos rápidos">${badges.join("")}</div>`;
  }

  function formatChartValue(num) {
    if (!Number.isFinite(num)) return "0";
    if (Math.abs(num) >= 1000) {
      return Number.isInteger(num) ? num.toLocaleString("es-ES") : num.toFixed(1);
    }
    if (Number.isInteger(num)) return String(num);
    const fixed = Number(num.toFixed(2));
    return String(fixed);
  }

  function buildSvgBarChartHtml(chart) {
    if (!chart || !Array.isArray(chart.barras) || chart.barras.length < 2) return "";
    const width = 360;
    const rowH = 38;
    const padTop = 6;
    const padBottom = 4;
    const svgHeight = padTop + chart.barras.length * rowH + padBottom;
    const absValues = chart.barras.map((b) => Math.abs(b.valor));
    const maxAbs = Math.max(...absValues, 0.0001);
    const maxVal = Math.max(...chart.barras.map((b) => b.valor));

    const rowsSvg = chart.barras
      .map((bar, idx) => {
        const y = padTop + idx * rowH;
        const labelRaw = bar.etiqueta;
        const labelShort = labelRaw.length > 34 ? `${labelRaw.slice(0, 33).trim()}…` : labelRaw;
        const valText = chart.unidad
          ? `${formatChartValue(bar.valor)} ${chart.unidad}`
          : formatChartValue(bar.valor);
        const ratio = Math.abs(bar.valor) / maxAbs;
        const barW = bar.valor === 0 ? 0 : Math.max(18, Math.round(ratio * width));
        const isTop = bar.valor === maxVal && maxVal > 0;
        const barClass = isTop ? "svg-bar-fill-top" : "svg-bar-fill";
        const barOpacity = isTop ? "1" : "0.78";

        return `
          <g transform="translate(0, ${y})">
            <text x="0" y="11" class="svg-bar-label">${escapeHtml(labelShort)}</text>
            <text x="${width}" y="11" text-anchor="end" class="svg-bar-value">${escapeHtml(valText)}</text>
            <rect x="0" y="17" width="${width}" height="11" rx="5.5" class="svg-bar-track"></rect>
            ${
              barW > 0
                ? `<rect x="0" y="17" width="${barW}" height="11" rx="5.5" class="${barClass}" opacity="${barOpacity}"></rect>`
                : ""
            }
          </g>
        `;
      })
      .join("");

    return `
      <div class="visual-chart-card">
        <div class="visual-chart-header">
          <h4 class="visual-chart-title">${escapeHtml(chart.titulo)}</h4>
          ${chart.unidad ? `<span class="visual-chart-unit">${escapeHtml(chart.unidad)}</span>` : ""}
        </div>
        <svg
          class="visual-chart-svg"
          viewBox="0 0 ${width} ${svgHeight}"
          role="img"
          aria-label="${escapeHtml(chart.titulo)}"
        >
          ${rowsSvg}
        </svg>
      </div>
    `;
  }

  function buildVisualTablesHtml(tablas) {
    if (!Array.isArray(tablas) || tablas.length === 0) return "";
    const items = tablas
      .map((table, idx) => {
        const label = String(table.label || `Tabla ${idx + 1}`).trim();
        const caption = String(table.caption || "").trim();
        const headers = Array.isArray(table.headers) ? table.headers : [];
        const rows = Array.isArray(table.rows) ? table.rows : [];
        if (rows.length === 0) return "";

        const theadHtml =
          headers.length > 0
            ? `<thead><tr>${headers.map((h) => `<th>${escapeHtml(h)}</th>`).join("")}</tr></thead>`
            : "";

        const tbodyHtml = `<tbody>${rows
          .map(
            (row) =>
              `<tr>${(Array.isArray(row) ? row : [])
                .map((cell) => `<td>${escapeHtml(cell)}</td>`)
                .join("")}</tr>`
          )
          .join("")}</tbody>`;

        return `
          <div class="visual-table-card">
            <div class="visual-table-head">
              <span class="visual-item-label">${escapeHtml(label)}</span>
              ${caption ? `<p class="visual-item-caption">${escapeHtml(caption)}</p>` : ""}
            </div>
            <div class="visual-table-scroll">
              <table class="visual-table">
                ${theadHtml}
                ${tbodyHtml}
              </table>
            </div>
          </div>
        `;
      })
      .filter(Boolean)
      .join("");

    if (!items) return "";
    return `
      <div class="visuals-section">
        <h4 class="visuals-group-title">📋 Tablas del estudio</h4>
        <div class="visual-tables-stack">${items}</div>
      </div>
    `;
  }

  function buildVisualFiguresHtml(figuras, fuenteUrl) {
    if (!Array.isArray(figuras) || figuras.length === 0) return "";
    const items = figuras
      .map((fig, idx) => {
        const label = String(fig.label || `Figura ${idx + 1}`).trim();
        const caption = String(fig.caption || "").trim();
        const imgUrl = sanitizeUrl(fig.imagen_url);
        const pageUrl = sanitizeUrl(fig.pagina_url) || sanitizeUrl(fuenteUrl);

        let mediaHtml = "";
        if (imgUrl) {
          mediaHtml = `
            <div class="visual-fig-media">
              <button
                type="button"
                class="visual-fig-thumb-btn"
                data-action="zoom-figure"
                data-fig-url="${escapeHtml(imgUrl)}"
                data-fig-label="${escapeHtml(label)}"
                data-fig-caption="${escapeHtml(caption)}"
                data-fig-page="${escapeHtml(pageUrl)}"
                title="Ampliar ${escapeHtml(label)}"
              >
                <img
                  src="${escapeHtml(imgUrl)}"
                  alt="${escapeHtml(label)}"
                  loading="lazy"
                  class="visual-fig-img"
                  data-visual-img="1"
                />
                <span class="visual-fig-zoom-pill">🔍 Ampliar</span>
              </button>
              <div class="visual-fig-fallback hidden">
                ${
                  pageUrl
                    ? `<a href="${escapeHtml(pageUrl)}" target="_blank" rel="noopener noreferrer" class="visual-epmc-btn">Ver figura en Europe PMC ↗</a>`
                    : ""
                }
              </div>
            </div>
          `;
        } else if (pageUrl) {
          mediaHtml = `
            <div class="visual-fig-fallback">
              <a href="${escapeHtml(pageUrl)}" target="_blank" rel="noopener noreferrer" class="visual-epmc-btn">
                Ver figura en Europe PMC ↗
              </a>
            </div>
          `;
        }

        return `
          <div class="visual-figure-card">
            <span class="visual-item-label">${escapeHtml(label)}</span>
            ${mediaHtml}
            ${caption ? `<p class="visual-item-caption">${escapeHtml(caption)}</p>` : ""}
          </div>
        `;
      })
      .join("");

    if (!items) return "";
    return `
      <div class="visuals-section">
        <h4 class="visuals-group-title">🖼️ Figuras del estudio</h4>
        <div class="visual-figures-stack">${items}</div>
      </div>
    `;
  }

  function buildVisualsAccordionHtml(card, compact = false) {
    const chart = getValidDatosGrafico(card);
    const mv = getValidMaterialVisual(card);
    if (!chart && !mv) return "";

    const tablas = mv ? mv.tablas : [];
    const figuras = mv ? mv.figuras : [];
    const parts = [];
    if (chart) parts.push("1 gráfico");
    if (tablas.length > 0) parts.push(`${tablas.length} ${tablas.length === 1 ? "tabla" : "tablas"}`);
    if (figuras.length > 0) parts.push(`${figuras.length} ${figuras.length === 1 ? "figura" : "figuras"}`);
    const counterText = parts.join(" · ");

    const chartHtml = chart ? buildSvgBarChartHtml(chart) : "";
    const tablesHtml = buildVisualTablesHtml(tablas);
    const figuresHtml = buildVisualFiguresHtml(figuras, mv ? mv.fuente_url : "");
    const sourceHtml =
      mv && mv.fuente_url
        ? `<div class="visuals-source-row">
             <span>Fuente abierta: Europe PMC</span>
             <a href="${escapeHtml(mv.fuente_url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(mv.pmcid || "Abrir artículo")} ↗</a>
           </div>`
        : "";

    return `
      <details class="visuals-accordion ${compact ? "visuals-accordion-compact" : ""}">
        <summary class="visuals-summary">
          <span class="visuals-summary-left">
            <span class="visuals-summary-icon" aria-hidden="true">📈</span>
            <span class="visuals-summary-text">
              <span class="visuals-title">Cuadros, tablas y figuras</span>
              <span class="visuals-counter">${escapeHtml(counterText)}</span>
            </span>
          </span>
          <span class="visuals-chevron" aria-hidden="true">▾</span>
        </summary>
        <div class="visuals-body">
          ${chartHtml}
          ${tablesHtml}
          ${figuresHtml}
          ${sourceHtml}
        </div>
      </details>
    `;
  }

  function openFigureZoomModal({ url, label, caption, pageUrl }) {
    if (!els.figureZoomModal || !url) return;
    els.figureZoomTitle.textContent = label || "Figura";
    els.figureZoomImg.src = url;
    els.figureZoomImg.alt = label || "Figura del estudio";
    els.figureZoomCaption.textContent = caption || "";
    els.figureZoomCaption.classList.toggle("hidden", !caption);

    const safePage = sanitizeUrl(pageUrl);
    if (safePage) {
      els.figureZoomLink.href = safePage;
      els.figureZoomLink.classList.remove("hidden");
    } else {
      els.figureZoomLink.classList.add("hidden");
    }

    els.figureZoomModal.classList.remove("hidden");
  }

  function closeFigureZoomModal() {
    if (!els.figureZoomModal) return;
    els.figureZoomModal.classList.add("hidden");
    if (els.figureZoomImg) {
      els.figureZoomImg.removeAttribute("src");
    }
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
      <div class="card-microtemas" aria-label="Microetiquetas del artículo">
        <span class="microtemas-label">Etiquetas:</span>
        ${chips}
      </div>
    `;
  }

  function renderCardIntoStage(stageEl, card, isSurprise, options = {}) {
    if (!stageEl || !card) return;
    const areaMeta = getAreaMeta(card.area);
    const areaSoft = getAreaSoftColor(areaMeta);
    const savedIdea = findIdeaForCard(card);
    const openUrl = sanitizeUrl(card.enlace_abierto);
    const pdfUrl = sanitizeUrl(card.url_pdf);
    const doiUrl = sanitizeUrl(card.doi);
    const cardId = getCardId(card);
    const cardDate = options.cardDate || card.fecha || state.batchDate || "";
    const feedback = state.cardFeedback[cardId] || "";
    const isPlayingThis = state.audio.active && state.audio.cardId === cardId && state.audio.playing;
    const hasAudio = Boolean(audioPlayer.getAudioUrl(card));

    const cropsPills =
      Array.isArray(card.cultivos_relacionados) && card.cultivos_relacionados.length > 0
        ? card.cultivos_relacionados
            .map((tag) => {
              const pretty = CROP_MAP.get(tag)?.label || tag;
              return `<span class="pill pill-neutral">${escapeHtml(pretty)}</span>`;
            })
            .join("")
        : '<span class="pill pill-neutral">general</span>';

    const metaBadgesHtml = buildMetaBadgesHtml(card);
    const visualsHtml = buildVisualsAccordionHtml(card, false);
    const microtemasHtml = buildMicrotemasHtml(card, false);
    const countriesText =
      Array.isArray(card.paises) && card.paises.length > 0 ? card.paises.join(", ") : "";
    const langText = card.idioma ? String(card.idioma).toUpperCase() : "";
    const licenseText = normalizeLicenseLabel(card.licencia);

    const hasProblem = Boolean(String(card.problema_real || "").trim());
    const hasExp = Boolean(String(card.jugada_experimental || "").trim());
    const hasAi = Boolean(String(card.opinion_ia_limitaciones || "").trim());
    const hasQuiz = Boolean(String(card.pregunta_criterio || "").trim());

    stageEl.innerHTML = `
      <article
        class="paper-card"
        data-card-id="${escapeHtml(cardId)}"
        data-card-date="${escapeHtml(cardDate)}"
        data-card-source="${escapeHtml(options.source || "hoy")}"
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
            ${isSurprise ? '<span class="pill pill-surprise">✨ Fuera de tu zona</span>' : ""}
          </div>

          ${metaBadgesHtml}

          <h2 class="paper-title-es">${escapeHtml(card.titulo_es || card.titulo_original)}</h2>
          <p class="paper-title-orig">${escapeHtml(card.titulo_original)}</p>

          <div class="card-blocks">
            ${
              hasProblem
                ? `<section class="info-block block-problem">
                     <div class="info-block-header">
                       <span class="info-block-label">🎯 El problema real</span>
                     </div>
                     <p class="info-block-text">${escapeHtml(card.problema_real)}</p>
                   </section>`
                : ""
            }

            ${
              hasExp
                ? `<section class="info-block block-experimental">
                     <div class="info-block-header">
                       <span class="info-block-label">🧪 La jugada experimental</span>
                     </div>
                     <p class="info-block-text">${escapeHtml(card.jugada_experimental)}</p>
                   </section>`
                : ""
            }

            <section class="info-block block-dato">
              <div class="info-block-header">
                <span class="info-block-label">📊 El dato duro</span>
              </div>
              <p class="dato-duro-text">${formatDatoDuroHtml(card.dato_duro)}</p>
            </section>

            ${
              hasAi
                ? `<section class="info-block block-ai">
                     <div class="info-block-header">
                       <span class="info-block-label">Posibles limitaciones</span>
                       <span class="ai-explicit-badge">✨ Opinión de la IA</span>
                     </div>
                     <p class="info-block-text">${escapeHtml(card.opinion_ia_limitaciones)}</p>
                   </section>`
                : ""
            }
          </div>

          ${visualsHtml}

          ${
            hasQuiz
              ? `<details class="quiz-block">
                   <summary class="quiz-summary">
                     <span class="quiz-summary-left">
                       <span aria-hidden="true" style="font-size: 1.2rem;">💭</span>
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
                       ✏️ Anotar mi reflexión en el Embudo
                     </button>
                   </div>
                 </details>`
              : ""
          }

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
                ${
                  countriesText
                    ? `<div class="meta-row">
                         <span class="meta-key">Países</span>
                         <span class="meta-val">${escapeHtml(countriesText)}</span>
                       </div>`
                    : ""
                }
                ${
                  langText || licenseText
                    ? `<div class="meta-row">
                         <span class="meta-key">Idioma / Licencia</span>
                         <span class="meta-val">${escapeHtml([langText, licenseText].filter(Boolean).join(" · "))}</span>
                       </div>`
                    : ""
                }
                <div class="meta-row">
                  <span class="meta-key">Cultivos relacionados</span>
                  <div class="pill-wrap" style="margin-top: 4px;">${cropsPills}</div>
                </div>
              </div>
              <div class="meta-row">
                <span class="meta-key">Abstract original</span>
                <div class="abstract-box">${escapeHtml(card.abstract_original || "No disponible en este resumen.")}</div>
              </div>
            </div>
          </details>

          ${microtemasHtml}

          <!-- Acciones rápidas: Audio y Compartir/Citar -->
          <div class="card-utility-row">
            <button
              type="button"
              class="btn btn-utility ${isPlayingThis ? "active-audio" : !hasAudio ? "audio-unavailable" : ""}"
              data-action="listen-card"
            >
              ${isPlayingThis ? "⏸ Pausar audio" : "🔊 Escuchar"}
            </button>
            <button type="button" class="btn btn-utility" data-action="share-card">
              🔗 Compartir / Citar
            </button>
          </div>

          <!-- Acciones principales: Artículo, PDF directo y Embudo -->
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
            ${
              pdfUrl
                ? `<a
                     href="${escapeHtml(pdfUrl)}"
                     target="_blank"
                     rel="noopener noreferrer"
                     class="btn btn-pdf-direct"
                     title="Abrir PDF directo"
                   >
                     📄 PDF
                   </a>`
                : ""
            }
            <button
              type="button"
              class="btn btn-save-idea ${savedIdea ? "saved" : ""}"
              data-action="open-idea-modal"
            >
              ${savedIdea ? `✓ ${STAGE_MAP.get(savedIdea.etapa)?.shortLabel || "Guardado"}` : "🎯 Guardar"}
            </button>
          </div>

          <!-- Aprendizaje local discreto -->
          <div class="card-feedback-row">
            <span class="feedback-prompt">¿Afinamos tu selección?</span>
            <div class="feedback-btns">
              <button
                type="button"
                class="feedback-btn ${feedback === "up" ? "active-up" : ""}"
                data-action="feedback-up"
                aria-pressed="${feedback === "up"}"
              >
                👍 Me sirvió
              </button>
              <button
                type="button"
                class="feedback-btn ${feedback === "down" ? "active-down" : ""}"
                data-action="feedback-down"
                aria-pressed="${feedback === "down"}"
              >
                👎 Menos de esto
              </button>
            </div>
          </div>
        </div>
      </article>
    `;
  }

  function getActiveTodayPicks() {
    if (
      state.todayAreaFilter === "todas" ||
      !state.prefs ||
      !state.prefs.areas.includes(state.todayAreaFilter)
    ) {
      return state.dailyPicks;
    }

    const favCrops = new Set((state.prefs.crops || []).map((c) => c.toLowerCase().trim()));
    const seedDate = state.batchDate || "sin-fecha";

    return state.allCards
      .filter((card) => card.area === state.todayAreaFilter)
      .map((card) => {
        let score = 0;
        const cardCrops = Array.isArray(card.cultivos_relacionados)
          ? card.cultivos_relacionados.map((c) => String(c).toLowerCase().trim())
          : [];
        if (favCrops.size > 0 && cardCrops.some((tag) => favCrops.has(tag))) {
          score += 2;
        }
        const tieHash = hashString(`${seedDate}|hoy-area|${getCardId(card)}`);
        return { card, isSurprise: false, score, tieHash };
      })
      .sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        return a.tieHash - b.tieHash;
      })
      .map(({ card, isSurprise, score }) => ({ card, isSurprise, score }));
  }

  function getCardFromStageContext(stageEl) {
    if (stageEl === els.paperDetailModalStage && state.detailModalCard) {
      return {
        card: state.detailModalCard,
        cardDate: state.detailModalDate || state.batchDate,
        source: "modal",
      };
    }
    if (stageEl === els.exploreCardStage && state.exploreSelectedCard) {
      return {
        card: state.exploreSelectedCard,
        cardDate: state.exploreSelectedDate || state.batchDate,
        source: "explorar",
      };
    }
    const activePicks = getActiveTodayPicks();
    const pick = activePicks[state.currentPickIndex] || activePicks[0];
    return {
      card: pick ? pick.card : null,
      cardDate: state.batchDate,
      source: "hoy",
    };
  }

  /* ========================================================================
     VISTA 1: HOY (CHIPS RÁPIDOS DE ÁREA + NAVEGACIÓN LIBRE DE TARJETAS)
     ======================================================================== */

  function renderHoyAreaChips() {
    if (!els.hoyAreaChipsWrap || !els.hoyAreaChips) return;
    const favAreas = state.prefs && Array.isArray(state.prefs.areas) ? state.prefs.areas : [];
    const showChips = favAreas.length > 1;
    els.hoyAreaChipsWrap.classList.toggle("hidden", !showChips);
    if (!showChips) {
      if (state.todayAreaFilter !== "todas") {
        state.todayAreaFilter = "todas";
      }
      return;
    }

    if (state.todayAreaFilter !== "todas" && !favAreas.includes(state.todayAreaFilter)) {
      state.todayAreaFilter = "todas";
      state.currentPickIndex = 0;
    }

    const countsByArea = new Map();
    for (const card of state.allCards) {
      countsByArea.set(card.area, (countsByArea.get(card.area) || 0) + 1);
    }

    const favSet = new Set(favAreas);
    const totalFavBatch = state.allCards.filter((c) => favSet.has(c.area)).length;

    const allChipActive = state.todayAreaFilter === "todas";
    const chipsHtml = [
      `
        <button
          type="button"
          role="tab"
          aria-selected="${allChipActive}"
          class="hoy-area-chip ${allChipActive ? "active" : ""}"
          data-hoy-area="todas"
        >
          <span>✨ Todas</span>
          <span class="hoy-area-chip-count">${totalFavBatch}</span>
        </button>
      `,
      ...favAreas.map((areaName) => {
        const meta = getAreaMeta(areaName);
        const count = countsByArea.get(areaName) || 0;
        const active = state.todayAreaFilter === areaName;
        return `
          <button
            type="button"
            role="tab"
            aria-selected="${active}"
            class="hoy-area-chip ${active ? "active" : ""}"
            data-hoy-area="${escapeHtml(areaName)}"
          >
            <span aria-hidden="true">${meta.emoji}</span>
            <span>${escapeHtml(areaName)}</span>
            <span class="hoy-area-chip-count">${count}</span>
          </button>
        `;
      }),
    ];

    els.hoyAreaChips.innerHTML = chipsHtml.join("");
  }

  function renderTodayView() {
    renderPushBanner();
    renderHoyAreaChips();

    const activePicks = getActiveTodayPicks();
    const totalPicks = activePicks.length;
    const totalBatch = state.allCards.length;
    const isFilteredByArea = state.todayAreaFilter !== "todas";

    els.exploreAllBtn.textContent = `🧭 Explorar todo el lote de hoy (${totalBatch})`;
    els.cardNavControls.classList.toggle("hidden", totalPicks <= 1);

    if (state.currentPickIndex >= totalPicks) {
      state.currentPickIndex = 0;
    }

    if (totalPicks === 0) {
      els.dailyLabel.textContent = isFilteredByArea
        ? `${state.todayAreaFilter} · 0 artículos hoy`
        : "Sin lecturas disponibles hoy";
      els.dailyTabs.innerHTML = "";
      els.cardStage.innerHTML = isFilteredByArea
        ? `
          <div class="state-card">
            <div class="state-emoji" aria-hidden="true">${getAreaMeta(state.todayAreaFilter).emoji}</div>
            <h3 class="state-title">Sin artículos de esta área hoy</h3>
            <p class="state-desc">
              El lote diario actual no incluye tarjetas de <strong>${escapeHtml(state.todayAreaFilter)}</strong>.
            </p>
            <button type="button" class="btn btn-primary btn-sm" data-action="reset-hoy-area-filter">
              Volver a Todas
            </button>
          </div>
        `
        : '<div class="state-card"><p>No hay tarjetas disponibles en el lote de hoy.</p></div>';
      return;
    }

    const pick = activePicks[state.currentPickIndex] || activePicks[0];
    const stepNum = state.currentPickIndex + 1;

    if (isFilteredByArea) {
      els.dailyLabel.textContent = `${stepNum} de ${totalPicks} · ${state.todayAreaFilter}`;
    } else {
      els.dailyLabel.textContent = pick.isSurprise
        ? `${stepNum} de ${totalPicks} · Descubrimiento de hoy`
        : `${stepNum} de ${totalPicks} · Lectura de hoy`;
    }

    els.dailyTabs.classList.toggle("card-tabs-flex", totalPicks !== 3);
    els.dailyTabs.innerHTML = activePicks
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
    const nextItem = activePicks[state.currentPickIndex + 1];
    els.nextCardBtn.textContent =
      nextItem && nextItem.isSurprise ? "Ver sorpresa →" : "Siguiente →";

    renderCardIntoStage(els.cardStage, pick.card, pick.isSurprise, {
      cardDate: state.batchDate,
      source: "hoy",
    });
    if (state.activeView === "hoy" && state.prefs) {
      recordCardRead(pick.card);
    }
  }

  /* ========================================================================
     MINI REPRODUCTOR DE AUDIO NEURONAL FLOTANTE (HTML5 Audio)
     ======================================================================== */

  const audioPlayer = (() => {
    const audioEl = typeof window !== "undefined" && typeof window.Audio === "function"
      ? new window.Audio()
      : null;

    if (audioEl) {
      audioEl.preload = "auto";
      audioEl.crossOrigin = "anonymous";
    }

    function isSupported() {
      return Boolean(audioEl);
    }

    function formatTime(seconds) {
      if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
      const totalSec = Math.floor(seconds);
      const mins = Math.floor(totalSec / 60);
      const secs = totalSec % 60;
      return `${mins}:${secs < 10 ? "0" : ""}${secs}`;
    }

    function getAudioUrl(card) {
      if (!card || typeof card !== "object") return "";
      const raw = String(card.url_audio || "").trim();
      if (!raw) return "";
      if (!/^(https?:\/\/|\.\/)/i.test(raw)) return "";
      if (state.audio.unavailableUrls.has(raw)) return "";
      return raw;
    }

    function syncProgressUI() {
      const { currentTime, duration, ended } = state.audio;
      const pct = ended
        ? 100
        : duration > 0
        ? Math.min(100, Math.max(0, (currentTime / duration) * 100))
        : 0;

      if (els.audioProgressFill) {
        els.audioProgressFill.style.width = `${pct.toFixed(1)}%`;
      }
      if (els.audioProgressTrack) {
        els.audioProgressTrack.setAttribute("aria-valuenow", String(Math.round(pct)));
      }
      if (els.audioPlayerTime) {
        els.audioPlayerTime.textContent =
          duration > 0 ? `${formatTime(currentTime)} / ${formatTime(duration)}` : formatTime(currentTime);
      }
    }

    function syncUI() {
      const { active, loading, playing, paused, ended, rateIndex, card, source } = state.audio;
      els.audioPlayerBar.classList.toggle("hidden", !active);
      els.mainContent.classList.toggle("has-audio-bar", active);
      els.toast.classList.toggle("toast-above-audio", active);

      if (active && card) {
        els.audioPlayerTitle.textContent = card.titulo_es || card.titulo_original || "Artículo";
        els.audioPlayerStatus.textContent = loading
          ? "Cargando audio…"
          : paused
          ? "En pausa"
          : playing
          ? "Escuchando"
          : ended
          ? "Finalizado"
          : "Listo";
        els.audioWaveIcon.textContent = loading ? "⏳" : paused ? "🔈" : playing ? "🔊" : "✅";
        els.audioPlayPauseBtn.textContent = playing || loading ? "⏸" : "▶";
        els.audioRateBtn.textContent = `${AUDIO_RATES[rateIndex]}x`;

        const activeHoyPicks = getActiveTodayPicks();
        const canNextHoy =
          source === "hoy" &&
          activeHoyPicks.length > 1 &&
          state.currentPickIndex < activeHoyPicks.length - 1;
        els.audioNextBtn.classList.toggle("hidden", !canNextHoy);
        syncProgressUI();
      }

      // Refrescar botón Escuchar en la vista activa
      document.querySelectorAll('[data-action="listen-card"]').forEach((btn) => {
        const art = btn.closest(".paper-card");
        const isCurrent =
          art &&
          art.dataset.cardId === state.audio.cardId &&
          (state.audio.playing || state.audio.loading);
        btn.classList.toggle("active-audio", Boolean(isCurrent));
        btn.textContent = isCurrent ? "⏸ Pausar audio" : "🔊 Escuchar";
      });
    }

    function handleUnavailableAudio(failedUrl) {
      const failedCardId = state.audio.cardId;
      if (failedUrl) {
        state.audio.unavailableUrls.add(failedUrl);
      }
      close();
      showToast(AUDIO_UNAVAILABLE_MSG);
      // Refrescar estilo visual de botones si la tarjeta actual perdió su audio (404)
      if (failedCardId) {
        document.querySelectorAll('[data-action="listen-card"]').forEach((btn) => {
          const art = btn.closest(".paper-card");
          if (art && art.dataset.cardId === failedCardId) {
            btn.classList.add("audio-unavailable");
          }
        });
      }
    }

    if (audioEl) {
      audioEl.addEventListener("loadedmetadata", () => {
        if (!state.audio.active) return;
        state.audio.duration = Number.isFinite(audioEl.duration) ? audioEl.duration : 0;
        syncProgressUI();
      });

      audioEl.addEventListener("waiting", () => {
        if (!state.audio.active || state.audio.paused) return;
        state.audio.loading = true;
        syncUI();
      });

      audioEl.addEventListener("playing", () => {
        if (!state.audio.active) return;
        state.audio.loading = false;
        state.audio.playing = true;
        state.audio.paused = false;
        state.audio.ended = false;
        if (Number.isFinite(audioEl.duration) && audioEl.duration > 0) {
          state.audio.duration = audioEl.duration;
        }
        syncUI();
      });

      audioEl.addEventListener("pause", () => {
        if (!state.audio.active || state.audio.ended) return;
        state.audio.loading = false;
        state.audio.playing = false;
        state.audio.paused = true;
        syncUI();
      });

      audioEl.addEventListener("timeupdate", () => {
        if (!state.audio.active) return;
        state.audio.currentTime = audioEl.currentTime || 0;
        if (Number.isFinite(audioEl.duration) && audioEl.duration > 0) {
          state.audio.duration = audioEl.duration;
        }
        syncProgressUI();
      });

      audioEl.addEventListener("ended", () => {
        if (!state.audio.active) return;
        state.audio.loading = false;
        state.audio.playing = false;
        state.audio.paused = false;
        state.audio.ended = true;
        state.audio.currentTime = state.audio.duration || audioEl.currentTime || 0;
        syncUI();
      });

      audioEl.addEventListener("error", () => {
        if (!state.audio.active || !state.audio.url) return;
        const failedUrl = state.audio.url;
        handleUnavailableAudio(failedUrl);
      });
    }

    function playCard(card, source = "other") {
      if (!card) return;
      if (!isSupported()) {
        showToast("Tu navegador no soporta reproducción de audio.");
        return;
      }

      const audioUrl = getAudioUrl(card);
      if (!audioUrl) {
        showToast(AUDIO_UNAVAILABLE_MSG);
        return;
      }

      const id = getCardId(card);
      if (state.audio.active && state.audio.cardId === id && state.audio.url === audioUrl) {
        togglePlayPause();
        return;
      }

      audioEl.pause();
      state.audio.active = true;
      state.audio.loading = true;
      state.audio.playing = false;
      state.audio.paused = false;
      state.audio.ended = false;
      state.audio.currentTime = 0;
      state.audio.duration = 0;
      state.audio.card = card;
      state.audio.cardId = id;
      state.audio.url = audioUrl;
      state.audio.source = source;

      audioEl.src = audioUrl;
      audioEl.playbackRate = AUDIO_RATES[state.audio.rateIndex];
      syncUI();

      const playPromise = audioEl.play();
      if (playPromise && typeof playPromise.catch === "function") {
        playPromise.catch((err) => {
          if (!state.audio.active || state.audio.url !== audioUrl) return;
          if (err && err.name === "AbortError") return;
          if (err && err.name === "NotAllowedError") {
            state.audio.loading = false;
            state.audio.playing = false;
            state.audio.paused = true;
            syncUI();
            showToast("Toca ▶ para iniciar el audio.");
            return;
          }
          handleUnavailableAudio(audioUrl);
        });
      }
    }

    function togglePlayPause() {
      if (!isSupported() || !state.audio.active) return;

      if (state.audio.playing || state.audio.loading) {
        audioEl.pause();
        state.audio.loading = false;
        state.audio.playing = false;
        state.audio.paused = true;
        syncUI();
      } else {
        if (state.audio.ended) {
          audioEl.currentTime = 0;
          state.audio.currentTime = 0;
          state.audio.ended = false;
        }
        state.audio.paused = false;
        audioEl.playbackRate = AUDIO_RATES[state.audio.rateIndex];
        const playPromise = audioEl.play();
        if (playPromise && typeof playPromise.catch === "function") {
          playPromise.catch((err) => {
            if (!state.audio.active) return;
            if (err && err.name === "AbortError") return;
            handleUnavailableAudio(state.audio.url);
          });
        }
        syncUI();
      }
    }

    function cycleRate() {
      state.audio.rateIndex = (state.audio.rateIndex + 1) % AUDIO_RATES.length;
      if (audioEl) {
        audioEl.playbackRate = AUDIO_RATES[state.audio.rateIndex];
      }
      syncUI();
    }

    function seekToRatio(ratio) {
      if (!audioEl || !state.audio.active) return;
      const dur = Number.isFinite(audioEl.duration) ? audioEl.duration : state.audio.duration;
      if (!dur || dur <= 0) return;
      const clamped = Math.min(1, Math.max(0, ratio));
      audioEl.currentTime = clamped * dur;
      state.audio.currentTime = audioEl.currentTime;
      state.audio.ended = false;
      syncProgressUI();
    }

    function playNextHoy() {
      const activeHoyPicks = getActiveTodayPicks();
      if (state.currentPickIndex < activeHoyPicks.length - 1) {
        state.currentPickIndex += 1;
        if (state.activeView !== "hoy") {
          switchView("hoy", false);
        } else {
          renderTodayView();
        }
        const nextPick = activeHoyPicks[state.currentPickIndex];
        if (nextPick) {
          playCard(nextPick.card, "hoy");
        }
      }
    }

    function close() {
      if (audioEl) {
        audioEl.pause();
        audioEl.removeAttribute("src");
        audioEl.load();
      }
      state.audio.active = false;
      state.audio.loading = false;
      state.audio.playing = false;
      state.audio.paused = false;
      state.audio.ended = false;
      state.audio.currentTime = 0;
      state.audio.duration = 0;
      state.audio.card = null;
      state.audio.cardId = "";
      state.audio.url = "";
      syncUI();
    }

    return {
      isSupported,
      getAudioUrl,
      playCard,
      togglePlayPause,
      cycleRate,
      seekToRatio,
      playNextHoy,
      close,
      syncUI,
    };
  })();

  /* ========================================================================
     CITAS (APA 7ª, BIBTEX, RIS), WHATSAPP, TARJETA VISUAL <canvas> Y ?paper=
     ======================================================================== */

  function splitAuthorsList(authorsRaw) {
    const clean = String(authorsRaw || "").trim();
    if (!clean || clean.toLowerCase() === "no disponible") return [];
    const hasEtAl = /\bet\s+al\.?$/i.test(clean);
    const body = clean.replace(/\s*\bet\s+al\.?$/i, "").trim();
    const names = body
      .split(",")
      .map((n) => n.trim())
      .filter(Boolean);
    return { names, hasEtAl };
  }

  function formatAuthorApa(fullName) {
    const parts = String(fullName || "").trim().split(/\s+/).filter(Boolean);
    if (parts.length <= 1) return parts[0] || "";
    const lastName = parts[parts.length - 1];
    const initials = parts
      .slice(0, -1)
      .map((p) => `${p[0].toUpperCase()}.`)
      .join(" ");
    return `${lastName}, ${initials}`;
  }

  function buildApaCitation(card) {
    const parsed = splitAuthorsList(card.autores);
    let authorsPart = "Autor desconocido";
    if (parsed.names && parsed.names.length > 0) {
      const formatted = parsed.names.map(formatAuthorApa);
      if (parsed.hasEtAl) {
        authorsPart = `${formatted.join(", ")}, et al.`;
      } else if (formatted.length === 1) {
        authorsPart = formatted[0];
      } else {
        authorsPart = `${formatted.slice(0, -1).join(", ")}, & ${formatted[formatted.length - 1]}`;
      }
    }

    const year = card.anio ? String(card.anio) : "s. f.";
    const title = String(card.titulo_original || card.titulo_es || "Sin título").replace(/\.+$/, "");
    const journal = String(card.revista || "").trim();
    const doiUrl = sanitizeUrl(card.doi) || sanitizeUrl(card.enlace_abierto);

    return `${authorsPart} (${year}). ${title}. ${journal ? `${journal}. ` : ""}${doiUrl}`.trim();
  }

  function buildBibtexKey(card) {
    const parsed = splitAuthorsList(card.autores);
    const firstAuthor = parsed.names && parsed.names[0] ? parsed.names[0] : "agrexandria";
    const lastToken = firstAuthor.split(/\s+/).pop() || "ref";
    const cleanLast = normalizeSearchText(lastToken).replace(/[^a-z0-9]/g, "") || "ref";
    const year = String(card.anio || "nd").replace(/[^0-9]/g, "") || "nd";
    const firstWord =
      normalizeSearchText(card.titulo_original || card.titulo_es || "")
        .split(" ")
        .find((w) => w.length > 3 && /^[a-z0-9]+$/.test(w)) || "paper";
    return `${cleanLast}${year}${firstWord}`;
  }

  function buildBibtexEntry(card, customKey = "") {
    const key = customKey || buildBibtexKey(card);
    const parsed = splitAuthorsList(card.autores);
    const authorField =
      parsed.names && parsed.names.length > 0
        ? `${parsed.names.join(" and ")}${parsed.hasEtAl ? " and others" : ""}`
        : "Unknown";
    const doiClean = String(card.doi || "")
      .replace(/^https?:\/\/(dx\.)?doi\.org\//i, "")
      .trim();
    const url = sanitizeUrl(card.enlace_abierto) || sanitizeUrl(card.url_pdf);

    const lines = [
      `@article{${key},`,
      `  author = {${authorField}},`,
      `  title = {${String(card.titulo_original || card.titulo_es || "").replace(/[{}]/g, "")}},`,
      `  journal = {${String(card.revista || "No disponible").replace(/[{}]/g, "")}},`,
      `  year = {${card.anio || ""}},`,
    ];
    if (doiClean && doiClean.toLowerCase() !== "no disponible") {
      lines.push(`  doi = {${doiClean}},`);
    }
    if (url) {
      lines.push(`  url = {${url}},`);
    }
    lines.push("}");
    return lines.join("\n");
  }

  function buildRisEntry(card) {
    const parsed = splitAuthorsList(card.autores);
    const doiClean = String(card.doi || "")
      .replace(/^https?:\/\/(dx\.)?doi\.org\//i, "")
      .trim();
    const url = sanitizeUrl(card.enlace_abierto) || sanitizeUrl(card.url_pdf);
    const lines = ["TY  - JOUR"];
    lines.push(`TI  - ${card.titulo_original || card.titulo_es || ""}`);
    if (parsed.names && parsed.names.length > 0) {
      for (const name of parsed.names) {
        lines.push(`AU  - ${name}`);
      }
    }
    if (card.revista) lines.push(`JO  - ${card.revista}`);
    if (card.anio) lines.push(`PY  - ${card.anio}`);
    if (doiClean && doiClean.toLowerCase() !== "no disponible") lines.push(`DO  - ${doiClean}`);
    if (url) lines.push(`UR  - ${url}`);
    if (card.nota) lines.push(`N1  - Nota Agrexandria: ${card.nota}`);
    lines.push("ER  - ");
    return lines.join("\n");
  }

  function buildDirectPaperUrl(card, cardDate) {
    const url = new URL(window.location.href);
    url.search = "";
    url.hash = "";
    const paperParam = getShortOpenAlexId(card.id_openalex || card.id || card.doi || "");
    if (paperParam) {
      url.searchParams.set("paper", paperParam);
    }
    const fecha = cardDate || card.fecha || state.batchDate;
    if (fecha && /^\d{4}-\d{2}-\d{2}$/.test(fecha)) {
      url.searchParams.set("fecha", fecha);
    }
    return url.toString();
  }

  function wrapCanvasText(ctx, text, maxWidth, maxLines) {
    const words = String(text || "").split(/\s+/).filter(Boolean);
    const lines = [];
    let current = "";
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        if (current) lines.push(current);
        current = word;
        if (lines.length >= maxLines - 1) break;
      }
    }
    if (current && lines.length < maxLines) {
      lines.push(current);
    }
    if (lines.length === maxLines && words.join(" ").length > lines.join(" ").length + 3) {
      lines[maxLines - 1] = `${lines[maxLines - 1].replace(/[.,;:\s]+$/, "")}…`;
    }
    return lines;
  }

  function drawRoundedRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function downloadVisualCardPng(card) {
    const canvas = document.createElement("canvas");
    canvas.width = 1080;
    canvas.height = 1350;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      showToast("No se pudo generar la imagen en este navegador.");
      return;
    }

    const areaMeta = getAreaMeta(card.area);
    const dark = isEffectiveDarkMode();

    // Fondo editorial limpio con sutil acento del área
    const bgGrad = ctx.createLinearGradient(0, 0, 1080, 1350);
    if (dark) {
      bgGrad.addColorStop(0, "#0F172A");
      bgGrad.addColorStop(1, "#162033");
    } else {
      bgGrad.addColorStop(0, "#FAF9F5");
      bgGrad.addColorStop(1, "#F0EFE8");
    }
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, 1080, 1350);

    // Franja superior de color del área
    ctx.fillStyle = areaMeta.color;
    ctx.fillRect(0, 0, 1080, 24);

    // Contenedor interior de la tarjeta
    drawRoundedRect(ctx, 56, 72, 968, 1206, 36);
    ctx.fillStyle = dark ? "#1C2434" : "#FFFFFF";
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = dark ? "rgba(255,255,255,0.12)" : "rgba(24,32,44,0.1)";
    ctx.stroke();

    // Marca Agrexandria
    ctx.fillStyle = areaMeta.color;
    ctx.font = "800 28px 'Plus Jakarta Sans', system-ui, sans-serif";
    ctx.fillText("AGREXANDRIA", 112, 152);
    ctx.fillStyle = dark ? "#94A3B8" : "#64748B";
    ctx.font = "600 22px Inter, system-ui, sans-serif";
    ctx.fillText("Biblioteca abierta de agronomía", 112, 186);

    // Píldora del área
    const areaText = `${areaMeta.emoji} ${card.area || "Agronomía"}`;
    ctx.font = "700 24px 'Plus Jakarta Sans', system-ui, sans-serif";
    const areaW = Math.min(ctx.measureText(areaText).width + 44, 856);
    drawRoundedRect(ctx, 112, 224, areaW, 52, 26);
    ctx.fillStyle = dark ? "rgba(255,255,255,0.1)" : areaMeta.softLight;
    ctx.fill();
    ctx.fillStyle = dark ? "#F8FAFC" : areaMeta.color;
    ctx.fillText(areaText, 134, 258);

    // Badges rápidos (Entorno / LatAm / Licencia)
    const quickTags = [];
    const envMeta = ENV_MAP.get(normalizeTrialEnv(card.entorno_ensayo));
    if (envMeta) quickTags.push(`${envMeta.emoji} ${envMeta.label}`);
    if (card.es_latam) quickTags.push("🌎 LatAm");
    if (card.licencia) quickTags.push(normalizeLicenseLabel(card.licencia));
    if (quickTags.length > 0) {
      ctx.fillStyle = dark ? "#CBD5E1" : "#475569";
      ctx.font = "700 22px Inter, system-ui, sans-serif";
      ctx.fillText(quickTags.join("   ·   "), 112, 318);
    }

    // Título en español
    ctx.fillStyle = dark ? "#F8FAFC" : "#18202C";
    ctx.font = "800 44px 'Plus Jakarta Sans', system-ui, sans-serif";
    const titleLines = wrapCanvasText(ctx, card.titulo_es || card.titulo_original, 856, 5);
    let y = quickTags.length > 0 ? 388 : 352;
    for (const line of titleLines) {
      ctx.fillText(line, 112, y);
      y += 56;
    }

    // Bloque destacado: El dato duro
    y += 28;
    const datoRaw = String(card.dato_duro || "").trim();
    const datoDisplay =
      !datoRaw || datoRaw.toLowerCase() === "sin cifra en el abstract"
        ? "Sin cifra numérica reportada en el abstract."
        : datoRaw;

    ctx.font = "700 34px 'Plus Jakarta Sans', system-ui, sans-serif";
    const datoLines = wrapCanvasText(ctx, datoDisplay, 800, 4);
    const datoBoxH = 96 + datoLines.length * 46;

    drawRoundedRect(ctx, 112, y, 856, datoBoxH, 22);
    ctx.fillStyle = dark ? "#1E2D20" : "#F2FAE3";
    ctx.fill();
    ctx.fillStyle = areaMeta.color;
    drawRoundedRect(ctx, 112, y, 12, datoBoxH, 6);
    ctx.fill();

    ctx.fillStyle = dark ? "#BEF264" : "#245B10";
    ctx.font = "800 22px 'Plus Jakarta Sans', system-ui, sans-serif";
    ctx.fillText("📊 EL DATO DURO", 148, y + 44);

    ctx.fillStyle = dark ? "#F8FAFC" : "#18202C";
    ctx.font = "800 34px 'Plus Jakarta Sans', system-ui, sans-serif";
    let dy = y + 96;
    for (const line of datoLines) {
      ctx.fillText(line, 148, dy);
      dy += 46;
    }

    // Problema real breve (si hay espacio)
    y += datoBoxH + 40;
    const problemText = String(card.problema_real || "").trim();
    if (problemText && y < 1020) {
      ctx.fillStyle = dark ? "#94A3B8" : "#64748B";
      ctx.font = "800 20px 'Plus Jakarta Sans', system-ui, sans-serif";
      ctx.fillText("🎯 EL PROBLEMA REAL", 112, y);
      ctx.fillStyle = dark ? "#E2E8F0" : "#334155";
      ctx.font = "500 26px Inter, system-ui, sans-serif";
      const probLines = wrapCanvasText(ctx, problemText, 856, 3);
      let py = y + 40;
      for (const line of probLines) {
        ctx.fillText(line, 112, py);
        py += 36;
      }
    }

    // Pie editorial: Revista, año y Open Access
    ctx.strokeStyle = dark ? "rgba(255,255,255,0.12)" : "rgba(24,32,44,0.1)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(112, 1150);
    ctx.lineTo(968, 1150);
    ctx.stroke();

    ctx.fillStyle = dark ? "#E2E8F0" : "#1E293B";
    ctx.font = "700 24px 'Plus Jakarta Sans', system-ui, sans-serif";
    const journalLine = `${card.revista || "Revista científica"}${card.anio ? ` · ${card.anio}` : ""}`;
    ctx.fillText(wrapCanvasText(ctx, journalLine, 856, 1)[0] || journalLine, 112, 1196);

    ctx.fillStyle = dark ? "#94A3B8" : "#64748B";
    ctx.font = "600 20px Inter, system-ui, sans-serif";
    ctx.fillText("Acceso abierto · agrexandria", 112, 1234);

    canvas.toBlob((blob) => {
      if (!blob) {
        showToast("No se pudo exportar la imagen PNG.");
        return;
      }
      const slug = buildBibtexKey(card);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `agrexandria-${slug}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      showToast("Tarjeta visual PNG descargada 🖼️");
    }, "image/png");
  }

  function openShareModal(card, cardDate = "") {
    if (!card) return;
    state.shareCard = card;
    state.shareCardDate = cardDate || card.fecha || state.batchDate || "";
    const meta = getAreaMeta(card.area);
    els.shareModalPaperRef.textContent = `${meta.emoji} ${card.area || "Agronomía"} · ${
      card.titulo_es || card.titulo_original
    }`;
    els.shareModal.classList.remove("hidden");
  }

  function closeShareModal() {
    els.shareModal.classList.add("hidden");
    state.shareCard = null;
    state.shareCardDate = "";
  }

  async function checkDeepLinkOnLoad() {
    const params = new URLSearchParams(window.location.search);
    const paperParam = (params.get("paper") || "").trim();
    const fechaParam = (params.get("fecha") || "").trim();
    if (!paperParam) return;

    // 1. Buscar primero en hoy.json
    let found = state.allCards.find((c) => cardMatchesPaperParam(c, paperParam)) || null;
    let foundDate = state.batchDate;

    // 2. Si viene ?fecha=YYYY-MM-DD, cargar ./data/archivo/<fecha>.json bajo demanda
    if (!found && /^\d{4}-\d{2}-\d{2}$/.test(fechaParam)) {
      try {
        const dayCards = await loadArchiveDayCards(fechaParam);
        found = (dayCards || []).find((c) => cardMatchesPaperParam(c, paperParam)) || null;
        if (found) foundDate = fechaParam;
      } catch {
        // Fallback al índice
      }
    }

    // 3. Fallback: buscar en ./data/indice.json y cargar su archivo del día
    if (!found) {
      const idxData = await ensureHistoryIndexLoaded();
      const idxEntry = idxData?.articulos?.find((a) => cardMatchesPaperParam(a, paperParam));
      if (idxEntry) {
        foundDate = idxEntry.fecha || "";
        try {
          const dayCards = await loadArchiveDayCards(idxEntry.fecha);
          found = (dayCards || []).find((c) => cardMatchesPaperParam(c, paperParam)) || idxEntry;
        } catch {
          found = idxEntry;
        }
      }
    }

    if (found) {
      openPaperDetailModal(found, foundDate);
    } else {
      showToast("No se encontró la ficha solicitada en el archivo.");
    }
  }

  function openPaperDetailModal(card, cardDate = "") {
    if (!card) return;
    state.detailModalCard = card;
    state.detailModalDate = cardDate || card.fecha || state.batchDate || "";
    els.paperDetailModalTitle.textContent = cardDate
      ? `Ficha · ${formatBatchDateShort(cardDate)}`
      : "Ficha compartida";
    renderCardIntoStage(els.paperDetailModalStage, card, false, {
      cardDate: state.detailModalDate,
      source: "modal",
    });
    recordCardRead(card);
    els.paperDetailModal.classList.remove("hidden");
  }

  function closePaperDetailModal() {
    els.paperDetailModal.classList.add("hidden");
    state.detailModalCard = null;
    state.detailModalDate = "";
    // Limpiar ?paper y ?fecha de la URL sin recargar
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has("paper") || url.searchParams.has("fecha")) {
        url.searchParams.delete("paper");
        url.searchParams.delete("fecha");
        window.history.replaceState({}, "", url.toString());
      }
    } catch {
      // Ignorar si history.replaceState no está disponible
    }
  }

  /* ========================================================================
     VISTA 2: EXPLORAR UNIFICADA (LOTE DE HOY | HISTÓRICO | OPENALEX EN VIVO)
     ======================================================================== */

  function initOpenAlexYearSelects() {
    if (!els.openalexYearFrom || !els.openalexYearTo) return;
    const years = [];
    for (let y = OPENALEX_MAX_YEAR; y >= OPENALEX_MIN_YEAR; y -= 1) {
      years.push(`<option value="${y}">${y}</option>`);
    }
    const html = years.join("");
    els.openalexYearFrom.innerHTML = html;
    els.openalexYearTo.innerHTML = html;
    els.openalexYearFrom.value = String(state.openalex.yearFrom);
    els.openalexYearTo.value = String(state.openalex.yearTo);
    if (els.openalexOaToggle) {
      els.openalexOaToggle.checked = Boolean(state.openalex.oaOnly);
    }
  }

  function reconstructAbstractFromInvertedIndex(invIndex) {
    if (!invIndex || typeof invIndex !== "object" || Array.isArray(invIndex)) {
      return "";
    }
    const entries = [];
    for (const [word, positions] of Object.entries(invIndex)) {
      if (!Array.isArray(positions)) continue;
      for (const pos of positions) {
        const idx = Number(pos);
        if (Number.isFinite(idx) && idx >= 0) {
          entries.push([idx, word]);
        }
      }
    }
    if (entries.length === 0) return "";
    entries.sort((a, b) => a[0] - b[0]);
    return entries
      .map((pair) => pair[1])
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function formatOpenAlexAuthors(authorships) {
    if (!Array.isArray(authorships) || authorships.length === 0) return "No disponible";
    const names = [];
    for (const item of authorships) {
      const name = String(item?.author?.display_name || "").replace(/\s+/g, " ").trim();
      if (name) names.push(name);
    }
    if (names.length === 0) return "No disponible";
    if (names.length <= 5) return names.join(", ");
    return `${names.slice(0, 5).join(", ")} et al.`;
  }

  function mapOpenAlexWorkToCard(work) {
    if (!work || typeof work !== "object") return null;
    const idOpenAlex = String(work.id || "").trim();
    const doiRaw = String(work.doi || work.ids?.doi || "").trim();
    const title = String(work.title || "Sin título").replace(/\s+/g, " ").trim();
    const year = work.publication_year ? Number(work.publication_year) : "";
    const authors = formatOpenAlexAuthors(work.authorships);
    const journal = String(work.primary_location?.source?.display_name || "").trim();
    const isOa = Boolean(work.open_access?.is_oa);
    const oaStatus = String(work.open_access?.oa_status || "").trim();
    const oaUrl = sanitizeUrl(work.open_access?.oa_url);
    const landingUrl = sanitizeUrl(work.primary_location?.landing_page_url);
    const pdfUrl =
      sanitizeUrl(work.primary_location?.pdf_url) ||
      (oaUrl && /\.pdf(\?|$)/i.test(oaUrl) ? oaUrl : "");
    const openUrl = oaUrl || landingUrl || sanitizeUrl(doiRaw) || sanitizeUrl(idOpenAlex);
    const license = String(work.primary_location?.license || "").trim();
    const topicName = String(work.primary_topic?.display_name || "").trim();
    const abstractText = reconstructAbstractFromInvertedIndex(work.abstract_inverted_index);

    return {
      id: idOpenAlex || doiRaw || title,
      id_openalex: idOpenAlex,
      doi: doiRaw,
      titulo_es: title,
      titulo_original: title,
      area: topicName || "OpenAlex en vivo",
      revista: journal || "Fuente no especificada",
      anio: year,
      autores: authors,
      enlace_abierto: openUrl,
      url_pdf: pdfUrl,
      licencia: license,
      idioma: "",
      paises: [],
      es_latam: false,
      cultivo: "",
      entorno: "",
      entorno_ensayo: "",
      tipo_estudio: "",
      problema_real: "",
      jugada_experimental: "",
      dato_duro: "",
      opinion_ia_limitaciones: "",
      cultivos_relacionados: [],
      microetiquetas: [],
      microtemas: [],
      abstract_original: abstractText,
      is_oa: isOa,
      oa_status: oaStatus,
      origen: "openalex_live",
      fecha: "",
    };
  }

  async function searchOpenAlexLive() {
    const query = String(state.openalex.query || "").trim();
    if (!query) {
      showToast("Escribe un título o palabras clave para buscar en OpenAlex.");
      if (els.openalexQueryInput) els.openalexQueryInput.focus();
      return;
    }

    let yFrom = Number(state.openalex.yearFrom) || OPENALEX_DEFAULT_FROM;
    let yTo = Number(state.openalex.yearTo) || OPENALEX_DEFAULT_TO;
    if (yFrom > yTo) {
      const tmp = yFrom;
      yFrom = yTo;
      yTo = tmp;
      state.openalex.yearFrom = yFrom;
      state.openalex.yearTo = yTo;
      if (els.openalexYearFrom) els.openalexYearFrom.value = String(yFrom);
      if (els.openalexYearTo) els.openalexYearTo.value = String(yTo);
    }

    if (state.openalex.abortController) {
      try {
        state.openalex.abortController.abort();
      } catch {
        // Ignorar abort previo
      }
    }

    const controller = typeof AbortController === "function" ? new AbortController() : null;
    state.openalex.abortController = controller;
    state.openalex.loading = true;
    state.openalex.error = "";
    state.openalex.searched = true;
    renderExploreView();

    const filters = [
      yFrom === yTo ? `publication_year:${yFrom}` : `publication_year:${yFrom}-${yTo}`,
    ];
    if (state.openalex.oaOnly) {
      filters.push("is_oa:true");
    }

    const params = new URLSearchParams({
      search: query,
      filter: filters.join(","),
      "per-page": "15",
      sort: "relevance_score:desc",
      select:
        "id,doi,title,publication_year,authorships,primary_location,open_access,abstract_inverted_index,ids,primary_topic",
      mailto: OPENALEX_MAILTO,
    });

    const requestUrl = `${OPENALEX_API_BASE}?${params.toString()}`;

    try {
      const response = await fetch(requestUrl, {
        method: "GET",
        headers: { Accept: "application/json" },
        signal: controller ? controller.signal : undefined,
      });

      if (response.status === 429) {
        throw new Error(
          "OpenAlex alcanzó el límite temporal de peticiones (HTTP 429). Espera unos segundos y vuelve a intentar."
        );
      }
      if (!response.ok) {
        throw new Error(`OpenAlex respondió con error HTTP ${response.status}.`);
      }

      const data = await response.json();
      const rawResults = Array.isArray(data?.results) ? data.results : [];
      state.openalex.results = rawResults.map(mapOpenAlexWorkToCard).filter(Boolean);
      state.openalex.totalCount = Number(data?.meta?.count || state.openalex.results.length);
      state.openalex.error = "";
    } catch (err) {
      if (err && err.name === "AbortError") {
        return;
      }
      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        state.openalex.error =
          "Sin conexión a internet. Conéctate para consultar OpenAlex en vivo.";
      } else if (err instanceof TypeError) {
        state.openalex.error =
          "No se pudo conectar con api.openalex.org. Verifica tu conexión o inténtalo de nuevo.";
      } else {
        state.openalex.error =
          (err && err.message) || "Ocurrió un problema al consultar OpenAlex.";
      }
      state.openalex.results = [];
      state.openalex.totalCount = 0;
    } finally {
      if (state.openalex.abortController === controller) {
        state.openalex.abortController = null;
        state.openalex.loading = false;
        renderExploreView();
      }
    }
  }

  function saveOpenAlexCardToEmbudo(cardId) {
    const card = state.openalex.results.find((c) => getCardId(c) === cardId);
    if (!card) return;

    const existing = findIdeaForCard(card);
    if (existing) {
      openIdeaModal(card, "");
      return;
    }

    const nowIso = getLocalIsoDate();
    const record = {
      id: cardId,
      id_openalex: card.id_openalex || "",
      doi: card.doi || "",
      titulo_es: card.titulo_es || card.titulo_original || "",
      titulo_original: card.titulo_original || "",
      area: card.area || "OpenAlex en vivo",
      cultivo: "",
      entorno: "",
      microetiquetas: [],
      datos_grafico: null,
      material_visual: null,
      revista: card.revista || "",
      anio: card.anio || "",
      autores: card.autores || "",
      enlace_abierto: card.enlace_abierto || "",
      url_pdf: card.url_pdf || "",
      licencia: card.licencia || "",
      idioma: "",
      paises: [],
      es_latam: false,
      entorno_ensayo: "",
      tipo_estudio: "",
      problema_real: "",
      jugada_experimental: "",
      dato_duro: "",
      opinion_ia_limitaciones: "",
      abstract_original: card.abstract_original || "",
      cultivos_relacionados: [],
      microtemas: [],
      origen: "openalex_live",
      fecha: "",
      nota: "",
      etapa: "guardado",
      fecha_guardado: nowIso,
    };

    state.ideas.unshift(record);
    persistIdeas();
    renderExploreView();
    renderEmbudoView();
    showToast("Guardado en tu Embudo 🎯 · Añade tus notas ahí");
  }

  function renderOpenAlexResults() {
    const oa = state.openalex;
    els.exploreLoadMoreWrap.classList.add("hidden");
    els.exploreActiveTagBar.classList.add("hidden");
    els.exploreClearFiltersBtn.classList.add("hidden");

    if (els.openalexSearchBtn) {
      els.openalexSearchBtn.disabled = oa.loading;
      els.openalexSearchBtn.textContent = oa.loading ? "Buscando..." : "🔎 Buscar";
    }
    if (els.openalexQueryClearBtn) {
      els.openalexQueryClearBtn.classList.toggle("hidden", oa.query.trim() === "");
    }

    if (oa.loading) {
      els.exploreCountLabel.textContent = `Buscando "${oa.query.trim()}" en OpenAlex (${oa.yearFrom}–${oa.yearTo})...`;
      els.exploreList.innerHTML = `
        <div class="state-card">
          <div class="skeleton-bar skeleton-sm"></div>
          <div class="skeleton-bar skeleton-lg"></div>
          <div class="skeleton-block"></div>
          <div class="skeleton-block"></div>
          <p class="state-caption">Consultando la API pública de OpenAlex en vivo...</p>
        </div>
      `;
      return;
    }

    if (oa.error) {
      els.exploreCountLabel.textContent = "No se pudo completar la consulta en OpenAlex.";
      els.exploreList.innerHTML = `
        <div class="state-card">
          <div class="state-emoji" aria-hidden="true">📡</div>
          <h3 class="state-title">Problema al consultar OpenAlex</h3>
          <p class="state-desc">${escapeHtml(oa.error)}</p>
          <button type="button" class="btn btn-primary btn-sm" data-action="retry-openalex-search">
            Reintentar búsqueda
          </button>
        </div>
      `;
      return;
    }

    if (!oa.searched) {
      els.exploreCountLabel.textContent = `Buscador en vivo en OpenAlex (${oa.yearFrom}–${oa.yearTo}).`;
      els.exploreList.innerHTML = `
        <div class="state-card">
          <div class="state-emoji" aria-hidden="true">🌐</div>
          <h3 class="state-title">Explora literatura de años anteriores</h3>
          <p class="state-desc">
            Escribe un título, especie, patógeno o palabra clave (en inglés o español), ajusta el rango
            de años y pulsa <strong>Buscar</strong> para consultar OpenAlex en vivo.
          </p>
        </div>
      `;
      return;
    }

    if (oa.results.length === 0) {
      els.exploreCountLabel.textContent = `0 resultados en OpenAlex para "${oa.query.trim()}".`;
      els.exploreList.innerHTML = `
        <div class="state-card">
          <div class="state-emoji" aria-hidden="true">🔎</div>
          <h3 class="state-title">Sin resultados en OpenAlex</h3>
          <p class="state-desc">
            No encontramos artículos para <strong>${escapeHtml(oa.query.trim())}</strong> entre
            ${oa.yearFrom} y ${oa.yearTo}${oa.oaOnly ? " con acceso abierto" : ""}.
            Prueba términos en inglés, amplía el rango de años o desactiva «Solo acceso abierto».
          </p>
        </div>
      `;
      return;
    }

    const totalFormatted = oa.totalCount.toLocaleString("es-ES");
    els.exploreCountLabel.textContent = `Mostrando ${oa.results.length} de ${totalFormatted} resultados en OpenAlex (${oa.yearFrom}–${oa.yearTo}).`;

    els.exploreList.innerHTML = oa.results
      .map((card) => {
        const cardId = getCardId(card);
        const savedIdea = findIdeaForCard(card);
        const openUrl = sanitizeUrl(card.enlace_abierto);
        const pdfUrl = sanitizeUrl(card.url_pdf);
        const hasAbstract = Boolean(card.abstract_original && card.abstract_original.trim());
        const abstractHtml = hasAbstract
          ? escapeHtml(card.abstract_original)
          : '<span class="openalex-abstract-empty">Resumen no disponible en OpenAlex</span>';

        return `
          <article class="openalex-card" data-openalex-id="${escapeHtml(cardId)}">
            <div class="card-pills" style="margin-bottom: 0;">
              <span class="pill pill-openalex-live">🌐 OpenAlex</span>
              ${card.anio ? `<span class="pill pill-neutral">${escapeHtml(card.anio)}</span>` : ""}
              ${
                card.is_oa
                  ? '<span class="pill pill-oa">🔓 Open Access</span>'
                  : '<span class="pill pill-oa-closed">🔒 Acceso restringido</span>'
              }
              ${pdfUrl ? '<span class="pill pill-pdf">📄 PDF</span>' : ""}
              ${
                card.area && card.area !== "OpenAlex en vivo"
                  ? `<span class="pill pill-neutral">${escapeHtml(card.area)}</span>`
                  : ""
              }
              ${savedIdea ? '<span class="pill pill-oa">🎯 En Embudo</span>' : ""}
            </div>

            <h3 class="openalex-card-title">${escapeHtml(card.titulo_original)}</h3>
            <p class="openalex-card-authors">${escapeHtml(card.autores)}</p>

            <div class="openalex-card-meta">
              <span>📚 ${escapeHtml(card.revista)}</span>
              ${card.doi ? `<span>· DOI</span>` : ""}
            </div>

            <details class="openalex-abstract-details">
              <summary class="openalex-abstract-summary">
                <span>${hasAbstract ? "Ver abstract" : "Abstract (no disponible)"}</span>
                <span class="details-chevron" aria-hidden="true">▾</span>
              </summary>
              <div class="openalex-abstract-body">${abstractHtml}</div>
            </details>

            <div class="openalex-card-actions">
              ${
                openUrl
                  ? `<a
                       href="${escapeHtml(openUrl)}"
                       target="_blank"
                       rel="noopener noreferrer"
                       class="btn btn-primary btn-xs"
                     >
                       Abrir artículo ↗
                     </a>`
                  : `<button type="button" class="btn btn-soft btn-xs" disabled>Sin enlace</button>`
              }
              <button
                type="button"
                class="btn btn-soft btn-xs"
                data-oa-share="${escapeHtml(cardId)}"
              >
                🔗 Compartir / Citar
              </button>
              <button
                type="button"
                class="btn btn-soft btn-xs btn-save-live ${savedIdea ? "saved" : ""}"
                data-oa-save="${escapeHtml(cardId)}"
              >
                ${savedIdea ? "✓ En Embudo" : "🎯 Guardar"}
              </button>
            </div>
          </article>
        `;
      })
      .join("");
  }

  function getExploreSourcePool() {
    if (state.exploreScope === "historico") {
      return state.historyIndex && Array.isArray(state.historyIndex.articulos)
        ? state.historyIndex.articulos
        : [];
    }
    return state.allCards;
  }

  function hasActiveExploreFilters() {
    if (state.exploreScope === "openalex") return false;
    return (
      state.exploreArea !== "todas" ||
      state.exploreCrop !== "todos" ||
      state.exploreEnv !== "todos" ||
      state.exploreStudyType !== "todos" ||
      state.exploreLatamOnly ||
      state.explorePdfOnly ||
      state.exploreCcByOnly ||
      state.exploreSearch.trim() !== ""
    );
  }

  function resetExploreFilters() {
    state.exploreArea = "todas";
    state.exploreCrop = "todos";
    state.exploreEnv = "todos";
    state.exploreStudyType = "todos";
    state.exploreLatamOnly = false;
    state.explorePdfOnly = false;
    state.exploreCcByOnly = false;
    state.exploreSearch = "";
    state.exploreActiveMicrotema = "";
    state.exploreLimit = EXPLORE_PAGE_SIZE;
    els.exploreSearchInput.value = "";
    renderExploreView();
  }

  function setExploreScope(scope) {
    if (scope !== "hoy" && scope !== "historico" && scope !== "openalex") return;
    state.exploreScope = scope;
    state.exploreLimit = EXPLORE_PAGE_SIZE;
    state.exploreSelectedCard = null;
    if (scope === "historico" && !state.historyIndex) {
      ensureHistoryIndexLoaded();
    } else {
      renderExploreView();
    }
  }

  function filterExploreByMicrotema(microtema) {
    const clean = String(microtema || "").trim().toLowerCase();
    if (!clean) return;

    if (state.exploreScope === "openalex") {
      state.exploreScope = "hoy";
    }
    state.exploreArea = "todas";
    state.exploreCrop = "todos";
    state.exploreEnv = "todos";
    state.exploreStudyType = "todos";
    state.exploreLatamOnly = false;
    state.explorePdfOnly = false;
    state.exploreCcByOnly = false;
    state.exploreSearch = clean;
    state.exploreActiveMicrotema = clean;
    state.exploreLimit = EXPLORE_PAGE_SIZE;
    state.exploreSelectedCard = null;
    els.exploreSearchInput.value = clean;

    if (!els.paperDetailModal.classList.contains("hidden")) {
      closePaperDetailModal();
    }
    switchView("explorar", true);
    showToast(`Filtrando en Explorar por #${clean}`);
  }

  function getFilteredExploreCards() {
    const pool = getExploreSourcePool();
    const favAreas = new Set(state.prefs ? state.prefs.areas : []);
    const query = normalizeSearchText(state.exploreSearch);

    return pool.filter((card) => {
      if (state.exploreArea === "mis_areas") {
        if (!favAreas.has(card.area)) return false;
      } else if (state.exploreArea !== "todas") {
        if (card.area !== state.exploreArea) return false;
      }

      if (state.exploreCrop !== "todos") {
        if (!cardMatchesCropFilter(card, state.exploreCrop)) return false;
      }

      if (state.exploreEnv !== "todos") {
        if (getCardEntornoV4(card, true) !== state.exploreEnv) return false;
      }

      if (state.exploreStudyType !== "todos") {
        if (normalizeStudyType(card.tipo_estudio) !== state.exploreStudyType) return false;
      }

      if (state.exploreLatamOnly && card.es_latam !== true) {
        return false;
      }

      if (state.explorePdfOnly && !sanitizeUrl(card.url_pdf)) {
        return false;
      }

      if (state.exploreCcByOnly && !isCcByLicense(card.licencia)) {
        return false;
      }

      if (query) {
        const haystack = normalizeSearchText(
          [
            card.titulo_es,
            card.titulo_original,
            card.area,
            card.cultivo,
            card.entorno,
            card.revista,
            card.autores,
            card.problema_real,
            card.dato_duro,
            ...(Array.isArray(card.cultivos_relacionados) ? card.cultivos_relacionados : []),
            ...getCardMicrotemas(card),
            ...(Array.isArray(card.microtemas) ? card.microtemas : []),
          ].join(" ")
        );
        if (!haystack.includes(query)) return false;
      }

      return true;
    });
  }

  async function openExploreCardItem(cardId, fecha = "") {
    if (state.exploreScope === "hoy") {
      const found = state.allCards.find((c) => getCardId(c) === cardId);
      if (found) {
        openExploreDetail(found, state.batchDate);
      }
      return;
    }

    // Histórico: cargar bajo demanda ./data/archivo/<fecha>.json
    const indexItem = (state.historyIndex?.articulos || []).find((a) => getCardId(a) === cardId);
    const targetDate = fecha || indexItem?.fecha || "";
    state.exploreScrollY = window.scrollY;

    if (targetDate) {
      els.exploreBrowsePanel.classList.add("hidden");
      els.exploreDetailPanel.classList.remove("hidden");
      els.exploreDetailContext.textContent = `Cargando ficha de ${formatBatchDateShort(targetDate)}...`;
      els.exploreCardStage.innerHTML = `
        <div class="state-card">
          <div class="skeleton-bar skeleton-sm"></div>
          <div class="skeleton-bar skeleton-lg"></div>
          <div class="skeleton-block"></div>
          <p class="state-caption">Cargando ficha completa desde el archivo...</p>
        </div>
      `;

      try {
        const dayCards = await loadArchiveDayCards(targetDate);
        const fullCard = (dayCards || []).find((c) => getCardId(c) === cardId);
        if (fullCard) {
          openExploreDetail(fullCard, targetDate);
          return;
        }
      } catch {
        showToast("Sin conexión para el archivo completo; mostrando vista resumida.");
      }
    }

    if (indexItem) {
      openExploreDetail(indexItem, targetDate);
    }
  }

  function openExploreDetail(card, cardDate = "") {
    if (!card) return;
    state.exploreSelectedCard = card;
    state.exploreSelectedDate = cardDate || card.fecha || state.batchDate || "";
    recordCardRead(card);
    renderExploreView();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function closeExploreDetail() {
    state.exploreSelectedCard = null;
    state.exploreSelectedDate = "";
    renderExploreView();
    window.scrollTo({ top: state.exploreScrollY || 0, behavior: "instant" });
  }

  function renderExploreControls() {
    // Selector pastilla: Lote de hoy | Histórico | OpenAlex
    els.exploreScopeHoyBtn.textContent = `Lote de hoy (${state.allCards.length})`;
    els.exploreScopeHistBtn.textContent = state.historyIndex
      ? `Histórico (${state.historyIndex.total_articulos})`
      : "Histórico";
    if (els.exploreScopeOpenAlexBtn) {
      els.exploreScopeOpenAlexBtn.textContent = "OpenAlex";
      els.exploreScopeOpenAlexBtn.classList.toggle("active", state.exploreScope === "openalex");
      els.exploreScopeOpenAlexBtn.setAttribute(
        "aria-selected",
        String(state.exploreScope === "openalex")
      );
    }

    els.exploreScopeHoyBtn.classList.toggle("active", state.exploreScope === "hoy");
    els.exploreScopeHoyBtn.setAttribute("aria-selected", String(state.exploreScope === "hoy"));
    els.exploreScopeHistBtn.classList.toggle("active", state.exploreScope === "historico");
    els.exploreScopeHistBtn.setAttribute(
      "aria-selected",
      String(state.exploreScope === "historico")
    );

    const isOpenAlex = state.exploreScope === "openalex";
    if (els.exploreLocalFiltersPanel) {
      els.exploreLocalFiltersPanel.classList.toggle("hidden", isOpenAlex);
    }
    if (els.exploreOpenAlexPanel) {
      els.exploreOpenAlexPanel.classList.toggle("hidden", !isOpenAlex);
    }

    if (isOpenAlex) {
      return;
    }

    const pool = getExploreSourcePool();
    const total = pool.length;
    const favAreas = new Set(state.prefs ? state.prefs.areas : []);
    const favCount = pool.filter((c) => favAreas.has(c.area)).length;

    // 1. Selector de Área (15 + áreas heredadas si aparecen en el histórico)
    const countsByArea = new Map();
    for (const card of pool) {
      countsByArea.set(card.area, (countsByArea.get(card.area) || 0) + 1);
    }

    const areaOptions = [
      `<option value="todas">Todas las áreas (${total})</option>`,
      `<option value="mis_areas">⭐ Mis áreas favoritas (${favAreas.size}) · ${favCount}</option>`,
      ...AREAS_CATALOG.map((area) => {
        const cnt = countsByArea.get(area.name) || 0;
        return `<option value="${escapeHtml(area.name)}">${area.emoji} ${escapeHtml(area.name)} (${cnt})</option>`;
      }),
    ];

    for (const [extraArea, cnt] of countsByArea.entries()) {
      if (!AREA_MAP.has(extraArea)) {
        areaOptions.push(
          `<option value="${escapeHtml(extraArea)}">🌱 ${escapeHtml(extraArea)} (${cnt})</option>`
        );
      }
    }

    els.exploreAreaSelect.innerHTML = areaOptions.join("");
    if (
      state.exploreArea !== "todas" &&
      state.exploreArea !== "mis_areas" &&
      !countsByArea.has(state.exploreArea) &&
      !AREA_MAP.has(state.exploreArea)
    ) {
      state.exploreArea = "todas";
    }
    els.exploreAreaSelect.value = state.exploreArea;

    // 2. Selector dinámico de Cultivo (poblado con los valores presentes en el lote/histórico)
    if (els.exploreCropSelect) {
      const cropCounts = new Map(); // normKey -> { label, count }
      for (const card of pool) {
        const cropLabel = getCardFilterCultivo(card);
        if (!cropLabel) continue;
        const normKey = normalizeSearchText(cropLabel);
        if (!normKey) continue;
        const existing = cropCounts.get(normKey);
        if (existing) {
          existing.count += 1;
          if (getCardCultivoBadge(card)) {
            existing.label = getCardCultivoBadge(card);
          }
        } else {
          cropCounts.set(normKey, { label: cropLabel, count: 1 });
        }
      }

      const sortedCrops = Array.from(cropCounts.values()).sort((a, b) => {
        if (b.count !== a.count) return b.count - a.count;
        return a.label.localeCompare(b.label, "es");
      });

      const cropOptions = [
        `<option value="todos">Todos los cultivos (${total})</option>`,
        ...sortedCrops.map(
          (item) =>
            `<option value="${escapeHtml(item.label)}">🌱 ${escapeHtml(item.label)} (${item.count})</option>`
        ),
      ];

      els.exploreCropSelect.innerHTML = cropOptions.join("");
      const validCropMatch = sortedCrops.find(
        (item) => normalizeSearchText(item.label) === normalizeSearchText(state.exploreCrop)
      );
      if (state.exploreCrop !== "todos") {
        state.exploreCrop = validCropMatch ? validCropMatch.label : "todos";
      }
      els.exploreCropSelect.value = state.exploreCrop;
    }

    // 3. Selector dinámico de Entorno (poblado con los entornos controlados presentes)
    const countsByEnv = new Map();
    for (const card of pool) {
      const envLabel = getCardEntornoV4(card, true);
      if (envLabel) {
        countsByEnv.set(envLabel, (countsByEnv.get(envLabel) || 0) + 1);
      }
    }

    if (els.exploreEnvSelect) {
      const envOptions = [
        `<option value="todos">Todos los entornos (${total})</option>`,
        ...ENTORNO_V4_LIST.filter((env) => (countsByEnv.get(env.value) || 0) > 0).map((env) => {
          const cnt = countsByEnv.get(env.value) || 0;
          return `<option value="${escapeHtml(env.value)}">${env.emoji} ${escapeHtml(env.value)} (${cnt})</option>`;
        }),
      ];
      els.exploreEnvSelect.innerHTML = envOptions.join("");
      if (state.exploreEnv !== "todos" && !(countsByEnv.get(state.exploreEnv) > 0)) {
        state.exploreEnv = "todos";
      }
      els.exploreEnvSelect.value = state.exploreEnv;
    }

    // 4. Fila horizontal de filtros rápidos combinables de 1 toque
    const campoCount = countsByEnv.get("Campo abierto") || 0;
    const latamCount = pool.filter((c) => c.es_latam === true).length;
    const pdfCount = pool.filter((c) => Boolean(sanitizeUrl(c.url_pdf))).length;
    const ccbyCount = pool.filter((c) => isCcByLicense(c.licencia)).length;
    const invCount = pool.filter((c) => normalizeStudyType(c.tipo_estudio) === "investigacion").length;
    const revCount = pool.filter((c) => normalizeStudyType(c.tipo_estudio) === "revision").length;

    els.exploreQuickFilters.innerHTML = `
      <button type="button" class="filter-chip filter-chip-campo ${
        state.exploreEnv === "Campo abierto" ? "active" : ""
      }" data-quick-filter="campo">🌾 Solo Campo (${campoCount})</button>
      <button type="button" class="filter-chip filter-chip-latam ${
        state.exploreLatamOnly ? "active" : ""
      }" data-quick-filter="latam">🌎 LatAm (${latamCount})</button>
      <button type="button" class="filter-chip filter-chip-pdf ${
        state.explorePdfOnly ? "active" : ""
      }" data-quick-filter="pdf">📄 PDF directo (${pdfCount})</button>
      <button type="button" class="filter-chip filter-chip-ccby ${
        state.exploreCcByOnly ? "active" : ""
      }" data-quick-filter="ccby">⚖️ CC-BY (${ccbyCount})</button>
      <button type="button" class="filter-chip ${
        state.exploreStudyType === "investigacion" ? "active" : ""
      }" data-quick-filter="investigacion">🔬 Investigación (${invCount})</button>
      <button type="button" class="filter-chip ${
        state.exploreStudyType === "revision" ? "active" : ""
      }" data-quick-filter="revision">📚 Revisión (${revCount})</button>
    `;

    els.exploreSearchClearBtn.classList.toggle("hidden", state.exploreSearch.trim() === "");
    els.exploreClearFiltersBtn.classList.toggle("hidden", !hasActiveExploreFilters());

    const showMicrotemaBar =
      Boolean(state.exploreActiveMicrotema) &&
      normalizeSearchText(state.exploreSearch) ===
        normalizeSearchText(state.exploreActiveMicrotema);
    els.exploreActiveTagBar.classList.toggle("hidden", !showMicrotemaBar);
    if (showMicrotemaBar) {
      els.exploreActiveTagText.textContent = `Etiqueta activa: #${state.exploreActiveMicrotema}`;
    }
  }

  function renderExploreView() {
    if (state.exploreSelectedCard) {
      els.exploreBrowsePanel.classList.add("hidden");
      els.exploreDetailPanel.classList.remove("hidden");

      const isOutside =
        state.prefs && !state.prefs.areas.includes(state.exploreSelectedCard.area);
      const dateSuffix =
        state.exploreSelectedDate && state.exploreSelectedDate !== state.batchDate
          ? ` · ${formatBatchDateShort(state.exploreSelectedDate)}`
          : "";
      els.exploreDetailContext.textContent = `${state.exploreSelectedCard.area || "Lote"}${dateSuffix}`;
      renderCardIntoStage(els.exploreCardStage, state.exploreSelectedCard, isOutside, {
        cardDate: state.exploreSelectedDate,
        source: "explorar",
      });
      return;
    }

    els.exploreDetailPanel.classList.add("hidden");
    els.exploreBrowsePanel.classList.remove("hidden");

    renderExploreControls();

    if (state.exploreScope === "openalex") {
      renderOpenAlexResults();
      return;
    }

    if (state.exploreScope === "historico" && state.historyLoading) {
      els.exploreCountLabel.textContent = "Cargando índice histórico acumulado...";
      els.exploreLoadMoreWrap.classList.add("hidden");
      els.exploreList.innerHTML = `
        <div class="state-card">
          <div class="skeleton-bar skeleton-sm"></div>
          <div class="skeleton-bar skeleton-lg"></div>
          <div class="skeleton-block"></div>
          <p class="state-caption">Cargando archivo histórico desde ./data/indice.json...</p>
        </div>
      `;
      return;
    }

    if (state.exploreScope === "historico" && state.historyError) {
      els.exploreCountLabel.textContent = "Error al cargar el histórico.";
      els.exploreLoadMoreWrap.classList.add("hidden");
      els.exploreList.innerHTML = `
        <div class="state-card">
          <div class="state-emoji" aria-hidden="true">📡</div>
          <h3 class="state-title">No se pudo cargar el histórico</h3>
          <p class="state-desc">${escapeHtml(state.historyError)}</p>
          <button type="button" class="btn btn-primary btn-sm" data-action="retry-history-index">
            Reintentar
          </button>
        </div>
      `;
      return;
    }

    const pool = getExploreSourcePool();
    const filtered = getFilteredExploreCards();
    const total = pool.length;

    if (state.exploreScope === "historico" && state.historyIndex) {
      const daysCount = Array.isArray(state.historyIndex.fechas_disponibles)
        ? state.historyIndex.fechas_disponibles.length
        : 0;
      els.exploreCountLabel.textContent =
        filtered.length === total
          ? `${total} artículos acumulados en ${daysCount} día(s).`
          : `Mostrando ${filtered.length} de ${total} artículos (${daysCount} días).`;
    } else {
      els.exploreCountLabel.textContent =
        filtered.length === total
          ? `${total} artículos disponibles en el lote de hoy.`
          : `Mostrando ${filtered.length} de ${total} artículos de hoy.`;
    }

    if (filtered.length === 0) {
      els.exploreLoadMoreWrap.classList.add("hidden");
      els.exploreList.innerHTML = `
        <div class="state-card">
          <div class="state-emoji" aria-hidden="true">🔎</div>
          <h3 class="state-title">Sin artículos con esos filtros</h3>
          <p class="state-desc">
            Prueba quitando algún filtro (cultivo, entorno, LatAm, PDF o CC-BY) o borrando la búsqueda.
          </p>
          <button type="button" class="btn btn-soft btn-sm" data-action="reset-explore-filters">
            Limpiar todos los filtros
          </button>
        </div>
      `;
      return;
    }

    const visibleItems = filtered.slice(0, state.exploreLimit);
    const hasMore = filtered.length > visibleItems.length;
    els.exploreLoadMoreWrap.classList.toggle("hidden", !hasMore);
    if (hasMore) {
      els.exploreLoadMoreBtn.textContent = `Mostrar más (${filtered.length - visibleItems.length} restantes)`;
    }

    els.exploreList.innerHTML = visibleItems
      .map((card) => {
        const meta = getAreaMeta(card.area);
        const soft = getAreaSoftColor(meta);
        const cardId = getCardId(card);
        const savedIdea = findIdeaForCard(card);
        const studyKey = normalizeStudyType(card.tipo_estudio);
        const studyMeta = STUDY_TYPE_MAP.get(studyKey);
        const cropBadgeHtml = buildCultivoBadgeHtml(card);
        const envBadgeHtml = buildEntornoBadgeHtml(card);
        const hasPdf = Boolean(sanitizeUrl(card.url_pdf));
        const hasVisuals = cardHasVisuals(card);
        const licLabel = normalizeLicenseLabel(card.licencia);
        const microtemasHtml = buildMicrotemasHtml(card, true);
        const itemDate = card.fecha || state.batchDate || "";
        const datoText = String(card.dato_duro || "").trim();
        const showDato = datoText && datoText.toLowerCase() !== "sin cifra en el abstract";

        return `
          <div
            class="explorer-item"
            role="button"
            tabindex="0"
            data-open-card-id="${escapeHtml(cardId)}"
            data-open-card-date="${escapeHtml(itemDate)}"
            style="--area-color: ${meta.color}; --area-soft: ${soft}; --area-border: ${meta.border};"
          >
            <div class="card-pills" style="margin-bottom: 0;">
              <span class="pill pill-area">${meta.emoji} ${escapeHtml(card.area)}</span>
              ${cropBadgeHtml}
              ${envBadgeHtml}
              ${
                studyMeta
                  ? `<span class="meta-badge ${studyMeta.badgeClass}">${studyMeta.emoji} ${escapeHtml(studyMeta.label)}</span>`
                  : ""
              }
              ${hasVisuals ? '<span class="pill pill-visuals-hint">📈 Cuadros/Figuras</span>' : ""}
              ${card.es_latam === true ? '<span class="pill pill-latam">🌎 LatAm</span>' : ""}
              ${hasPdf ? '<span class="pill pill-pdf">📄 PDF</span>' : ""}
              ${licLabel ? `<span class="pill pill-license">${escapeHtml(licLabel)}</span>` : ""}
              ${savedIdea ? '<span class="pill pill-oa">🎯 En Embudo</span>' : ""}
            </div>
            <p class="explorer-item-title">${escapeHtml(card.titulo_es || card.titulo_original)}</p>
            ${showDato ? `<p class="explorer-item-dato">📊 ${escapeHtml(datoText)}</p>` : ""}
            ${microtemasHtml}
            <div class="explorer-item-meta">
              <span>${escapeHtml(card.revista || "")}${card.anio ? ` · ${escapeHtml(card.anio)}` : ""}${
                state.exploreScope === "historico" && itemDate
                  ? ` · ${escapeHtml(formatBatchDateShort(itemDate))}`
                  : ""
              }</span>
              <span class="explorer-item-read">Leer →</span>
            </div>
          </div>
        `;
      })
      .join("");
  }

  /* ========================================================================
     MODAL GUARDAR / EDITAR EN EL EMBUDO
     ======================================================================== */

  function openIdeaModal(card, cardDate = "") {
    if (!card) return;
    state.modalCard = { ...card, fecha: cardDate || card.fecha || state.batchDate || "" };
    const existing = findIdeaForCard(card);
    state.modalStage = existing && VALID_STAGES.has(existing.etapa) ? existing.etapa : "guardado";

    els.ideaModalTitle.textContent = existing ? "Editar en Embudo" : "Guardar en Embudo";
    els.ideaModalPaperRef.textContent = `${getAreaMeta(card.area).emoji} ${card.area || "Agronomía"} · ${
      card.titulo_es || card.titulo_original
    }`;
    els.ideaNoteInput.value = existing ? getIdeaNote(existing) : "";
    els.ideaCharCount.textContent = `${els.ideaNoteInput.value.length} / 600`;
    els.deleteIdeaModalBtn.classList.toggle("hidden", !existing);
    syncIdeaModalStagePills();

    els.ideaModal.classList.remove("hidden");
    window.setTimeout(() => els.ideaNoteInput.focus(), 60);
  }

  function syncIdeaModalStagePills() {
    if (!els.ideaStagePills) return;
    els.ideaStagePills.querySelectorAll("[data-modal-stage]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.modalStage === state.modalStage);
    });
  }

  function closeIdeaModal() {
    els.ideaModal.classList.add("hidden");
    state.modalCard = null;
  }

  function saveIdeaFromModal(event) {
    event.preventDefault();
    if (!state.modalCard) return;

    const note = els.ideaNoteInput.value.trim();
    const card = state.modalCard;
    const id = getCardId(card);
    const nowIso = getLocalIsoDate();
    const existingIdx = state.ideas.findIndex((item) => item.id === id);
    const prev = existingIdx >= 0 ? state.ideas[existingIdx] : {};

    const record = {
      ...prev,
      id,
      id_openalex: card.id_openalex || prev.id_openalex || "",
      doi: card.doi || prev.doi || "",
      titulo_es: card.titulo_es || card.titulo_original || prev.titulo_es || "",
      titulo_original: card.titulo_original || prev.titulo_original || "",
      area: card.area || prev.area || "",
      cultivo: card.cultivo || prev.cultivo || "",
      entorno: card.entorno || prev.entorno || "",
      microetiquetas:
        Array.isArray(card.microetiquetas) && card.microetiquetas.length > 0
          ? card.microetiquetas
          : Array.isArray(prev.microetiquetas)
          ? prev.microetiquetas
          : [],
      datos_grafico: card.datos_grafico ?? prev.datos_grafico ?? null,
      material_visual: card.material_visual ?? prev.material_visual ?? null,
      revista: card.revista || prev.revista || "",
      anio: card.anio || prev.anio || "",
      autores: card.autores || prev.autores || "",
      enlace_abierto: card.enlace_abierto || prev.enlace_abierto || "",
      url_pdf: card.url_pdf || prev.url_pdf || "",
      licencia: card.licencia || prev.licencia || "",
      idioma: card.idioma || prev.idioma || "",
      paises: Array.isArray(card.paises) ? card.paises : prev.paises || [],
      es_latam: typeof card.es_latam === "boolean" ? card.es_latam : Boolean(prev.es_latam),
      entorno_ensayo: card.entorno_ensayo || prev.entorno_ensayo || "",
      tipo_estudio: card.tipo_estudio || prev.tipo_estudio || "",
      problema_real: card.problema_real || prev.problema_real || "",
      jugada_experimental: card.jugada_experimental || prev.jugada_experimental || "",
      dato_duro: card.dato_duro || prev.dato_duro || "",
      opinion_ia_limitaciones: card.opinion_ia_limitaciones || prev.opinion_ia_limitaciones || "",
      abstract_original: card.abstract_original || prev.abstract_original || "",
      origen: card.origen || prev.origen || "",
      cultivos_relacionados: Array.isArray(card.cultivos_relacionados)
        ? card.cultivos_relacionados
        : prev.cultivos_relacionados || [],
      microtemas: getCardMicrotemas(card).length > 0 ? getCardMicrotemas(card) : prev.microtemas || [],
      fecha: card.fecha || prev.fecha || state.batchDate || "",
      nota: note,
      etapa: state.modalStage,
      fecha_guardado: prev.fecha_guardado || nowIso,
    };

    if (existingIdx >= 0) {
      state.ideas[existingIdx] = record;
    } else {
      state.ideas.unshift(record);
    }

    state.ideaNotes[id] = note;
    persistIdeaNotesMap();
    persistIdeas();
    closeIdeaModal();
    renderTodayView();
    renderExploreView();
    renderEmbudoView();
    if (state.detailModalCard) {
      renderCardIntoStage(els.paperDetailModalStage, state.detailModalCard, false, {
        cardDate: state.detailModalDate,
        source: "modal",
      });
    }
    showToast(existingIdx >= 0 ? "Artículo actualizado en tu Embudo ✓" : "Guardado en tu Embudo ✓");
  }

  function moveIdeaStage(ideaId, newStage) {
    if (!VALID_STAGES.has(newStage)) return;
    const item = state.ideas.find((i) => i.id === ideaId);
    if (!item || item.etapa === newStage) return;
    item.etapa = newStage;
    persistIdeas();
    renderTodayView();
    renderExploreView();
    renderEmbudoView();
    showToast(`Movido a ${STAGE_MAP.get(newStage)?.label || newStage}`);
  }

  function deleteIdeaById(ideaId) {
    state.ideas = state.ideas.filter((item) => item.id !== ideaId);
    state.compareIds = state.compareIds.filter((id) => id !== ideaId);
    if (Object.prototype.hasOwnProperty.call(state.ideaNotes, ideaId)) {
      delete state.ideaNotes[ideaId];
      persistIdeaNotesMap();
    }
    persistIdeas();
    renderTodayView();
    renderExploreView();
    renderEmbudoView();
    showToast("Artículo eliminado del Embudo");
  }

  /* ========================================================================
     VISTA 3: EMBUDO NIVEL TESISTA (NOTAS AUTO-GUARDADO, MATRIZ Y EXPORTACIÓN)
     ======================================================================== */

  const noteSaveTimers = new Map();
  const noteStatusTimers = new Map();

  function scheduleInlineNoteSave(ideaId, textareaEl) {
    if (!ideaId || !textareaEl) return;
    if (noteSaveTimers.has(ideaId)) {
      window.clearTimeout(noteSaveTimers.get(ideaId));
    }

    const cardEl = textareaEl.closest(".idea-card");
    const statusEl = cardEl ? cardEl.querySelector(".idea-notes-status") : null;
    if (statusEl) {
      statusEl.textContent = "Guardando…";
      statusEl.classList.add("visible");
    }

    const timer = window.setTimeout(() => {
      noteSaveTimers.delete(ideaId);
      persistIdeaNote(ideaId, textareaEl.value);
      if (statusEl) {
        statusEl.textContent = "✓ Guardado";
        statusEl.classList.add("visible");
        if (noteStatusTimers.has(ideaId)) {
          window.clearTimeout(noteStatusTimers.get(ideaId));
        }
        const hideTimer = window.setTimeout(() => {
          statusEl.classList.remove("visible");
          noteStatusTimers.delete(ideaId);
        }, 2000);
        noteStatusTimers.set(ideaId, hideTimer);
      }
    }, 400);

    noteSaveTimers.set(ideaId, timer);
  }

  function flushInlineNoteSave(ideaId, textareaEl) {
    if (!ideaId || !textareaEl) return;
    if (noteSaveTimers.has(ideaId)) {
      window.clearTimeout(noteSaveTimers.get(ideaId));
      noteSaveTimers.delete(ideaId);
      persistIdeaNote(ideaId, textareaEl.value);
      const cardEl = textareaEl.closest(".idea-card");
      const statusEl = cardEl ? cardEl.querySelector(".idea-notes-status") : null;
      if (statusEl) {
        statusEl.textContent = "✓ Guardado";
        statusEl.classList.add("visible");
        window.setTimeout(() => statusEl.classList.remove("visible"), 1600);
      }
    }
  }

  function truncateCleanText(rawText, maxLen = 280) {
    const clean = String(rawText || "").replace(/\s+/g, " ").trim();
    if (!clean) return "";
    if (clean.length <= maxLen) return clean;
    const cut = clean.slice(0, maxLen);
    const lastSpace = cut.lastIndexOf(" ");
    const base = lastSpace > maxLen * 0.6 ? cut.slice(0, lastSpace) : cut;
    return `${base.replace(/[.,;:\s]+$/, "")}…`;
  }

  function mergeCardIntoIdea(sourceCard, item) {
    if (!sourceCard) {
      return { ...item, nota: getIdeaNote(item) };
    }
    return {
      ...sourceCard,
      ...item,
      nota: getIdeaNote(item),
      problema_real: item.problema_real || sourceCard.problema_real || "",
      jugada_experimental: item.jugada_experimental || sourceCard.jugada_experimental || "",
      dato_duro: item.dato_duro || sourceCard.dato_duro || "",
      opinion_ia_limitaciones:
        item.opinion_ia_limitaciones || sourceCard.opinion_ia_limitaciones || "",
      abstract_original: item.abstract_original || sourceCard.abstract_original || "",
      entorno_ensayo: item.entorno_ensayo || sourceCard.entorno_ensayo || "",
      entorno: item.entorno || sourceCard.entorno || "",
      cultivo: item.cultivo || sourceCard.cultivo || "",
      microetiquetas:
        Array.isArray(item.microetiquetas) && item.microetiquetas.length > 0
          ? item.microetiquetas
          : sourceCard.microetiquetas || [],
      datos_grafico: item.datos_grafico ?? sourceCard.datos_grafico ?? null,
      material_visual: item.material_visual ?? sourceCard.material_visual ?? null,
    };
  }

  function hydrateIdeaSync(item) {
    const fromToday = state.allCards.find((c) => getCardId(c) === item.id);
    if (fromToday) return mergeCardIntoIdea(fromToday, item);
    if (item.fecha && archiveDayCache.has(item.fecha)) {
      const fromCache = (archiveDayCache.get(item.fecha) || []).find(
        (c) => getCardId(c) === item.id
      );
      if (fromCache) return mergeCardIntoIdea(fromCache, item);
    }
    return { ...item, nota: getIdeaNote(item) };
  }

  async function hydrateIdeaAsync(item) {
    const syncHydrated = hydrateIdeaSync(item);
    if (
      syncHydrated.origen === "openalex_live" ||
      (syncHydrated.problema_real &&
        syncHydrated.jugada_experimental &&
        syncHydrated.dato_duro &&
        syncHydrated.abstract_original)
    ) {
      return syncHydrated;
    }

    if (item.fecha && /^\d{4}-\d{2}-\d{2}$/.test(item.fecha)) {
      try {
        const dayCards = await loadArchiveDayCards(item.fecha);
        const fromArchive = (dayCards || []).find((c) => getCardId(c) === item.id);
        if (fromArchive) {
          return mergeCardIntoIdea(fromArchive, item);
        }
      } catch {
        // Seguir con los campos disponibles localmente
      }
    }
    return syncHydrated;
  }

  function renderRadarCard() {
    const dayLetters = ["D", "L", "M", "X", "J", "V", "S"];
    const activeDaySet = new Set(state.readingStats.days || []);
    const last7 = [];
    let activeThisWeek = 0;

    for (let offset = 6; offset >= 0; offset -= 1) {
      const dt = new Date();
      dt.setDate(dt.getDate() - offset);
      const iso = getLocalIsoDate(dt);
      const active = activeDaySet.has(iso);
      if (active) activeThisWeek += 1;
      last7.push({ label: dayLetters[dt.getDay()], active, iso });
    }

    els.radarStreakPill.textContent = `${activeThisWeek} / 7 días`;
    els.radarStreakText.textContent =
      activeThisWeek === 0
        ? "Lee tu primer artículo de hoy para encender la racha semanal."
        : `🔥 ${activeThisWeek} ${activeThisWeek === 1 ? "día activo" : "días activos"} en los últimos 7 días.`;

    els.radarWeekDots.innerHTML = last7
      .map(
        (d) => `
          <div class="radar-day-dot ${d.active ? "active" : ""}" title="${escapeHtml(d.iso)}">
            <span>${d.label}</span>
            <span class="dot-mark"></span>
          </div>
        `
      )
      .join("");

    const areaEntries = Object.entries(state.readingStats.areaReads || {})
      .filter(([, count]) => Number(count) > 0)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4);

    if (areaEntries.length === 0) {
      els.radarAreas.innerHTML =
        '<p class="radar-empty">Aquí verás qué áreas agronómicas estás leyendo más.</p>';
      return;
    }

    const maxCount = areaEntries[0][1] || 1;
    els.radarAreas.innerHTML = areaEntries
      .map(([areaName, count]) => {
        const meta = getAreaMeta(areaName);
        const pct = Math.max(12, Math.round((count / maxCount) * 100));
        return `
          <div class="radar-area-row">
            <span class="radar-area-name">${meta.emoji} ${escapeHtml(areaName)}</span>
            <span class="radar-area-count">${count}</span>
            <div class="radar-area-track">
              <div class="radar-area-fill" style="width: ${pct}%; background: ${meta.color};"></div>
            </div>
          </div>
        `;
      })
      .join("");
  }

  function getBulkExportTargetIdeas() {
    if (state.compareIds.length > 0) {
      const selected = state.compareIds
        .map((id) => state.ideas.find((item) => item.id === id))
        .filter(Boolean);
      if (selected.length > 0) return selected;
    }
    return state.ideas;
  }

  function renderCompareBar() {
    const validIds = state.compareIds.filter((id) => state.ideas.some((i) => i.id === id));
    if (validIds.length !== state.compareIds.length) {
      state.compareIds = validIds;
    }
    const count = state.compareIds.length;
    els.compareBar.classList.toggle("hidden", count === 0);
    els.compareBar.classList.toggle("ready", count >= 2);
    if (count === 0) return;

    els.compareBarText.textContent =
      count === 1
        ? "1/3 seleccionado · marca 1 o 2 más para comparar"
        : `Matriz comparativa lista (${count}/3)`;
    els.compareOpenBtn.disabled = count < 2;
    els.compareOpenBtn.textContent = `⚖️ Comparar seleccionados (${count}/3)`;
  }

  function toggleCompareSelection(ideaId) {
    const idx = state.compareIds.indexOf(ideaId);
    if (idx >= 0) {
      state.compareIds.splice(idx, 1);
    } else {
      if (state.compareIds.length >= 3) {
        showToast("Puedes comparar máximo 3 artículos a la vez.");
        return;
      }
      state.compareIds.push(ideaId);
    }
    renderEmbudoView();
  }

  async function openCompareModal() {
    if (state.compareIds.length < 2) return;
    const selected = state.compareIds
      .map((id) => state.ideas.find((item) => item.id === id))
      .filter(Boolean);

    if (selected.length < 2) return;

    const hydrated = await Promise.all(selected.map(hydrateIdeaAsync));

    const headerCells = hydrated
      .map((item, idx) => {
        const meta = getAreaMeta(item.area);
        const soft = getAreaSoftColor(meta);
        const isOpenAlexLive = item.origen === "openalex_live";
        return `
          <th
            scope="col"
            class="compare-matrix-colhead"
            style="--area-color: ${meta.color};"
          >
            <div class="card-pills" style="margin-bottom: 4px;">
              <span class="pill pill-area" style="--area-soft: ${soft}; --area-border: ${meta.border};">
                ${meta.emoji} ${escapeHtml(item.area || `Paper ${idx + 1}`)}
              </span>
              ${isOpenAlexLive ? '<span class="pill pill-openalex-live">🌐 OpenAlex</span>' : ""}
            </div>
            <div class="compare-matrix-col-title">${escapeHtml(item.titulo_es || item.titulo_original)}</div>
            <span class="compare-matrix-col-meta">
              ${escapeHtml(item.revista || "Fuente no especificada")}${
                item.anio ? ` · ${escapeHtml(item.anio)}` : ""
              }
            </span>
          </th>
        `;
      })
      .join("");

    const cropEnvCells = hydrated
      .map((item) => {
        const cropBadge = buildCultivoBadgeHtml(item);
        const envBadge = buildEntornoBadgeHtml(item);
        if (!cropBadge && !envBadge) {
          return '<td><span class="compare-matrix-muted">No especificado</span></td>';
        }
        return `<td><div class="card-meta-badges" style="margin-bottom: 0;">${cropBadge}${envBadge}</div></td>`;
      })
      .join("");

    const problemCells = hydrated
      .map((item) => {
        const problem = String(item.problema_real || "").trim();
        if (problem) {
          return `<td>${escapeHtml(problem)}</td>`;
        }
        const absTrim = truncateCleanText(item.abstract_original, 280);
        if (absTrim) {
          return `<td><span class="compare-matrix-tag-note">Abstract OpenAlex</span><br />${escapeHtml(
            absTrim
          )}</td>`;
        }
        return '<td><span class="compare-matrix-muted">No disponible en esta ficha.</span></td>';
      })
      .join("");

    const expCells = hydrated
      .map((item) => {
        const exp = String(item.jugada_experimental || "").trim();
        if (exp) {
          return `<td>${escapeHtml(exp)}</td>`;
        }
        if (item.origen === "openalex_live") {
          return '<td><span class="compare-matrix-muted">Ficha en vivo de OpenAlex (consulta el abstract o artículo original).</span></td>';
        }
        return '<td><span class="compare-matrix-muted">No disponible en esta ficha.</span></td>';
      })
      .join("");

    const datoCells = hydrated
      .map((item) => {
        const dato = String(item.dato_duro || "").trim();
        if (dato && dato.toLowerCase() !== "sin cifra en el abstract") {
          return `<td class="compare-matrix-dato">${formatDatoDuroHtml(dato)}</td>`;
        }
        if (item.origen === "openalex_live") {
          const absTrim = truncateCleanText(item.abstract_original, 160);
          return absTrim
            ? `<td><span class="compare-matrix-muted">Sin dato extraído · ver resumen arriba.</span></td>`
            : '<td><span class="compare-matrix-muted">Sin resumen estructurado.</span></td>';
        }
        return '<td><span class="compare-matrix-muted">Sin cifra reportada.</span></td>';
      })
      .join("");

    const notesCells = hydrated
      .map((item) => {
        const noteText = getIdeaNote(item).trim();
        if (!noteText) {
          return '<td><span class="compare-matrix-muted">Sin notas personales aún.</span></td>';
        }
        return `<td class="compare-matrix-note">${escapeHtml(noteText)}</td>`;
      })
      .join("");

    const linkCells = hydrated
      .map((item) => {
        const openUrl = sanitizeUrl(item.enlace_abierto) || sanitizeUrl(item.doi);
        const pdfUrl = sanitizeUrl(item.url_pdf);
        if (!openUrl && !pdfUrl) {
          return '<td><span class="compare-matrix-muted">Sin enlace disponible</span></td>';
        }
        return `
          <td>
            <div class="compare-matrix-links">
              ${
                openUrl
                  ? `<a href="${escapeHtml(openUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-xs">Abrir artículo ↗</a>`
                  : ""
              }
              ${
                pdfUrl
                  ? `<a href="${escapeHtml(pdfUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-soft btn-xs">📄 PDF</a>`
                  : ""
              }
            </div>
          </td>
        `;
      })
      .join("");

    els.compareColumns.innerHTML = `
      <table class="compare-matrix-table">
        <thead>
          <tr>
            <th scope="col" class="compare-matrix-corner">Título y año</th>
            ${headerCells}
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row" class="compare-matrix-rowhead">🌱 Cultivo / Entorno</th>
            ${cropEnvCells}
          </tr>
          <tr>
            <th scope="row" class="compare-matrix-rowhead">🎯 Problema real</th>
            ${problemCells}
          </tr>
          <tr>
            <th scope="row" class="compare-matrix-rowhead">🧪 Jugada experimental</th>
            ${expCells}
          </tr>
          <tr>
            <th scope="row" class="compare-matrix-rowhead">📊 Dato duro</th>
            ${datoCells}
          </tr>
          <tr>
            <th scope="row" class="compare-matrix-rowhead">📝 Mis notas</th>
            ${notesCells}
          </tr>
          <tr>
            <th scope="row" class="compare-matrix-rowhead">🔗 Enlace al paper</th>
            ${linkCells}
          </tr>
        </tbody>
      </table>
    `;

    els.compareModal.classList.remove("hidden");
  }

  function closeCompareModal() {
    els.compareModal.classList.add("hidden");
  }

  function renderEmbudoView() {
    renderRadarCard();

    const total = state.ideas.length;
    const countGuardado = state.ideas.filter((i) => i.etapa === "guardado").length;
    const countFavorito = state.ideas.filter((i) => i.etapa === "favorito").length;
    const countFinalista = state.ideas.filter((i) => i.etapa === "finalista").length;

    els.funnelCountGuardado.textContent = String(countGuardado);
    els.funnelCountFavorito.textContent = String(countFavorito);
    els.funnelCountFinalista.textContent = String(countFinalista);

    els.funnelStagesBar.querySelectorAll("[data-funnel-stage]").forEach((btn) => {
      const active = btn.dataset.funnelStage === state.funnelStage;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-selected", String(active));
    });

    els.ideasSubtitle.textContent =
      total === 0
        ? "Guarda papers desde Hoy, Explorar u OpenAlex para curar tus finalistas."
        : `${total} ${total === 1 ? "artículo" : "artículos"} en tu embudo (${countFinalista} finalistas).`;

    renderCompareBar();

    const exportTargets = getBulkExportTargetIdeas();
    const disableExports = exportTargets.length === 0;
    if (els.funnelExportScopeLabel) {
      els.funnelExportScopeLabel.textContent =
        state.compareIds.length > 0
          ? `Seleccionadas (${exportTargets.length})`
          : `Todo el Embudo (${exportTargets.length})`;
    }
    if (els.exportBibBtn) els.exportBibBtn.disabled = disableExports;
    if (els.exportCsvBtn) els.exportCsvBtn.disabled = disableExports;
    if (els.copyNotebookLmBtn) els.copyNotebookLmBtn.disabled = disableExports;

    const stageItems = state.ideas.filter((item) => item.etapa === state.funnelStage);
    if (stageItems.length === 0) {
      const stageMeta = STAGE_MAP.get(state.funnelStage);
      els.ideasList.innerHTML = `
        <div class="state-card">
          <div class="state-emoji" aria-hidden="true">${
            state.funnelStage === "finalista" ? "🎓" : state.funnelStage === "favorito" ? "⭐" : "📥"
          }</div>
          <h3 class="state-title">Sin artículos en ${escapeHtml(stageMeta?.label || "esta etapa")}</h3>
          <p class="state-desc">
            ${
              total === 0
                ? "Toca <strong>Guardar</strong> en cualquier tarjeta de Hoy, Explorar u OpenAlex para comenzar tu embudo."
                : "Mueve artículos entre etapas con un toque para priorizar tus favoritos y finalistas de tesis."
            }
          </p>
        </div>
      `;
      return;
    }

    const q = normalizeSearchText(state.ideasSearch);
    const filtered = q
      ? stageItems.filter((item) => {
          const haystack = normalizeSearchText(
            [
              getIdeaNote(item),
              item.titulo_es,
              item.titulo_original,
              item.area,
              item.cultivo,
              item.entorno,
              item.revista,
              ...(item.cultivos_relacionados || []),
              ...getCardMicrotemas(item),
              ...(item.microtemas || []),
            ].join(" ")
          );
          return haystack.includes(q);
        })
      : stageItems;

    if (filtered.length === 0) {
      els.ideasList.innerHTML = `
        <div class="state-card">
          <div class="state-emoji" aria-hidden="true">🔎</div>
          <h3 class="state-title">Sin coincidencias en esta etapa</h3>
          <p class="state-desc">Prueba con otra palabra clave o cambia de etapa arriba.</p>
        </div>
      `;
      return;
    }

    els.ideasList.innerHTML = filtered
      .map((item) => {
        const enriched = hydrateIdeaSync(item);
        const meta = getAreaMeta(enriched.area);
        const soft = getAreaSoftColor(meta);
        const openUrl = sanitizeUrl(enriched.enlace_abierto) || sanitizeUrl(enriched.doi);
        const isCompared = state.compareIds.includes(item.id);
        const isOpenAlexLive = enriched.origen === "openalex_live";
        const cropBadgeHtml = buildCultivoBadgeHtml(enriched);
        const envBadgeHtml = buildEntornoBadgeHtml(enriched);
        const extraBadgesHtml =
          cropBadgeHtml || envBadgeHtml
            ? `<div class="card-meta-badges">${cropBadgeHtml}${envBadgeHtml}</div>`
            : "";
        const microtemasHtml = buildMicrotemasHtml(enriched, true);
        const visualsHtml = buildVisualsAccordionHtml(enriched, true);
        const noteValue = getIdeaNote(item);
        const noteInputId = `idea-inline-note-${hashString(item.id)}`;

        return `
          <article
            class="idea-card"
            data-idea-card-id="${escapeHtml(item.id)}"
            style="--area-color: ${meta.color}; --area-soft: ${soft}; --area-border: ${meta.border};"
          >
            <div class="idea-card-top">
              <div class="card-pills" style="margin-bottom: 0;">
                <span class="pill pill-area">${meta.emoji} ${escapeHtml(enriched.area || "Agronomía")}</span>
                ${enriched.anio ? `<span class="pill pill-neutral">${escapeHtml(enriched.anio)}</span>` : ""}
                ${isOpenAlexLive ? '<span class="pill pill-openalex-live">🌐 OpenAlex</span>' : ""}
              </div>
              <button
                type="button"
                class="compare-toggle-btn ${isCompared ? "selected" : ""}"
                data-toggle-compare="${escapeHtml(item.id)}"
                aria-pressed="${isCompared}"
              >
                ${isCompared ? "☑ Comparar" : "☐ Comparar"}
              </button>
            </div>

            ${extraBadgesHtml}

            <h3 class="idea-paper-title">${escapeHtml(enriched.titulo_es || enriched.titulo_original)}</h3>

            <div class="idea-notes-box">
              <div class="idea-notes-header">
                <label class="idea-notes-label" for="${escapeHtml(noteInputId)}">📝 Mis notas</label>
                <span class="idea-notes-status" aria-live="polite">✓ Guardado</span>
              </div>
              <textarea
                id="${escapeHtml(noteInputId)}"
                class="idea-notes-textarea"
                rows="2"
                data-idea-note-id="${escapeHtml(item.id)}"
                placeholder="Anota hipótesis, variables, diseño o cómo citar este paper en tu tesis..."
              >${escapeHtml(noteValue)}</textarea>
            </div>

            ${microtemasHtml}
            ${visualsHtml}

            <div class="idea-stage-row" role="group" aria-label="Cambiar etapa">
              ${FUNNEL_STAGES.map(
                (st) => `
                  <button
                    type="button"
                    class="stage-pill ${item.etapa === st.key ? "active" : ""}"
                    data-move-idea="${escapeHtml(item.id)}"
                    data-target-stage="${st.key}"
                  >
                    ${st.shortLabel}
                  </button>
                `
              ).join("")}
            </div>

            <div class="idea-card-footer">
              <span class="idea-date">Guardado: ${escapeHtml(item.fecha_guardado || "")}</span>
              <div class="idea-btn-group">
                ${
                  openUrl
                    ? `<a href="${escapeHtml(openUrl)}" target="_blank" rel="noopener noreferrer" class="tiny-action-btn">Abrir ↗</a>`
                    : ""
                }
                <button type="button" class="tiny-action-btn" data-share-idea="${escapeHtml(item.id)}">
                  Citar
                </button>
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

  function escapeCsvCell(value) {
    const text = String(value ?? "").replace(/\r?\n/g, " ").trim();
    if (/[",]/.test(text)) {
      return `"${text.replace(/"/g, '""')}"`;
    }
    return text;
  }

  async function downloadBulkBibtex() {
    const targets = getBulkExportTargetIdeas();
    if (targets.length === 0) return;

    const hydrated = await Promise.all(targets.map(hydrateIdeaAsync));
    const usedKeys = new Map();
    const entries = hydrated.map((item) => {
      const baseKey = buildBibtexKey(item);
      const seenCount = usedKeys.get(baseKey) || 0;
      usedKeys.set(baseKey, seenCount + 1);
      const uniqueKey = seenCount === 0 ? baseKey : `${baseKey}${String.fromCharCode(96 + seenCount)}`;
      return buildBibtexEntry(item, uniqueKey);
    });

    const content = entries.join("\n\n") + "\n";
    downloadTextFile(
      "agrexandria-embudo.bib",
      content,
      "application/x-bibtex;charset=utf-8"
    );
    showToast(`Exportado agrexandria-embudo.bib (${hydrated.length}) 📚`);
  }

  async function downloadBulkCsv() {
    const targets = getBulkExportTargetIdeas();
    if (targets.length === 0) return;

    const hydrated = await Promise.all(targets.map(hydrateIdeaAsync));
    const header = [
      "Titulo",
      "Autores",
      "Anio",
      "Revista",
      "DOI",
      "Cultivo",
      "Entorno",
      "Problema",
      "Jugada_experimental",
      "Dato_duro",
      "Mis_notas",
      "URL",
    ].join(",");

    const rows = hydrated.map((item) => {
      const doiClean = String(item.doi || "")
        .replace(/^https?:\/\/(dx\.)?doi\.org\//i, "")
        .trim();
      const cultivo = getCardFilterCultivo(item) || "";
      const entorno = getCardEntornoV4(item, true) || "";
      const problema =
        String(item.problema_real || "").trim() ||
        (item.origen === "openalex_live" ? truncateCleanText(item.abstract_original, 400) : "");
      const url = sanitizeUrl(item.enlace_abierto) || sanitizeUrl(item.doi) || sanitizeUrl(item.url_pdf);

      return [
        item.titulo_es || item.titulo_original || "",
        item.autores || "",
        item.anio || "",
        item.revista || "",
        doiClean,
        cultivo,
        entorno,
        problema,
        item.jugada_experimental || "",
        item.dato_duro || "",
        getIdeaNote(item),
        url,
      ]
        .map(escapeCsvCell)
        .join(",");
    });

    // BOM UTF-8 (\uFEFF) para que Excel reconozca tildes y ñ correctamente
    const csvContent = `\uFEFF${header}\r\n${rows.join("\r\n")}\r\n`;
    downloadTextFile("agrexandria-embudo.csv", csvContent, "text/csv;charset=utf-8");
    showToast(`Exportado agrexandria-embudo.csv (${hydrated.length}) 📊`);
  }

  function buildNotebookLmText(items) {
    const lines = [
      `# Fuentes curadas de estudio — Agrexandria (${getLocalIsoDate()})`,
      `Total de artículos: ${items.length}`,
      "",
    ];

    items.forEach((item, idx) => {
      const title = item.titulo_es || item.titulo_original || "Sin título";
      const origTitle =
        item.titulo_original && item.titulo_original !== title
          ? `Título original: ${item.titulo_original}`
          : "";
      const apa = buildApaCitation(item);
      const cultivo = getCardFilterCultivo(item);
      const entorno = getCardEntornoV4(item, true);
      const metaParts = [
        item.area ? `Área: ${item.area}` : "",
        cultivo ? `Cultivo: ${cultivo}` : "",
        entorno ? `Entorno: ${entorno}` : "",
        item.revista ? `Revista: ${item.revista}` : "",
        item.anio ? `Año: ${item.anio}` : "",
      ].filter(Boolean);
      const url = sanitizeUrl(item.enlace_abierto) || sanitizeUrl(item.doi) || sanitizeUrl(item.url_pdf);
      const problem = String(item.problema_real || "").trim();
      const exp = String(item.jugada_experimental || "").trim();
      const dato = String(item.dato_duro || "").trim();
      const limits = String(item.opinion_ia_limitaciones || "").trim();
      const abstractText = String(item.abstract_original || "").trim();
      const noteText = getIdeaNote(item).trim();

      lines.push(`## ${idx + 1}. ${title}`);
      if (origTitle) lines.push(origTitle);
      lines.push(`**Cita APA (7ª ed.):** ${apa}`);
      if (metaParts.length > 0) lines.push(`**Metadatos:** ${metaParts.join(" | ")}`);
      if (url) lines.push(`**Enlace:** ${url}`);

      if (problem || exp || dato || limits) {
        lines.push("**Resumen técnico:**");
        if (problem) lines.push(`- Problema real: ${problem}`);
        if (exp) lines.push(`- Jugada experimental: ${exp}`);
        if (dato && dato.toLowerCase() !== "sin cifra en el abstract") {
          lines.push(`- Dato duro: ${dato}`);
        }
        if (limits) lines.push(`- Limitaciones (IA): ${limits}`);
      }

      if (abstractText) {
        lines.push(`**Abstract:** ${abstractText}`);
      }

      if (noteText) {
        lines.push(`**Mis notas personales:** ${noteText}`);
      }

      lines.push("", "---", "");
    });

    return lines.join("\n").trim() + "\n";
  }

  async function copyBulkForNotebookLm() {
    const targets = getBulkExportTargetIdeas();
    if (targets.length === 0) return;

    const hydrated = await Promise.all(targets.map(hydrateIdeaAsync));
    const textBlock = buildNotebookLmText(hydrated);
    try {
      await copyTextSafe(textBlock);
      showToast(`Copiado para NotebookLM (${hydrated.length} ficha${hydrated.length === 1 ? "" : "s"}) 🧠`);
    } catch {
      showToast("No se pudo copiar al portapapeles; verifica los permisos del navegador.");
    }
  }

  function exportFullBackupJson() {
    const payload = {
      app: "Agrexandria",
      version: 4,
      exportedAt: new Date().toISOString(),
      prefs: state.prefs,
      ideas: state.ideas,
      ideaNotes: state.ideaNotes,
      appearance: state.appearance,
      areaWeights: state.areaWeights,
      cardFeedback: state.cardFeedback,
      readingStats: state.readingStats,
      pushBannerDismissed: state.push.bannerDismissed,
    };
    downloadTextFile(
      `agrexandria-respaldo-${getLocalIsoDate()}.json`,
      JSON.stringify(payload, null, 2) + "\n",
      "application/json;charset=utf-8"
    );
    showToast("Respaldo completo .json descargado 💾");
  }

  async function importFullBackupJson(file) {
    if (!file) return;
    try {
      const text = await file.text();
      const data = JSON.parse(text);
      if (!data || typeof data !== "object") {
        throw new Error("Archivo JSON no válido.");
      }

      if (data.prefs && Array.isArray(data.prefs.areas)) {
        const validAreas = Array.from(new Set(data.prefs.areas.filter((a) => AREA_MAP.has(a))));
        const validCrops = Array.isArray(data.prefs.crops)
          ? Array.from(new Set(data.prefs.crops.filter((c) => CROP_MAP.has(c)))).slice(0, 3)
          : [];
        if (validAreas.length >= 1) {
          savePreferences({ areas: validAreas, crops: validCrops });
        }
      }

      if (data.ideaNotes && typeof data.ideaNotes === "object" && !Array.isArray(data.ideaNotes)) {
        state.ideaNotes = { ...state.ideaNotes, ...data.ideaNotes };
        persistIdeaNotesMap();
      }

      if (Array.isArray(data.ideas)) {
        state.ideas = data.ideas.map(normalizeIdeaRecord).filter((item) => item && item.id);
        for (const item of state.ideas) {
          if (item.nota && !Object.prototype.hasOwnProperty.call(state.ideaNotes, item.id)) {
            state.ideaNotes[item.id] = item.nota;
          }
        }
        persistIdeaNotesMap();
        persistIdeas();
      }

      if (data.areaWeights && typeof data.areaWeights === "object" && !Array.isArray(data.areaWeights)) {
        state.areaWeights = data.areaWeights;
      }
      if (data.cardFeedback && typeof data.cardFeedback === "object" && !Array.isArray(data.cardFeedback)) {
        state.cardFeedback = data.cardFeedback;
      }
      persistAreaLearning();

      if (data.readingStats && typeof data.readingStats === "object") {
        state.readingStats = {
          days: Array.isArray(data.readingStats.days) ? data.readingStats.days : [],
          areaReads:
            data.readingStats.areaReads && typeof data.readingStats.areaReads === "object"
              ? data.readingStats.areaReads
              : {},
          readIds:
            data.readingStats.readIds && typeof data.readingStats.readIds === "object"
              ? data.readingStats.readIds
              : {},
        };
        persistReadingStats();
      }

      if (data.appearance && typeof data.appearance === "object") {
        applyAppearance(data.appearance, true);
      }

      computeDailyRecommendations();
      renderTodayView();
      renderExploreView();
      renderEmbudoView();
      renderSettingsView();
      showToast("Respaldo importado correctamente ✓");
    } catch {
      showToast("El archivo no es un respaldo válido de Agrexandria.");
    }
  }

  /* ========================================================================
     VISTA 4: AJUSTES
     ======================================================================== */

  function renderSettingsView() {
    renderAppearanceStudioUI();

    if (!state.prefs) return;

    const areasCount = state.prefs.areas.length;
    const totalAreas = AREAS_CATALOG.length;
    if (els.settingsAreasCountBadge) {
      els.settingsAreasCountBadge.textContent = `${areasCount} de ${totalAreas}`;
    }
    if (els.settingsAreasLabel) {
      els.settingsAreasLabel.textContent = `Tus áreas favoritas (${areasCount} de ${totalAreas} seleccionadas)`;
    }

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
    const histNote = state.historyIndex
      ? ` · Histórico: ${state.historyIndex.total_articulos} artículos.`
      : "";
    els.settingsBatchInfo.textContent = `Fecha del lote: ${state.batchDate || "—"} · ${
      state.allCards.length
    } artículos en ${presentAreasCount} áreas hoy${histNote}`;

    renderPushSettings();
  }

  /* ========================================================================
     NOTIFICACIONES WEB PUSH NATIVAS (VAPID + SUPABASE — 100% CONSERVADO)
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
        // Ignorar errores transitorios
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

        const activePicks = getActiveTodayPicks();
        if (Math.abs(dx) > 52 && Math.abs(dx) > Math.abs(dy) * 1.4) {
          if (dx < 0 && state.currentPickIndex < activePicks.length - 1) {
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
     DELEGACIÓN COMPARTIDA PARA TARJETAS (HOY, EXPLORAR Y MODAL COMPARTIDO)
     ======================================================================== */

  function handleCardStageClick(stageEl, event) {
    const microtemaBtn = event.target.closest("[data-microtema]");
    if (microtemaBtn) {
      filterExploreByMicrotema(microtemaBtn.dataset.microtema);
      return;
    }

    const actionEl = event.target.closest("[data-action]");
    if (!actionEl) return;

    const action = actionEl.dataset.action;
    if (action === "reset-hoy-area-filter") {
      state.todayAreaFilter = "todas";
      state.currentPickIndex = 0;
      renderTodayView();
      return;
    }

    if (action === "zoom-figure") {
      openFigureZoomModal({
        url: actionEl.dataset.figUrl || "",
        label: actionEl.dataset.figLabel || "Figura",
        caption: actionEl.dataset.figCaption || "",
        pageUrl: actionEl.dataset.figPage || "",
      });
      return;
    }

    const { card, cardDate, source } = getCardFromStageContext(stageEl);
    if (!card) return;

    if (action === "open-idea-modal") {
      openIdeaModal(card, cardDate);
    } else if (action === "listen-card") {
      audioPlayer.playCard(card, source);
    } else if (action === "share-card") {
      openShareModal(card, cardDate);
    } else if (action === "feedback-up") {
      applyCardFeedback(card, "up");
    } else if (action === "feedback-down") {
      applyCardFeedback(card, "down");
    }
  }

  /* ========================================================================
     EVENTOS Y SERVICE WORKER
     ======================================================================== */

  function bindEvents() {
    // Manejo automático onerror (capture phase) para figuras de Europe PMC:
    // oculta la imagen rota y muestra el botón limpio "Ver figura en Europe PMC ↗".
    document.addEventListener(
      "error",
      (event) => {
        const target = event.target;
        if (!target || target.tagName !== "IMG") return;
        if (target.dataset && target.dataset.visualImg === "1") {
          const thumbBtn = target.closest(".visual-fig-thumb-btn");
          const mediaWrap = target.closest(".visual-fig-media");
          if (thumbBtn) thumbBtn.classList.add("hidden");
          const fallback = mediaWrap ? mediaWrap.querySelector(".visual-fig-fallback") : null;
          if (fallback) fallback.classList.remove("hidden");
        } else if (target === els.figureZoomImg && !els.figureZoomModal.classList.contains("hidden")) {
          closeFigureZoomModal();
          showToast("No se pudo cargar la figura; ábrela en Europe PMC.");
        }
      },
      true
    );

    // Botón rápido en top-bar: alterna claro/oscuro o lleva al Estudio si es oscuro nativo
    els.themeToggleBtn.addEventListener("click", () => {
      if (NATIVE_DARK_THEMES.has(state.appearance.theme)) {
        if (state.prefs) {
          switchView("ajustes", true);
        }
        showToast(`${THEME_LABELS[state.appearance.theme]} es oscuro nativo · Edítalo en Apariencia`);
        return;
      }
      applyAppearance({ mode: state.appearance.mode === "dark" ? "light" : "dark" }, true);
    });

    // Estudio de Apariencia en Ajustes
    els.studioThemeGrid.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-set-theme]");
      if (btn) applyAppearance({ theme: btn.dataset.setTheme }, true);
    });

    els.studioModeSwitch.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-set-mode]");
      if (!btn || btn.disabled) return;
      applyAppearance({ mode: btn.dataset.setMode }, true);
    });

    els.studioFontGrid.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-set-font]");
      if (btn) applyAppearance({ font: btn.dataset.setFont }, true);
    });

    els.studioBgGrid.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-set-bg]");
      if (!btn) return;
      const targetBg = btn.dataset.setBg;
      if (targetBg === "propia") {
        if (state.customBgDataUrl) {
          applyAppearance({ bg: "propia" }, true);
        } else if (els.studioCustomBgInput) {
          els.studioCustomBgInput.click();
        }
        return;
      }
      applyAppearance({ bg: targetBg }, true);
    });

    if (els.studioCustomBgInput) {
      els.studioCustomBgInput.addEventListener("change", (e) => {
        const file = e.target.files && e.target.files[0];
        if (file) {
          handleCustomBgFileSelected(file);
          e.target.value = "";
        }
      });
    }
    if (els.studioCustomBgChangeBtn && els.studioCustomBgInput) {
      els.studioCustomBgChangeBtn.addEventListener("click", () => els.studioCustomBgInput.click());
    }
    if (els.studioCustomBgRemoveBtn) {
      els.studioCustomBgRemoveBtn.addEventListener("click", removeCustomBackground);
    }

    // Reintentar / recargar lote
    els.retryLoadBtn.addEventListener("click", loadTodayBatch);
    els.reloadBatchBtn.addEventListener("click", () => {
      state.historyIndex = null;
      archiveDayCache.clear();
      loadTodayBatch();
      showToast("Recargando lote de hoy...");
    });

    // Onboarding (1 a 15 áreas sin límite + botones rápidos)
    if (els.onboardingSelectAllBtn) {
      els.onboardingSelectAllBtn.addEventListener("click", () => {
        state.draftAreas = AREAS_CATALOG.map((a) => a.name);
        renderOnboardingChoices();
        showToast(`Todas las áreas seleccionadas (${AREAS_CATALOG.length} de ${AREAS_CATALOG.length})`);
      });
    }

    if (els.onboardingSelectTop3Btn) {
      els.onboardingSelectTop3Btn.addEventListener("click", () => {
        state.draftAreas = getTopThreeAreas(state.draftAreas);
        renderOnboardingChoices();
        showToast("Seleccionadas tus 3 áreas principales ⭐");
      });
    }

    els.areasChoiceGrid.addEventListener("click", (e) => {
      const tile = e.target.closest("[data-area]");
      if (tile) handleAreaChoiceClick(tile.dataset.area);
    });

    els.cropsChoiceGrid.addEventListener("click", (e) => {
      const tile = e.target.closest("[data-crop]");
      if (tile) handleCropChoiceClick(tile.dataset.crop);
    });

    els.onboardingNextBtn.addEventListener("click", () => {
      if (state.draftAreas.length < 1) return;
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

    // Hoy: chips rápidos de área favorita + navegación libre de tarjetas
    if (els.hoyAreaChips) {
      els.hoyAreaChips.addEventListener("click", (e) => {
        const chip = e.target.closest("[data-hoy-area]");
        if (!chip) return;
        const targetArea = chip.dataset.hoyArea || "todas";
        if (state.todayAreaFilter === targetArea) return;
        state.todayAreaFilter = targetArea;
        state.currentPickIndex = 0;
        renderTodayView();
      });
    }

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
      const activePicks = getActiveTodayPicks();
      if (state.currentPickIndex < activePicks.length - 1) {
        state.currentPickIndex += 1;
        renderTodayView();
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    });

    els.exploreAllBtn.addEventListener("click", () => {
      state.exploreSelectedCard = null;
      state.exploreScope = "hoy";
      switchView("explorar", true);
    });

    // Banner discreto y controles de notificaciones Web Push
    if (els.pushBannerEnableBtn) els.pushBannerEnableBtn.addEventListener("click", handlePushEnable);
    if (els.pushBannerDismissBtn) els.pushBannerDismissBtn.addEventListener("click", dismissPushBanner);
    if (els.pushToggleBtn) els.pushToggleBtn.addEventListener("click", handlePushToggle);

    // Delegación en tarjetas protagonistas (Hoy, Explorar detalle y Modal compartido)
    els.cardStage.addEventListener("click", (e) => handleCardStageClick(els.cardStage, e));
    els.exploreCardStage.addEventListener("click", (e) => handleCardStageClick(els.exploreCardStage, e));
    els.paperDetailModalStage.addEventListener("click", (e) =>
      handleCardStageClick(els.paperDetailModalStage, e)
    );

    // Explorar unificada: Lote de hoy | Histórico | OpenAlex en vivo
    els.exploreScopeSwitch.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-explore-scope]");
      if (btn) setExploreScope(btn.dataset.exploreScope);
    });

    if (els.exploreOpenAlexPanel) {
      els.exploreOpenAlexPanel.addEventListener("submit", (e) => {
        e.preventDefault();
        searchOpenAlexLive();
      });
    }

    if (els.openalexQueryInput) {
      els.openalexQueryInput.addEventListener("input", (e) => {
        state.openalex.query = e.target.value;
        if (els.openalexQueryClearBtn) {
          els.openalexQueryClearBtn.classList.toggle("hidden", state.openalex.query.trim() === "");
        }
      });
    }

    if (els.openalexQueryClearBtn) {
      els.openalexQueryClearBtn.addEventListener("click", () => {
        state.openalex.query = "";
        if (els.openalexQueryInput) {
          els.openalexQueryInput.value = "";
          els.openalexQueryInput.focus();
        }
        els.openalexQueryClearBtn.classList.add("hidden");
      });
    }

    if (els.openalexYearFrom) {
      els.openalexYearFrom.addEventListener("change", (e) => {
        state.openalex.yearFrom = Number(e.target.value) || OPENALEX_DEFAULT_FROM;
      });
    }

    if (els.openalexYearTo) {
      els.openalexYearTo.addEventListener("change", (e) => {
        state.openalex.yearTo = Number(e.target.value) || OPENALEX_DEFAULT_TO;
      });
    }

    if (els.openalexOaToggle) {
      els.openalexOaToggle.addEventListener("change", (e) => {
        state.openalex.oaOnly = Boolean(e.target.checked);
      });
    }

    els.exploreSearchInput.addEventListener("input", (e) => {
      state.exploreSearch = e.target.value;
      state.exploreLimit = EXPLORE_PAGE_SIZE;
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
      state.exploreLimit = EXPLORE_PAGE_SIZE;
      els.exploreSearchInput.value = "";
      renderExploreView();
      els.exploreSearchInput.focus();
    });

    els.exploreAreaSelect.addEventListener("change", (e) => {
      state.exploreArea = e.target.value;
      state.exploreLimit = EXPLORE_PAGE_SIZE;
      renderExploreView();
    });

    if (els.exploreCropSelect) {
      els.exploreCropSelect.addEventListener("change", (e) => {
        state.exploreCrop = e.target.value;
        state.exploreLimit = EXPLORE_PAGE_SIZE;
        renderExploreView();
      });
    }

    if (els.exploreEnvSelect) {
      els.exploreEnvSelect.addEventListener("change", (e) => {
        state.exploreEnv = e.target.value;
        state.exploreLimit = EXPLORE_PAGE_SIZE;
        renderExploreView();
      });
    }

    els.exploreQuickFilters.addEventListener("click", (e) => {
      const chip = e.target.closest("[data-quick-filter]");
      if (!chip) return;
      const key = chip.dataset.quickFilter;
      state.exploreLimit = EXPLORE_PAGE_SIZE;
      if (key === "campo") {
        state.exploreEnv = state.exploreEnv === "Campo abierto" ? "todos" : "Campo abierto";
      } else if (key === "latam") {
        state.exploreLatamOnly = !state.exploreLatamOnly;
      } else if (key === "pdf") {
        state.explorePdfOnly = !state.explorePdfOnly;
      } else if (key === "ccby") {
        state.exploreCcByOnly = !state.exploreCcByOnly;
      } else if (key === "investigacion" || key === "revision") {
        state.exploreStudyType = state.exploreStudyType === key ? "todos" : key;
      }
      renderExploreView();
    });

    els.exploreClearFiltersBtn.addEventListener("click", resetExploreFilters);
    els.exploreClearTagBtn.addEventListener("click", () => {
      state.exploreSearch = "";
      state.exploreActiveMicrotema = "";
      els.exploreSearchInput.value = "";
      renderExploreView();
    });

    els.exploreLoadMoreBtn.addEventListener("click", () => {
      state.exploreLimit += EXPLORE_PAGE_SIZE;
      renderExploreView();
    });

    els.exploreList.addEventListener("click", (e) => {
      const resetBtn = e.target.closest('[data-action="reset-explore-filters"]');
      if (resetBtn) {
        resetExploreFilters();
        return;
      }

      const retryHistBtn = e.target.closest('[data-action="retry-history-index"]');
      if (retryHistBtn) {
        ensureHistoryIndexLoaded();
        return;
      }

      const retryOaBtn = e.target.closest('[data-action="retry-openalex-search"]');
      if (retryOaBtn) {
        searchOpenAlexLive();
        return;
      }

      const oaShareBtn = e.target.closest("[data-oa-share]");
      if (oaShareBtn) {
        const card = state.openalex.results.find(
          (c) => getCardId(c) === oaShareBtn.dataset.oaShare
        );
        if (card) openShareModal(card, "");
        return;
      }

      const oaSaveBtn = e.target.closest("[data-oa-save]");
      if (oaSaveBtn) {
        saveOpenAlexCardToEmbudo(oaSaveBtn.dataset.oaSave);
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
      openExploreCardItem(item.dataset.openCardId, item.dataset.openCardDate || "");
    });

    els.exploreList.addEventListener("keydown", (e) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      const item = e.target.closest("[data-open-card-id]");
      if (!item || e.target.closest("[data-microtema]")) return;
      e.preventDefault();
      openExploreCardItem(item.dataset.openCardId, item.dataset.openCardDate || "");
    });

    els.exploreBackBtn.addEventListener("click", closeExploreDetail);

    // Navegación inferior (4 pestañas)
    els.bottomNavItems.forEach((btn) => {
      btn.addEventListener("click", () => switchView(btn.dataset.view));
    });

    // Embudo: etapas, búsqueda, notas auto-guardadas, matriz comparativa y exportaciones
    els.funnelStagesBar.addEventListener("click", (e) => {
      const tab = e.target.closest("[data-funnel-stage]");
      if (!tab) return;
      state.funnelStage = tab.dataset.funnelStage;
      renderEmbudoView();
    });

    els.ideasSearchInput.addEventListener("input", (e) => {
      state.ideasSearch = e.target.value;
      renderEmbudoView();
    });

    els.compareClearBtn.addEventListener("click", () => {
      state.compareIds = [];
      renderEmbudoView();
    });
    els.compareOpenBtn.addEventListener("click", openCompareModal);

    if (els.exportBibBtn) els.exportBibBtn.addEventListener("click", downloadBulkBibtex);
    if (els.exportCsvBtn) els.exportCsvBtn.addEventListener("click", downloadBulkCsv);
    if (els.copyNotebookLmBtn) {
      els.copyNotebookLmBtn.addEventListener("click", copyBulkForNotebookLm);
    }
    els.exportBackupBtn.addEventListener("click", exportFullBackupJson);
    els.importBackupBtn.addEventListener("click", () => els.importBackupInput.click());
    els.importBackupInput.addEventListener("change", (e) => {
      const file = e.target.files && e.target.files[0];
      if (file) {
        importFullBackupJson(file);
        e.target.value = "";
      }
    });

    els.ideasList.addEventListener("input", (e) => {
      const textarea = e.target.closest("[data-idea-note-id]");
      if (!textarea) return;
      scheduleInlineNoteSave(textarea.dataset.ideaNoteId, textarea);
    });

    els.ideasList.addEventListener("focusout", (e) => {
      const textarea = e.target.closest("[data-idea-note-id]");
      if (!textarea) return;
      flushInlineNoteSave(textarea.dataset.ideaNoteId, textarea);
    });

    els.ideasList.addEventListener("click", (e) => {
      const microtemaBtn = e.target.closest("[data-microtema]");
      if (microtemaBtn) {
        filterExploreByMicrotema(microtemaBtn.dataset.microtema);
        return;
      }

      const zoomBtn = e.target.closest('[data-action="zoom-figure"]');
      if (zoomBtn) {
        openFigureZoomModal({
          url: zoomBtn.dataset.figUrl || "",
          label: zoomBtn.dataset.figLabel || "Figura",
          caption: zoomBtn.dataset.figCaption || "",
          pageUrl: zoomBtn.dataset.figPage || "",
        });
        return;
      }

      const compareBtn = e.target.closest("[data-toggle-compare]");
      if (compareBtn) {
        toggleCompareSelection(compareBtn.dataset.toggleCompare);
        return;
      }

      const moveBtn = e.target.closest("[data-move-idea]");
      if (moveBtn) {
        moveIdeaStage(moveBtn.dataset.moveIdea, moveBtn.dataset.targetStage);
        return;
      }

      const shareBtn = e.target.closest("[data-share-idea]");
      if (shareBtn) {
        const idea = state.ideas.find((item) => item.id === shareBtn.dataset.shareIdea);
        if (idea) openShareModal(hydrateIdeaSync(idea), idea.fecha || "");
        return;
      }

      const deleteBtn = e.target.closest("[data-delete-idea]");
      if (deleteBtn) {
        deleteIdeaById(deleteBtn.dataset.deleteIdea);
        return;
      }

      const editBtn = e.target.closest("[data-edit-idea]");
      if (editBtn) {
        const idea = state.ideas.find((item) => item.id === editBtn.dataset.editIdea);
        if (idea) {
          const matchedCard = hydrateIdeaSync(idea);
          openIdeaModal(matchedCard, idea.fecha || "");
        }
      }
    });

    // Ajustes -> cambiar preferencias y atajos rápidos de áreas
    els.editPrefsBtn.addEventListener("click", () => openOnboarding(true));

    if (els.settingsSelectAllBtn) {
      els.settingsSelectAllBtn.addEventListener("click", () => {
        if (!state.prefs) return;
        savePreferences({
          areas: AREAS_CATALOG.map((a) => a.name),
          crops: state.prefs.crops || [],
        });
        computeDailyRecommendations();
        renderTodayView();
        renderExploreView();
        renderSettingsView();
        showToast(`${AREAS_CATALOG.length} de ${AREAS_CATALOG.length} áreas seleccionadas ✓`);
      });
    }

    if (els.settingsSelectTop3Btn) {
      els.settingsSelectTop3Btn.addEventListener("click", () => {
        if (!state.prefs) return;
        savePreferences({
          areas: getTopThreeAreas(state.prefs.areas || []),
          crops: state.prefs.crops || [],
        });
        computeDailyRecommendations();
        renderTodayView();
        renderExploreView();
        renderSettingsView();
        showToast("Ajustado a tus 3 áreas principales ⭐");
      });
    }

    // Mini reproductor de audio neuronal
    els.audioPlayPauseBtn.addEventListener("click", audioPlayer.togglePlayPause);
    els.audioRateBtn.addEventListener("click", audioPlayer.cycleRate);
    els.audioNextBtn.addEventListener("click", audioPlayer.playNextHoy);
    els.audioCloseBtn.addEventListener("click", audioPlayer.close);
    if (els.audioProgressTrack) {
      els.audioProgressTrack.addEventListener("click", (e) => {
        const rect = els.audioProgressTrack.getBoundingClientRect();
        if (rect.width > 0) {
          audioPlayer.seekToRatio((e.clientX - rect.left) / rect.width);
        }
      });
      els.audioProgressTrack.addEventListener("keydown", (e) => {
        if (!state.audio.duration) return;
        const currentRatio = state.audio.currentTime / state.audio.duration;
        if (e.key === "ArrowRight") {
          e.preventDefault();
          audioPlayer.seekToRatio(currentRatio + 0.1);
        } else if (e.key === "ArrowLeft") {
          e.preventDefault();
          audioPlayer.seekToRatio(currentRatio - 0.1);
        }
      });
    }

    // Modal Guardar en Embudo
    els.ideaStagePills.addEventListener("click", (e) => {
      const pill = e.target.closest("[data-modal-stage]");
      if (!pill) return;
      state.modalStage = pill.dataset.modalStage;
      syncIdeaModalStagePills();
    });

    els.ideaNoteInput.addEventListener("input", () => {
      els.ideaCharCount.textContent = `${els.ideaNoteInput.value.length} / 600`;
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

    // Modal Compartir / Citar
    els.closeShareModalBtn.addEventListener("click", closeShareModal);
    els.shareModal.addEventListener("click", (e) => {
      if (e.target === els.shareModal) closeShareModal();
    });

    els.shareCopyApaBtn.addEventListener("click", async () => {
      if (!state.shareCard) return;
      try {
        await copyTextSafe(buildApaCitation(state.shareCard));
        showToast("Cita APA (7ª ed.) copiada 📝");
        closeShareModal();
      } catch {
        showToast("No se pudo copiar la cita APA.");
      }
    });

    els.shareCopyBibtexBtn.addEventListener("click", async () => {
      if (!state.shareCard) return;
      try {
        await copyTextSafe(buildBibtexEntry(state.shareCard));
        showToast("Cita BibTeX copiada 📚");
        closeShareModal();
      } catch {
        showToast("No se pudo copiar la cita BibTeX.");
      }
    });

    els.shareWhatsappBtn.addEventListener("click", () => {
      if (!state.shareCard) return;
      const card = state.shareCard;
      const directUrl =
        card.origen === "openalex_live"
          ? sanitizeUrl(card.enlace_abierto) ||
            sanitizeUrl(card.doi) ||
            buildDirectPaperUrl(card, state.shareCardDate)
          : buildDirectPaperUrl(card, state.shareCardDate);
      const datoRaw = String(card.dato_duro || "").trim();
      const datoLine =
        datoRaw && datoRaw.toLowerCase() !== "sin cifra en el abstract"
          ? `\n\n📊 *Dato duro:* ${datoRaw}`
          : "";
      const journalLine = card.revista
        ? `\n📚 ${card.revista}${card.anio ? ` (${card.anio})` : ""}`
        : "";
      const ctaLine =
        card.origen === "openalex_live"
          ? `Ver artículo en acceso abierto:\n${directUrl}`
          : `Lee la ficha completa en Agrexandria:\n${directUrl}`;
      const text = `🌿 *${card.titulo_es || card.titulo_original}*${datoLine}${journalLine}\n\n${ctaLine}`;
      window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
      closeShareModal();
    });

    els.shareDownloadCardBtn.addEventListener("click", () => {
      if (!state.shareCard) return;
      downloadVisualCardPng(state.shareCard);
      closeShareModal();
    });

    // Modal Comparador
    els.closeCompareModalBtn.addEventListener("click", closeCompareModal);
    els.compareModal.addEventListener("click", (e) => {
      if (e.target === els.compareModal) closeCompareModal();
    });

    // Modal Ficha Directa (?paper=...)
    els.closePaperDetailModalBtn.addEventListener("click", closePaperDetailModal);
    els.paperDetailModal.addEventListener("click", (e) => {
      if (e.target === els.paperDetailModal) closePaperDetailModal();
    });

    // Modal Zoom de Figura (Europe PMC)
    if (els.closeFigureZoomBtn) {
      els.closeFigureZoomBtn.addEventListener("click", closeFigureZoomModal);
    }
    if (els.figureZoomDoneBtn) {
      els.figureZoomDoneBtn.addEventListener("click", closeFigureZoomModal);
    }
    if (els.figureZoomModal) {
      els.figureZoomModal.addEventListener("click", (e) => {
        if (e.target === els.figureZoomModal) closeFigureZoomModal();
      });
    }

    // Tecla Escape cierra modales abiertos
    document.addEventListener("keydown", (e) => {
      if (e.key !== "Escape") return;
      if (els.figureZoomModal && !els.figureZoomModal.classList.contains("hidden")) closeFigureZoomModal();
      else if (!els.shareModal.classList.contains("hidden")) closeShareModal();
      else if (!els.ideaModal.classList.contains("hidden")) closeIdeaModal();
      else if (!els.compareModal.classList.contains("hidden")) closeCompareModal();
      else if (!els.paperDetailModal.classList.contains("hidden")) closePaperDetailModal();
    });

    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible" && !state.push.busy) {
        refreshPushStatus();
      }
    });

    window.addEventListener("beforeunload", () => {
      audioPlayer.close();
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
    loadAppearance();
    const prefState = loadPreferencesWithMigration();
    state.prefs = prefState.prefs;
    state.needsAreaMigration = prefState.needsMigration;
    state.migratedAreas = prefState.migratedAreas;
    state.migratedCrops = prefState.migratedCrops;
    state.push.bannerDismissed = safeStorageGet(STORAGE_KEYS.PUSH_BANNER_DISMISSED) === "1";
    loadIdeas();
    loadAreaLearning();
    loadReadingStats();
    initOpenAlexYearSelects();
    bindEvents();
    registerServiceWorker();
    refreshPushStatus();
    loadTodayBatch();
  }

  init();
})();
