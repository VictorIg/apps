import { deriveFilteredProgrammes, getDefaultFilters, getDefaultPreferences, normalizeFilters, normalizePreferences } from "./filters.js";

const STORAGE_KEY = "uni-decision-app-v1";

function createBaseState() {
  return {
    route: "dashboard",
    dataStatus: "idle",
    error: null,
    preferences: getDefaultPreferences(),
    filters: getDefaultFilters(),
    allProgrammes: [],
    institutions: [],
    cities: [],
    careers: [],
    filteredProgrammes: [],
    shortlist: [],
    compareList: [],
    programmeNotes: {},
    plannerData: {},
    careerFlags: {},
    ui: {
      detailProgrammeId: null,
    },
  };
}

function cloneMutableState(state) {
  return {
    ...state,
    preferences: structuredClone(state.preferences),
    filters: structuredClone(state.filters),
    shortlist: [...state.shortlist],
    compareList: [...state.compareList],
    programmeNotes: structuredClone(state.programmeNotes),
    plannerData: structuredClone(state.plannerData),
    careerFlags: structuredClone(state.careerFlags),
    ui: { ...state.ui },
    allProgrammes: state.allProgrammes,
    institutions: state.institutions,
    cities: state.cities,
    careers: state.careers,
    filteredProgrammes: state.filteredProgrammes,
  };
}

function getSerializableState(state) {
  return {
    route: state.route,
    preferences: state.preferences,
    filters: state.filters,
    shortlist: state.shortlist,
    compareList: state.compareList,
    programmeNotes: state.programmeNotes,
    plannerData: state.plannerData,
    careerFlags: state.careerFlags,
  };
}

function restorePersistedState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return {};
    }
    const parsed = JSON.parse(raw);
    return {
      ...parsed,
      preferences: normalizePreferences(parsed.preferences),
      filters: normalizeFilters(parsed.filters),
    };
  } catch (error) {
    console.warn("Failed to restore saved state", error);
    return {};
  }
}

function persistState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(getSerializableState(state)));
  } catch (error) {
    console.warn("Failed to persist state", error);
  }
}

function recomputeDerivedState(state) {
  if (!state.allProgrammes.length) {
    state.filteredProgrammes = [];
    return;
  }
  state.filteredProgrammes = deriveFilteredProgrammes(
    state.allProgrammes,
    state.preferences,
    state.filters,
    state.shortlist
  );
  state.compareList = state.compareList.filter((id) => state.allProgrammes.some((programme) => programme.id === id)).slice(0, 5);
  state.shortlist = state.shortlist.filter((id) => state.allProgrammes.some((programme) => programme.id === id));
}

export function clearPersistedState() {
  localStorage.removeItem(STORAGE_KEY);
}

export function createStore() {
  let state = {
    ...createBaseState(),
    ...restorePersistedState(),
  };
  const listeners = new Set();

  function notify() {
    listeners.forEach((listener) => listener(state));
  }

  function setState(updater, options = { persist: true, notify: true }) {
    const draft = cloneMutableState(state);
    updater(draft);
    recomputeDerivedState(draft);
    state = draft;
    if (options.persist !== false) {
      persistState(state);
    }
    if (options.notify !== false) {
      notify();
    }
  }

  function hydrateData(data) {
    setState((draft) => {
      draft.dataStatus = "ready";
      draft.error = null;
      draft.allProgrammes = data.programmes;
      draft.institutions = data.institutions;
      draft.cities = data.cities;
      draft.careers = data.careers;
    }, { persist: false });
  }

  function setError(error) {
    setState((draft) => {
      draft.dataStatus = "error";
      draft.error = {
        message: error.message,
        details: error.details ?? [String(error)],
      };
    }, { persist: false });
  }

  function flushPersist() {
    persistState(state);
  }

  function resetState() {
    clearPersistedState();
    state = createBaseState();
    notify();
  }

  recomputeDerivedState(state);

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    setState,
    hydrateData,
    setError,
    flushPersist,
    resetState,
  };
}
