/**
 * TestSnap 共享常量
 * 在 Content Script / Service Worker / Side Panel 中共享
 */
(function (global) {
  'use strict';

  global.TestSnap = global.TestSnap || {};
  global.TestSnap.constants = {

    // 消息动作
    ACTIONS: {
      SAVE_NOTE: 'saveNote',
      GET_NOTES: 'getNotes',
      SEARCH_NOTES: 'searchNotes',
      GET_NOTE_BY_ID: 'getNoteById',
      UPDATE_NOTE: 'updateNote',
      DELETE_NOTE: 'deleteNote',
      GET_TAGS: 'getTags',
      GET_DOMAINS: 'getDomains',
      GET_NOTE_COUNT: 'getNoteCount',
      EXPORT_NOTES: 'exportNotes'
    },

    // 笔记状态
    STATUS: {
      PENDING: 'pending',
      RESOLVED: 'resolved'
    },

    // 存储键（用于 localStorage）
    STORAGE_KEYS: {
      BUTTON_POSITION: 'testsnap_btn_pos',
      NOTE_PANEL_POSITION: 'testsnap_panel_pos',
      LAST_SORT: 'testsnap_last_sort',
      LAST_FILTER: 'testsnap_last_filter'
    },

    // UI 常量
    UI: {
      BUTTON_SIZE: 36,
      PANEL_WIDTH: 340,
      PANEL_MIN_HEIGHT: 200,
      TOAST_DURATION: 2000,
      FADE_DURATION: 200
    },

    // 限制
    LIMITS: {
      CONTENT_MAX_LENGTH: 5000,
      TAG_MAX_LENGTH: 20,
      TAGS_PER_NOTE_MAX: 10
    },

    // 排序选项
    SORT_OPTIONS: {
      CREATED_DESC: 'createdAt_desc',
      CREATED_ASC: 'createdAt_asc',
      DOMAIN: 'domain'
    }
  };
})(typeof self !== 'undefined' ? self : this);
