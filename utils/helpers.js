/**
 * TestSnap 共享工具函数
 */
(function (global) {
  'use strict';

  const H = {};

  /**
   * 从文本中提取 #标签
   * @param {string} text
   * @returns {{ content: string, tags: string[] }}
   */
  H.parseTagsFromText = function (text) {
    const tags = [];
    const tagRegex = /#([一-鿿\wÀ-ɏ-]+)/g;
    let match;
    while ((match = tagRegex.exec(text)) !== null) {
      const tag = match[1];
      if (tag.length <= 20 && !tags.includes(tag)) {
        tags.push(tag);
      }
    }
    // 从正文中移除标签文本
    let content = text.replace(tagRegex, '').replace(/\s{2,}/g, ' ').trim();
    return { content, tags };
  };

  /**
   * 格式化时间戳为相对时间
   * @param {number} timestamp
   * @returns {string}
   */
  H.formatRelativeTime = function (timestamp) {
    const now = Date.now();
    const diff = now - timestamp;
    const seconds = Math.floor(diff / 1000);
    const minutes = Math.floor(seconds / 60);
    const hours = Math.floor(minutes / 60);
    const days = Math.floor(hours / 24);

    if (seconds < 60) return '刚刚';
    if (minutes < 60) return minutes + '分钟前';
    if (hours < 24) return hours + '小时前';
    if (days < 7) return days + '天前';
    if (days < 30) return Math.floor(days / 7) + '周前';

    const date = new Date(timestamp);
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + d;
  };

  /**
   * 格式化时间戳为完整日期时间
   * @param {number} timestamp
   * @returns {string}
   */
  H.formatFullTime = function (timestamp) {
    const date = new Date(timestamp);
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    const h = String(date.getHours()).padStart(2, '0');
    const min = String(date.getMinutes()).padStart(2, '0');
    const s = String(date.getSeconds()).padStart(2, '0');
    return y + '-' + m + '-' + d + ' ' + h + ':' + min + ':' + s;
  };

  /**
   * 提取域名
   */
  H.extractDomain = function (url) {
    try {
      return new URL(url).hostname;
    } catch (e) {
      return url || '';
    }
  };

  /**
   * 截断文本
   */
  H.truncateText = function (text, maxLen) {
    maxLen = maxLen || 80;
    if (!text || text.length <= maxLen) return text || '';
    return text.substring(0, maxLen) + '...';
  };

  /**
   * 防抖
   */
  H.debounce = function (fn, delay) {
    let timer = null;
    return function () {
      const context = this;
      const args = arguments;
      clearTimeout(timer);
      timer = setTimeout(function () {
        fn.apply(context, args);
      }, delay);
    };
  };

  /**
   * 通过 chrome.runtime.sendMessage 发送消息
   */
  H.sendMessage = function (action, payload) {
    return new Promise((resolve, reject) => {
      try {
        if (!chrome.runtime || !chrome.runtime.id) {
          reject(new Error('扩展已刷新，请刷新页面后重试'));
          return;
        }
        chrome.runtime.sendMessage({ action, payload }, (response) => {
          if (chrome.runtime.lastError) {
            var msg = chrome.runtime.lastError.message || '';
            if (msg.indexOf('Extension context invalidated') !== -1 ||
                msg.indexOf('disconnected') !== -1) {
              reject(new Error('扩展已刷新，请刷新页面后重试'));
            } else {
              reject(new Error(msg));
            }
            return;
          }
          if (response && response.success) {
            resolve(response.data);
          } else {
            reject(new Error((response && response.error) || '未知错误'));
          }
        });
      } catch (e) {
        var em = e.message || '';
        if (em.indexOf('Extension context invalidated') !== -1 ||
            em.indexOf('disconnected') !== -1) {
          reject(new Error('扩展已刷新，请刷新页面后重试'));
        } else {
          reject(e);
        }
      }
    });
  };

  /**
   * HTML 转义
   */
  H.escapeHtml = function (text) {
    const map = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#039;'
    };
    return String(text).replace(/[&<>"']/g, function (c) { return map[c]; });
  };

  /**
   * 高亮关键词
   */
  H.highlightKeyword = function (text, keyword) {
    if (!keyword || !keyword.trim()) return H.escapeHtml(text);
    const escaped = H.escapeHtml(text);
    const kw = H.escapeHtml(keyword).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return escaped.replace(new RegExp('(' + kw + ')', 'gi'), '<mark>$1</mark>');
  };

  global.TestSnap = global.TestSnap || {};
  global.TestSnap.helpers = H;
})(typeof self !== 'undefined' ? self : this);
