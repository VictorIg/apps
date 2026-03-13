import { loadAllData } from "./dataLoader.js";
import { getDefaultFilters, getDefaultPreferences } from "./filters.js";
import { renderApp, renderPrintSummary } from "./render.js";
import { clearPersistedState, createStore } from "./state.js";
import { downloadTextFile, setByPath } from "./utils.js";

const TEXT_ENTRY_INPUT_TYPES = new Set(["search", "text", "email", "url"]);
const PERSIST_DELAY_MS = 400;

const app = document.querySelector("#app");
const store = createStore();
let persistTimer = null;

function normalizeRoute(route) {
  if (!route || route === "dashboard") {
    return "programmes";
  }
  if (["compare", "shortlist", "planner", "saved"].includes(route)) {
    return "saved";
  }
  if (["programmes", "careers", "cities"].includes(route)) {
    return route;
  }
  return null;
}

function syncRouteFromHash() {
  const route = normalizeRoute(location.hash.replace("#", ""));
  if (!route) {
    return;
  }
  store.setState((draft) => {
    draft.route = route;
  }, { persist: false });
}

function navigate(route) {
  location.hash = route;
}

function parseInputValue(input) {
  if (input.type === "checkbox") {
    return input.checked;
  }
  if (input.type === "number" || input.dataset.valueType === "number") {
    return input.value === "" ? "" : Number(input.value);
  }
  if (input.tagName === "SELECT" && (input.value === "true" || input.value === "false")) {
    return input.value === "true";
  }
  return input.value;
}

function setCollectionValue(draft, collection, id, field, value) {
  draft[collection] ??= {};
  draft[collection][id] ??= {};
  draft[collection][id][field] = value;
}

function exportJson(state) {
  const shortlist = state.shortlist.map((id) => state.allProgrammes.find((programme) => programme.id === id)).filter(Boolean);
  const payload = {
    exportedAt: new Date().toISOString(),
    preferences: state.preferences,
    filters: state.filters,
    compareList: state.compareList,
    careerFlags: state.careerFlags,
    plannerData: state.plannerData,
    programmeNotes: state.programmeNotes,
    shortlist,
  };
  downloadTextFile("uni-shortlist.json", JSON.stringify(payload, null, 2), "application/json;charset=utf-8");
}

function printSummary(state) {
  const html = renderPrintSummary(state);
  const printWindow = window.open("", "_blank", "noopener,noreferrer");
  if (!printWindow) {
    return;
  }
  printWindow.document.open();
  printWindow.document.write(html);
  printWindow.document.close();
  printWindow.focus();
  printWindow.print();
}

function schedulePersist() {
  clearTimeout(persistTimer);
  persistTimer = window.setTimeout(() => {
    store.flushPersist();
  }, PERSIST_DELAY_MS);
}

function isManagedControl(target) {
  return Boolean(target.dataset.path || (target.dataset.collection && target.dataset.id && target.dataset.field));
}

function isTextEntryControl(target) {
  return target instanceof HTMLTextAreaElement || (target instanceof HTMLInputElement && TEXT_ENTRY_INPUT_TYPES.has(target.type));
}

function updateFromControl(target, options) {
  if (!isManagedControl(target)) {
    return;
  }
  const value = parseInputValue(target);
  if (target.dataset.path) {
    store.setState((draft) => {
      setByPath(draft, target.dataset.path, value);
    }, options);
  }
  if (target.dataset.collection && target.dataset.id && target.dataset.field) {
    store.setState((draft) => {
      setCollectionValue(draft, target.dataset.collection, target.dataset.id, target.dataset.field, value);
    }, options);
  }
}

function getControlSnapshot() {
  const activeElement = document.activeElement;
  if (!(activeElement instanceof HTMLInputElement || activeElement instanceof HTMLTextAreaElement || activeElement instanceof HTMLSelectElement)) {
    return null;
  }
  if (!app.contains(activeElement) || !isManagedControl(activeElement)) {
    return null;
  }

  return {
    path: activeElement.dataset.path ?? null,
    collection: activeElement.dataset.collection ?? null,
    id: activeElement.dataset.id ?? null,
    field: activeElement.dataset.field ?? null,
    selectionStart: typeof activeElement.selectionStart === "number" ? activeElement.selectionStart : null,
    selectionEnd: typeof activeElement.selectionEnd === "number" ? activeElement.selectionEnd : null,
    scrollTop: "scrollTop" in activeElement ? activeElement.scrollTop : 0,
  };
}

function buildControlSelector(snapshot) {
  if (snapshot.path) {
    return `[data-path="${CSS.escape(snapshot.path)}"]`;
  }
  return `[data-collection="${CSS.escape(snapshot.collection)}"][data-id="${CSS.escape(snapshot.id)}"][data-field="${CSS.escape(snapshot.field)}"]`;
}

function restoreControlSnapshot(snapshot) {
  if (!snapshot) {
    return;
  }
  const control = app.querySelector(buildControlSelector(snapshot));
  if (!(control instanceof HTMLInputElement || control instanceof HTMLTextAreaElement || control instanceof HTMLSelectElement)) {
    return;
  }
  control.focus({ preventScroll: true });
  if (typeof snapshot.selectionStart === "number" && typeof control.selectionStart === "number") {
    control.setSelectionRange(snapshot.selectionStart, snapshot.selectionEnd ?? snapshot.selectionStart);
  } else if (control instanceof HTMLInputElement || control instanceof HTMLTextAreaElement) {
    const valueLength = control.value.length;
    if (typeof control.selectionStart === "number") {
      control.setSelectionRange(valueLength, valueLength);
    }
  }
  if ("scrollTop" in control) {
    control.scrollTop = snapshot.scrollTop;
  }
}

