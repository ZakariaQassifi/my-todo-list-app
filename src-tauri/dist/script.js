(function () {
  'use strict';

  const { utils, dates, storage, notifications, render } = window.TaskApp;

  const VIEW_TITLES = {
    all: 'Inbox',
    starred: 'Starred',
    active: 'Active',
    done: 'Completed',
    today: 'Today',
    upcoming: 'Upcoming',
    overdue: 'Overdue'
  };

  const darkSchemeMql = window.matchMedia('(prefers-color-scheme: dark)');
  const reducedMotionMql = window.matchMedia('(prefers-reduced-motion: reduce)');

  let tasks = [];
  let customTags = [];
  let nextId = 1;
  let currentFilter = 'all';
  let currentTagFilter = 'all';
  let themePreference = null; // null = follow system, 'light', or 'dark'
  let remindersEnabled = false;
  let newTaskTags = [];
  let newTaskSubtasks = [];
  let newTaskStarred = false;
  let editingTaskId = null;
  let editingTags = [];
  let pendingCompletionRenderTimer = null;

  const els = {
    sidebarToggleBtn: document.getElementById('sidebar-toggle-btn'),
    sidebarEl: document.getElementById('sidebar'),
    sidebarBackdrop: document.getElementById('sidebar-backdrop'),
    sidebarMobileClose: document.getElementById('sidebar-mobile-close'),
    mobileFab: document.getElementById('mobile-fab'),
    bnavTasks: document.getElementById('bnav-tasks'),
    bnavCategories: document.getElementById('bnav-categories'),
    bnavCompleted: document.getElementById('bnav-completed'),
    bnavSettings: document.getElementById('bnav-settings'),
    mobileSearchBtn: document.getElementById('mobile-search-btn'),
    mobileSearchBar: document.getElementById('mobile-search-bar'),
    mobileSearchInput: document.getElementById('mobile-search-input'),
    mobileSearchClose: document.getElementById('mobile-search-close'),
    searchInput: document.getElementById('search-input'),
    viewTitle: document.getElementById('view-title'),
    stats: document.getElementById('stats'),
    headerProgressLabel: document.getElementById('header-progress-label'),
    headerProgressFraction: document.getElementById('header-progress-fraction'),
    headerProgressRing: document.getElementById('header-progress-ring'),
    headerProgressPct: document.getElementById('header-progress-pct'),
    headerLinearFill: document.getElementById('header-linear-fill'),
    categoryBar: document.getElementById('category-filter-bar'),
    taskList: document.getElementById('task-list'),
    completedSection: document.getElementById('completed-section'),
    completedList: document.getElementById('completed-list'),
    completedCount: document.getElementById('completed-count'),
    emptyState: document.getElementById('empty-state'),
    addTrigger: document.getElementById('add-trigger'),
    addTaskDialog: document.getElementById('add-task-dialog'),
    addSheetCloseBtn: document.getElementById('add-sheet-close-btn'),
    newTaskStarBtn: document.getElementById('new-task-star-btn'),
    inputArea: document.getElementById('input-area'),
    taskInput: document.getElementById('task-input'),
    taskDueDate: document.getElementById('task-due-date'),
    taskDueTime: document.getElementById('task-due-time'),
    taskPriority: document.getElementById('task-priority'),
    taskRecurrence: document.getElementById('task-recurrence'),
    taskNoteInput: document.getElementById('task-note-input'),
    newTagChips: document.getElementById('new-tag-chips'),
    newCustomTag: document.getElementById('new-custom-tag'),
    addNewTagBtn: document.getElementById('add-new-tag-btn'),
    newTaskSubtaskList: document.getElementById('new-task-subtask-list'),
    newTaskSubtaskCount: document.getElementById('new-task-subtask-count'),
    newTaskSubtaskInput: document.getElementById('new-task-subtask-input'),
    addNewTaskSubtaskBtn: document.getElementById('add-new-task-subtask-btn'),
    cancelAddBtn: document.getElementById('cancel-add-btn'),
    confirmAddBtn: document.getElementById('confirm-add-btn'),
    categoriesDialog: document.getElementById('categories-dialog'),
    categoriesCloseBtn: document.getElementById('categories-close-btn'),
    categoriesSheetBody: document.getElementById('categories-sheet-body'),
    themeToggleBtn: document.getElementById('theme-toggle-btn'),
    topbarAddBtn: document.getElementById('topbar-add-btn'),
    remindersToggleBtn: document.getElementById('reminders-toggle-btn'),
    settingsBtn: document.getElementById('settings-btn'),
    // Task Details Drawer
    taskModal: document.getElementById('task-modal'),
    modalCloseBtn: document.getElementById('modal-close-btn'),
    modalCancelBtn: document.getElementById('modal-cancel-btn'),
    modalSaveBtn: document.getElementById('modal-save-btn'),
    modalDeleteBtn: document.getElementById('modal-delete-btn'),
    drawerCompleteBtn: document.getElementById('drawer-complete-btn'),
    drawerStarBtn: document.getElementById('drawer-star-btn'),
    drawerCreatedMeta: document.getElementById('drawer-created-meta'),
    editTaskText: document.getElementById('edit-task-text'),
    editTaskDate: document.getElementById('edit-task-date'),
    editTaskTime: document.getElementById('edit-task-time'),
    editTaskPriority: document.getElementById('edit-task-priority'),
    editTaskRecurrence: document.getElementById('edit-task-recurrence'),
    editTagChips: document.getElementById('edit-tag-chips'),
    editCustomTag: document.getElementById('edit-custom-tag'),
    addEditTagBtn: document.getElementById('add-edit-tag-btn'),
    editTaskNote: document.getElementById('edit-task-note'),
    editNotePreview: document.getElementById('edit-note-preview'),
    noteTabWrite: document.getElementById('note-tab-write'),
    noteTabPreview: document.getElementById('note-tab-preview'),
    modalSubtaskProgress: document.getElementById('modal-subtask-progress'),
    modalSubtaskBar: document.getElementById('modal-subtask-bar'),
    modalSubtaskList: document.getElementById('modal-subtask-list'),
    newSubtaskInput: document.getElementById('new-subtask-input'),
    addSubtaskBtn: document.getElementById('add-subtask-btn'),
    // Settings Dialog
    settingsDialog: document.getElementById('settings-dialog'),
    settingsCloseBtn: document.getElementById('settings-close-btn'),
    themeStatusText: document.getElementById('theme-status-text'),
    settingsRemindersToggle: document.getElementById('settings-reminders-toggle'),
    notificationStatusText: document.getElementById('notification-status-text'),
    testNotificationBtn: document.getElementById('test-notification-btn'),
    exportJsonBtn: document.getElementById('export-json-btn'),
    importJsonBtn: document.getElementById('import-json-btn'),
    importJsonInput: document.getElementById('import-json-input')
  };

  /* Sidebar / off-canvas drawer / mobile search state */
  let sidebarCollapsed = false;
  let mobileDrawerOpen = false;
  let mobileSearchOpen = false;

  function isMobileWidth() {
    return window.matchMedia('(max-width: 767px)').matches;
  }

  function syncSidebarToggle() {
    if (!els.sidebarToggleBtn) return;
    const expanded = !sidebarCollapsed || mobileDrawerOpen;
    els.sidebarToggleBtn.setAttribute('aria-expanded', String(expanded));

    const icon = els.sidebarToggleBtn.querySelector('.fa-bars, .fa-xmark');
    if (icon) {
      icon.className = mobileDrawerOpen ? 'fa-solid fa-xmark' : 'fa-solid fa-bars';
    }
  }

  function setSidebarCollapsed(collapsed) {
    sidebarCollapsed = Boolean(collapsed);
    if (isMobileWidth()) {
      sidebarCollapsed = false;
    }
    els.sidebarEl.classList.toggle('is-collapsed', sidebarCollapsed);
    syncSidebarToggle();
  }

  function setMobileDrawer(open) {
    const want = Boolean(open) && isMobileWidth();
    if (want === mobileDrawerOpen) return;
    mobileDrawerOpen = want;

    els.sidebarEl.classList.toggle('is-open', mobileDrawerOpen);
    els.sidebarBackdrop.classList.toggle('is-open', mobileDrawerOpen);
    setMobileSearch(false);
    syncSidebarToggle();
    document.body.classList.toggle('is-drawer-locked', mobileDrawerOpen);
  }

  function setMobileSearch(open) {
    const want = Boolean(open);
    if (want === mobileSearchOpen) return;
    mobileSearchOpen = want;

    els.mobileSearchBar.toggleAttribute('hidden', !want);
    els.mobileSearchBtn.setAttribute('aria-expanded', String(want));

    if (want) {
      els.mobileSearchInput.value = els.searchInput.value;
      els.mobileSearchInput.focus();
    }
  }

  /* ========================================================================
     Top-Layer Animated Dialog / Drawer Helpers
     ======================================================================== */
  let supportsDisplayTransition;
  function canTransitionDisplay() {
    if (supportsDisplayTransition !== undefined) return supportsDisplayTransition;
    if (!window.CSS?.supports?.('transition-behavior', 'allow-discrete') || !document.body) {
      return false;
    }
    const probe = document.createElement('div');
    probe.style.cssText = 'transition: display 1s allow-discrete !important; display: block;';
    document.body.appendChild(probe);
    getComputedStyle(probe).display;
    probe.style.display = 'none';
    supportsDisplayTransition = getComputedStyle(probe).display === 'block';
    probe.remove();
    return supportsDisplayTransition;
  }

  function supportsTopLayerExit() {
    return window.CSS?.supports?.('overlay', 'auto') && canTransitionDisplay();
  }

  function openDialogAnimated(dialog) {
    if (!dialog) return;
    dialog.removeAttribute('data-closing');
    if (!dialog.open) {
      dialog.showModal();
    }
  }

  async function closeDialogAnimated(dialog) {
    if (!dialog || !dialog.open) return;
    if (dialog.hasAttribute('data-closing')) return;

    if (!supportsTopLayerExit() && !reducedMotionMql.matches) {
      dialog.setAttribute('data-closing', '');
      const animations = typeof dialog.getAnimations === 'function'
        ? dialog.getAnimations({ subtree: true })
        : [];
      if (animations.length > 0) {
        await Promise.race([
          Promise.allSettled(animations.map((a) => a.finished)),
          new Promise((resolve) => setTimeout(resolve, 600))
        ]);
      }
      if (!dialog.hasAttribute('data-closing')) return;
      dialog.removeAttribute('data-closing');
    }

    if (dialog.open) {
      dialog.close();
    }
  }

  /* ========================================================================
     Theme Management (Light / Dark / System)
     ======================================================================== */
  function getSystemTheme() {
    return darkSchemeMql.matches ? 'dark' : 'light';
  }

  function getResolvedTheme() {
    return themePreference || getSystemTheme();
  }

  function applyTheme(preference) {
    themePreference = preference === 'light' || preference === 'dark' ? preference : null;
    const meta = document.querySelector('meta[name="color-scheme"]');

    if (themePreference) {
      document.documentElement.dataset.theme = themePreference;
      if (meta) meta.content = themePreference;
    } else {
      delete document.documentElement.dataset.theme;
      if (meta) meta.content = 'light dark';
    }

    const resolved = getResolvedTheme();
    const nextLabel = resolved === 'dark' ? 'Switch to light theme' : 'Switch to dark theme';
    els.themeToggleBtn.title = nextLabel;
    els.themeToggleBtn.setAttribute('aria-label', nextLabel);

    const activeChoice = themePreference || 'system';
    document.querySelectorAll('[data-theme-choice]').forEach((btn) => {
      const selected = btn.dataset.themeChoice === activeChoice;
      btn.classList.toggle('active', selected);
      btn.setAttribute('aria-pressed', String(selected));
    });

    if (els.themeStatusText) {
      els.themeStatusText.textContent = themePreference
        ? `Pinned to ${themePreference} theme.`
        : `Following system preference (currently ${getSystemTheme()}).`;
    }
  }

  function toggleThemeQuick() {
    const target = getResolvedTheme() === 'dark' ? 'light' : 'dark';
    const nextPref = target === getSystemTheme() ? null : target;
    storage.saveTheme(nextPref);
    applyTheme(nextPref);
  }

  function setExplicitTheme(choice) {
    const nextPref = choice === 'light' || choice === 'dark' ? choice : null;
    storage.saveTheme(nextPref);
    applyTheme(nextPref);
  }

  /* ========================================================================
     State & Rendering
     ======================================================================== */
  function recomputeNextId() {
    nextId = tasks.length
      ? Math.max(...tasks.map((t) => Number(t.id) || 0)) + 1
      : 1;
  }

  function cloneTasksSnapshot() {
    return tasks.map((task) => ({
      ...task,
      tags: [...(task.tags || [])],
      subtasks: (task.subtasks || []).map((sub) => ({ ...sub }))
    }));
  }

  function restoreSnapshot(tasksSnapshot, nextIdSnapshot, label = 'Action undone.') {
    if (pendingCompletionRenderTimer) {
      clearTimeout(pendingCompletionRenderTimer);
      pendingCompletionRenderTimer = null;
    }
    tasks = tasksSnapshot.map((item, idx) => storage.normalizeTask(item, idx + 1)).filter(Boolean);
    nextId = nextIdSnapshot;
    persistAndRender();
    notifications.showToast(label, { duration: 3000 });
  }

  function persistAndRender() {
    storage.saveTasks(tasks);
    storage.saveCustomTags(customTags);
    renderApp();
  }

  function updateSidebarCounts(counts) {
    document.getElementById('count-all').textContent = counts.all;
    document.getElementById('count-starred').textContent = counts.starred;
    document.getElementById('count-active').textContent = counts.active;
    document.getElementById('count-done').textContent = counts.done;
    document.getElementById('count-today').textContent = counts.today;
    document.getElementById('count-upcoming').textContent = counts.upcoming;

    const overdueCountEl = document.getElementById('count-overdue');
    overdueCountEl.textContent = counts.overdue;
    overdueCountEl.classList.toggle('has-alert', counts.overdue > 0);
  }

  function updateHeaderProgress(counts) {
    const isTodayView = currentFilter === 'today';
    const doneCount = isTodayView ? counts.todayDone : counts.done;
    const totalCount = isTodayView ? counts.todayTotal : counts.all;
    const pct = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;

    els.headerProgressLabel.textContent = isTodayView ? 'Today' : 'Overall';
    els.headerProgressFraction.textContent = `${doneCount}/${totalCount} done`;
    els.headerProgressPct.textContent = `${pct}%`;

    els.headerProgressRing.setAttribute('value', String(pct));
    els.headerProgressRing.value = pct;
    els.headerProgressRing.setAttribute('aria-valuetext', `${pct}% completed (${doneCount} of ${totalCount})`);
    els.headerProgressRing.style.setProperty('--value', String(pct));

    els.headerLinearFill.style.width = `${pct}%`;
    els.headerLinearFill.classList.toggle('is-complete', totalCount > 0 && pct === 100);
  }

  function renderApp() {
    const now = new Date();
    const counts = render.computeCounts(tasks, now);
    updateSidebarCounts(counts);
    updateHeaderProgress(counts);

    render.renderCategoryBar(els.categoryBar, tasks, customTags, currentTagFilter);

    const searchQuery = els.searchInput.value;
    const filtered = render.filterTasks(tasks, {
      filter: currentFilter,
      tagFilter: currentTagFilter,
      searchQuery,
      now
    });

    els.stats.textContent = `${filtered.length} ${filtered.length === 1 ? 'Task' : 'Tasks'}`;

    const canReorder = !String(searchQuery).trim() && currentTagFilter === 'all' && currentFilter !== 'done';
    render.renderTaskList(els.taskList, els.emptyState, filtered, searchQuery, now, {
      filter: currentFilter,
      tagFilter: currentTagFilter,
      hasAnyTasks: tasks.length > 0,
      draggable: canReorder,
      completedListEl: els.completedList,
      completedSectionEl: els.completedSection,
      completedCountEl: els.completedCount
    });

    const allTags = render.collectAllTags(tasks, customTags);
    render.renderTagChips(els.newTagChips, allTags, newTaskTags);
    syncBottomNav();
  }

  function syncBottomNav() {
    const items = [
      { key: 'tasks', el: els.bnavTasks },
      { key: 'categories', el: els.bnavCategories },
      { key: 'completed', el: els.bnavCompleted },
      { key: 'settings', el: els.bnavSettings }
    ];

    let activeKey = 'tasks';
    if (els.settingsDialog && els.settingsDialog.open && !els.settingsDialog.hasAttribute('data-closing')) {
      activeKey = 'settings';
    } else if (els.categoriesDialog && els.categoriesDialog.open && !els.categoriesDialog.hasAttribute('data-closing')) {
      activeKey = 'categories';
    } else if (currentFilter === 'done') {
      activeKey = 'completed';
    } else if (currentTagFilter !== 'all') {
      activeKey = 'categories';
    }

    for (const item of items) {
      if (!item.el) continue;
      const isActive = item.key === activeKey;
      item.el.classList.toggle('active', isActive);
      if (isActive && (item.key === 'tasks' || item.key === 'completed' || item.key === 'categories')) {
        item.el.setAttribute('aria-current', 'page');
      } else {
        item.el.removeAttribute('aria-current');
      }
    }
  }

  function setFilter(filterType) {
    if (!VIEW_TITLES[filterType]) return;
    setMobileDrawer(false);
    currentFilter = filterType;

    document.querySelectorAll('.nav-item').forEach((item) => {
      item.classList.toggle('active', item.dataset.filter === filterType);
    });

    els.viewTitle.textContent = VIEW_TITLES[filterType];

    if (els.addTrigger) {
      els.addTrigger.style.display = filterType !== 'done' ? 'flex' : 'none';
    }

    renderApp();
  }

  function syncNewTaskStarBtn() {
    if (!els.newTaskStarBtn) return;
    els.newTaskStarBtn.classList.toggle('is-starred', newTaskStarred);
    els.newTaskStarBtn.setAttribute('aria-pressed', String(newTaskStarred));
    els.newTaskStarBtn.title = newTaskStarred ? 'Remove star' : 'Star task';
  }

  function resetNewTaskForm() {
    els.taskInput.value = '';
    els.taskDueDate.value = currentFilter === 'today' ? dates.toLocalDateKey(new Date()) : '';
    els.taskDueTime.value = '';
    els.taskPriority.value = 'low';
    els.taskRecurrence.value = 'none';
    els.taskNoteInput.value = '';
    els.newCustomTag.value = '';
    if (els.newTaskSubtaskInput) els.newTaskSubtaskInput.value = '';
    newTaskTags = currentTagFilter !== 'all' ? [currentTagFilter] : [];
    newTaskSubtasks = [];
    newTaskStarred = currentFilter === 'starred';
    syncNewTaskStarBtn();
    render.renderNewTaskSubtasks(els.newTaskSubtaskList, els.newTaskSubtaskCount, newTaskSubtasks);
  }

  function showInput() {
    resetNewTaskForm();
    const allTags = render.collectAllTags(tasks, customTags);
    render.renderTagChips(els.newTagChips, allTags, newTaskTags);
    openDialogAnimated(els.addTaskDialog);
    requestAnimationFrame(() => {
      if (els.taskInput) els.taskInput.focus();
    });
  }

  function hideInput() {
    closeDialogAnimated(els.addTaskDialog);
  }

  function addNewTaskSubtask() {
    if (!els.newTaskSubtaskInput) return;
    const text = els.newTaskSubtaskInput.value.trim();
    if (!text) return;

    newTaskSubtasks.push({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      text,
      done: false
    });
    els.newTaskSubtaskInput.value = '';
    render.renderNewTaskSubtasks(els.newTaskSubtaskList, els.newTaskSubtaskCount, newTaskSubtasks);
    els.newTaskSubtaskInput.focus();
  }

  function openCategoriesSheet() {
    const counts = render.computeCounts(tasks, new Date());
    render.renderCategoriesSheet(els.categoriesSheetBody, {
      tasks,
      customTags,
      currentFilter,
      currentTagFilter,
      counts
    });
    openDialogAnimated(els.categoriesDialog);
    syncBottomNav();
  }

  function addTagToSelection(rawTag, targetList) {
    const cleaned = utils.normalizeTag(rawTag);
    if (!cleaned) return false;

    const lower = cleaned.toLowerCase();
    const existsInCustom = customTags.some((t) => t.toLowerCase() === lower);
    const existsInPresets = utils.PRESET_TAGS.some((t) => t.toLowerCase() === lower);
    if (!existsInCustom && !existsInPresets) {
      customTags.push(cleaned);
      storage.saveCustomTags(customTags);
    }

    if (!targetList.some((t) => t.toLowerCase() === lower)) {
      targetList.push(cleaned);
    }
    return true;
  }

  function toggleTagInSelection(tag, targetList) {
    const idx = targetList.findIndex((t) => t.toLowerCase() === tag.toLowerCase());
    if (idx >= 0) {
      targetList.splice(idx, 1);
    } else {
      targetList.push(tag);
    }
  }

  function addTask() {
    const text = els.taskInput.value.trim();
    if (!text) {
      els.taskInput.focus();
      return;
    }

    let dueDate = dates.combineDueDate(els.taskDueDate.value, els.taskDueTime.value);
    if (!dueDate && currentFilter === 'today') {
      dueDate = dates.toLocalDateKey(new Date());
    }

    const newTask = storage.normalizeTask(
      {
        id: nextId++,
        text,
        date: utils.formatCreatedDate(),
        dueDate,
        priority: els.taskPriority.value,
        done: false,
        starred: newTaskStarred || currentFilter === 'starred',
        tags: [...newTaskTags],
        note: els.taskNoteInput.value.trim(),
        subtasks: newTaskSubtasks.map((sub) => ({ ...sub })),
        recurrence: els.taskRecurrence.value,
        notified: false,
        recurrenceSpawned: false
      },
      nextId
    );

    tasks.push(newTask);
    hideInput();
    persistAndRender();
    notifications.showToast('Task added.');

    notifications.checkDueTaskReminders(tasks, {
      enabled: remindersEnabled,
      onTaskNotified: () => storage.saveTasks(tasks)
    });
  }

  function toggleTask(id, rowEl = null) {
    const task = tasks.find((t) => t.id === id);
    if (!task) return;

    const snapshotTasks = cloneTasksSnapshot();
    const snapshotNextId = nextId;

    task.done = !task.done;
    let spawnedLabel = '';

    // Spawn next occurrence when completing a recurring task for the first time
    if (task.done && task.recurrence && task.recurrence !== 'none' && !task.recurrenceSpawned) {
      const nextDueDate = dates.computeNextDueDate(task.dueDate, task.recurrence);
      const nextSubtasks = (task.subtasks || []).map((sub, idx) => ({
        id: `${Date.now()}-${idx}`,
        text: sub.text,
        done: false
      }));

      const nextTask = storage.normalizeTask(
        {
          id: nextId++,
          text: task.text,
          date: utils.formatCreatedDate(),
          dueDate: nextDueDate,
          priority: task.priority,
          done: false,
          starred: task.starred,
          tags: [...(task.tags || [])],
          note: task.note,
          subtasks: nextSubtasks,
          recurrence: task.recurrence,
          notified: false,
          recurrenceSpawned: false
        },
        nextId
      );

      task.recurrenceSpawned = true;
      tasks.push(nextTask);
      const formatted = nextDueDate ? ` (${dates.formatDueLabel(nextDueDate)})` : '';
      spawnedLabel = ` Next ${task.recurrence} task scheduled${formatted}.`;
    }

    storage.saveTasks(tasks);

    // Sync open drawer controls if editing this task
    if (editingTaskId === id && els.taskModal.open) {
      syncDrawerActionStates(task);
    }

    const now = new Date();
    const counts = render.computeCounts(tasks, now);
    updateSidebarCounts(counts);
    updateHeaderProgress(counts);

    const statusMsg = task.done
      ? `Completed "${truncateText(task.text, 34)}".${spawnedLabel}`
      : `Marked "${truncateText(task.text, 34)}" as active.`;

    notifications.showToast(statusMsg, {
      actionLabel: 'Undo',
      duration: 5000,
      onAction: () => restoreSnapshot(snapshotTasks, snapshotNextId, 'Completion undone.')
    });

    if (rowEl && !reducedMotionMql.matches) {
      const textEl = rowEl.querySelector('.task-text');
      if (textEl) textEl.classList.toggle('done', task.done);
      rowEl.classList.toggle('is-done', task.done);
      if (task.done) {
        rowEl.classList.add('is-just-checked');
      }

      if (pendingCompletionRenderTimer) {
        clearTimeout(pendingCompletionRenderTimer);
      }

      setTimeout(() => {
        if (rowEl.isConnected) rowEl.classList.add('is-leaving');
      }, 260);

      pendingCompletionRenderTimer = setTimeout(() => {
        pendingCompletionRenderTimer = null;
        renderApp();
      }, 450);
    } else {
      renderApp();
    }
  }

  function toggleStar(id, buttonEl = null) {
    const task = tasks.find((t) => t.id === id);
    if (!task) return;

    task.starred = !task.starred;
    storage.saveTasks(tasks);

    const now = new Date();
    updateSidebarCounts(render.computeCounts(tasks, now));

    if (editingTaskId === id && els.taskModal.open) {
      syncDrawerActionStates(task);
    }

    if (buttonEl && currentFilter !== 'starred') {
      buttonEl.classList.toggle('is-starred', task.starred);
      buttonEl.setAttribute('aria-pressed', String(task.starred));
      buttonEl.title = task.starred ? 'Remove from Starred' : 'Add to Starred';
      const row = buttonEl.closest('.task-item');
      if (row) row.classList.toggle('is-starred', task.starred);

      if (task.starred && !reducedMotionMql.matches) {
        buttonEl.classList.remove('is-just-starred');
        void buttonEl.offsetWidth;
        buttonEl.classList.add('is-just-starred');
      }
      return;
    }

    renderApp();
  }

  function deleteTask(id) {
    const target = tasks.find((t) => t.id === id);
    if (!target) return;

    const snapshotTasks = cloneTasksSnapshot();
    const snapshotNextId = nextId;
    const deletedTitle = truncateText(target.text, 34);

    tasks = tasks.filter((t) => t.id !== id);
    if (editingTaskId === id && els.taskModal.open) {
      closeDialogAnimated(els.taskModal);
    }
    persistAndRender();

    notifications.showToast(`Deleted "${deletedTitle}".`, {
      actionLabel: 'Undo',
      duration: 5000,
      onAction: () => restoreSnapshot(snapshotTasks, snapshotNextId, 'Task restored.')
    });
  }

  function truncateText(str, maxLen) {
    const s = String(str || '').trim();
    if (s.length <= maxLen) return s;
    return `${s.slice(0, maxLen - 1)}…`;
  }

  /* ========================================================================
     Details Drawer
     ======================================================================== */
  function setNoteMode(mode) {
    const isPreview = mode === 'preview';
    els.noteTabWrite.classList.toggle('active', !isPreview);
    els.noteTabWrite.setAttribute('aria-selected', String(!isPreview));
    els.noteTabPreview.classList.toggle('active', isPreview);
    els.noteTabPreview.setAttribute('aria-selected', String(isPreview));

    els.editTaskNote.hidden = isPreview;
    els.editNotePreview.hidden = !isPreview;
    if (isPreview) {
      els.editNotePreview.innerHTML = utils.renderMarkdownLite(els.editTaskNote.value);
    }
  }

  function syncDrawerActionStates(task) {
    if (!task) return;
    els.drawerCompleteBtn.classList.toggle('is-done', task.done);
    els.drawerCompleteBtn.setAttribute('aria-pressed', String(task.done));
    els.drawerCompleteBtn.innerHTML = task.done
      ? '<i class="fa-solid fa-circle-check" aria-hidden="true"></i><span>Completed</span>'
      : '<i class="fa-regular fa-circle-check" aria-hidden="true"></i><span>Mark complete</span>';

    els.drawerStarBtn.classList.toggle('is-starred', Boolean(task.starred));
    els.drawerStarBtn.setAttribute('aria-pressed', String(Boolean(task.starred)));
    els.drawerStarBtn.title = task.starred ? 'Remove from Starred' : 'Add to Starred';
  }

  function openTaskDrawer(id) {
    const task = tasks.find((t) => t.id === id);
    if (!task) return;

    editingTaskId = id;
    editingTags = [...(task.tags || [])];

    const { date, time } = dates.splitDueDate(task.dueDate);
    els.editTaskText.value = task.text;
    els.editTaskDate.value = date;
    els.editTaskTime.value = time;
    els.editTaskPriority.value = task.priority;
    els.editTaskRecurrence.value = task.recurrence || 'none';
    els.editTaskNote.value = task.note || '';
    els.editCustomTag.value = '';
    els.newSubtaskInput.value = '';
    els.drawerCreatedMeta.textContent = `Created ${task.date}`;

    syncDrawerActionStates(task);
    setNoteMode('write');

    const allTags = render.collectAllTags(tasks, customTags);
    render.renderTagChips(els.editTagChips, allTags, editingTags);
    render.renderSubtaskList(
      els.modalSubtaskList,
      els.modalSubtaskProgress,
      els.modalSubtaskBar,
      task.subtasks || []
    );

    openDialogAnimated(els.taskModal);
  }

  function saveTaskDrawer() {
    if (editingTaskId === null) return;
    const task = tasks.find((t) => t.id === editingTaskId);
    if (!task) return;

    const newText = els.editTaskText.value.trim();
    if (!newText) {
      els.editTaskText.focus();
      return;
    }

    const newDueDate = dates.combineDueDate(els.editTaskDate.value, els.editTaskTime.value);
    if (newDueDate !== task.dueDate) {
      task.notified = false;
    }

    task.text = newText;
    task.dueDate = newDueDate;
    task.priority = els.editTaskPriority.value;
    task.recurrence = els.editTaskRecurrence.value;
    task.tags = [...editingTags];
    task.note = els.editTaskNote.value;

    closeDialogAnimated(els.taskModal);
    persistAndRender();
    notifications.showToast('Task updated.');
  }

  function addSubtaskInDrawer() {
    if (editingTaskId === null) return;
    const task = tasks.find((t) => t.id === editingTaskId);
    if (!task) return;

    const text = els.newSubtaskInput.value.trim();
    if (!text) return;

    task.subtasks = task.subtasks || [];
    task.subtasks.push({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      text,
      done: false
    });

    els.newSubtaskInput.value = '';
    render.renderSubtaskList(
      els.modalSubtaskList,
      els.modalSubtaskProgress,
      els.modalSubtaskBar,
      task.subtasks
    );
    persistAndRender();
  }

  /* ========================================================================
     Drag-and-Drop Reordering (Pointer Events + Keyboard Support)
     ======================================================================== */
  function reorderTaskRelative(draggedId, orderedVisibleIds, targetIndex) {
    const currentVisibleIds = orderedVisibleIds.filter((id) => id !== draggedId);
    const clampedIndex = Math.max(0, Math.min(targetIndex, currentVisibleIds.length));

    const draggedIdx = tasks.findIndex((t) => t.id === draggedId);
    if (draggedIdx < 0) return;

    const [draggedTask] = tasks.splice(draggedIdx, 1);

    if (currentVisibleIds.length === 0) {
      tasks.push(draggedTask);
    } else if (clampedIndex >= currentVisibleIds.length) {
      const anchorId = currentVisibleIds[currentVisibleIds.length - 1];
      const anchorIdx = tasks.findIndex((t) => t.id === anchorId);
      tasks.splice(anchorIdx >= 0 ? anchorIdx + 1 : tasks.length, 0, draggedTask);
    } else {
      const anchorId = currentVisibleIds[clampedIndex];
      const anchorIdx = tasks.findIndex((t) => t.id === anchorId);
      tasks.splice(anchorIdx >= 0 ? anchorIdx : tasks.length, 0, draggedTask);
    }

    persistAndRender();
  }

  function initDragAndDrop() {
    let dragState = null;

    const cleanupDrag = () => {
      if (!dragState) return;
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerCancel);
      if (dragState.ghost) dragState.ghost.remove();
      if (dragState.indicator) dragState.indicator.remove();
      if (dragState.sourceEl) dragState.sourceEl.classList.remove('is-drag-source');
      document.body.style.userSelect = '';
      dragState = null;
    };

    const getInsertionTarget = (clientY) => {
      const rows = Array.from(els.taskList.querySelectorAll('.task-item'))
        .filter((el) => el !== dragState.sourceEl);

      if (rows.length === 0) {
        return { index: 0, refNode: null, position: 'append' };
      }

      for (let i = 0; i < rows.length; i++) {
        const rect = rows[i].getBoundingClientRect();
        const midY = rect.top + rect.height / 2;
        if (clientY < midY) {
          return { index: i, refNode: rows[i], position: 'before' };
        }
      }

      return { index: rows.length, refNode: rows[rows.length - 1], position: 'after' };
    };

    const startVisualDrag = (e) => {
      const { sourceEl, rect } = dragState;
      dragState.started = true;
      document.body.style.userSelect = 'none';

      const ghost = sourceEl.cloneNode(true);
      ghost.classList.add('task-item-ghost');
      ghost.style.width = `${rect.width}px`;
      ghost.style.left = `${rect.left}px`;
      ghost.style.top = `${e.clientY - dragState.offsetY}px`;
      document.body.appendChild(ghost);

      const indicator = document.createElement('div');
      indicator.className = 'drop-indicator';
      indicator.setAttribute('aria-hidden', 'true');

      sourceEl.classList.add('is-drag-source');
      dragState.ghost = ghost;
      dragState.indicator = indicator;
    };

    const onPointerMove = (e) => {
      if (!dragState) return;
      const dy = Math.abs(e.clientY - dragState.startY);
      const dx = Math.abs(e.clientX - dragState.startX);

      if (!dragState.started) {
        if (dy < 4 && dx < 4) return;
        startVisualDrag(e);
      }

      dragState.ghost.style.top = `${e.clientY - dragState.offsetY}px`;

      const target = getInsertionTarget(e.clientY);
      dragState.targetIndex = target.index;

      if (!target.refNode) {
        els.taskList.appendChild(dragState.indicator);
      } else if (target.position === 'before') {
        els.taskList.insertBefore(dragState.indicator, target.refNode);
      } else {
        target.refNode.after(dragState.indicator);
      }
    };

    const onPointerUp = () => {
      if (!dragState) return;
      const { started, draggedId, visibleIds, targetIndex } = dragState;
      cleanupDrag();
      if (started && targetIndex !== null) {
        reorderTaskRelative(draggedId, visibleIds, targetIndex);
      }
    };

    const onPointerCancel = () => {
      cleanupDrag();
    };

    els.taskList.addEventListener('pointerdown', (e) => {
      const handle = e.target.closest('.drag-handle');
      if (!handle || handle.hidden || e.button !== 0) return;

      const row = handle.closest('.task-item');
      if (!row) return;

      const visibleIds = Array.from(els.taskList.querySelectorAll('.task-item'))
        .map((el) => Number(el.dataset.id));

      const rect = row.getBoundingClientRect();
      dragState = {
        started: false,
        draggedId: Number(row.dataset.id),
        sourceEl: row,
        rect,
        startX: e.clientX,
        startY: e.clientY,
        offsetY: e.clientY - rect.top,
        visibleIds,
        targetIndex: visibleIds.indexOf(Number(row.dataset.id)),
        ghost: null,
        indicator: null
      };

      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', onPointerUp);
      window.addEventListener('pointercancel', onPointerCancel);
    });

    // Keyboard reordering with ArrowUp / ArrowDown on drag handle
    els.taskList.addEventListener('keydown', (e) => {
      const handle = e.target.closest('.drag-handle');
      if (!handle || handle.hidden) return;
      if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;

      e.preventDefault();
      const row = handle.closest('.task-item');
      if (!row) return;

      const draggedId = Number(row.dataset.id);
      const visibleIds = Array.from(els.taskList.querySelectorAll('.task-item'))
        .map((el) => Number(el.dataset.id));
      const idx = visibleIds.indexOf(draggedId);
      if (idx < 0) return;

      const nextIdx = e.key === 'ArrowUp' ? idx - 1 : idx + 1;
      if (nextIdx < 0 || nextIdx >= visibleIds.length) return;

      reorderTaskRelative(draggedId, visibleIds, nextIdx);
      const movedHandle = els.taskList.querySelector(`.task-item[data-id="${draggedId}"] .drag-handle`);
      if (movedHandle) movedHandle.focus();
    });
  }

  /* ========================================================================
     Reminders & Backup
     ======================================================================== */
  function updateRemindersUI() {
    const permission = notifications.getPermissionState();
    const isActive = remindersEnabled && permission === 'granted';

    els.remindersToggleBtn.classList.toggle('is-active', isActive);
    els.remindersToggleBtn.setAttribute('aria-pressed', String(isActive));
    const icon = els.remindersToggleBtn.querySelector('i');
    if (icon) {
      icon.className = isActive ? 'fa-solid fa-bell' : 'fa-regular fa-bell';
    }

    els.settingsRemindersToggle.checked = isActive;

    if (permission === 'unsupported') {
      els.notificationStatusText.textContent = 'Browser notifications are not supported in this browser.';
    } else if (permission === 'denied') {
      els.notificationStatusText.textContent = 'Notifications are blocked by your browser site settings.';
    } else if (isActive) {
      els.notificationStatusText.textContent = 'Active: checking tasks every minute while this tab stays open.';
    } else {
      els.notificationStatusText.textContent = 'Notify when tasks are due soon or due now while this tab is open.';
    }
  }

  async function setRemindersEnabled(shouldEnable) {
    if (!shouldEnable) {
      remindersEnabled = false;
      storage.saveSetting(storage.STORAGE_KEYS.remindersEnabled, false);
      updateRemindersUI();
      notifications.showToast('Due reminders paused.');
      return;
    }

    const permission = await notifications.requestPermission();
    if (permission === 'granted') {
      remindersEnabled = true;
      storage.saveSetting(storage.STORAGE_KEYS.remindersEnabled, true);
      updateRemindersUI();
      notifications.showToast('Due reminders enabled.');
      notifications.checkDueTaskReminders(tasks, {
        enabled: true,
        onTaskNotified: () => storage.saveTasks(tasks)
      });
    } else {
      remindersEnabled = false;
      storage.saveSetting(storage.STORAGE_KEYS.remindersEnabled, false);
      updateRemindersUI();
      const msg = permission === 'unsupported'
        ? 'Browser notifications are unsupported here.'
        : 'Notification permission was denied.';
      notifications.showToast(msg);
    }
  }

  async function exportTasksJson() {
    try {
      const json = await storage.exportBackupJson(tasks, customTags);
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);

      const a = document.createElement('a');
      a.href = url;
      a.download = `my-todo-list-backup-${dates.toLocalDateKey(new Date())}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);

      notifications.showToast(`Exported ${tasks.length} tasks.`);
    } catch (err) {
      notifications.showToast((err && err.message) || String(err) || 'Could not export backup.');
    }
  }

  async function importTasksJson(file) {
    if (!file) return;
    try {
      const text = await file.text();
      const result = await storage.importBackupJson(text, tasks, customTags);

      tasks = result.tasks;
      customTags = result.customTags;
      recomputeNextId();
      renderApp();
      notifications.showToast(`Imported ${result.importedCount} tasks.`);
    } catch (err) {
      notifications.showToast((err && err.message) || String(err) || 'Could not import JSON file.');
    } finally {
      els.importJsonInput.value = '';
    }
  }

  /* ========================================================================
     Dialog Backdrop & Event Wiring
     ======================================================================== */
  function setupAnimatedDialogDismiss(dialog, surfaceSelector) {
    if (!dialog) return;

    let pointerStartedOutside = false;
    const isOutsideSurface = (e) => {
      const surface = dialog.querySelector(surfaceSelector);
      if (!surface) return e.target === dialog;
      const r = surface.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };

    dialog.addEventListener('pointerdown', (e) => {
      pointerStartedOutside = isOutsideSurface(e);
    });

    dialog.addEventListener('pointerup', (e) => {
      if (pointerStartedOutside && isOutsideSurface(e)) {
        closeDialogAnimated(dialog);
      }
      pointerStartedOutside = false;
    });

    dialog.addEventListener('cancel', (e) => {
      if (e.cancelable) {
        e.preventDefault();
        closeDialogAnimated(dialog);
      }
    });
  }

  function handleTaskContainerChange(e) {
    if (!e.target.classList.contains('task-checkbox')) return;
    const item = e.target.closest('.task-item');
    if (item) toggleTask(Number(item.dataset.id), item);
  }

  function handleTaskContainerClick(e) {
    const item = e.target.closest('.task-item');
    if (!item) return;
    const id = Number(item.dataset.id);

    const starBtn = e.target.closest('.star-btn');
    if (starBtn) {
      toggleStar(id, starBtn);
      return;
    }
    if (e.target.closest('.delete-btn')) {
      deleteTask(id);
      return;
    }
    if (e.target.closest('.edit-btn') || e.target.closest('.task-body')) {
      openTaskDrawer(id);
    }
  }

  function handleTaskContainerKeydown(e) {
    const body = e.target.closest('.task-body');
    if (!body) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      const item = body.closest('.task-item');
      if (item) openTaskDrawer(Number(item.dataset.id));
    }
  }

  function bindEvents() {
    // Sidebar views
    document.querySelectorAll('.nav-item').forEach((btn) => {
      btn.addEventListener('click', () => setFilter(btn.dataset.filter));
    });

    // Sidebar toggle: collapsible menu on desktop, off-canvas drawer on mobile
    els.sidebarToggleBtn.addEventListener('click', () => {
      if (isMobileWidth()) {
        setMobileDrawer(!mobileDrawerOpen);
      } else {
        setSidebarCollapsed(!sidebarCollapsed);
      }
    });

    els.sidebarMobileClose.addEventListener('click', () => setMobileDrawer(false));
    els.sidebarBackdrop.addEventListener('click', () => setMobileDrawer(false));

    // Mobile / Curved Bottom Navigation Bar
    if (els.mobileFab) {
      els.mobileFab.addEventListener('click', showInput);
    }

    if (els.bnavTasks) {
      els.bnavTasks.addEventListener('click', () => {
        currentTagFilter = 'all';
        setFilter('all');
      });
    }

    if (els.bnavCategories) {
      els.bnavCategories.addEventListener('click', openCategoriesSheet);
    }

    if (els.bnavCompleted) {
      els.bnavCompleted.addEventListener('click', () => {
        setFilter('done');
      });
    }

    if (els.bnavSettings) {
      els.bnavSettings.addEventListener('click', () => {
        updateRemindersUI();
        openDialogAnimated(els.settingsDialog);
        syncBottomNav();
      });
    }

    // Categories & Views Sheet
    if (els.categoriesCloseBtn) {
      els.categoriesCloseBtn.addEventListener('click', () => closeDialogAnimated(els.categoriesDialog));
    }

    if (els.categoriesDialog) {
      els.categoriesDialog.addEventListener('close', () => {
        els.categoriesDialog.returnValue = '';
        syncBottomNav();
      });
    }

    if (els.categoriesSheetBody) {
      els.categoriesSheetBody.addEventListener('click', (e) => {
        const filterBtn = e.target.closest('[data-sheet-filter]');
        if (filterBtn) {
          const nextFilter = filterBtn.dataset.sheetFilter;
          closeDialogAnimated(els.categoriesDialog);
          setFilter(nextFilter);
          return;
        }

        const tagBtn = e.target.closest('[data-sheet-tag]');
        if (tagBtn) {
          currentTagFilter = tagBtn.dataset.sheetTag || 'all';
          if (currentFilter === 'done') {
            currentFilter = 'all';
            document.querySelectorAll('.nav-item').forEach((item) => {
              item.classList.toggle('active', item.dataset.filter === 'all');
            });
            els.viewTitle.textContent = VIEW_TITLES.all;
          }
          closeDialogAnimated(els.categoriesDialog);
          renderApp();
        }
      });
    }

    // Mobile search bar
    els.mobileSearchBtn.addEventListener('click', () => setMobileSearch(!mobileSearchOpen));
    els.mobileSearchClose.addEventListener('click', () => setMobileSearch(false));
    els.mobileSearchInput.addEventListener('input', (e) => {
      els.searchInput.value = els.mobileSearchInput.value;
      renderApp();
    });

    // Live search
    els.searchInput.addEventListener('input', () => renderApp());

    // Category filter bar
    els.categoryBar.addEventListener('click', (e) => {
      const pill = e.target.closest('.cat-pill');
      if (!pill) return;
      currentTagFilter = pill.dataset.tag || 'all';
      renderApp();
    });

    // Empty state CTAs
    els.emptyState.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-empty-action]');
      if (!btn) return;
      const action = btn.dataset.emptyAction;
      if (action === 'add-task') {
        showInput();
      } else if (action === 'clear-filters') {
        els.searchInput.value = '';
        currentTagFilter = 'all';
        renderApp();
      }
    });

    // New task bottom sheet / modal controls
    els.addTrigger.addEventListener('click', showInput);
    els.topbarAddBtn.addEventListener('click', showInput);
    els.cancelAddBtn.addEventListener('click', hideInput);
    els.confirmAddBtn.addEventListener('click', addTask);

    if (els.addSheetCloseBtn) {
      els.addSheetCloseBtn.addEventListener('click', hideInput);
    }

    if (els.newTaskStarBtn) {
      els.newTaskStarBtn.addEventListener('click', () => {
        newTaskStarred = !newTaskStarred;
        syncNewTaskStarBtn();
      });
    }

    if (els.addTaskDialog) {
      els.addTaskDialog.addEventListener('close', () => {
        els.addTaskDialog.returnValue = '';
        resetNewTaskForm();
      });
    }

    if (els.addNewTaskSubtaskBtn && els.newTaskSubtaskInput) {
      els.addNewTaskSubtaskBtn.addEventListener('click', addNewTaskSubtask);
      els.newTaskSubtaskInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          addNewTaskSubtask();
        }
      });
    }

    if (els.newTaskSubtaskList) {
      els.newTaskSubtaskList.addEventListener('click', (e) => {
        if (!e.target.closest('.new-subtask-remove-btn')) return;
        const row = e.target.closest('.subtask-item');
        if (!row) return;
        const idx = Number(row.dataset.newSubtaskIndex);
        newTaskSubtasks.splice(idx, 1);
        render.renderNewTaskSubtasks(els.newTaskSubtaskList, els.newTaskSubtaskCount, newTaskSubtasks);
      });
    }

    els.taskInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        addTask();
      }
    });

    // New task tag chips & custom tag
    els.newTagChips.addEventListener('click', (e) => {
      const chip = e.target.closest('.tag-chip');
      if (!chip) return;
      toggleTagInSelection(chip.dataset.tag, newTaskTags);
      const allTags = render.collectAllTags(tasks, customTags);
      render.renderTagChips(els.newTagChips, allTags, newTaskTags);
    });

    const handleAddNewTag = () => {
      if (addTagToSelection(els.newCustomTag.value, newTaskTags)) {
        els.newCustomTag.value = '';
        const allTags = render.collectAllTags(tasks, customTags);
        render.renderTagChips(els.newTagChips, allTags, newTaskTags);
        render.renderCategoryBar(els.categoryBar, tasks, customTags, currentTagFilter);
      }
    };
    els.addNewTagBtn.addEventListener('click', handleAddNewTag);
    els.newCustomTag.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        handleAddNewTag();
      }
    });

    // Active & Completed task lists delegation
    for (const container of [els.taskList, els.completedList]) {
      if (!container) continue;
      container.addEventListener('change', handleTaskContainerChange);
      container.addEventListener('click', handleTaskContainerClick);
      container.addEventListener('keydown', handleTaskContainerKeydown);
    }

    initDragAndDrop();

    // Task Details Drawer
    els.modalCloseBtn.addEventListener('click', () => closeDialogAnimated(els.taskModal));
    els.modalCancelBtn.addEventListener('click', () => closeDialogAnimated(els.taskModal));
    els.modalSaveBtn.addEventListener('click', saveTaskDrawer);
    els.modalDeleteBtn.addEventListener('click', () => {
      if (editingTaskId !== null) deleteTask(editingTaskId);
    });
    els.drawerCompleteBtn.addEventListener('click', () => {
      if (editingTaskId === null) return;
      const row = document.querySelector(`.task-item[data-id="${editingTaskId}"]`);
      toggleTask(editingTaskId, row);
    });
    els.drawerStarBtn.addEventListener('click', () => {
      if (editingTaskId === null) return;
      toggleStar(editingTaskId);
    });
    els.taskModal.addEventListener('close', () => {
      editingTaskId = null;
      els.taskModal.returnValue = '';
    });

    els.noteTabWrite.addEventListener('click', () => setNoteMode('write'));
    els.noteTabPreview.addEventListener('click', () => setNoteMode('preview'));

    els.editTagChips.addEventListener('click', (e) => {
      const chip = e.target.closest('.tag-chip');
      if (!chip) return;
      toggleTagInSelection(chip.dataset.tag, editingTags);
      const allTags = render.collectAllTags(tasks, customTags);
      render.renderTagChips(els.editTagChips, allTags, editingTags);
    });

    const handleAddEditTag = () => {
      if (addTagToSelection(els.editCustomTag.value, editingTags)) {
        els.editCustomTag.value = '';
        const allTags = render.collectAllTags(tasks, customTags);
        render.renderTagChips(els.editTagChips, allTags, editingTags);
        render.renderCategoryBar(els.categoryBar, tasks, customTags, currentTagFilter);
      }
    };
    els.addEditTagBtn.addEventListener('click', handleAddEditTag);
    els.editCustomTag.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        handleAddEditTag();
      }
    });

    // Subtasks inside Drawer
    els.addSubtaskBtn.addEventListener('click', addSubtaskInDrawer);
    els.newSubtaskInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        addSubtaskInDrawer();
      }
    });

    els.modalSubtaskList.addEventListener('change', (e) => {
      if (!e.target.classList.contains('subtask-checkbox') || editingTaskId === null) return;
      const task = tasks.find((t) => t.id === editingTaskId);
      const row = e.target.closest('.subtask-item');
      if (!task || !row) return;
      const idx = Number(row.dataset.subtaskIndex);
      if (task.subtasks[idx]) {
        task.subtasks[idx].done = e.target.checked;
        render.renderSubtaskList(
          els.modalSubtaskList,
          els.modalSubtaskProgress,
          els.modalSubtaskBar,
          task.subtasks
        );
        persistAndRender();
      }
    });

    els.modalSubtaskList.addEventListener('click', (e) => {
      if (!e.target.closest('.subtask-remove-btn') || editingTaskId === null) return;
      const task = tasks.find((t) => t.id === editingTaskId);
      const row = e.target.closest('.subtask-item');
      if (!task || !row) return;
      const idx = Number(row.dataset.subtaskIndex);
      task.subtasks.splice(idx, 1);
      render.renderSubtaskList(
        els.modalSubtaskList,
        els.modalSubtaskProgress,
        els.modalSubtaskBar,
        task.subtasks
      );
      persistAndRender();
    });

    // Topbar & Settings
    els.themeToggleBtn.addEventListener('click', toggleThemeQuick);
    document.querySelectorAll('[data-theme-choice]').forEach((btn) => {
      btn.addEventListener('click', () => setExplicitTheme(btn.dataset.themeChoice));
    });

    darkSchemeMql.addEventListener('change', () => {
      applyTheme(themePreference);
    });

    window.addEventListener('storage', (e) => {
      if (e.key === storage.STORAGE_KEYS.theme || e.key === storage.STORAGE_KEYS.darkMode) {
        const refreshed = storage.loadSettings();
        applyTheme(refreshed.theme);
      }
    });

    els.remindersToggleBtn.addEventListener('click', () => setRemindersEnabled(!remindersEnabled));
    els.settingsBtn.addEventListener('click', () => {
      updateRemindersUI();
      openDialogAnimated(els.settingsDialog);
      syncBottomNav();
    });
    els.settingsCloseBtn.addEventListener('click', () => closeDialogAnimated(els.settingsDialog));
    els.settingsDialog.addEventListener('close', () => {
      els.settingsDialog.returnValue = '';
      syncBottomNav();
    });
    els.settingsRemindersToggle.addEventListener('change', (e) => {
      setRemindersEnabled(e.target.checked);
    });
    els.testNotificationBtn.addEventListener('click', async () => {
      const permission = await notifications.requestPermission();
      updateRemindersUI();
      if (permission === 'granted') {
        notifications.sendBrowserNotification('My To Do List', 'Local reminders are working properly!');
      } else {
        notifications.showToast('Enable notification permissions in your browser to receive alerts.');
      }
    });

    // Export / Import JSON
    els.exportJsonBtn.addEventListener('click', exportTasksJson);
    els.importJsonBtn.addEventListener('click', () => els.importJsonInput.click());
    els.importJsonInput.addEventListener('change', (e) => {
      importTasksJson(e.target.files[0]);
    });

    // Global Keyboard Shortcuts (N, /, Esc)
    document.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      const openDialog = document.querySelector('dialog[open]');
      if (e.key === 'Escape') {
        if (mobileDrawerOpen) {
          setMobileDrawer(false);
          return;
        }
        if (mobileSearchOpen) {
          setMobileSearch(false);
          return;
        }
        if (!openDialog && document.activeElement === els.searchInput) {
          els.searchInput.blur();
        }
        return;
      }

      if (openDialog) return;

      const active = document.activeElement;
      const isTyping = active && (
        active.tagName === 'INPUT' ||
        active.tagName === 'TEXTAREA' ||
        active.tagName === 'SELECT' ||
        active.isContentEditable
      );
      if (isTyping) return;

      if (e.key === 'n' || e.key === 'N') {
        e.preventDefault();
        showInput();
      } else if (e.key === '/') {
        e.preventDefault();
        els.searchInput.focus();
      }
    });
  }

  function registerServiceWorker() {
    if (storage.isTauriRuntime()) return;
    if ('serviceWorker' in navigator && window.location.protocol !== 'file:') {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js').catch(() => {
          // Non-fatal if SW registration fails in restricted environments
        });
      });
    }
  }

  async function init() {
    let loadedSettings = { theme: null, remindersEnabled: false };
    try {
      const loaded = await storage.loadAppData();
      tasks = loaded.tasks;
      customTags = loaded.customTags;
      loadedSettings = loaded.settings;
    } catch (err) {
      tasks = storage.loadTasks();
      customTags = storage.loadCustomTags();
      loadedSettings = storage.loadSettings();
      notifications.showToast((err && err.message) || 'Loaded fallback storage.');
    }

    recomputeNextId();
    applyTheme(loadedSettings.theme);

    remindersEnabled = loadedSettings.remindersEnabled && notifications.getPermissionState() === 'granted';
    updateRemindersUI();

    setupAnimatedDialogDismiss(els.addTaskDialog, '.drawer-surface');
    setupAnimatedDialogDismiss(els.categoriesDialog, '.drawer-surface');
    setupAnimatedDialogDismiss(els.taskModal, '.drawer-surface');
    setupAnimatedDialogDismiss(els.settingsDialog, '.dialog-surface');
    bindEvents();
    renderApp();

    if (remindersEnabled) {
      notifications.checkDueTaskReminders(tasks, {
        enabled: true,
        onTaskNotified: () => storage.saveTasks(tasks)
      });
    }

    notifications.startReminderLoop(
      () => ({ tasks, remindersEnabled }),
      () => storage.saveTasks(tasks)
    );

    syncSidebarToggle();

    window.addEventListener('resize', () => {
      if (isMobileWidth()) {
        setMobileDrawer(false);
        setSidebarCollapsed(false);
      } else {
        setMobileDrawer(false);
      }
    });

    registerServiceWorker();
  }

  init();
})();
