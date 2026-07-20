/**
 * TestSnap 浮动笔记管理面板
 * 可拖拽的浮动窗口，列表/搜索/筛选/详情/编辑/删除/导出
 */
var ReviewPanel = (function () {
  'use strict';

  var helpers = (window.TestSnap && window.TestSnap.helpers) || {};
  var constants = (window.TestSnap && window.TestSnap.constants) || {};
  var ACTIONS = constants.ACTIONS || {};

  function ReviewPanel(root) {
    this.root = root;
    this.container = root.container;
    this.shadow = root.shadow;
    this._visible = false;
    this._state = {
      notes: [],
      allTags: [],
      selectedNoteId: null,
      currentFilter: {
        status: 'all',
        tags: [],
        sortBy: 'createdAt_desc',
        keyword: ''
      },
      deleteTargetId: null,
      editTarget: null,
      _editTags: []
    };
  }

  ReviewPanel.prototype = {

    // ==================== 渲染 ====================

    _ensureDOM: function () {
      if (this._el) return;
      var self = this;

      this._el = document.createElement('div');
      this._el.id = 'ts-review-panel';
      this._el.innerHTML = this._getHTML();
      this.container.appendChild(this._el);

      this._cacheDOM();
      this._bindEvents();
      this._setupDrag();
      this._loadData();
    },

    _getHTML: function () {
      return '<div id="ts-review-inner">' +
        // 标题栏
        '<div id="ts-review-titlebar">' +
          '<span id="ts-review-title">📋 笔记管理</span>' +
          '<div id="ts-review-toolbar">' +
            '<button id="ts-review-export" title="导出笔记" class="ts-review-title-btn">📥</button>' +
            '<button id="ts-review-close" title="关闭" class="ts-review-title-btn">✕</button>' +
          '</div>' +
        '</div>' +
        // 搜索栏
        '<div id="ts-review-search-bar">' +
          '<input id="ts-review-search" type="text" placeholder="🔍 搜索笔记..." />' +
          '<button id="ts-review-search-clear" class="ts-review-clear-btn hidden">✕</button>' +
        '</div>' +
        // 筛选栏
        '<div id="ts-review-filters">' +
          '<select id="ts-review-status-filter">' +
            '<option value="all">📋 全部</option>' +
            '<option value="pending">📝 待处理</option>' +
            '<option value="resolved">✅ 已处理</option>' +
          '</select>' +
          '<select id="ts-review-sort">' +
            '<option value="createdAt_desc">🕐 最新</option>' +
            '<option value="createdAt_asc">🕐 最早</option>' +
            '<option value="domain">🌐 按域名</option>' +
          '</select>' +
        '</div>' +
        // 标签筛选条
        '<div id="ts-review-tag-bar" class="hidden"></div>' +
        // 主内容
        '<div id="ts-review-body">' +
          // 列表
          '<div id="ts-review-list-wrap">' +
            '<div id="ts-review-list"></div>' +
            '<div id="ts-review-list-empty" class="ts-review-empty">' +
              '<div class="ts-review-empty-icon">📋</div>' +
              '<p class="ts-review-empty-title">暂无笔记</p>' +
              '<p class="ts-review-empty-hint">按 <kbd>Ctrl+Shift+U</kbd> 开始记录</p>' +
            '</div>' +
            '<div id="ts-review-list-loading" class="ts-review-loading hidden">' +
              '<div class="ts-review-spinner"></div>' +
            '</div>' +
          '</div>' +
          // 详情
          '<div id="ts-review-detail">' +
            '<div id="ts-review-detail-empty" class="ts-review-empty">' +
              '<div class="ts-review-empty-icon">👈</div>' +
              '<p class="ts-review-empty-title">选择笔记查看详情</p>' +
            '</div>' +
            '<div id="ts-review-detail-content" class="hidden"></div>' +
          '</div>' +
        '</div>' +
        // 编辑弹层
        '<div id="ts-review-edit-overlay" class="ts-review-overlay hidden">' +
          '<div id="ts-review-edit-dialog">' +
            '<h3>编辑笔记</h3>' +
            '<div id="ts-review-edit-pageinfo"></div>' +
            '<textarea id="ts-review-edit-textarea" rows="5"></textarea>' +
            '<div id="ts-review-edit-tags">' +
              '<div id="ts-review-edit-tag-chips"></div>' +
              '<input id="ts-review-edit-tag-input" type="text" placeholder="+ 添加标签" maxlength="20" />' +
            '</div>' +
            '<div id="ts-review-edit-actions">' +
              '<button id="ts-review-edit-cancel" class="ts-review-btn-secondary">取消</button>' +
              '<button id="ts-review-edit-save" class="ts-review-btn-primary">保存</button>' +
            '</div>' +
          '</div>' +
        '</div>' +
        // 删除确认弹层
        '<div id="ts-review-delete-overlay" class="ts-review-overlay hidden">' +
          '<div id="ts-review-delete-dialog">' +
            '<h3>确认删除</h3>' +
            '<p>删除后不可恢复，确定要删除这条笔记吗？</p>' +
            '<div id="ts-review-delete-actions">' +
              '<button id="ts-review-delete-cancel" class="ts-review-btn-secondary">取消</button>' +
              '<button id="ts-review-delete-confirm" class="ts-review-btn-danger">确认删除</button>' +
            '</div>' +
          '</div>' +
        '</div>' +
        // Toast
        '<div id="ts-review-toast" class="ts-review-toast hidden"></div>' +
        '</div>';
    },

    _cacheDOM: function () {
      var el = this._el;
      var q = function (s) { return el.querySelector(s); };
      this._titlebar        = q('#ts-review-titlebar');
      this._searchInput     = q('#ts-review-search');
      this._searchClear     = q('#ts-review-search-clear');
      this._statusFilter    = q('#ts-review-status-filter');
      this._sortSelect      = q('#ts-review-sort');
      this._tagBar          = q('#ts-review-tag-bar');
      this._listEl          = q('#ts-review-list');
      this._listEmpty       = q('#ts-review-list-empty');
      this._listLoading     = q('#ts-review-list-loading');
      this._detailEmpty     = q('#ts-review-detail-empty');
      this._detailContent   = q('#ts-review-detail-content');
      this._editOverlay     = q('#ts-review-edit-overlay');
      this._editTextarea    = q('#ts-review-edit-textarea');
      this._editTagChips    = q('#ts-review-edit-tag-chips');
      this._editTagInput    = q('#ts-review-edit-tag-input');
      this._editPageInfo    = q('#ts-review-edit-pageinfo');
      this._deleteOverlay   = q('#ts-review-delete-overlay');
      this._toast           = q('#ts-review-toast');
    },

    // ==================== 事件绑定 ====================

    _bindEvents: function () {
      var self = this;

      // 搜索
      this._searchInput.addEventListener('input', helpers.debounce(function () {
        self._onSearch();
      }, 250));
      this._searchClear.addEventListener('click', function () { self._clearSearch(); });

      // 筛选
      this._statusFilter.addEventListener('change', function () { self._onFilterChange(); });
      this._sortSelect.addEventListener('change', function () { self._onFilterChange(); });

      // 导出
      el('ts-review-export').addEventListener('click', function () { self._onExport(); });

      // 关闭
      el('ts-review-close').addEventListener('click', function () { self.hide(); });

      // 编辑
      el('ts-review-edit-cancel').addEventListener('click', function () { self._closeEdit(); });
      el('ts-review-edit-save').addEventListener('click', function () { self._saveEdit(); });
      this._editTagInput.addEventListener('keydown', function (e) { self._onEditTagKey(e); });

      // 删除
      el('ts-review-delete-cancel').addEventListener('click', function () { self._closeDelete(); });
      el('ts-review-delete-confirm').addEventListener('click', function () { self._confirmDelete(); });

      // 遮罩关闭
      this._editOverlay.addEventListener('click', function (e) {
        if (e.target === self._editOverlay) self._closeEdit();
      });
      this._deleteOverlay.addEventListener('click', function (e) {
        if (e.target === self._deleteOverlay) self._closeDelete();
      });

      // 全局键盘
      this._keyHandler = function (e) {
        if (!self._visible) return;
        if (e.key === 'Escape') {
          if (!self._editOverlay.classList.contains('hidden')) self._closeEdit();
          else if (!self._deleteOverlay.classList.contains('hidden')) self._closeDelete();
          else self.hide();
        }
      };
      document.addEventListener('keydown', this._keyHandler, true);

      function el(id) { return self._el.querySelector('#' + id); }
    },

    // ==================== 拖拽 ====================

    _setupDrag: function () {
      var self = this;
      var bar = this._titlebar;
      var isDragging = false;
      var sx, sy, il, it;
      var panel = this._el;

      bar.addEventListener('mousedown', function (e) {
        if (e.target.tagName === 'BUTTON') return;
        isDragging = true;
        var rect = panel.getBoundingClientRect();
        sx = e.clientX; sy = e.clientY;
        il = rect.left; it = rect.top;
        // 清除居中 transform，否则拖动时位置会偏移
        panel.style.transform = 'none';
        panel.style.left = il + 'px';
        panel.style.top = it + 'px';
        panel.classList.add('ts-review-dragging');

        function move(e) {
          if (!isDragging) return;
          var l = il + (e.clientX - sx);
          var t = it + (e.clientY - sy);
          l = Math.max(-panel.offsetWidth + 60, Math.min(l, window.innerWidth - 60));
          t = Math.max(0, Math.min(t, window.innerHeight - 60));
          panel.style.left = l + 'px';
          panel.style.top = t + 'px';
          panel.style.right = 'auto';
          panel.style.bottom = 'auto';
        }

        function up() {
          isDragging = false;
          panel.classList.remove('ts-review-dragging');
          document.removeEventListener('mousemove', move);
          document.removeEventListener('mouseup', up);
        }

        document.addEventListener('mousemove', move);
        document.addEventListener('mouseup', up);
      });
    },

    // ==================== 数据 ====================

    _loadData: function () {
      var self = this;
      this._showListLoading();
      helpers.sendMessage(ACTIONS.GET_NOTES, this._state.currentFilter)
        .then(function (notes) {
          self._state.notes = notes || [];
          self._renderList();
          self._updateEmpty();
        })
        .catch(function (err) {
          self._toastMsg('加载失败: ' + err.message);
        })
        .finally(function () {
          self._hideListLoading();
        });

      helpers.sendMessage(ACTIONS.GET_TAGS)
        .then(function (tags) {
          self._state.allTags = tags || [];
          self._renderTagBar();
        })
        .catch(function () {});
    },

    // ==================== 列表渲染 ====================

    _renderList: function () {
      var list = this._listEl;
      list.innerHTML = '';

      if (this._state.notes.length === 0) return;

      var self = this;
      this._state.notes.forEach(function (note) {
        var div = document.createElement('div');
        div.className = 'ts-review-note-item' +
          (note.id === self._state.selectedNoteId ? ' ts-review-selected' : '');
        div.setAttribute('data-id', note.id);

        var icon = note.status === 'resolved' ? '✅' : '📝';
        div.innerHTML =
          '<div class="ts-review-note-head">' +
            '<span class="ts-review-note-status">' + icon + '</span>' +
            '<span class="ts-review-note-domain">' + helpers.escapeHtml(note.pageDomain || '') + '</span>' +
            '<span class="ts-review-note-time">' + helpers.formatRelativeTime(note.createdAt) + '</span>' +
          '</div>' +
          '<div class="ts-review-note-body">' + helpers.escapeHtml(helpers.truncateText(note.content, 80)) + '</div>' +
          (note.tags.length > 0
            ? '<div class="ts-review-note-tags">' + note.tags.map(function (t) {
                return '<span class="ts-review-note-tag">#' + helpers.escapeHtml(t) + '</span>';
              }).join('') + '</div>'
            : '');

        div.addEventListener('click', function () { self._selectNote(note); });
        list.appendChild(div);
      });
    },

    _updateEmpty: function () {
      var empty = this._state.notes.length === 0;
      if (empty) {
        this._listEmpty.classList.remove('hidden');
      } else {
        this._listEmpty.classList.add('hidden');
      }
    },

    _selectNote: function (note) {
      this._state.selectedNoteId = note.id;
      this._listEl.querySelectorAll('.ts-review-note-item').forEach(function (el) {
        el.classList.remove('ts-review-selected');
      });
      var item = this._listEl.querySelector('[data-id="' + note.id + '"]');
      if (item) item.classList.add('ts-review-selected');
      this._renderDetail(note);
    },

    // ==================== 详情 ====================

    _renderDetail: function (note) {
      this._detailEmpty.classList.add('hidden');
      this._detailContent.classList.remove('hidden');

      var statusLabel = note.status === 'resolved' ? '✅ 已处理' : '📝 待处理';
      var toggleLabel = note.status === 'resolved' ? '标记待处理' : '标记已处理';

      this._detailContent.innerHTML =
        '<div class="ts-review-detail-head">' +
          '<h3 class="ts-review-detail-title">' + helpers.escapeHtml(note.pageTitle || '无页面标题') + '</h3>' +
          '<span class="ts-review-detail-status ' + note.status + '">' + statusLabel + '</span>' +
        '</div>' +
        '<div class="ts-review-detail-meta">' +
          '<div class="ts-review-detail-row"><span class="ts-review-detail-label">页面</span>' +
            '<a class="ts-review-detail-link" href="' + helpers.escapeHtml(note.pageUrl) + '" target="_blank">' +
              helpers.escapeHtml(helpers.truncateText(note.pageUrl, 40)) + '</a></div>' +
          '<div class="ts-review-detail-row"><span class="ts-review-detail-label">域名</span>' +
            '<span>' + helpers.escapeHtml(note.pageDomain) + '</span></div>' +
          '<div class="ts-review-detail-row"><span class="ts-review-detail-label">时间</span>' +
            '<span>' + helpers.formatFullTime(note.createdAt) + '</span></div>' +
          (note.tags.length > 0
            ? '<div class="ts-review-detail-row"><span class="ts-review-detail-label">标签</span>' +
                '<span>' + note.tags.map(function (t) {
                  return '<span class="ts-review-detail-tag">#' + helpers.escapeHtml(t) + '</span>';
                }).join(' ') + '</span></div>'
            : '') +
        '</div>' +
        '<div class="ts-review-detail-content-text">' + helpers.escapeHtml(note.content) + '</div>' +
        '<div class="ts-review-detail-actions">' +
          '<button data-action="copy" class="ts-review-act-btn">📋 复制</button>' +
          '<button data-action="open" class="ts-review-act-btn">🔗 打开</button>' +
          '<button data-action="toggle" class="ts-review-act-btn">' + toggleLabel + '</button>' +
          '<button data-action="edit" class="ts-review-act-btn">✏️ 编辑</button>' +
          '<button data-action="delete" class="ts-review-btn-danger-outline ts-review-act-btn">🗑 删除</button>' +
        '</div>';

      var self = this;
      this._detailContent.querySelectorAll('.ts-review-act-btn').forEach(function (btn) {
        btn.addEventListener('click', function () {
          self._handleAction(this.getAttribute('data-action'), note);
        });
      });
    },

    _handleAction: function (action, note) {
      switch (action) {
        case 'copy':
          navigator.clipboard.writeText(note.content).catch(function () {});
          this._toastMsg('✅ 已复制');
          break;
        case 'open':
          window.open(note.pageUrl, '_blank');
          break;
        case 'toggle':
          this._toggleStatus(note);
          break;
        case 'edit':
          this._openEdit(note);
          break;
        case 'delete':
          this._openDelete(note.id);
          break;
      }
    },

    // ==================== 搜索筛选 ====================

    _onSearch: function () {
      var kw = this._searchInput.value.trim();
      if (kw) {
        this._searchClear.classList.remove('hidden');
      } else {
        this._searchClear.classList.add('hidden');
      }
      this._state.currentFilter.keyword = kw;

      var self = this;
      if (kw) {
        helpers.sendMessage(ACTIONS.SEARCH_NOTES, { keyword: kw })
          .then(function (notes) {
            self._state.notes = notes || [];
            self._renderList();
            self._updateEmpty();
          });
      } else {
        this._loadData();
      }
    },

    _clearSearch: function () {
      this._searchInput.value = '';
      this._searchClear.classList.add('hidden');
      this._state.currentFilter.keyword = '';
      this._loadData();
    },

    _onFilterChange: function () {
      this._state.currentFilter.status = this._statusFilter.value;
      this._state.currentFilter.sortBy = this._sortSelect.value;
      this._loadData();
    },

    _renderTagBar: function () {
      var tags = this._state.allTags;
      if (tags.length === 0) {
        this._tagBar.classList.add('hidden');
        return;
      }
      this._tagBar.classList.remove('hidden');
      var self = this;
      this._tagBar.innerHTML = tags.map(function (t) {
        var active = self._state.currentFilter.tags.indexOf(t) !== -1;
        return '<span class="ts-review-tag-chip' + (active ? ' active' : '') +
          '" data-tag="' + helpers.escapeHtml(t) + '">#' + helpers.escapeHtml(t) + '</span>';
      }).join('');

      this._tagBar.querySelectorAll('.ts-review-tag-chip').forEach(function (chip) {
        chip.addEventListener('click', function () {
          var tag = this.getAttribute('data-tag');
          var idx = self._state.currentFilter.tags.indexOf(tag);
          if (idx === -1) self._state.currentFilter.tags.push(tag);
          else self._state.currentFilter.tags.splice(idx, 1);
          self._renderTagBar();
          self._loadData();
        });
      });
    },

    // ==================== 编辑 ====================

    _openEdit: function (note) {
      this._state.editTarget = note;
      this._editTextarea.value = note.content;
      this._editPageInfo.textContent = note.pageTitle + ' | ' + note.pageUrl;
      this._state._editTags = note.tags ? note.tags.slice() : [];
      this._renderEditTags();
      this._editOverlay.classList.remove('hidden');
      setTimeout(function () { this._editTextarea.focus(); }.bind(this), 100);
    },

    _renderEditTags: function () {
      var tags = this._state._editTags;
      var self = this;
      this._editTagChips.innerHTML = tags.map(function (t) {
        return '<span class="ts-review-edit-tag">#' + helpers.escapeHtml(t) +
          '<button data-tag="' + helpers.escapeHtml(t) + '">×</button></span>';
      }).join('');

      this._editTagChips.querySelectorAll('button').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var tag = this.getAttribute('data-tag');
          var idx = self._state._editTags.indexOf(tag);
          if (idx !== -1) { self._state._editTags.splice(idx, 1); self._renderEditTags(); }
        });
      });
    },

    _onEditTagKey: function (e) {
      if (e.key === 'Enter' || e.key === ',') {
        e.preventDefault();
        var tag = this._editTagInput.value.trim().replace(/^#+/, '');
        if (tag && this._state._editTags.indexOf(tag) === -1 && this._state._editTags.length < 10) {
          this._state._editTags.push(tag);
          this._renderEditTags();
        }
        this._editTagInput.value = '';
      }
    },

    _saveEdit: function () {
      var self = this;
      var note = this._state.editTarget;
      if (!note) return;
      var content = this._editTextarea.value.trim();
      if (!content) { this._toastMsg('内容不能为空'); return; }

      helpers.sendMessage(ACTIONS.UPDATE_NOTE, {
        id: note.id,
        updates: { content: content, tags: this._state._editTags }
      }).then(function (updated) {
        var idx = self._state.notes.findIndex(function (n) { return n.id === updated.id; });
        if (idx !== -1) self._state.notes[idx] = updated;
        self._renderList();
        if (self._state.selectedNoteId === updated.id) self._renderDetail(updated);
        self._closeEdit();
        self._toastMsg('✅ 已更新');
      }).catch(function (err) {
        self._toastMsg('更新失败: ' + err.message);
      });
    },

    _closeEdit: function () {
      this._editOverlay.classList.add('hidden');
      this._state.editTarget = null;
    },

    // ==================== 删除 ====================

    _openDelete: function (id) {
      this._state.deleteTargetId = id;
      this._deleteOverlay.classList.remove('hidden');
    },

    _confirmDelete: function () {
      var self = this;
      var id = this._state.deleteTargetId;
      if (!id) return;

      helpers.sendMessage(ACTIONS.DELETE_NOTE, { id: id })
        .then(function () {
          self._state.notes = self._state.notes.filter(function (n) { return n.id !== id; });
          if (self._state.selectedNoteId === id) {
            self._detailContent.classList.add('hidden');
            self._detailEmpty.classList.remove('hidden');
            self._state.selectedNoteId = null;
          }
          self._renderList();
          self._updateEmpty();
          self._toastMsg('已删除');
        })
        .catch(function (err) { self._toastMsg('删除失败: ' + err.message); })
        .finally(function () { self._closeDelete(); });
    },

    _closeDelete: function () {
      this._deleteOverlay.classList.add('hidden');
      this._state.deleteTargetId = null;
    },

    // ==================== 状态切换 ====================

    _toggleStatus: function (note) {
      var self = this;
      var newStatus = note.status === 'resolved' ? 'pending' : 'resolved';
      helpers.sendMessage(ACTIONS.UPDATE_NOTE, { id: note.id, updates: { status: newStatus } })
        .then(function (updated) {
          var idx = self._state.notes.findIndex(function (n) { return n.id === updated.id; });
          if (idx !== -1) self._state.notes[idx] = updated;
          self._renderList();
          self._renderDetail(updated);
        })
        .catch(function (err) { self._toastMsg('操作失败: ' + err.message); });
    },

    // ==================== 导出 ====================

    _onExport: function () {
      var self = this;
      var btn = this._el.querySelector('#ts-review-export');
      btn.textContent = '⏳';
      btn.disabled = true;

      helpers.sendMessage(ACTIONS.EXPORT_NOTES, { format: 'markdown' })
        .then(function (result) {
          if (result && result.dataUrl) {
            var a = document.createElement('a');
            a.href = result.dataUrl;
            a.download = result.filename;
            a.click();
            self._toastMsg('✅ 已导出 ' + result.count + ' 条');
          }
        })
        .catch(function (err) { self._toastMsg('导出失败: ' + err.message); })
        .finally(function () {
          btn.textContent = '📥';
          btn.disabled = false;
        });
    },

    // ==================== 显示/隐藏 ====================

    show: function () {
      this._ensureDOM();
      if (this._visible) return;
      this._visible = true;
      this._el.classList.add('ts-review-visible');
      this._loadData();
      if (this._onShow) this._onShow();
    },

    hide: function () {
      if (!this._visible || !this._el) return;
      this._visible = false;
      this._el.classList.remove('ts-review-visible');
      this._closeEdit();
      this._closeDelete();
      if (this._onClose) this._onClose();
    },

    toggle: function () {
      this._visible ? this.hide() : this.show();
    },

    // ==================== 辅助 ====================

    _showListLoading: function () { this._listLoading.classList.remove('hidden'); },
    _hideListLoading: function () { this._listLoading.classList.add('hidden'); },

    _toastMsg: function (msg) {
      var t = this._toast;
      t.textContent = msg;
      t.classList.remove('hidden');
      t.classList.add('ts-review-toast-show');
      clearTimeout(t._timer);
      t._timer = setTimeout(function () {
        t.classList.remove('ts-review-toast-show');
        t.classList.add('hidden');
      }, 2000);
    },

    set onClose(fn) { this._onClose = fn; },
    set onShow(fn) { this._onShow = fn; }
  };

  return ReviewPanel;
})();
