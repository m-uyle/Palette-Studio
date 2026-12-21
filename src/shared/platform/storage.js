const STORAGE_PROBE_KEY = "__ps_storage_probe__";
const fallbackStorage = new Map();

const getLocalStorage = () => {
  try {
    if (typeof window === "undefined" || !window.localStorage) {
      return null;
    }
    window.localStorage.setItem(STORAGE_PROBE_KEY, "1");
    window.localStorage.removeItem(STORAGE_PROBE_KEY);
    return window.localStorage;
  } catch {
    return null;
  }
};

const localStore = getLocalStorage();

const get = (key, defaultValue = null) => {
  const k = String(key);
  if (fallbackStorage.has(k)) {
    return fallbackStorage.get(k);
  }
  if (!localStore) {
    return defaultValue;
  }
  try {
    return localStore.getItem(k) ?? defaultValue;
  } catch {
    return defaultValue;
  }
};

const getJSON = (key, defaultValue = null) => {
  const val = get(key, null);
  if (val === null) {
    return defaultValue;
  }
  try {
    return JSON.parse(val);
  } catch {
    return defaultValue;
  }
};

const set = (key, value) => {
  const k = String(key);
  const v = String(value);
  if (localStore) {
    try {
      localStore.setItem(k, v);
      fallbackStorage.delete(k);
      return true;
    } catch {
      // Fall back to in-memory storage on quota or security errors
    }
  }
  fallbackStorage.set(k, v);
  return true;
};

const setJSON = (key, value) => {
  let str;
  try {
    str = JSON.stringify(value);
  } catch {
    return false;
  }
  if (str === undefined) {
    return false;
  }
  return set(key, str);
};

export const storageService = {
  get,
  getJSON,
  set,
  setJSON,
};
