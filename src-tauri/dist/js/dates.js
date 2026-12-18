(function (root) {
  'use strict';

  const DAY_MS = 24 * 60 * 60 * 1000;

  function combineDueDate(datePart, timePart) {
    const date = String(datePart ?? '').trim();
    if (!date) return '';
    const time = String(timePart ?? '').trim();
    return time ? `${date}T${time}` : date;
  }

  function splitDueDate(dueDate) {
    const raw = String(dueDate ?? '').trim();
    if (!raw) return { date: '', time: '' };
    const match = raw.match(/^(\d{4}-\d{2}-\d{2})(?:T(\d{2}:\d{2}))?/);
    if (!match) return { date: '', time: '' };
    return {
      date: match[1],
      time: match[2] || ''
    };
  }

  function parseDueTimestamp(dueDate) {
    const { date, time } = splitDueDate(dueDate);
    if (!date) return null;

    const [y, m, d] = date.split('-').map(Number);
    if (time) {
      const [hh, mm] = time.split(':').map(Number);
      const dt = new Date(y, m - 1, d, hh, mm, 0, 0);
      return Number.isNaN(dt.getTime()) ? null : dt;
    }

    // Date-only deadlines remain due until the end of the local calendar day
    const dt = new Date(y, m - 1, d, 23, 59, 59, 999);
    return Number.isNaN(dt.getTime()) ? null : dt;
  }

  function toLocalDateKey(dateObj) {
    const y = dateObj.getFullYear();
    const m = String(dateObj.getMonth() + 1).padStart(2, '0');
    const d = String(dateObj.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function formatDueLabel(dueDate, now = new Date()) {
    const { date, time } = splitDueDate(dueDate);
    if (!date) return '';

    const [y, m, d] = date.split('-').map(Number);
    const dueDay = new Date(y, m - 1, d);
    const todayKey = toLocalDateKey(now);
    const tomorrowKey = toLocalDateKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1));
    const yesterdayKey = toLocalDateKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));

    let dayLabel;
    if (date === todayKey) {
      dayLabel = 'Today';
    } else if (date === tomorrowKey) {
      dayLabel = 'Tomorrow';
    } else if (date === yesterdayKey) {
      dayLabel = 'Yesterday';
    } else {
      const opts = { month: 'short', day: 'numeric' };
      if (y !== now.getFullYear()) opts.year = 'numeric';
      dayLabel = dueDay.toLocaleDateString(undefined, opts);
    }

    return time ? `${dayLabel}, ${time}` : dayLabel;
  }

  function getDueStatus(dueDate, done, now = new Date()) {
    const dueAt = parseDueTimestamp(dueDate);
    if (!dueAt) {
      return { state: 'none', label: '', diffMs: null };
    }

    const label = formatDueLabel(dueDate, now);
    const diffMs = dueAt.getTime() - now.getTime();

    if (done) {
      return { state: 'done', label, diffMs };
    }
    if (diffMs < 0) {
      return { state: 'overdue', label, diffMs };
    }
    if (diffMs <= DAY_MS) {
      return { state: 'soon', label, diffMs };
    }
    return { state: 'scheduled', label, diffMs };
  }

  function isDueToday(dueDate, now = new Date()) {
    const { date } = splitDueDate(dueDate);
    return Boolean(date) && date === toLocalDateKey(now);
  }

  function isUpcoming(dueDate, done, now = new Date()) {
    if (done) return false;
    const dueAt = parseDueTimestamp(dueDate);
    if (!dueAt) return false;
    return dueAt.getTime() >= now.getTime();
  }

  function isOverdue(dueDate, done, now = new Date()) {
    if (done) return false;
    const dueAt = parseDueTimestamp(dueDate);
    if (!dueAt) return false;
    return dueAt.getTime() < now.getTime();
  }

  function computeNextDueDate(dueDate, recurrence, now = new Date()) {
    if (!recurrence || recurrence === 'none') return '';

    const { date, time } = splitDueDate(dueDate);
    let baseDate;
    if (date) {
      const [y, m, d] = date.split('-').map(Number);
      baseDate = new Date(y, m - 1, d);
    } else {
      baseDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    }

    let next;
    if (recurrence === 'daily') {
      next = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate() + 1);
    } else if (recurrence === 'weekly') {
      next = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate() + 7);
    } else if (recurrence === 'monthly') {
      const targetMonth = baseDate.getMonth() + 1;
      const targetYear = baseDate.getFullYear() + Math.floor(targetMonth / 12);
      const normalizedMonth = targetMonth % 12;
      // Clamp day to the last day of the target month (e.g. Jan 31 -> Feb 28/29)
      const lastDayOfTargetMonth = new Date(targetYear, normalizedMonth + 1, 0).getDate();
      const clampedDay = Math.min(baseDate.getDate(), lastDayOfTargetMonth);
      next = new Date(targetYear, normalizedMonth, clampedDay);
    } else {
      return '';
    }

    return combineDueDate(toLocalDateKey(next), time);
  }

  const api = {
    combineDueDate,
    splitDueDate,
    parseDueTimestamp,
    toLocalDateKey,
    formatDueLabel,
    getDueStatus,
    isDueToday,
    isUpcoming,
    isOverdue,
    computeNextDueDate
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.TaskApp = root.TaskApp || {};
    root.TaskApp.dates = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
