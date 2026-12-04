/* ==========================================================================
   Paper del día · Agronomía (PWA estática en JavaScript puro)
   ========================================================================== */

(() => {
  "use strict";

  const DATA_URL = "./data/hoy.json";

  const STORAGE_KEYS = {
    PREFS: "paperDelDia_prefs_v1",
    IDEAS: "paperDelDia_ideas_v1",
    THEME: "paperDelDia_theme_v1",
  };

  // Las 10 áreas exactas usadas por scripts/fetch_openalex.py
  const AREAS_CATALOG = [
    {
      name: "Suelos y fertilidad",
      emoji: "🪴",
      color: "#C86A2B",
      softLight: "#FDF1E7",
      softDark: "rgba(200, 106, 43, 0.24)",
      border: "rgba(200, 106, 43, 0.3)",
    },
    {
      name: "Ecofisiología y manejo de cultivos",
      emoji: "🌿",
      color: "#168A4A",
      softLight: "#E8F8EE",
      softDark: "rgba(22, 138, 74, 0.24)",
      border: "rgba(22, 138, 74, 0.3)",
    },
    {
      name: "Fitomejoramiento y genética",
      emoji: "🧬",
      color: "#4F46E5",
      softLight: "#EEF0FF",
      softDark: "rgba(79, 70, 229, 0.26)",
      border: "rgba(79, 70, 229, 0.3)",
    },
    {
      name: "Biotecnología",
      emoji: "🔬",
      color: "#7C3AED",
      softLight: "#F3ECFF",
      softDark: "rgba(124, 58, 237, 0.26)",
      border: "rgba(124, 58, 237, 0.3)",
    },
    {
      name: "Sanidad vegetal",
      emoji: "🛡️",
      color: "#DC3F4A",
      softLight: "#FEECEF",
      softDark: "rgba(220, 63, 74, 0.24)",
      border: "rgba(220, 63, 74, 0.3)",
    },
    {
      name: "Riego y clima",
      emoji: "💧",
      color: "#0891B2",
      softLight: "#E6F7FB",
      softDark: "rgba(8, 145, 178, 0.24)",
      border: "rgba(8, 145, 178, 0.3)",
    },
    {
      name: "Horticultura y fruticultura",
      emoji: "🍊",
      color: "#D63B72",
      softLight: "#FDEBF2",
      softDark: "rgba(214, 59, 114, 0.24)",
      border: "rgba(214, 59, 114, 0.3)",
    },
    {
      name: "Poscosecha",
      emoji: "📦",
      color: "#E67612",
      softLight: "#FEF3E6",
      softDark: "rgba(230, 118, 18, 0.24)",
      border: "rgba(230, 118, 18, 0.3)",
    },
    {
      name: "Agroecología",
      emoji: "🐝",
      color: "#0F8B78",
      softLight: "#E6F7F4",
      softDark: "rgba(15, 139, 120, 0.24)",
      border: "rgba(15, 139, 120, 0.3)",
    },
    {
      name: "Agricultura digital",
      emoji: "🛰️",
      color: "#2563EB",
      softLight: "#EAF1FF",
      softDark: "rgba(37, 99, 235, 0.26)",
      border: "rgba(37, 99, 235, 0.3)",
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

  const AREA_MAP = new Map(AREAS_CATALOG.map((item) => [item.name, item]));
  const CROP_MAP = new Map(CROP_GROUPS.map((item) => [item.tag, item]));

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
    exploringCard: null, // Si el usuario abre una tarjeta del lote completo
    explorerOpen: false,
    explorerFilterArea: "todas",
    activeView: "hoy", // "hoy" | "ideas" | "ajustes"
    prefs: null, // { areas: string[3], crops: string[0..3] }
    ideas: [],
    ideasSearch: "",
    // Estado temporal del onboarding
    onboardingEditing: false,
    onboardingStep: 1,
    draftAreas: [],
    draftCrops: [],
    // Modal de idea
    modalCard: null,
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
    dailyProgressPanel: document.getElementById("daily-progress-panel"),
    progressLabel: document.getElementById("progress-label"),
    progressTrack: document.getElementById("progress-track"),
    progressFill: document.getElementById("progress-fill"),
    dailyTabs: document.getElementById("daily-tabs"),
    browseReturnBar: document.getElementById("browse-return-bar"),
    returnToPicksBtn: document.getElementById("return-to-picks-btn"),
    cardStage: document.getElementById("card-stage"),
    cardNavControls: document.getElementById("card-nav-controls"),
    prevCardBtn: document.getElementById("prev-card-btn"),
    nextCardBtn: document.getElementById("next-card-btn"),
    exploreCtaWrap: document.getElementById("explore-cta-wrap"),
    exploreAllBtn: document.getElementById("explore-all-btn"),
    batchExplorer: document.getElementById("batch-explorer"),
    explorerTitle: document.getElementById("explorer-title"),
    closeExplorerBtn: document.getElementById("close-explorer-btn"),
    explorerAreaFilters: document.getElementById("explorer-area-filters"),
    explorerList: document.getElementById("explorer-list"),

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
    settingsThemeSwitch: document.getElementById("settings-theme-switch"),
    settingsBatchInfo: document.getElementById("settings-batch-info"),
    reloadBatchBtn: document.getElementById("reload-batch-btn"),

    bottomNav: document.getElementById("bottom-nav"),
    bottomNavItems: document.querySelectorAll(".bottom-nav-item"),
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

  function formatBatchDate(isoDate) {
    if (!isoDate || typeof isoDate !== "string") return "Lote de hoy";
    const parts = isoDate.split("-");
    if (parts.length !== 3) return isoDate;
    const year = Number(parts[0]);
    const month = Number(parts[1]) - 1;
    const day = Number(parts[2]);
    const dt = new Date(year, month, day);
    if (Number.isNaN(dt.getTime())) return isoDate;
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
    // Resalta la cifra o porcentaje principal dentro del texto ya escapado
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
      renderSettingsView();
    }
    if (!els.onboardingView.classList.contains("hidden")) {
      renderOnboardingChoices();
    }
  }

  /* ========================================================================
     PREFERENCIAS E IDEAS EN LOCALSTORAGE
     ======================================================================== */

  function loadPreferences() {
    const parsed = safeJsonParse(safeStorageGet(STORAGE_KEYS.PREFS), null);
    if (!parsed || !Array.isArray(parsed.areas)) return null;

    const validAreas = parsed.areas.filter((a) => AREA_MAP.has(a));
    if (validAreas.length !== 3) return null;

    const validCrops = Array.isArray(parsed.crops)
      ? parsed.crops.filter((c) => CROP_MAP.has(c)).slice(0, 3)
      : [];

    return { areas: validAreas, crops: validCrops };
  }

  function savePreferences(prefs) {
    state.prefs = {
      areas: prefs.areas.slice(0, 3),
      crops: prefs.crops.slice(0, 3),
    };
    safeStorageSet(STORAGE_KEYS.PREFS, JSON.stringify(state.prefs));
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

  /* ========================================================================
     CARGA DE ./data/hoy.json
     ======================================================================== */

  async function loadTodayBatch() {
    els.loadingState.classList.remove("hidden");
    els.errorState.classList.add("hidden");
    els.onboardingView.classList.add("hidden");
    els.viewHoy.classList.add("hidden");
    els.viewIdeas.classList.add("hidden");
    els.viewAjustes.classList.add("hidden");
    els.bottomNav.classList.add("hidden");

    try {
      const response = await fetch(DATA_URL, { cache: "no-cache" });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status} al leer ${DATA_URL}`);
      }
      const data = await response.json();
      if (!data || !Array.isArray(data.tarjetas) || data.tarjetas.length === 0) {
        throw new Error("El archivo data/hoy.json no contiene tarjetas válidas.");
      }

      state.batchDate = String(data.fecha_generacion || "");
      state.allCards = data.tarjetas;
      els.batchDate.textContent = formatBatchDate(state.batchDate);
      els.batchDate.title = state.batchDate;

      els.loadingState.classList.add("hidden");

      if (!state.prefs) {
        openOnboarding(false);
      } else {
        computeDailyRecommendations();
        showMainApp();
      }
    } catch (error) {
      els.loadingState.classList.add("hidden");
      els.batchDate.textContent = "Sin conexión al lote";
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
     MOTOR DE RECOMENDACIÓN EN EL CLIENTE (2 + 1)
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

    // 2) +1 tarjeta "Descubrimiento fuera de tu zona" de un área NO favorita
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
      // Fallback controlado si un lote de prueba muy pequeño solo tiene áreas favoritas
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
    state.exploringCard = null;
  }

  /* ========================================================================
     ONBOARDING EN 2 PASOS
     ======================================================================== */

  function openOnboarding(isEditing) {
    state.onboardingEditing = Boolean(isEditing);
    state.onboardingStep = 1;
    state.draftAreas = state.prefs ? [...state.prefs.areas] : [];
    state.draftCrops = state.prefs ? [...state.prefs.crops] : [];

    els.viewHoy.classList.add("hidden");
    els.viewIdeas.classList.add("hidden");
    els.viewAjustes.classList.add("hidden");
    els.bottomNav.classList.add("hidden");
    els.onboardingView.classList.remove("hidden");
    els.onboardingCancelBtn.classList.toggle("hidden", !state.onboardingEditing);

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
    // Paso 1: 10 áreas exactas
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
    showMainApp();
    switchView("hoy");
    showToast("Preferencias guardadas en este dispositivo");
  }

  /* ========================================================================
     NAVEGACIÓN ENTRE VISTAS PRINCIPALES
     ======================================================================== */

  function showMainApp() {
    els.bottomNav.classList.remove("hidden");
    renderTodayView();
    renderIdeasView();
    renderSettingsView();
    switchView(state.activeView);
  }

  function switchView(viewName) {
    state.activeView = viewName;
    els.viewHoy.classList.toggle("hidden", viewName !== "hoy");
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

    if (viewName === "ideas") renderIdeasView();
    if (viewName === "ajustes") renderSettingsView();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  /* ========================================================================
     RENDER DE VISTA HOY Y TARJETA PROTAGONISTA
     ======================================================================== */

  function renderTodayView() {
    const totalPicks = state.dailyPicks.length;
    const totalBatch = state.allCards.length;

    els.exploreAllBtn.textContent = `Explorar todo el lote de hoy (${totalBatch})`;
    els.explorerTitle.textContent = `Todo el lote de hoy (${totalBatch})`;

    if (state.exploringCard) {
      els.dailyProgressPanel.classList.add("hidden");
      els.cardNavControls.classList.add("hidden");
      els.browseReturnBar.classList.remove("hidden");

      const isOutside =
        state.prefs && !state.prefs.areas.includes(state.exploringCard.area);
      renderProtagonistCard(state.exploringCard, isOutside);
    } else {
      els.dailyProgressPanel.classList.remove("hidden");
      els.cardNavControls.classList.toggle("hidden", totalPicks <= 1);
      els.browseReturnBar.classList.add("hidden");

      if (totalPicks === 0) {
        els.cardStage.innerHTML =
          '<div class="state-card"><p>No hay tarjetas disponibles en el lote de hoy.</p></div>';
        return;
      }

      const pick = state.dailyPicks[state.currentPickIndex] || state.dailyPicks[0];
      const areaMeta = getAreaMeta(pick.card.area);
      const stepNum = state.currentPickIndex + 1;

      // Progreso ligero
      els.progressLabel.textContent = pick.isSurprise
        ? `${stepNum} de ${totalPicks} · Descubrimiento de hoy`
        : `${stepNum} de ${totalPicks} · Lectura de hoy`;
      els.progressTrack.setAttribute("aria-valuemax", String(totalPicks));
      els.progressTrack.setAttribute("aria-valuenow", String(stepNum));
      els.progressFill.style.width = `${(stepNum / totalPicks) * 100}%`;
      els.progressFill.style.backgroundColor = areaMeta.color;

      // Pestañas 1, 2 y Sorpresa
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

      renderProtagonistCard(pick.card, pick.isSurprise);
    }

    if (state.explorerOpen) {
      renderBatchExplorer();
    }
  }

  function renderProtagonistCard(card, isSurprise) {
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

    els.cardStage.innerHTML = `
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
    if (state.exploringCard) return state.exploringCard;
    const pick = state.dailyPicks[state.currentPickIndex];
    return pick ? pick.card : null;
  }

  /* ========================================================================
     EXPLORADOR DEL LOTE COMPLETO DE HOY
     ======================================================================== */

  function renderBatchExplorer() {
    const presentAreas = Array.from(new Set(state.allCards.map((c) => c.area)));
    const filterButtons = [
      `<button type="button" class="filter-chip ${state.explorerFilterArea === "todas" ? "active" : ""}" data-filter-area="todas">Todas (${state.allCards.length})</button>`,
      ...presentAreas.map((areaName) => {
        const meta = getAreaMeta(areaName);
        const count = state.allCards.filter((c) => c.area === areaName).length;
        const active = state.explorerFilterArea === areaName;
        return `
          <button
            type="button"
            class="filter-chip ${active ? "active" : ""}"
            data-filter-area="${escapeHtml(areaName)}"
          >
            ${meta.emoji} ${escapeHtml(areaName)} (${count})
          </button>
        `;
      }),
    ];
    els.explorerAreaFilters.innerHTML = filterButtons.join("");

    const filtered =
      state.explorerFilterArea === "todas"
        ? state.allCards
        : state.allCards.filter((c) => c.area === state.explorerFilterArea);

    els.explorerList.innerHTML = filtered
      .map((card) => {
        const meta = getAreaMeta(card.area);
        const soft = getAreaSoftColor(meta);
        const cardId = getCardId(card);
        const isSaved = Boolean(findIdeaForCard(card));
        return `
          <button type="button" class="explorer-item" data-open-card-id="${escapeHtml(cardId)}">
            <div class="card-pills" style="margin-bottom: 0; --area-color: ${meta.color}; --area-soft: ${soft}; --area-border: ${meta.border};">
              <span class="pill pill-area">${meta.emoji} ${escapeHtml(card.area)}</span>
              <span class="pill pill-neutral">${escapeHtml(card.anio)}</span>
              ${isSaved ? '<span class="pill pill-oa">💡 Guardado</span>' : ""}
            </div>
            <p class="explorer-item-title">${escapeHtml(card.titulo_es || card.titulo_original)}</p>
            <div class="explorer-item-meta">
              <span>${escapeHtml(card.revista || "")}</span>
              <span>Leer →</span>
            </div>
          </button>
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
    renderIdeasView();
    showToast(existingIdx >= 0 ? "Idea actualizada ✓" : "Idea guardada en tu Banco ✓");
  }

  function deleteIdeaById(ideaId) {
    state.ideas = state.ideas.filter((item) => item.id !== ideaId);
    persistIdeas();
    renderTodayView();
    renderIdeasView();
    showToast("Idea eliminada");
  }

  /* ========================================================================
     VISTA BANCO DE IDEAS + EXPORTAR / COPIAR MARKDOWN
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
            Cuando leas un paper en <strong>Hoy</strong>, toca <strong>Guardar idea</strong>
            para anotar qué probarías en campo o laboratorio.
          </p>
        </div>
      `;
      return;
    }

    const q = state.ideasSearch.trim().toLowerCase();
    const filtered = q
      ? state.ideas.filter((item) => {
          const haystack = [
            item.nota,
            item.titulo_es,
            item.titulo_original,
            item.area,
            item.revista,
            ...(item.cultivos_relacionados || []),
          ]
            .join(" ")
            .toLowerCase();
          return haystack.includes(q);
        })
      : state.ideas;

    if (filtered.length === 0) {
      els.ideasList.innerHTML = `
        <div class="state-card">
          <div class="state-emoji" aria-hidden="true">🔎</div>
          <h3 class="state-title">Sin coincidencias</h3>
          <p class="state-desc">Prueba con otra palabra clave, cultivo o área.</p>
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
      "# Banco de ideas · Paper del día (Agronomía)",
      `Exportado: ${new Date().toISOString().slice(0, 10)}`,
      `Total de ideas: ${state.ideas.length}`,
      "",
    ];

    const body = state.ideas.map((item, idx) => {
      const crops =
        item.cultivos_relacionados && item.cultivos_relacionados.length > 0
          ? item.cultivos_relacionados.join(", ")
          : "general";
      return [
        `## ${idx + 1}. ${item.titulo_es || item.titulo_original}`,
        `- **Mi idea:** ${item.nota}`,
        `- **Área:** ${item.area} (${item.anio || "s/f"})`,
        `- **Revista:** ${item.revista || "No disponible"}`,
        `- **Cultivos:** ${crops}`,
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
    link.download = `banco-de-ideas-${new Date().toISOString().slice(0, 10)}.md`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast("Archivo .md descargado ⬇️");
  }

  /* ========================================================================
     VISTA AJUSTES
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
          return `<span class="pill pill-oa">${crop ? `${crop.emoji} ${escapeHtml(crop.label)}` : escapeHtml(tag)}</span>`;
        })
        .join("");
    }

    els.settingsBatchInfo.textContent = `Fecha del lote: ${state.batchDate || "—"} · ${
      state.allCards.length
    } artículos disponibles hoy.`;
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
        if (state.exploringCard || e.touches.length !== 1) return;
        startX = e.touches[0].clientX;
        startY = e.touches[0].clientY;
        tracking = true;
      },
      { passive: true }
    );

    els.cardStage.addEventListener(
      "touchend",
      (e) => {
        if (!tracking || state.exploringCard || e.changedTouches.length !== 1) return;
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

    // Reintentar carga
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
      els.onboardingView.classList.add("hidden");
      showMainApp();
    });

    els.onboardingFinishBtn.addEventListener("click", finishOnboarding);

    // Pestañas y botones de las 3 tarjetas de hoy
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

    // Delegación dentro de la tarjeta protagonista (abrir modal de idea)
    els.cardStage.addEventListener("click", (e) => {
      const trigger = e.target.closest('[data-action="open-idea-modal"]');
      if (trigger) {
        openIdeaModal(getActiveDisplayedCard());
      }
    });

    // Explorador del lote completo
    els.exploreAllBtn.addEventListener("click", () => {
      state.explorerOpen = !state.explorerOpen;
      els.batchExplorer.classList.toggle("hidden", !state.explorerOpen);
      if (state.explorerOpen) {
        renderBatchExplorer();
        els.batchExplorer.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    });

    els.closeExplorerBtn.addEventListener("click", () => {
      state.explorerOpen = false;
      els.batchExplorer.classList.add("hidden");
    });

    els.explorerAreaFilters.addEventListener("click", (e) => {
      const chip = e.target.closest("[data-filter-area]");
      if (!chip) return;
      state.explorerFilterArea = chip.dataset.filterArea;
      renderBatchExplorer();
    });

    els.explorerList.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-open-card-id]");
      if (!btn) return;
      const found = state.allCards.find((c) => getCardId(c) === btn.dataset.openCardId);
      if (found) {
        state.exploringCard = found;
        renderTodayView();
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    });

    els.returnToPicksBtn.addEventListener("click", () => {
      state.exploringCard = null;
      renderTodayView();
      window.scrollTo({ top: 0, behavior: "smooth" });
    });

    // Navegación inferior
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

    attachSwipeHandlers();
  }

  function registerServiceWorker() {
    if (
      "serviceWorker" in navigator &&
      (window.location.protocol === "https:" || window.location.protocol === "http:")
    ) {
      window.addEventListener("load", () => {
        navigator.serviceWorker.register("./sw.js").catch(() => {
          // Registro silencioso si el entorno local restringe Service Workers
        });
      });
    }
  }

  function init() {
    loadTheme();
    state.prefs = loadPreferences();
    loadIdeas();
    bindEvents();
    registerServiceWorker();
    loadTodayBatch();
  }

  init();
})();
