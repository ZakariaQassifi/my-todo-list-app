(function (root) {
  'use strict';

  const PRESET_TAGS = ['Work', 'Personal', 'Shopping', 'Study', 'Dev'];

  const PRESET_TAG_TONES = {
    dev: 0,
    study: 1,
    work: 2,
    personal: 3,
    shopping: 5
  };

  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function escapeRegex(value) {
    return String(value ?? '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function highlightMatch(text, query) {
    const safeText = escapeHtml(text);
    const trimmed = String(query ?? '').trim();
    if (!trimmed) return safeText;

    const regex = new RegExp(`(${escapeRegex(trimmed)})`, 'gi');
    return safeText.replace(regex, '<mark>$1</mark>');
  }

  function normalizeTag(tag) {
    return String(tag ?? '')
      .trim()
      .replace(/\s+/g, ' ')
      .slice(0, 24);
  }

  function getTagTone(tag) {
    const key = normalizeTag(tag).toLowerCase();
    if (Object.prototype.hasOwnProperty.call(PRESET_TAG_TONES, key)) {
      return PRESET_TAG_TONES[key];
    }
    let hash = 0;
    for (let i = 0; i < key.length; i++) {
      hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
    }
    return hash % 6;
  }

  function formatCreatedDate(date = new Date()) {
    const day = String(date.getDate()).padStart(2, '0');
    const month = String(date.getMonth() + 1).padStart(2, '0');
    return `${day}/${month}/${date.getFullYear()}`;
  }

  /**
   * Renders safe, escaped inline markdown for task notes.
   * Supports bold, italic, inline code, https/http links, and bullet lists.
   */
  function renderMarkdownLite(rawText) {
    const text = String(rawText ?? '').trim();
    if (!text) {
      return '<span class="note-preview-empty">No notes yet. Switch to Edit to add details.</span>';
    }

    const formatInline = (line) => {
      let escaped = escapeHtml(line);
      escaped = escaped.replace(/`([^`]+)`/g, '<code>$1</code>');
      escaped = escaped.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
      escaped = escaped.replace(/\*([^*]+)\*/g, '<em>$1</em>');
      escaped = escaped.replace(
        /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
        '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>'
      );
      return escaped;
    };

    const lines = text.split(/\r?\n/);
    const html = [];
    let inList = false;

    for (const line of lines) {
      const bulletMatch = line.match(/^\s*[-*]\s+(.+)$/);
      if (bulletMatch) {
        if (!inList) {
          html.push('<ul>');
          inList = true;
        }
        html.push(`<li>${formatInline(bulletMatch[1])}</li>`);
      } else {
        if (inList) {
          html.push('</ul>');
          inList = false;
        }
        if (line.trim() === '') {
          html.push('<br>');
        } else {
          html.push(`<div>${formatInline(line)}</div>`);
        }
      }
    }

    if (inList) {
      html.push('</ul>');
    }

    return html.join('');
  }

  const api = {
    PRESET_TAGS,
    escapeHtml,
    escapeRegex,
    highlightMatch,
    normalizeTag,
    getTagTone,
    formatCreatedDate,
    renderMarkdownLite
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.TaskApp = root.TaskApp || {};
    root.TaskApp.utils = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
