(function (root) {
  'use strict';

  const isNode = typeof module !== 'undefined' && module.exports;
  const utils = isNode ? require('./utils.js') : root.TaskApp.utils;
  const dates = isNode ? require('./dates.js') : root.TaskApp.dates;

  function computeCounts(tasks, now = new Date()) {
    let active = 0;
    let done = 0;
    let starred = 0;
    let today = 0;
    let todayDone = 0;
    let upcoming = 0;
    let overdue = 0;

    for (const task of tasks) {
      if (task.starred) starred += 1;

      const isToday = dates.isDueToday(task.dueDate, now);
      if (task.done) {
        done += 1;
        if (isToday) todayDone += 1;
        continue;
      }

      active += 1;
      if (isToday) today += 1;
      if (dates.isUpcoming(task.dueDate, task.done, now)) upcoming += 1;
      if (dates.isOverdue(task.dueDate, task.done, now)) overdue += 1;
    }

    return {
      all: tasks.length,
      active,
      done,
      starred,
      today,
      todayDone,
      todayTotal: today + todayDone,
      upcoming,
      overdue
    };
  }

  function filterTasks(tasks, { filter = 'all', tagFilter = 'all', searchQuery = '', now = new Date() } = {}) {
    const query = String(searchQuery).trim().toLowerCase();
    const normalizedTag = tagFilter && tagFilter !== 'all' ? tagFilter.toLowerCase() : null;

    return tasks.filter((task) => {
      if (filter === 'active' && task.done) return false;
      if (filter === 'done' && !task.done) return false;
      if (filter === 'starred' && !task.starred) return false;
      if (filter === 'today' && (task.done || !dates.isDueToday(task.dueDate, now))) return false;
      if (filter === 'upcoming' && !dates.isUpcoming(task.dueDate, task.done, now)) return false;
      if (filter === 'overdue' && !dates.isOverdue(task.dueDate, task.done, now)) return false;

      if (normalizedTag) {
        const hasTag = (task.tags || []).some((tag) => tag.toLowerCase() === normalizedTag);
        if (!hasTag) return false;
      }

      if (query) {
        const inTitle = task.text.toLowerCase().includes(query);
        const inNote = (task.note || '').toLowerCase().includes(query);
        const inTags = (task.tags || []).some((tag) => tag.toLowerCase().includes(query));
        if (!inTitle && !inNote && !inTags) return false;
      }

      return true;
    });
  }

  function collectAllTags(tasks, customTags = []) {
    const map = new Map();
    const add = (tag) => {
      const cleaned = utils.normalizeTag(tag);
      if (!cleaned) return;
      const key = cleaned.toLowerCase();
      if (!map.has(key)) map.set(key, cleaned);
    };

    utils.PRESET_TAGS.forEach(add);
    customTags.forEach(add);
    tasks.forEach((task) => (task.tags || []).forEach(add));

    return Array.from(map.values());
  }

  function renderCategoryBar(container, tasks, customTags, activeTag) {
    if (!container) return;
    const allTags = collectAllTags(tasks, customTags);

    const pills = [
      `<button type="button" class="cat-pill ${activeTag === 'all' ? 'active' : ''}" data-tag="all">All Tasks</button>`
    ];

    for (const tag of allTags) {
      const isSelected = activeTag.toLowerCase() === tag.toLowerCase();
      const tone = utils.getTagTone(tag);
      pills.push(
        `<button type="button" class="cat-pill ${isSelected ? 'active' : ''}" data-tag="${utils.escapeHtml(tag)}">` +
          `<span class="cat-dot tag-tone-${tone}" aria-hidden="true"></span>` +
          `<span>${utils.escapeHtml(tag)}</span>` +
        `</button>`
      );
    }

    container.innerHTML = pills.join('');
  }

  function renderTagChips(container, allTags, selectedTags) {
    if (!container) return;
    const selectedSet = new Set(selectedTags.map((t) => t.toLowerCase()));

    container.innerHTML = allTags
      .map((tag) => {
        const isSelected = selectedSet.has(tag.toLowerCase());
        return (
          `<button type="button" class="tag-chip ${isSelected ? 'selected' : ''}" data-tag="${utils.escapeHtml(tag)}" aria-pressed="${isSelected}">` +
            `${utils.escapeHtml(tag)}` +
          `</button>`
        );
      })
      .join('');
  }

  function buildTaskItemHtml(task, searchQuery, now = new Date(), { draggable = true } = {}) {
    const due = dates.getDueStatus(task.dueDate, task.done, now);
    const itemStateClass = due.state === 'overdue'
      ? 'is-overdue'
      : (due.state === 'soon' ? 'is-due-soon' : '');

    const dueBadgeHtml = due.state !== 'none'
      ? `<span class="meta-pill due-badge due-badge--${due.state}">` +
          `<i class="fa-regular fa-clock" aria-hidden="true"></i>` +
          `${due.state === 'overdue' ? 'Overdue · ' : (due.state === 'soon' ? 'Due soon · ' : '')}` +
          `${utils.escapeHtml(due.label)}` +
        `</span>`
      : '';

    const priorityTitle = task.priority === 'high'
      ? 'High priority'
      : (task.priority === 'medium' ? 'Medium priority' : 'Low priority');
    const priorityLabel = task.priority === 'high' ? 'High' : (task.priority === 'medium' ? 'Medium' : '');
    const priorityHtml = priorityLabel
      ? `<span class="meta-pill priority-pill priority-${utils.escapeHtml(task.priority)}">` +
          `<span class="priority-dot" aria-hidden="true"></span>${priorityLabel}` +
        `</span>`
      : '';

    const recurrenceHtml = task.recurrence && task.recurrence !== 'none'
      ? `<span class="meta-pill recurrence-badge" title="Repeats ${utils.escapeHtml(task.recurrence)}">` +
          `<i class="fa-solid fa-rotate" aria-hidden="true"></i>` +
          `${utils.escapeHtml(task.recurrence.charAt(0).toUpperCase() + task.recurrence.slice(1))}` +
        `</span>`
      : '';

    const tagsHtml = (task.tags || [])
      .map((tag) => {
        const tone = utils.getTagTone(tag);
        return `<span class="task-tag tag-tone-${tone}">${utils.highlightMatch(tag, searchQuery)}</span>`;
      })
      .join('');

    const subtasks = Array.isArray(task.subtasks) ? task.subtasks : [];
    const completedSubtasks = subtasks.filter((s) => s.done).length;
    const subtaskHtml = subtasks.length > 0
      ? `<span class="meta-pill subtask-chip ${completedSubtasks === subtasks.length ? 'is-complete' : ''}">` +
          `<i class="fa-solid fa-list-check" aria-hidden="true"></i>` +
          `${completedSubtasks}/${subtasks.length}` +
        `</span>`
      : '';

    const noteHtml = task.note && task.note.trim()
      ? `<span class="meta-pill note-chip" title="Has notes"><i class="fa-regular fa-file-lines" aria-hidden="true"></i> Notes</span>`
      : '';

    const hasMeta = Boolean(priorityHtml || dueBadgeHtml || recurrenceHtml || subtaskHtml || noteHtml || tagsHtml);
    const metaHtml = hasMeta
      ? `<div class="task-meta">
          ${dueBadgeHtml}
          ${priorityHtml}
          ${recurrenceHtml}
          ${subtaskHtml}
          ${noteHtml}
          ${tagsHtml}
        </div>`
      : '';

    const starredClass = task.starred ? 'is-starred' : '';
    const doneClass = task.done ? 'is-done' : '';

    return `
      <li class="task-item ${itemStateClass} ${doneClass} ${starredClass}" data-id="${task.id}">
        <button
          type="button"
          class="drag-handle"
          aria-label="Drag to reorder ${utils.escapeHtml(task.text)}"
          title="Drag to reorder"
          ${draggable ? '' : 'hidden'}>
          <svg viewBox="0 0 16 16" width="14" height="14" fill="currentColor" aria-hidden="true">
            <circle cx="5.5" cy="3.5" r="1.2"/>
            <circle cx="10.5" cy="3.5" r="1.2"/>
            <circle cx="5.5" cy="8" r="1.2"/>
            <circle cx="10.5" cy="8" r="1.2"/>
            <circle cx="5.5" cy="12.5" r="1.2"/>
            <circle cx="10.5" cy="12.5" r="1.2"/>
          </svg>
        </button>

        <label class="task-check-wrap" title="Mark as ${task.done ? 'not done' : 'done'}">
          <input
            type="checkbox"
            class="task-checkbox"
            ${task.done ? 'checked' : ''}
            aria-label="Mark ${utils.escapeHtml(task.text)} as ${task.done ? 'not done' : 'done'}" />
          <span class="task-check-circle" aria-hidden="true">
            <svg class="task-check-svg" viewBox="0 0 24 24" fill="none">
              <path class="task-check-path" d="M5.5 12.5L10.2 17L18.5 7.5" />
            </svg>
          </span>
          <span class="task-check-ripple" aria-hidden="true"></span>
        </label>

        <div class="task-body" role="button" tabindex="0" aria-label="Open details for ${utils.escapeHtml(task.text)}">
          <div class="task-title-row">
            <span class="task-priority-dot priority-${utils.escapeHtml(task.priority)}" title="${priorityTitle}" aria-hidden="true"></span>
            <span class="task-text ${task.done ? 'done' : ''}">
              ${utils.highlightMatch(task.text, searchQuery)}
            </span>
          </div>
          ${metaHtml}
        </div>

        <div class="task-right">
          <div class="task-actions">
            <button type="button" class="action-icon-btn edit-btn" title="Details &amp; edit" aria-label="Edit ${utils.escapeHtml(task.text)}">
              <i class="fa-solid fa-pen" aria-hidden="true"></i>
            </button>
            <button type="button" class="action-icon-btn delete-btn" title="Delete task" aria-label="Delete ${utils.escapeHtml(task.text)}">
              <i class="fa-solid fa-trash-can" aria-hidden="true"></i>
            </button>
          </div>

          <button
            type="button"
            class="star-btn ${starredClass}"
            aria-pressed="${Boolean(task.starred)}"
            title="${task.starred ? 'Remove from Starred' : 'Add to Starred'}"
            aria-label="${task.starred ? 'Unstar' : 'Star'} ${utils.escapeHtml(task.text)}">
            <svg class="star-svg" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 2.75l2.84 5.76 6.36.92-4.6 4.49 1.09 6.33L12 17.26l-5.69 2.99 1.09-6.33-4.6-4.49 6.36-.92L12 2.75z" />
            </svg>
          </button>
        </div>
      </li>
    `;
  }

  function getEmptyStateCopy({ filter = 'all', tagFilter = 'all', searchQuery = '', hasAnyTasks = false } = {}) {
    const hasSearch = Boolean(String(searchQuery || '').trim());
    const hasTag = tagFilter && tagFilter !== 'all';

    if (hasSearch || hasTag) {
      return {
        variant: 'search',
        title: 'No matching tasks',
        subtitle: 'Try another keyword or clear your active filters.',
        cta: 'Clear filters',
        ctaAction: 'clear-filters'
      };
    }

    switch (filter) {
      case 'starred':
        return {
          variant: 'starred',
          title: 'No starred tasks',
          subtitle: 'Star important tasks to keep them pinned and easy to find.',
          cta: 'Add a task',
          ctaAction: 'add-task'
        };
      case 'today':
        return {
          variant: 'today',
          title: 'Nothing due today',
          subtitle: 'Your schedule is clear for today. Enjoy the focus time or plan ahead.',
          cta: 'Add task for today',
          ctaAction: 'add-task'
        };
      case 'upcoming':
        return {
          variant: 'upcoming',
          title: 'No upcoming tasks',
          subtitle: 'Tasks with future due dates will appear neatly here.',
          cta: 'Schedule a task',
          ctaAction: 'add-task'
        };
      case 'overdue':
        return {
          variant: 'celebrate',
          title: 'You’re all caught up!',
          subtitle: 'Zero overdue tasks—everything is right on schedule.',
          cta: '',
          ctaAction: ''
        };
      case 'done':
        return {
          variant: 'done',
          title: 'No completed tasks yet',
          subtitle: 'Check off tasks as you finish them and track your progress here.',
          cta: '',
          ctaAction: ''
        };
      case 'active':
        return {
          variant: 'celebrate',
          title: hasAnyTasks ? 'All tasks completed!' : 'No active tasks',
          subtitle: hasAnyTasks
            ? 'Nice work—every task in your list is marked done.'
            : 'Add a task to start organizing your day.',
          cta: 'Add a task',
          ctaAction: 'add-task'
        };
      default:
        return {
          variant: 'inbox',
          title: 'A fresh start',
          subtitle: 'Capture tasks, set due dates, and break big goals into subtasks.',
          cta: 'Add your first task',
          ctaAction: 'add-task'
        };
    }
  }

  function getEmptyIllustrationSvg(variant) {
    if (variant === 'starred') {
      return `
        <svg class="empty-illustration" viewBox="0 0 120 96" fill="none" aria-hidden="true">
          <circle cx="60" cy="48" r="36" class="illus-bg"/>
          <path d="M60 22l7.6 15.4 17 2.5-12.3 12 2.9 16.9L60 60.8l-15.2 8 2.9-16.9-12.3-12 17-2.5L60 22z" class="illus-accent" stroke-width="2.5" stroke-linejoin="round"/>
          <circle cx="94" cy="24" r="3.5" class="illus-dot"/>
          <circle cx="24" cy="68" r="2.5" class="illus-dot"/>
        </svg>`;
    }
    if (variant === 'celebrate' || variant === 'done') {
      return `
        <svg class="empty-illustration" viewBox="0 0 120 96" fill="none" aria-hidden="true">
          <circle cx="60" cy="48" r="36" class="illus-bg"/>
          <circle cx="60" cy="48" r="22" class="illus-surface" stroke-width="2.5"/>
          <path d="M49 48.5l7.5 7.5 15-16" class="illus-success" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>
          <circle cx="96" cy="28" r="4" class="illus-dot"/>
          <circle cx="26" cy="30" r="3" class="illus-dot"/>
        </svg>`;
    }
    if (variant === 'search') {
      return `
        <svg class="empty-illustration" viewBox="0 0 120 96" fill="none" aria-hidden="true">
          <circle cx="60" cy="48" r="36" class="illus-bg"/>
          <circle cx="55" cy="44" r="16" class="illus-surface" stroke-width="2.5"/>
          <path d="M67 56l13 13" class="illus-accent" stroke-width="3.5" stroke-linecap="round"/>
        </svg>`;
    }
    return `
      <svg class="empty-illustration" viewBox="0 0 120 96" fill="none" aria-hidden="true">
        <circle cx="60" cy="48" r="36" class="illus-bg"/>
        <rect x="34" y="24" width="52" height="50" rx="10" class="illus-surface" stroke-width="2.2"/>
        <circle cx="46" cy="40" r="4" class="illus-accent"/>
        <line x1="56" y1="40" x2="76" y2="40" class="illus-line" stroke-width="2.5" stroke-linecap="round"/>
        <circle cx="46" cy="54" r="4" class="illus-line-stroke" stroke-width="2"/>
        <line x1="56" y1="54" x2="72" y2="54" class="illus-line" stroke-width="2.5" stroke-linecap="round"/>
      </svg>`;
  }

  function renderEmptyState(emptyEl, options = {}) {
    if (!emptyEl) return;
    const copy = getEmptyStateCopy(options);
    const ctaHtml = copy.cta
      ? `<button type="button" class="btn btn-tonal empty-cta-btn" data-empty-action="${copy.ctaAction}">${utils.escapeHtml(copy.cta)}</button>`
      : '';

    emptyEl.innerHTML = `
      ${getEmptyIllustrationSvg(copy.variant)}
      <h3 class="empty-title">${utils.escapeHtml(copy.title)}</h3>
      <p class="empty-subtitle">${utils.escapeHtml(copy.subtitle)}</p>
      ${ctaHtml}
    `;
  }

  function renderTaskList(listEl, emptyEl, filteredTasks, searchQuery, now = new Date(), options = {}) {
    if (!listEl || !emptyEl) return;

    const {
      filter = 'all',
      tagFilter = 'all',
      hasAnyTasks = false,
      draggable = true,
      completedListEl = null,
      completedSectionEl = null,
      completedCountEl = null
    } = options;

    const splitCompleted = Boolean(completedListEl && completedSectionEl) && (filter === 'all' || filter === 'starred');

    if (splitCompleted) {
      const activeTasks = filteredTasks.filter((t) => !t.done);
      const doneTasks = filteredTasks.filter((t) => t.done);

      listEl.innerHTML = activeTasks
        .map((task) => buildTaskItemHtml(task, searchQuery, now, { draggable }))
        .join('');

      if (doneTasks.length > 0) {
        completedSectionEl.hidden = false;
        if (completedCountEl) completedCountEl.textContent = String(doneTasks.length);
        completedListEl.innerHTML = doneTasks
          .map((task) => buildTaskItemHtml(task, searchQuery, now, { draggable: false }))
          .join('');
      } else {
        completedSectionEl.hidden = true;
        completedListEl.innerHTML = '';
      }

      if (activeTasks.length === 0 && doneTasks.length === 0) {
        renderEmptyState(emptyEl, { filter, tagFilter, searchQuery, hasAnyTasks });
        emptyEl.style.display = 'flex';
      } else {
        emptyEl.style.display = 'none';
      }
      return;
    }

    if (completedSectionEl) {
      completedSectionEl.hidden = true;
      if (completedListEl) completedListEl.innerHTML = '';
    }

    if (filteredTasks.length === 0) {
      listEl.innerHTML = '';
      renderEmptyState(emptyEl, { filter, tagFilter, searchQuery, hasAnyTasks });
      emptyEl.style.display = 'flex';
      return;
    }

    emptyEl.style.display = 'none';
    const canDrag = draggable && filter !== 'done';
    listEl.innerHTML = filteredTasks
      .map((task) => buildTaskItemHtml(task, searchQuery, now, { draggable: canDrag && !task.done }))
      .join('');
  }

  function renderSubtaskList(listEl, progressLabelEl, progressBarEl, subtasks) {
    if (!listEl || !progressLabelEl || !progressBarEl) return;

    const total = subtasks.length;
    const completed = subtasks.filter((s) => s.done).length;
    const pct = total > 0 ? Math.round((completed / total) * 100) : 0;

    progressLabelEl.textContent = `${completed}/${total} completed`;
    progressBarEl.style.width = `${pct}%`;

    if (total === 0) {
      listEl.innerHTML = '';
      return;
    }

    listEl.innerHTML = subtasks
      .map(
        (sub, idx) => `
          <li class="subtask-item" data-subtask-index="${idx}">
            <label class="subtask-check-wrap">
              <input
                type="checkbox"
                class="subtask-checkbox"
                ${sub.done ? 'checked' : ''}
                aria-label="Toggle subtask ${utils.escapeHtml(sub.text)}" />
              <span class="subtask-check-box" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none">
                  <path d="M5.5 12.5L10.2 17L18.5 7.5" />
                </svg>
              </span>
            </label>
            <span class="subtask-title ${sub.done ? 'done' : ''}">${utils.escapeHtml(sub.text)}</span>
            <button type="button" class="subtask-remove-btn" aria-label="Remove subtask ${utils.escapeHtml(sub.text)}">
              <i class="fa-solid fa-xmark" aria-hidden="true"></i>
            </button>
          </li>
        `
      )
      .join('');
  }

  function renderNewTaskSubtasks(listEl, countEl, subtasks) {
    if (!listEl || !countEl) return;
    const total = subtasks.length;
    countEl.textContent = `${total} ${total === 1 ? 'subtask' : 'subtasks'}`;

    if (total === 0) {
      listEl.innerHTML = '';
      return;
    }

    listEl.innerHTML = subtasks
      .map(
        (sub, idx) => `
          <li class="subtask-item" data-new-subtask-index="${idx}">
            <span class="subtask-bullet" aria-hidden="true"></span>
            <span class="subtask-title">${utils.escapeHtml(sub.text)}</span>
            <button type="button" class="subtask-remove-btn new-subtask-remove-btn" aria-label="Remove subtask ${utils.escapeHtml(sub.text)}">
              <i class="fa-solid fa-xmark" aria-hidden="true"></i>
            </button>
          </li>
        `
      )
      .join('');
  }

  function renderCategoriesSheet(container, { tasks, customTags = [], currentFilter = 'all', currentTagFilter = 'all', counts = {} } = {}) {
    if (!container) return;
    const allTags = collectAllTags(tasks, customTags);
    const tagCounts = new Map();
    for (const task of tasks) {
      for (const tag of task.tags || []) {
        const key = tag.toLowerCase();
        tagCounts.set(key, (tagCounts.get(key) || 0) + 1);
      }
    }

    const views = [
      { id: 'all', label: 'All Tasks', icon: 'fa-solid fa-inbox', tone: 'inbox', count: counts.all ?? tasks.length },
      { id: 'today', label: 'Today', icon: 'fa-regular fa-calendar-check', tone: 'today', count: counts.today ?? 0 },
      { id: 'upcoming', label: 'Upcoming', icon: 'fa-regular fa-calendar-days', tone: 'upcoming', count: counts.upcoming ?? 0 },
      { id: 'overdue', label: 'Overdue', icon: 'fa-solid fa-circle-exclamation', tone: 'overdue', count: counts.overdue ?? 0 },
      { id: 'starred', label: 'Starred', icon: 'fa-regular fa-star', tone: 'starred', count: counts.starred ?? 0 },
      { id: 'active', label: 'Active', icon: 'fa-regular fa-circle-dot', tone: 'active', count: counts.active ?? 0 }
    ];

    const viewsHtml = views
      .map((v) => {
        const active = currentFilter === v.id;
        return `
          <button type="button" class="sheet-filter-card ${active ? 'active' : ''}" data-sheet-filter="${v.id}">
            <span class="sheet-filter-icon icon-${v.tone}" aria-hidden="true">
              <i class="${v.icon}"></i>
            </span>
            <span class="sheet-filter-label">${utils.escapeHtml(v.label)}</span>
            <span class="task-count ${v.id === 'overdue' && v.count > 0 ? 'has-alert' : ''}">${v.count}</span>
          </button>
        `;
      })
      .join('');

    const tagsHtml = [
      `<button type="button" class="sheet-tag-row ${currentTagFilter === 'all' ? 'active' : ''}" data-sheet-tag="all">
        <span class="sheet-tag-left">
          <span class="sheet-tag-badge"><i class="fa-solid fa-layer-group" aria-hidden="true"></i></span>
          <span>All Categories</span>
        </span>
        <span class="task-count">${tasks.length}</span>
      </button>`,
      ...allTags.map((tag) => {
        const active = currentTagFilter.toLowerCase() === tag.toLowerCase();
        const tone = utils.getTagTone(tag);
        const count = tagCounts.get(tag.toLowerCase()) || 0;
        return `
          <button type="button" class="sheet-tag-row ${active ? 'active' : ''}" data-sheet-tag="${utils.escapeHtml(tag)}">
            <span class="sheet-tag-left">
              <span class="sheet-tag-dot tag-tone-${tone}" aria-hidden="true"></span>
              <span>${utils.escapeHtml(tag)}</span>
            </span>
            <span class="task-count">${count}</span>
          </button>
        `;
      })
    ].join('');

    container.innerHTML = `
      <div class="sheet-section">
        <div class="sheet-section-title">Views</div>
        <div class="sheet-views-grid">${viewsHtml}</div>
      </div>
      <div class="sheet-section">
        <div class="sheet-section-title">Categories</div>
        <div class="sheet-tags-list">${tagsHtml}</div>
      </div>
    `;
  }

  const api = {
    computeCounts,
    filterTasks,
    collectAllTags,
    renderCategoryBar,
    renderTagChips,
    renderTaskList,
    renderEmptyState,
    renderSubtaskList,
    renderNewTaskSubtasks,
    renderCategoriesSheet
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.TaskApp = root.TaskApp || {};
    root.TaskApp.render = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
