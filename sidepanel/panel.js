/**
 * TestSnap 侧边栏 — 笔记管理
 * 列表渲染、搜索、筛选、详情、编辑、删除、导出
 */
(function () {
  'use strict';

  var helpers = (window.TestSnap && window.TestSnap.helpers) || {};
  var constants = (window.TestSnap && window.TestSnap.constants) || {};
  var ACTIONS = constants.ACTIONS || {};

  // ==================== 状态 ====================

  var state = {
    notes: [],
    allTags: [],
    allDomains: [],
    selectedNoteId: null,
    currentFilter: {
      status: 'all',
      tags: [],
      domain: null,
      sortBy: 'createdAt_desc',
      keyword: ''
    },
    deleteTargetId: null,
    editTarget: null
  };

  // ==================== DOM 引用 ====================

  var $ = function (id) { return document.getElementById(id); };

  var els = {
    searchInput:       $('sp-search-input'),
    searchClear:       $('sp-search-clear'),
    statusFilter:      $('sp-status-filter'),
    sortSelect:        $('sp-sort-select'),
    tagBar:            $('sp-tag-bar'),
    tagChips:          $('sp-tag-chips'),
    listContainer:     $('sp-list'),
    listEmpty:         $('sp-list-empty'),
    listLoading:       $('sp-list-loading'),
    detailEmpty:       $('sp-detail-empty'),
    detailContent:     $('sp-detail-content'),
    editOverlay:       $('sp-edit-overlay'),
    editTextarea:      $('sp-edit-textarea'),
    editTagChips:      $('sp-edit-tag-chips'),
    editTagInput:      $('sp-edit-tag-input'),
    editPageInfo:      $('sp-edit-pageinfo'),
    deleteOverlay:     $('sp-delete-overlay'),
    refreshBtn:        $('sp-refresh-btn'),
    exportBtn:         $('sp-export-btn'),
    toast:             $('sp-toast')
  };

  // ==================== 初始化 ====================

  function init() {
    loadNotes();
    loadTags();
    bindEvents();

    // 恢复上次的筛选/排序偏好
    try {
      var saved = localStorage.getItem('testsnap_sidepanel_state');
      if (saved) {
        var savedState = JSON.parse(saved);
        if (savedState.status) els.statusFilter.value = savedState.status;
        if (savedState.sortBy) els.sortSelect.value = savedState.sortBy;
        state.currentFilter.status = els.statusFilter.value;
        state.currentFilter.sortBy = els.sortSelect.value;
      }
    } catch (e) { /* ignore */ }
  }

  function bindEvents() {
    // 搜索
    els.searchInput.addEventListener('input', helpers.debounce(onSearch, 250));
    els.searchClear.addEventListener('click', clearSearch);

    // 筛选
    els.statusFilter.addEventListener('change', onFilterChange);
    els.sortSelect.addEventListener('change', onFilterChange);

    // 刷新
    els.refreshBtn.addEventListener('click', refreshData);

    // 导出
    els.exportBtn.addEventListener('click', onExport);

    // 编辑弹层
    $('sp-edit-cancel').addEventListener('click', closeEditDialog);
    $('sp-edit-save').addEventListener('click', saveEdit);
    els.editTagInput.addEventListener('keydown', onEditTagKeydown);

    // 删除弹层
    $('sp-delete-cancel').addEventListener('click', closeDeleteDialog);
    $('sp-delete-confirm').addEventListener('click', confirmDelete);

    // 点击弹层遮罩关闭
    els.editOverlay.addEventListener('click', function (e) {
      if (e.target === els.editOverlay) closeEditDialog();
    });
    els.deleteOverlay.addEventListener('click', function (e) {
      if (e.target === els.deleteOverlay) closeDeleteDialog();
    });

    // 键盘快捷键
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        if (!els.editOverlay.classList.contains('hidden')) closeEditDialog();
        else if (!els.deleteOverlay.classList.contains('hidden')) closeDeleteDialog();
      }
    });
  }

  // ==================== 数据加载 ====================

  function loadNotes() {
    showLoading();
    helpers.sendMessage(ACTIONS.GET_NOTES, state.currentFilter)
      .then(function (notes) {
        state.notes = notes || [];
        renderList();
        updateEmptyState();
        savePanelState();
      })
      .catch(function (err) {
        showToast('加载失败: ' + err.message);
      })
      .finally(function () {
        hideLoading();
      });
  }

  function loadTags() {
    helpers.sendMessage(ACTIONS.GET_TAGS)
      .then(function (tags) {
        state.allTags = tags || [];
        renderTagFilters();
      })
      .catch(function () {});
  }

  function refreshData() {
    loadNotes();
    loadTags();
  }

  // ==================== 列表渲染 ====================

  function renderList() {
    var list = els.listContainer;
    list.innerHTML = '';

    if (state.notes.length === 0) {
      return;
    }

    state.notes.forEach(function (note) {
      var item = createNoteItem(note);
      list.appendChild(item);
    });

    // 如果之前有选中项，重新高亮
    if (state.selectedNoteId) {
      var selected = list.querySelector('[data-id="' + state.selectedNoteId + '"]');
      if (selected) {
        selected.classList.add('ts-selected');
        // 刷新详情
        var note = state.notes.find(function (n) { return n.id === state.selectedNoteId; });
        if (note) renderDetail(note);
      } else {
        // 之前的选中项已被筛选出去
        showDetailEmpty();
      }
    }
  }

  function createNoteItem(note) {
    var div = document.createElement('div');
    div.className = 'sp-note-item' + (note.id === state.selectedNoteId ? ' ts-selected' : '');
    div.setAttribute('data-id', note.id);

    var statusIcon = note.status === 'resolved' ? '✅' : '📝';

    var toggleIcon = note.status === 'resolved' ? '✅' : '📝';
    var toggleTitle = note.status === 'resolved' ? '标记待处理' : '标记已处理';
    var pinTitle = note.pinned ? '取消置顶' : '置顶';

    div.innerHTML =
      '<div class="sp-note-item-header">' +
        '<button class="sp-note-pin' + (note.pinned ? ' pinned' : '') + '" data-act="pin" title="' + pinTitle + '">📌</button>' +
        '<span class="sp-note-status">' + toggleIcon + '</span>' +
        '<span class="sp-note-domain">' + helpers.escapeHtml(note.pageDomain || '') + '</span>' +
        '<span class="sp-note-time">' + helpers.formatRelativeTime(note.createdAt) + '</span>' +
        '<span class="sp-note-actions">' +
          '<button class="sp-note-act-btn" data-act="toggle" title="' + toggleTitle + '">' + toggleIcon + '</button>' +
          '<button class="sp-note-act-btn" data-act="copy" title="复制内容">📋</button>' +
          '<button class="sp-note-act-btn" data-act="open" title="打开页面">🔗</button>' +
          '<button class="sp-note-act-btn sp-note-act-del" data-act="delete" title="删除">🗑</button>' +
        '</span>' +
      '</div>' +
      '<div class="sp-note-item-content">' + helpers.escapeHtml(helpers.truncateText(note.content, 100)) + '</div>' +
      (note.tags.length > 0
        ? '<div class="sp-note-item-tags">' +
            note.tags.map(function (t) {
              return '<span class="sp-note-tag">#' + helpers.escapeHtml(t) + '</span>';
            }).join('') +
          '</div>'
        : '');

    // 绑定操作按钮
    div.querySelectorAll('.sp-note-act-btn').forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        var act = this.getAttribute('data-act');
        if (act === 'toggle') toggleNoteStatus(note);
        else if (act === 'copy') { navigator.clipboard.writeText(note.content); showToast('✅ 已复制'); }
        else if (act === 'open') chrome.tabs.create({ url: note.pageUrl });
        else if (act === 'delete') openDeleteDialog(note.id);
        else if (act === 'pin') togglePin(note);
      });
    });

    // 点击列表项 → 查看详情
    div.addEventListener('click', function (e) {
      if (e.target.closest('.sp-note-act-btn')) return;
      selectNote(note);
    });

    return div;
  }

  function selectNote(note) {
    state.selectedNoteId = note.id;

    // 更新列表高亮
    els.listContainer.querySelectorAll('.sp-note-item').forEach(function (el) {
      el.classList.remove('ts-selected');
    });
    var item = els.listContainer.querySelector('[data-id="' + note.id + '"]');
    if (item) item.classList.add('ts-selected');

    // 渲染详情
    renderDetail(note);
  }

  function updateEmptyState() {
    var isEmpty = state.notes.length === 0;
    var hasFilter = state.currentFilter.keyword ||
                    state.currentFilter.status !== 'all' ||
                    state.currentFilter.tags.length > 0;

    if (isEmpty) {
      els.listEmpty.classList.remove('hidden');
      if (hasFilter) {
        els.listEmpty.querySelector('.sp-empty-text').textContent = '没有匹配的笔记';
        els.listEmpty.querySelector('.sp-empty-hint').textContent = '尝试调整筛选条件';
      } else {
        els.listEmpty.querySelector('.sp-empty-text').textContent = '暂无笔记';
        els.listEmpty.querySelector('.sp-empty-hint').innerHTML = '在任意网页按 <kbd>Ctrl+Shift+U</kbd> 开始记录';
      }
    } else {
      els.listEmpty.classList.add('hidden');
    }
  }

  // ==================== 详情渲染 ====================

  function renderDetail(note) {
    els.detailEmpty.classList.add('hidden');
    els.detailContent.classList.remove('hidden');

    var statusLabel = note.status === 'resolved' ? '✅ 已处理' : '📝 待处理';
    var toggleLabel = note.status === 'resolved' ? '标记为待处理' : '标记为已处理';

    els.detailContent.innerHTML =
      '<div class="sp-detail-header">' +
        '<h2 class="sp-detail-title">' + helpers.escapeHtml(note.pageTitle || '无页面标题') + '</h2>' +
        '<span class="sp-detail-status ' + note.status + '">' + statusLabel + '</span>' +
      '</div>' +
      '<div class="sp-detail-meta">' +
        '<div class="sp-detail-meta-item">' +
          '<span class="sp-detail-meta-label">页面</span>' +
          '<a class="sp-detail-link" href="#" title="打开源页面" data-url="' + helpers.escapeHtml(note.pageUrl) + '">' +
            helpers.escapeHtml(helpers.truncateText(note.pageUrl, 50)) +
          '</a>' +
        '</div>' +
        '<div class="sp-detail-meta-item">' +
          '<span class="sp-detail-meta-label">域名</span>' +
          '<span>' + helpers.escapeHtml(note.pageDomain) + '</span>' +
        '</div>' +
        '<div class="sp-detail-meta-item">' +
          '<span class="sp-detail-meta-label">时间</span>' +
          '<span>' + helpers.formatFullTime(note.createdAt) + '</span>' +
        '</div>' +
        (note.tags.length > 0
          ? '<div class="sp-detail-meta-item">' +
              '<span class="sp-detail-meta-label">标签</span>' +
              '<span>' + note.tags.map(function (t) {
                return '<span class="sp-detail-tag">#' + helpers.escapeHtml(t) + '</span>';
              }).join(' ') + '</span>' +
            '</div>'
          : '') +
      '</div>' +
      '<div class="sp-detail-body">' +
        '<div class="sp-detail-content-text">' + helpers.escapeHtml(note.content) + '</div>' +
        (note.images && note.images.length > 0
          ? '<div class="sp-detail-images">' + note.images.map(function (img) {
              return '<img src="' + img.dataUrl + '" class="sp-detail-image" />';
            }).join('') + '</div>'
          : '') +
      '</div>' +
      '<div class="sp-detail-actions">' +
        '<button class="sp-btn-secondary sp-action-btn" data-action="copy">📋 复制</button>' +
        '<button class="sp-btn-secondary sp-action-btn" data-action="open">🔗 打开页面</button>' +
        '<button class="sp-btn-secondary sp-action-btn" data-action="toggle">' + toggleLabel + '</button>' +
        '<button class="sp-btn-secondary sp-action-btn" data-action="edit">✏️ 编辑</button>' +
        '<button class="sp-btn-danger-outline sp-action-btn" data-action="delete">🗑 删除</button>' +
      '</div>';

    // 绑定操作按钮
    els.detailContent.querySelectorAll('.sp-action-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var action = this.getAttribute('data-action');
        handleDetailAction(action, note);
      });
    });

    // 绑定页面链接（防止 target="_blank" 被拦截）
    var link = els.detailContent.querySelector('.sp-detail-link');
    if (link) {
      link.addEventListener('click', function (e) {
        e.preventDefault();
        chrome.tabs.create({ url: this.getAttribute('data-url') });
      });
    }

    // 绑定图片点击放大（弹层预览）
    els.detailContent.querySelectorAll('.sp-detail-image').forEach(function (img) {
      img.style.cursor = 'pointer';
      img.addEventListener('click', function () {
        showImagePreview(this.src);
      });
    });
  }

  function handleDetailAction(action, note) {
    switch (action) {
      case 'copy':
        copyToClipboard(note.content);
        showToast('已复制到剪贴板');
        break;
      case 'open':
        chrome.tabs.create({ url: note.pageUrl });
        break;
      case 'toggle':
        toggleNoteStatus(note);
        break;
      case 'edit':
        openEditDialog(note);
        break;
      case 'delete':
        openDeleteDialog(note.id);
        break;
    }
  }

  function showDetailEmpty() {
    state.selectedNoteId = null;
    els.detailContent.classList.add('hidden');
    els.detailEmpty.classList.remove('hidden');
  }

  // ==================== 搜索 & 筛选 ====================

  function onSearch() {
    var keyword = els.searchInput.value.trim();

    if (keyword) {
      els.searchClear.classList.remove('hidden');
    } else {
      els.searchClear.classList.add('hidden');
    }

    state.currentFilter.keyword = keyword;

    if (keyword) {
      helpers.sendMessage(ACTIONS.SEARCH_NOTES, { keyword: keyword })
        .then(function (notes) {
          state.notes = notes || [];
          renderList();
          updateEmptyState();
        })
        .catch(function (err) {
          showToast('搜索失败: ' + err.message);
        });
    } else {
      loadNotes();
    }
  }

  function clearSearch() {
    els.searchInput.value = '';
    els.searchClear.classList.add('hidden');
    state.currentFilter.keyword = '';
    loadNotes();
  }

  function onFilterChange() {
    state.currentFilter.status = els.statusFilter.value;
    state.currentFilter.sortBy = els.sortSelect.value;
    savePanelState();

    if (state.currentFilter.keyword) {
      onSearch();
    } else {
      loadNotes();
    }
  }

  function renderTagFilters() {
    if (state.allTags.length === 0) {
      els.tagBar.classList.add('hidden');
      return;
    }
    els.tagBar.classList.remove('hidden');
    els.tagChips.innerHTML = state.allTags.map(function (tag) {
      var active = state.currentFilter.tags.indexOf(tag) !== -1;
      return '<span class="sp-tag-filter-chip' + (active ? ' active' : '') +
        '" data-tag="' + helpers.escapeHtml(tag) + '">#' + helpers.escapeHtml(tag) + '</span>';
    }).join('');

    els.tagChips.querySelectorAll('.sp-tag-filter-chip').forEach(function (chip) {
      chip.addEventListener('click', function () {
        var tag = this.getAttribute('data-tag');
        var idx = state.currentFilter.tags.indexOf(tag);
        if (idx === -1) {
          state.currentFilter.tags.push(tag);
        } else {
          state.currentFilter.tags.splice(idx, 1);
        }
        renderTagFilters();
        applyAllFilters();
      });
    });
  }

  function applyAllFilters() {
    var keyword = state.currentFilter.keyword;
    if (keyword) {
      helpers.sendMessage(ACTIONS.SEARCH_NOTES, { keyword: keyword })
        .then(function (notes) {
          state.notes = notes || [];
          // 客户端再按标签筛选
          if (state.currentFilter.tags.length > 0) {
            state.notes = state.notes.filter(function (n) {
              return state.currentFilter.tags.every(function (t) {
                return n.tags.indexOf(t) !== -1;
              });
            });
          }
          // 客户端按状态筛选
          if (state.currentFilter.status !== 'all') {
            state.notes = state.notes.filter(function (n) {
              return n.status === state.currentFilter.status;
            });
          }
          sortNotes();
          renderList();
          updateEmptyState();
        });
    } else {
      loadNotes();
    }
  }

  function sortNotes() {
    var sort = state.currentFilter.sortBy;
    if (sort === 'createdAt_desc') {
      state.notes.sort(function (a, b) { return b.createdAt - a.createdAt; });
    } else if (sort === 'createdAt_asc') {
      state.notes.sort(function (a, b) { return a.createdAt - b.createdAt; });
    } else if (sort === 'domain') {
      state.notes.sort(function (a, b) { return a.pageDomain.localeCompare(b.pageDomain); });
    }
  }

  // ==================== 编辑笔记 ====================

  function openEditDialog(note) {
    state.editTarget = note;
    els.editTextarea.value = note.content;
    els.editPageInfo.textContent = note.pageTitle + ' | ' + note.pageUrl;
    els.editOverlay.classList.remove('hidden');

    // 渲染标签
    renderEditTags(note.tags);

    setTimeout(function () {
      els.editTextarea.focus();
    }, 100);
  }

  function renderEditTags(tags) {
    state._editTags = tags ? tags.slice() : [];

    els.editTagChips.innerHTML = state._editTags.map(function (tag) {
      return '<span class="sp-detail-tag">#' + helpers.escapeHtml(tag) +
        '<button class="ts-tag-remove" data-tag="' + helpers.escapeHtml(tag) + '">×</button></span>';
    }).join('');

    els.editTagChips.querySelectorAll('.ts-tag-remove').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var tag = this.getAttribute('data-tag');
        var idx = state._editTags.indexOf(tag);
        if (idx !== -1) {
          state._editTags.splice(idx, 1);
          renderEditTags(state._editTags);
        }
      });
    });
  }

  function onEditTagKeydown(e) {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      var tag = els.editTagInput.value.trim().replace(/^#+/, '');
      if (tag && state._editTags.indexOf(tag) === -1 && state._editTags.length < 10) {
        state._editTags.push(tag);
        renderEditTags(state._editTags);
      }
      els.editTagInput.value = '';
    }
  }

  function saveEdit() {
    if (!state.editTarget) return;

    var content = els.editTextarea.value.trim();
    if (!content) {
      showToast('内容不能为空');
      return;
    }

    helpers.sendMessage(ACTIONS.UPDATE_NOTE, {
      id: state.editTarget.id,
      updates: {
        content: content,
        tags: state._editTags || state.editTarget.tags
      }
    })
    .then(function (updated) {
      // 更新本地列表
      var idx = state.notes.findIndex(function (n) { return n.id === updated.id; });
      if (idx !== -1) {
        state.notes[idx] = updated;
      }
      renderList();
      if (state.selectedNoteId === updated.id) {
        renderDetail(updated);
      }
      closeEditDialog();
      showToast('✅ 已更新');
    })
    .catch(function (err) {
      showToast('更新失败: ' + err.message);
    });
  }

  function closeEditDialog() {
    els.editOverlay.classList.add('hidden');
    state.editTarget = null;
  }

  // ==================== 删除笔记 ====================

  function openDeleteDialog(id) {
    state.deleteTargetId = id;
    els.deleteOverlay.classList.remove('hidden');
  }

  function confirmDelete() {
    if (!state.deleteTargetId) return;

    helpers.sendMessage(ACTIONS.DELETE_NOTE, { id: state.deleteTargetId })
      .then(function () {
        // 从本地列表移除
        state.notes = state.notes.filter(function (n) { return n.id !== state.deleteTargetId; });
        if (state.selectedNoteId === state.deleteTargetId) {
          showDetailEmpty();
        }
        renderList();
        updateEmptyState();
        loadTags();
        showToast('已删除');
      })
      .catch(function (err) {
        showToast('删除失败: ' + err.message);
      })
      .finally(function () {
        closeDeleteDialog();
      });
  }

  function closeDeleteDialog() {
    els.deleteOverlay.classList.add('hidden');
    state.deleteTargetId = null;
  }

  // ==================== 置顶 ====================

  function togglePin(note) {
    helpers.sendMessage(ACTIONS.UPDATE_NOTE, {
      id: note.id,
      updates: { pinned: !note.pinned }
    })
    .then(function (updated) {
      var idx = state.notes.findIndex(function (n) { return n.id === updated.id; });
      if (idx !== -1) state.notes[idx] = updated;
      renderList();
      showToast(updated.pinned ? '📌 已置顶' : '已取消置顶');
    })
    .catch(function (err) { showToast('操作失败: ' + err.message); });
  }

  // ==================== 状态切换 ====================

  function toggleNoteStatus(note) {
    var newStatus = note.status === 'resolved' ? 'pending' : 'resolved';
    helpers.sendMessage(ACTIONS.UPDATE_NOTE, {
      id: note.id,
      updates: { status: newStatus }
    })
    .then(function (updated) {
      var idx = state.notes.findIndex(function (n) { return n.id === updated.id; });
      if (idx !== -1) {
        state.notes[idx] = updated;
      }
      renderList();
      renderDetail(updated);
    })
    .catch(function (err) {
      showToast('操作失败: ' + err.message);
    });
  }

  // ==================== 导出 ====================

  function onExport() {
    els.exportBtn.textContent = '⏳';
    els.exportBtn.disabled = true;

    helpers.sendMessage(ACTIONS.EXPORT_NOTES, { format: 'markdown' })
      .then(function (result) {
        if (result && result.dataUrl) {
          // 在侧边栏中触发下载
          var a = document.createElement('a');
          a.href = result.dataUrl;
          a.download = result.filename;
          a.click();
          showToast('✅ 已导出 ' + result.count + ' 条笔记');
        }
      })
      .catch(function (err) {
        showToast('导出失败: ' + err.message);
      })
      .finally(function () {
        els.exportBtn.textContent = '📥';
        els.exportBtn.disabled = false;
      });
  }

  // ==================== 工具函数 ====================

  function copyToClipboard(text) {
    navigator.clipboard.writeText(text).catch(function () {
      // fallback
      var textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    });
  }

  function showLoading() {
    els.listLoading.classList.remove('hidden');
  }

  function hideLoading() {
    els.listLoading.classList.add('hidden');
  }

  function showImagePreview(src) {
    var scale = 1;
    var overlay = document.createElement('div');
    overlay.className = 'sp-image-overlay';
    overlay.innerHTML = '<div class="sp-image-preview-wrap"><img src="' + src + '" class="sp-image-preview" /></div>' +
      '<div class="sp-image-zoom-info">100%</div>';
    document.body.appendChild(overlay);

    var img = overlay.querySelector('.sp-image-preview');
    var wrap = overlay.querySelector('.sp-image-preview-wrap');
    var info = overlay.querySelector('.sp-image-zoom-info');

    function updateZoom() {
      img.style.transform = 'scale(' + scale + ')';
      info.textContent = Math.round(scale * 100) + '%';
    }

    // 滚轮缩放
    wrap.addEventListener('wheel', function (e) {
      e.preventDefault();
      e.stopPropagation();
      var delta = e.deltaY > 0 ? -0.15 : 0.15;
      scale = Math.max(0.3, Math.min(5, scale + delta));
      updateZoom();
    });

    // 双击切换 1x / 2x
    img.addEventListener('dblclick', function (e) {
      e.stopPropagation();
      scale = scale === 1 ? 2 : 1;
      updateZoom();
    });

    // 快捷键
    function onKey(e) {
      if (e.key === 'Escape') { overlay.remove(); document.removeEventListener('keydown', onKey); }
      if (e.key === '+' || e.key === '=') { scale = Math.min(5, scale + 0.25); updateZoom(); }
      if (e.key === '-') { scale = Math.max(0.3, scale - 0.25); updateZoom(); }
      if (e.key === '0') { scale = 1; updateZoom(); }
    }
    document.addEventListener('keydown', onKey);

    // 点击遮罩关闭
    overlay.addEventListener('click', function (e) {
      if (e.target === overlay) { overlay.remove(); document.removeEventListener('keydown', onKey); }
    });
  }

  function showToast(msg) {
    var toast = els.toast;
    toast.textContent = msg;
    toast.classList.remove('hidden');
    toast.classList.add('sp-toast-show');
    clearTimeout(toast._timer);
    toast._timer = setTimeout(function () {
      toast.classList.remove('sp-toast-show');
      toast.classList.add('hidden');
    }, 2000);
  }

  function savePanelState() {
    try {
      localStorage.setItem('testsnap_sidepanel_state', JSON.stringify({
        status: state.currentFilter.status,
        sortBy: state.currentFilter.sortBy
      }));
    } catch (e) { /* ignore */ }
  }

  // ==================== 启动 ====================

  init();
})();