function render() {
  const snapshot = getControlSnapshot();
  app.innerHTML = renderApp(store.getState());
  restoreControlSnapshot(snapshot);
}

function handleClick(event) {
  const button = event.target.closest("[data-action]");
  if (!button) {
    return;
  }

  const { action, id, route, value, field, status, target } = button.dataset;
  const state = store.getState();

  if (action === "navigate" && route) {
    navigate(route);
    return;
  }
  if (action === "open-detail" && id) {
    store.setState((draft) => {
      draft.ui.detailProgrammeId = id;
    });
    return;
  }
  if (action === "close-detail") {
    store.setState((draft) => {
      draft.ui.detailProgrammeId = null;
    }, { persist: false });
    return;
  }
  if (action === "scroll-detail" && target) {
    document.getElementById(target)?.scrollIntoView({ behavior: "smooth", block: "start" });
    return;
  }
  if (action === "toggle-country-preference" && value) {
    store.setState((draft) => {
      const list = draft.preferences.preferredCountries;
      draft.preferences.preferredCountries = list.includes(value)
        ? list.filter((item) => item !== value)
        : [...list, value];
    });
    return;
  }
  if (action === "toggle-shortlist" && id) {
    store.setState((draft) => {
      draft.shortlist = draft.shortlist.includes(id)
        ? draft.shortlist.filter((item) => item !== id)
        : [...draft.shortlist, id];
    });
    return;
  }
  if (action === "toggle-compare" && id) {
    store.setState((draft) => {
      if (draft.compareList.includes(id)) {
        draft.compareList = draft.compareList.filter((item) => item !== id);
      } else if (draft.compareList.length < 5) {
        draft.compareList = [...draft.compareList, id];
      }
    });
    return;
  }
  if (action === "clear-compare") {
    store.setState((draft) => {
      draft.compareList = [];
    });
    return;
  }
  if (action === "focus-field-programmes" && field) {
    store.setState((draft) => {
      draft.filters.fieldFamily = field;
      draft.route = "programmes";
    });
    navigate("programmes");
    return;
  }
  if (action === "set-career-status" && field && status) {
    store.setState((draft) => {
      draft.careerFlags[field] ??= {};
      draft.careerFlags[field].status = status;
    });
    return;
  }
  if (action === "reset-preferences") {
    store.setState((draft) => {
      draft.preferences = getDefaultPreferences();
    });
    return;
  }
  if (action === "clear-programme-filters") {
    store.setState((draft) => {
      draft.filters = getDefaultFilters();
    });
    return;
  }
  if (action === "clear-saved-data") {
    clearPersistedState();
    const data = {
      programmes: state.allProgrammes,
      institutions: state.institutions,
      cities: state.cities,
      careers: state.careers,
    };
    store.setState((draft) => {
      draft.preferences = getDefaultPreferences();
      draft.filters = getDefaultFilters();
      draft.shortlist = [];
      draft.compareList = [];
      draft.programmeNotes = {};
      draft.plannerData = {};
      draft.careerFlags = {};
      draft.ui.detailProgrammeId = null;
      draft.route = "programmes";
      draft.allProgrammes = data.programmes;
      draft.institutions = data.institutions;
      draft.cities = data.cities;
      draft.careers = data.careers;
    }, { persist: false });
    navigate("programmes");
    return;
  }
  if (action === "export-json") {
    exportJson(state);
    return;
  }
  if (action === "print-summary") {
    printSummary(state);
  }
}

function handleInput(event) {
  const target = event.target;
  if (!(target instanceof HTMLInputElement || target instanceof HTMLSelectElement || target instanceof HTMLTextAreaElement)) {
    return;
  }
  if (!isManagedControl(target)) {
    return;
  }
  if (!isTextEntryControl(target)) {
    return;
  }

  updateFromControl(target, {
    persist: false,
    notify: !(target instanceof HTMLTextAreaElement),
  });
  schedulePersist();
}

function handleChange(event) {
  const target = event.target;
  if (!(target instanceof HTMLInputElement || target instanceof HTMLSelectElement || target instanceof HTMLTextAreaElement)) {
    return;
  }
  if (!isManagedControl(target)) {
    return;
  }

  updateFromControl(target, {
    persist: true,
    notify: !(target instanceof HTMLTextAreaElement),
  });
}

async function init() {
  store.subscribe(render);
  app.addEventListener("click", handleClick);
  app.addEventListener("input", handleInput);
  app.addEventListener("change", handleChange);
  window.addEventListener("hashchange", syncRouteFromHash);
  window.addEventListener("beforeunload", () => store.flushPersist());

  store.setState((draft) => {
    draft.dataStatus = "loading";
  }, { persist: false });

  try {
    const data = await loadAllData();
    store.hydrateData(data);
    syncRouteFromHash();
  } catch (error) {
    console.error(error);
    store.setError(error);
  }
}

init();
