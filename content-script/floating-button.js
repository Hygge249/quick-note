/**
 * TestSnap 悬浮按钮
 * 右下角可拖拽的圆形按钮，点击唤起浮层输入面板
 */
var FloatingButton = (function () {
  'use strict';

  var constants = (window.TestSnap && window.TestSnap.constants) || { UI: {} };

  function FloatingButton(root) {
    this.root = root;
    this.container = root.container;
    this.shadow = root.shadow;
    this._onClick = null;
    this._badgeCount = 0;
    this._isPanelOpen = false;

    // 恢复保存的位置
    this._position = this._loadPosition();
  }

  FloatingButton.prototype = {

    render: function () {
      var self = this;

      // 按钮容器（用于拖拽定位）
      this._wrapper = document.createElement('div');
      this._wrapper.id = 'ts-floating-btn';
      this._wrapper.innerHTML = this._getHTML();
      this.container.appendChild(this._wrapper);

      // 绑定事件
      this._bindEvents();

      // 应用位置
      this._applyPosition();

      // 初始化加载未处理数量
      this._loadBadgeCount();
    },

    _getHTML: function () {
      return '<button id="ts-btn" title="随手记 (Ctrl+Shift+N)" aria-label="打开随手记">' +
        '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
        '<path d="M12 20h9"/>' +
        '<path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/>' +
        '</svg>' +
        '<span id="ts-badge" class="ts-badge hidden">0</span>' +
        '</button>';
    },

    _bindEvents: function () {
      var self = this;
      var btn = this._wrapper.querySelector('#ts-btn');

      // 点击按钮 → 唤起面板
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        if (self._onClick) {
          self._onClick();
        }
      });

      // 长按拖拽
      this._setupDrag();
    },

    // ==================== 拖拽 ====================

    _setupDrag: function () {
      var self = this;
      var btn = this._wrapper;
      var longPressTimer = null;
      var isDragging = false;
      var startX, startY, initialLeft, initialTop;
      var LONG_PRESS_DURATION = 300;

      function getPos(e) {
        return {
          x: e.touches ? e.touches[0].clientX : e.clientX,
          y: e.touches ? e.touches[0].clientY : e.clientY
        };
      }

      btn.addEventListener('mousedown', onDown);
      btn.addEventListener('touchstart', onDown, { passive: false });

      function onDown(e) {
        var pos = getPos(e);
        startX = pos.x;
        startY = pos.y;
        var rect = btn.getBoundingClientRect();
        initialLeft = rect.left;
        initialTop = rect.top;

        longPressTimer = setTimeout(function () {
          isDragging = true;
          btn.classList.add('ts-dragging');
        }, LONG_PRESS_DURATION);

        document.addEventListener('mousemove', onMove);
        document.addEventListener('mouseup', onUp);
        document.addEventListener('touchmove', onMove, { passive: false });
        document.addEventListener('touchend', onUp);
      }

      function onMove(e) {
        if (!isDragging) {
          // 检查是否移动了足够距离
          var pos = getPos(e);
          if (Math.abs(pos.x - startX) > 5 || Math.abs(pos.y - startY) > 5) {
            // 移动超过阈值，但还没到长按时间 → 取消（阻止误触拖拽）
          }
          return;
        }
        e.preventDefault();
        var pos = getPos(e);
        var dx = pos.x - startX;
        var dy = pos.y - startY;
        var left = initialLeft + dx;
        var top = initialTop + dy;

        // 边界限制
        var maxX = window.innerWidth - btn.offsetWidth - 8;
        var maxY = window.innerHeight - btn.offsetHeight - 8;
        left = Math.max(8, Math.min(left, maxX));
        top = Math.max(8, Math.min(top, maxY));

        btn.style.left = left + 'px';
        btn.style.top = top + 'px';
        btn.style.right = 'auto';
        btn.style.bottom = 'auto';

        self._position = { left: left, top: top };
      }

      function onUp() {
        clearTimeout(longPressTimer);
        document.removeEventListener('mousemove', onMove);
        document.removeEventListener('mouseup', onUp);
        document.removeEventListener('touchmove', onMove);
        document.removeEventListener('touchend', onUp);

        if (isDragging) {
          setTimeout(function () {
            btn.classList.remove('ts-dragging');
          }, 200);
          self._savePosition();
          isDragging = false;
        }
      }
    },

    // ==================== 位置持久化 ====================

    _savePosition: function () {
      try {
        localStorage.setItem(
          (constants.STORAGE_KEYS && constants.STORAGE_KEYS.BUTTON_POSITION) || 'testsnap_btn_pos',
          JSON.stringify(this._position)
        );
      } catch (e) { /* ignore */ }
    },

    _loadPosition: function () {
      try {
        var raw = localStorage.getItem(
          (constants.STORAGE_KEYS && constants.STORAGE_KEYS.BUTTON_POSITION) || 'testsnap_btn_pos'
        );
        if (raw) return JSON.parse(raw);
      } catch (e) { /* ignore */ }
      return null;
    },

    _applyPosition: function () {
      if (this._position && this._wrapper) {
        this._wrapper.style.left = this._position.left + 'px';
        this._wrapper.style.top = this._position.top + 'px';
        this._wrapper.style.right = 'auto';
        this._wrapper.style.bottom = 'auto';
      }
    },

    // ==================== 角标 ====================

    _loadBadgeCount: function () {
      var self = this;
      var helpers = (window.TestSnap && window.TestSnap.helpers);
      if (helpers && helpers.sendMessage && constants.ACTIONS) {
        helpers.sendMessage(constants.ACTIONS.GET_NOTE_COUNT, { status: 'pending' })
          .then(function (count) {
            self.setBadge(count);
          })
          .catch(function () {});
      }
    },

    setBadge: function (count) {
      this._badgeCount = count || 0;
      var badge = this._wrapper && this._wrapper.querySelector('#ts-badge');
      if (!badge) return;

      if (this._badgeCount > 0) {
        badge.textContent = this._badgeCount > 99 ? '99+' : this._badgeCount;
        badge.classList.remove('hidden');
      } else {
        badge.classList.add('hidden');
      }
    },

    // ==================== 状态 ====================

    showActive: function () {
      this._isPanelOpen = true;
      this._wrapper && this._wrapper.classList.add('ts-active');
    },

    hide: function () {
      this._isPanelOpen = false;
      this._wrapper && this._wrapper.classList.remove('ts-active');
    },

    // ==================== 事件回调 ====================

    set onClick(fn) { this._onClick = fn; },
    get onClick() { return this._onClick; }
  };

  return FloatingButton;
})();
