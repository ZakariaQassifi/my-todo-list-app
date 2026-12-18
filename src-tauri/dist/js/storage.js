(function (root) {
  'use strict';

  const utils = (typeof module !== 'undefined' && module.exports)
    ? require('./utils.js')
    : root.TaskApp.utils;

  const STORAGE_KEYS = {
    tasks: 'tasks',
    darkMode: 'darkMode',
    theme: 'theme',
    remindersEnabled: 'remindersEnabled',
    customTags: 'customTags'
  };

  const VALID_PRIORITIES = new Set(['low', 'medium', 'high']);
  const VALID_RECURRENCE = new Set(['none', 'daily', 'weekly', 'monthly']);

  function getTauriInvoke() {
    const invoke = root.__TAURI__ && root.__TAURI__.core && root.__TAURI__.core.invoke;
    return typeof invoke === 'function' ? invoke : null;
  }

  function isTauriRuntime() {
    return Boolean(getTauriInvoke());
  }

  let tauriState = {
    version: 1,
    tasks: [],
    customTags: [],
    settings: {
      theme: null,
      remindersEnabled: false
    }
  };
  let tauriWriteQueue = Promise.resolve();

  function cloneAppData(state) {
    return {
      version: state.version || 1,
      tasks: (state.tasks || []).map((task) => ({
        ...task,
        tags: [...(task.tags || [])],
        subtasks: (task.subtasks || []).map((sub) => ({
          id: String(sub.id ?? ''),
          text: String(sub.text ?? ''),
          done: Boolean(sub.done)
        }))
      })),
      customTags: [...(state.customTags || [])],
      settings: {
        theme: state.settings && (state.settings.theme === 'light' || state.settings.theme === 'dark')
          ? state.settings.theme
          : null,
        remindersEnabled: Boolean(state.settings && state.settings.remindersEnabled)
      }
    };
  }

  function enqueueTauriSave() {
    const invoke = getTauriInvoke();
    if (!invoke) return Promise.resolve();
    const snapshot = cloneAppData(tauriState);
    tauriWriteQueue = tauriWriteQueue
      .catch(() => {})
      .then(() => invoke('save_app_data', { data: snapshot }));
    return tauriWriteQueue;
  }

  async function flushTauriSaves() {
    try {
      await tauriWriteQueue;
    } catch {
      // Surface errors on explicit operations instead of leaving queue rejected
    }
  }

  function normalizeSubtasks(rawSubtasks) {
    if (!Array.isArray(rawSubtasks)) return [];
    return rawSubtasks
      .filter((item) => item && typeof item.text === 'string' && item.text.trim())
      .map((item, idx) => ({
        id: item.id !== undefined ? item.id : `${Date.now()}-${idx}`,
        text: item.text.trim(),
        done: Boolean(item.done)
      }));
  }

  function normalizeTags(rawTags, legacyCategory) {
    const collected = [];
    const seen = new Set();

    const pushTag = (candidate) => {
      const cleaned = utils.normalizeTag(candidate);
      if (!cleaned) return;
      const key = cleaned.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      collected.push(cleaned);
    };

    if (Array.isArray(rawTags)) {
      rawTags.forEach(pushTag);
    }
    if (typeof legacyCategory === 'string') {
      pushTag(legacyCategory);
    }
    return collected;
  }

  function normalizeTask(raw, fallbackId = 1) {
    if (!raw || typeof raw !== 'object') return null;
    const text = typeof raw.text === 'string' ? raw.text.trim() : '';
    if (!text) return null;

    const numericId = Number(raw.id);
    const id = Number.isFinite(numericId) && numericId > 0 ? numericId : fallbackId;

    // Backward compatibility: migrate legacy `deadline` field into `dueDate`
    const dueDate = typeof raw.dueDate === 'string'
      ? raw.dueDate.trim()
      : (typeof raw.deadline === 'string' ? raw.deadline.trim() : '');

    const priority = VALID_PRIORITIES.has(raw.priority) ? raw.priority : 'low';
    const recurrence = VALID_RECURRENCE.has(raw.recurrence) ? raw.recurrence : 'none';

    return {
      id,
      text,
      date: typeof raw.date === 'string' && raw.date.trim()
        ? raw.date.trim()
        : utils.formatCreatedDate(),
      dueDate,
      priority,
      done: Boolean(raw.done),
      starred: Boolean(raw.starred),
      tags: normalizeTags(raw.tags, raw.category),
      note: typeof raw.note === 'string' ? raw.note : '',
      subtasks: normalizeSubtasks(raw.subtasks),
      recurrence,
      notified: Boolean(raw.notified),
      recurrenceSpawned: Boolean(raw.recurrenceSpawned)
    };
  }

  function loadTasks(storage = root.localStorage) {
    try {
      const raw = storage.getItem(STORAGE_KEYS.tasks);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed
        .map((item, idx) => normalizeTask(item, idx + 1))
        .filter(Boolean);
    } catch {
      return [];
    }
  }

  function saveTasks(tasks, storage = root.localStorage) {
    if (isTauriRuntime()) {
      tauriState.tasks = (Array.isArray(tasks) ? tasks : [])
        .map((item, idx) => normalizeTask(item, idx + 1))
        .filter(Boolean);
      return enqueueTauriSave();
    }
    try {
      storage.setItem(STORAGE_KEYS.tasks, JSON.stringify(tasks));
    } catch {
      // Ignore storage quota errors cleanly
    }
  }

  function loadCustomTags(storage = root.localStorage) {
    try {
      const raw = storage.getItem(STORAGE_KEYS.customTags);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? normalizeTags(parsed) : [];
    } catch {
      return [];
    }
  }

  function saveCustomTags(tags, storage = root.localStorage) {
    if (isTauriRuntime()) {
      tauriState.customTags = normalizeTags(tags);
      return enqueueTauriSave();
    }
    try {
      storage.setItem(STORAGE_KEYS.customTags, JSON.stringify(normalizeTags(tags)));
    } catch {
      // Ignore storage quota errors
    }
  }

  function loadSettings(storage = root.localStorage) {
    if (isTauriRuntime()) {
      const theme = tauriState.settings.theme === 'light' || tauriState.settings.theme === 'dark'
        ? tauriState.settings.theme
        : null;
      return {
        theme,
        darkMode: theme === 'dark',
        remindersEnabled: Boolean(tauriState.settings.remindersEnabled)
      };
    }

    let theme = null;
    try {
      const storedTheme = storage.getItem(STORAGE_KEYS.theme);
      if (storedTheme === 'light' || storedTheme === 'dark') {
        theme = storedTheme;
      } else {
        const legacyDark = storage.getItem(STORAGE_KEYS.darkMode);
        if (legacyDark === 'true') theme = 'dark';
        else if (legacyDark === 'false') theme = 'light';
      }
    } catch {
      theme = null;
    }

    let remindersEnabled = false;
    try {
      remindersEnabled = storage.getItem(STORAGE_KEYS.remindersEnabled) === 'true';
    } catch {
      remindersEnabled = false;
    }

    return {
      theme,
      darkMode: theme === 'dark',
      remindersEnabled
    };
  }

  function saveTheme(theme, storage = root.localStorage) {
    const normalized = theme === 'light' || theme === 'dark' ? theme : null;
    if (isTauriRuntime()) {
      tauriState.settings.theme = normalized;
      return enqueueTauriSave();
    }
    try {
      if (normalized) {
        storage.setItem(STORAGE_KEYS.theme, normalized);
        storage.setItem(STORAGE_KEYS.darkMode, String(normalized === 'dark'));
      } else {
        storage.removeItem(STORAGE_KEYS.theme);
        storage.removeItem(STORAGE_KEYS.darkMode);
      }
    } catch {
      // Ignore storage errors
    }
  }

  function saveSetting(key, value, storage = root.localStorage) {
    if (isTauriRuntime()) {
      if (key === STORAGE_KEYS.remindersEnabled) {
        tauriState.settings.remindersEnabled = value === true || value === 'true';
        return enqueueTauriSave();
      }
      return Promise.resolve();
    }
    try {
      storage.setItem(key, String(value));
    } catch {
      // Ignore storage errors
    }
  }

  async function loadAppData(storage = root.localStorage) {
    const invoke = getTauriInvoke();
    if (invoke) {
      const raw = await invoke('load_app_data');
      const loadedTasks = Array.isArray(raw && raw.tasks)
        ? raw.tasks.map((item, idx) => normalizeTask(item, idx + 1)).filter(Boolean)
        : [];
      const loadedTags = Array.isArray(raw && raw.customTags)
        ? normalizeTags(raw.customTags)
        : [];
      const rawTheme = raw && raw.settings ? raw.settings.theme : null;
      const theme = rawTheme === 'light' || rawTheme === 'dark' ? rawTheme : null;
      const remindersEnabled = Boolean(raw && raw.settings && raw.settings.remindersEnabled);

      tauriState = {
        version: (raw && raw.version) || 1,
        tasks: loadedTasks,
        customTags: loadedTags,
        settings: { theme, remindersEnabled }
      };

      return {
        tasks: loadedTasks,
        customTags: loadedTags,
        settings: {
          theme,
          darkMode: theme === 'dark',
          remindersEnabled
        }
      };
    }

    return {
      tasks: loadTasks(storage),
      customTags: loadCustomTags(storage),
      settings: loadSettings(storage)
    };
  }

  async function exportBackupJson(tasks = [], customTags = []) {
    const invoke = getTauriInvoke();
    if (invoke) {
      await flushTauriSaves();
      return await invoke('export_backup_json');
    }
    const payload = buildExportPayload(tasks, customTags);
    return JSON.stringify(payload, null, 2);
  }

  async function importBackupJson(jsonText, existingTasks = [], existingCustomTags = [], storage = root.localStorage) {
    const invoke = getTauriInvoke();
    if (invoke) {
      await flushTauriSaves();
      const result = await invoke('import_backup_json', { jsonStr: jsonText });
      const data = result && result.data ? result.data : {};
      const nextTasks = Array.isArray(data.tasks)
        ? data.tasks.map((item, idx) => normalizeTask(item, idx + 1)).filter(Boolean)
        : [];
      const nextTags = Array.isArray(data.customTags)
        ? normalizeTags(data.customTags)
        : [];
      const rawTheme = data.settings ? data.settings.theme : tauriState.settings.theme;
      const theme = rawTheme === 'light' || rawTheme === 'dark' ? rawTheme : null;
      const remindersEnabled = Boolean(
        data.settings ? data.settings.remindersEnabled : tauriState.settings.remindersEnabled
      );

      tauriState = {
        version: data.version || 1,
        tasks: nextTasks,
        customTags: nextTags,
        settings: { theme, remindersEnabled }
      };

      return {
        tasks: nextTasks,
        customTags: nextTags,
        importedCount: Number(result && result.importedCount) || 0
      };
    }

    const { tasks: importedTasks, customTags: importedTags } = parseImportPayload(jsonText, existingTasks);
    if (importedTasks.length === 0) {
      throw new Error('No valid tasks found in the selected file.');
    }

    const mergedTasks = existingTasks.concat(importedTasks);
    const mergedTags = normalizeTags([...(existingCustomTags || []), ...importedTags]);
    saveTasks(mergedTasks, storage);
    saveCustomTags(mergedTags, storage);

    return {
      tasks: mergedTasks,
      customTags: mergedTags,
      importedCount: importedTasks.length
    };
  }

  function buildExportPayload(tasks, customTags = []) {
    return {
      app: 'My To Do List',
      version: 2,
      exportedAt: new Date().toISOString(),
      customTags: normalizeTags(customTags),
      tasks: tasks.map((t) => normalizeTask(t, t.id)).filter(Boolean)
    };
  }

  function parseImportPayload(jsonText, existingTasks = []) {
    let parsed;
    try {
      parsed = JSON.parse(jsonText);
    } catch {
      throw new Error('Invalid JSON file. Please select a valid task backup.');
    }

    const rawList = Array.isArray(parsed)
      ? parsed
      : (parsed && Array.isArray(parsed.tasks) ? parsed.tasks : null);

    if (!rawList) {
      throw new Error('JSON must contain a tasks array or a My To Do List backup object.');
    }

    let nextId = existingTasks.length
      ? Math.max(...existingTasks.map((t) => Number(t.id) || 0)) + 1
      : 1;

    const usedIds = new Set(existingTasks.map((t) => t.id));
    const importedTasks = [];

    for (const item of rawList) {
      const normalized = normalizeTask(item, nextId);
      if (!normalized) continue;
      if (usedIds.has(normalized.id)) {
        normalized.id = nextId++;
      } else {
        nextId = Math.max(nextId, normalized.id + 1);
      }
      usedIds.add(normalized.id);
      importedTasks.push(normalized);
    }

    const importedTags = parsed && Array.isArray(parsed.customTags)
      ? normalizeTags(parsed.customTags)
      : [];

    return {
      tasks: importedTasks,
      customTags: importedTags
    };
  }

  const api = {
    STORAGE_KEYS,
    isTauriRuntime,
    normalizeTask,
    loadAppData,
    loadTasks,
    saveTasks,
    loadCustomTags,
    saveCustomTags,
    loadSettings,
    saveSetting,
    saveTheme,
    buildExportPayload,
    parseImportPayload,
    exportBackupJson,
    importBackupJson
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.TaskApp = root.TaskApp || {};
    root.TaskApp.storage = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
