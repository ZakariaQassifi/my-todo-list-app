(function (root) {
  'use strict';

  const REMINDER_WINDOW_MS = 60 * 60 * 1000; // Notify within 1 hour of due time (or newly overdue)
  const CHECK_INTERVAL_MS = 60 * 1000;
  const DEFAULT_TOAST_DURATION_MS = 5000;

  function showToast(message, options = {}) {
    const region = document.getElementById('toast-region');
    if (!region || !message) return null;

    const {
      actionLabel = '',
      onAction = null,
      duration = DEFAULT_TOAST_DURATION_MS
    } = options;

    // Keep snackbar region clean (Material style: at most 1 active undo snackbar)
    region.querySelectorAll('.toast').forEach((existing) => {
      existing.dataset.dismissed = 'true';
      existing.remove();
    });

    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.style.setProperty('--toast-duration', `${duration}ms`);

    const msgEl = document.createElement('span');
    msgEl.className = 'toast-message';
    msgEl.textContent = message;

    const actionsWrap = document.createElement('div');
    actionsWrap.className = 'toast-actions';

    let timerId = null;
    let remainingMs = duration;
    let lastStart = Date.now();
    let closed = false;

    const removeToast = () => {
      if (closed) return;
      closed = true;
      if (timerId) clearTimeout(timerId);
      toast.classList.add('is-leaving');
      const finish = () => toast.remove();
      const anims = typeof toast.getAnimations === 'function' ? toast.getAnimations() : [];
      if (anims.length > 0) {
        Promise.allSettled(anims.map((a) => a.finished)).then(finish);
      } else {
        setTimeout(finish, 180);
      }
    };

    const startTimer = () => {
      if (closed || remainingMs <= 0) return;
      lastStart = Date.now();
      toast.classList.remove('is-paused');
      timerId = setTimeout(removeToast, remainingMs);
    };

    const pauseTimer = () => {
      if (closed || !timerId) return;
      clearTimeout(timerId);
      timerId = null;
      remainingMs = Math.max(400, remainingMs - (Date.now() - lastStart));
      toast.classList.add('is-paused');
    };

    if (actionLabel && typeof onAction === 'function') {
      const actionBtn = document.createElement('button');
      actionBtn.type = 'button';
      actionBtn.className = 'toast-action-btn';
      actionBtn.textContent = actionLabel;
      actionBtn.addEventListener('click', () => {
        if (closed) return;
        actionBtn.disabled = true;
        onAction();
        removeToast();
      });
      actionsWrap.appendChild(actionBtn);
    }

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'toast-close';
    closeBtn.setAttribute('aria-label', 'Dismiss notification');
    closeBtn.innerHTML = '<i class="fa-solid fa-xmark" aria-hidden="true"></i>';
    closeBtn.addEventListener('click', removeToast);
    actionsWrap.appendChild(closeBtn);

    const progressEl = document.createElement('div');
    progressEl.className = 'toast-timer-bar';
    progressEl.setAttribute('aria-hidden', 'true');

    toast.addEventListener('mouseenter', pauseTimer);
    toast.addEventListener('mouseleave', startTimer);
    toast.addEventListener('focusin', pauseTimer);
    toast.addEventListener('focusout', (e) => {
      if (!toast.contains(e.relatedTarget)) startTimer();
    });

    toast.append(msgEl, actionsWrap, progressEl);
    region.appendChild(toast);

    startTimer();
    return removeToast;
  }

  function getPermissionState() {
    if (!('Notification' in root)) return 'unsupported';
    return root.Notification.permission;
  }

  async function requestPermission() {
    if (!('Notification' in root)) {
      return 'unsupported';
    }
    if (root.Notification.permission === 'granted') {
      return 'granted';
    }
    if (root.Notification.permission === 'denied') {
      return 'denied';
    }
    try {
      return await root.Notification.requestPermission();
    } catch {
      return 'denied';
    }
  }

  function sendBrowserNotification(title, body) {
    if (getPermissionState() !== 'granted') return false;
    try {
      new root.Notification(title, {
        body,
        icon: './icons/icon-192.png',
        badge: './icons/icon-192.png'
      });
      return true;
    } catch {
      return false;
    }
  }

  function checkDueTaskReminders(tasks, { enabled, onTaskNotified, now = new Date() }) {
    if (!enabled || getPermissionState() !== 'granted') return 0;

    const dates = root.TaskApp.dates;
    let triggered = 0;

    for (const task of tasks) {
      if (task.done || !task.dueDate || task.notified) continue;

      const dueAt = dates.parseDueTimestamp(task.dueDate);
      if (!dueAt) continue;

      const diffMs = dueAt.getTime() - now.getTime();
      if (diffMs <= REMINDER_WINDOW_MS) {
        const statusLabel = diffMs < 0 ? 'Overdue' : 'Due soon';
        const formatted = dates.formatDueLabel(task.dueDate, now);
        const sent = sendBrowserNotification(
          `${statusLabel}: ${task.text}`,
          `Scheduled for ${formatted}`
        );
        if (sent) {
          task.notified = true;
          triggered += 1;
        }
      }
    }

    if (triggered > 0 && typeof onTaskNotified === 'function') {
      onTaskNotified();
    }
    return triggered;
  }

  function startReminderLoop(getState, onTaskNotified) {
    return root.setInterval(() => {
      const { tasks, remindersEnabled } = getState();
      checkDueTaskReminders(tasks, {
        enabled: remindersEnabled,
        onTaskNotified
      });
    }, CHECK_INTERVAL_MS);
  }

  const api = {
    showToast,
    getPermissionState,
    requestPermission,
    sendBrowserNotification,
    checkDueTaskReminders,
    startReminderLoop
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.TaskApp = root.TaskApp || {};
    root.TaskApp.notifications = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
