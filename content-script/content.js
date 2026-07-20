/**
 * TestSnap Content Script 入口
 * 创建 Shadow DOM 容器，初始化悬浮按钮、浮层输入卡片、浮动管理面板
 */
(function () {
  'use strict';

  const TestSnap = window.TestSnap || {};
  const helpers = TestSnap.helpers;
  const constants = TestSnap.constants;

  // ==================== Shadow DOM 容器 ====================

  function createRoot() {
    if (document.getElementById('__testsnap_root__')) {
      return null;
    }
    if (window !== window.top) {
      return null;
    }
    if (!document.body) {
      return null;
    }

    const host = document.createElement('div');
    host.id = '__testsnap_root__';
    document.body.appendChild(host);

    const shadow = host.attachShadow({ mode: 'closed' });

    const styleEl = document.createElement('style');
    styleEl.textContent = getBaseStyles();
    shadow.appendChild(styleEl);

    const container = document.createElement('div');
    container.id = 'ts-container';
    shadow.appendChild(container);

    return { shadow, container };
  }

  function getBaseStyles() {
    return `
      :host {
        all: initial;
        position: fixed;
        top: 0;
        left: 0;
        width: 0;
        height: 0;
        z-index: 2147483647;
        pointer-events: none;
      }
      #ts-container {
        pointer-events: none;
      }
      #ts-container * {
        box-sizing: border-box;
        pointer-events: auto;
      }
    `;
  }

  // ==================== 初始化 ====================

  function init() {
    const root = createRoot();
    if (!root) {
      const existingHost = document.getElementById('__testsnap_root__');
      if (existingHost && existingHost.shadowRoot) {
        return;
      }
      return;
    }

    window.TestSnap = window.TestSnap || {};

    if (typeof FloatingButton !== 'undefined') {
      const btn = new FloatingButton(root);
      btn.render();
      window.__ts_btn__ = btn;

      if (typeof NotePanel !== 'undefined') {
        const panel = new NotePanel(root);

        btn.onClick = function () {
          panel.show();
        };

        panel.onClose = function () {
          btn.hide();
          updateBadge(btn);
        };

        panel.onShow = function () {
          btn.showActive();
        };

        panel.onSave = function () {
          updateBadge(btn);
        };

        window.TestSnap.showPanel = function () { panel.show(); };
        window.TestSnap.hidePanel = function () { panel.hide(); };
        window.TestSnap.togglePanel = function () { panel.toggle(); };
      }

      if (typeof ReviewPanel !== 'undefined') {
        const reviewPanel = new ReviewPanel(root);
        window.TestSnap.showReviewPanel = function () { reviewPanel.show(); };
        window.TestSnap.hideReviewPanel = function () { reviewPanel.hide(); };
        window.TestSnap.toggleReviewPanel = function () { reviewPanel.toggle(); };
      }
    }
  }

  function updateBadge(btn) {
    helpers.sendMessage(constants.ACTIONS.GET_NOTE_COUNT, { status: 'pending' })
      .then(function (count) { btn.setBadge(count); })
      .catch(function () {});
  }

  // ==================== 消息处理 ====================

  chrome.runtime.onMessage.addListener(function (request, sender, sendResponse) {
    if (request.action === 'togglePanel') {
      if (window.TestSnap.togglePanel) {
        window.TestSnap.togglePanel();
      }
      sendResponse({ success: true });
    }
    if (request.action === 'toggleReview') {
      if (window.TestSnap.toggleReviewPanel) {
        window.TestSnap.toggleReviewPanel();
      }
      sendResponse({ success: true });
    }
    if (request.action === 'refreshBadge') {
      var btn = window.__ts_btn__;
      if (btn) updateBadge(btn);
      sendResponse({ success: true });
    }
  });

  // ==================== SPA 路由监听 ====================

  let lastUrl = location.href;

  const _pushState = history.pushState;
  const _replaceState = history.replaceState;

  history.pushState = function () {
    _pushState.apply(this, arguments);
    checkUrlChange();
  };

  history.replaceState = function () {
    _replaceState.apply(this, arguments);
    checkUrlChange();
  };

  window.addEventListener('popstate', checkUrlChange);
  window.addEventListener('hashchange', checkUrlChange);

  function checkUrlChange() {
    const currentUrl = location.href;
    if (currentUrl !== lastUrl) {
      lastUrl = currentUrl;
      reinit();
    }
  }

  function reinit() {
    const existing = document.getElementById('__testsnap_root__');
    if (existing) { existing.remove(); }
    setTimeout(init, 500);
  }

  // ==================== 启动 ====================

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  // 由 Service Worker 主动推送刷新（侧边栏改动后触发）

  window.__TestSnap__ = { reinit: reinit, init: init };
})();
