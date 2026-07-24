/**
 * TestSnap 浮层输入面板
 * 浮动卡片，输入笔记内容 + 标签，快速保存
 */
var NotePanel = (function () {
  'use strict';

  var helpers = (window.TestSnap && window.TestSnap.helpers) || {};
  var constants = (window.TestSnap && window.TestSnap.constants) || {};
  var ACTIONS = constants.ACTIONS || {};

  function NotePanel(root) {
    this.root = root;
    this.container = root.container;
    this.shadow = root.shadow;
    this._visible = false;
    this._tags = [];
    this._images = [];
    this._onClose = null;
    this._onShow = null;
    this._onSave = null;
  }

  NotePanel.prototype = {

    // ==================== 渲染 ====================

    _ensureDOM: function () {
      if (this._el) return;

      var self = this;
      // 先清除已有的旧面板（SPA 切换时可能残留）
      var existing = document.getElementById('ts-panel');
      if (existing) existing.remove();

      this._el = document.createElement('div');
      this._el.id = 'ts-panel';
      this._el.innerHTML = this._getHTML();
      // 直接挂到 body，避免 Shadow DOM 的 width:0 约束把面板压成竖条
      document.body.appendChild(this._el);

      // 缓存 DOM 引用
      this._pageTitleEl = this._el.querySelector('#ts-panel-pagetitle');
      this._pageUrlEl = this._el.querySelector('#ts-panel-pageurl');
      this._textarea = this._el.querySelector('#ts-panel-textarea');
      this._imagesArea = this._el.querySelector('#ts-panel-images');
      this._tagsContainer = this._el.querySelector('#ts-tags-container');
      this._tagInput = this._el.querySelector('#ts-tag-input');
      this._saveBtn = this._el.querySelector('#ts-save-btn');
      this._cancelBtn = this._el.querySelector('#ts-cancel-btn');
      this._closeBtn = this._el.querySelector('#ts-close-btn');
      this._titleBar = this._el.querySelector('#ts-panel-titlebar');
      this._toast = this._el.querySelector('#ts-toast');

      // 事件绑定
      this._bindEvents();
      this._bindPasteEvents();
    },

    _getHTML: function () {
      return '<div id="ts-panel-inner">' +
        '<div id="ts-panel-titlebar">' +
          '<span id="ts-panel-title">✏️ 随手记</span>' +
          '<button id="ts-close-btn" title="关闭 (Esc)" aria-label="关闭">×</button>' +
        '</div>' +
        '<div id="ts-panel-pageinfo">' +
          '<div id="ts-panel-pagetitle" class="ts-ellipsis"></div>' +
          '<div id="ts-panel-pageurl" class="ts-ellipsis"></div>' +
        '</div>' +
        '<div id="ts-panel-body">' +
          '<textarea id="ts-panel-textarea" placeholder="记录测试想法、问题、场景...（可直接粘贴截图）" rows="3"></textarea>' +
        '</div>' +
        '<div id="ts-panel-images" class="hidden"></div>' +
        '<div id="ts-panel-tags">' +
          '<div id="ts-tags-container"></div>' +
          '<input id="ts-tag-input" type="text" placeholder="输入标签，回车添加" maxlength="20" />' +
        '</div>' +
        '<div id="ts-panel-actions">' +
          '<button id="ts-cancel-btn">取消</button>' +
          '<button id="ts-save-btn">保存 <kbd>Ctrl+Q</kbd></button>' +
        '</div>' +
        '<div id="ts-toast" class="ts-toast hidden">已保存</div>' +
        '</div>';
    },

    // ==================== 事件 ====================

    _bindEvents: function () {
      var self = this;

      // 保存按钮
      this._saveBtn.addEventListener('click', function () {
        self._save();
      });

      // 取消按钮
      this._cancelBtn.addEventListener('click', function () {
        self.hide();
      });

      // 关闭按钮
      this._closeBtn.addEventListener('click', function () {
        self.hide();
      });

      // 全局键盘事件
      this._keyHandler = function (e) {
        if (!self._visible) return;

        // Ctrl+Q 保存
        if ((e.ctrlKey || e.metaKey) && e.key === 'q') {
          e.preventDefault();
          e.stopPropagation();
          self._save();
          return;
        }

        // Esc 关闭
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          self.hide();
          return;
        }
      };
      document.addEventListener('keydown', this._keyHandler, true);

      // 标签输入
      this._tagInput.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ',') {
          e.preventDefault();
          self._addTag(self._tagInput.value.trim());
          self._tagInput.value = '';
        }
        if (e.key === 'Backspace' && self._tagInput.value === '' && self._tags.length > 0) {
          self._removeTag(self._tags[self._tags.length - 1]);
        }
      });

      // 标签输入失去焦点时自动添加
      this._tagInput.addEventListener('blur', function () {
        var val = self._tagInput.value.trim();
        if (val) {
          self._addTag(val);
          self._tagInput.value = '';
        }
      });

      // textarea 自动解析 #标签
      this._textarea.addEventListener('input', function () {
        self._autoHeight();
        self._parseInlineTags();
      });

      // 拖拽标题栏移动面板
      this._setupDrag();

      // 点击面板外部 → 不关闭（用户可能想看页面内容）
      // 只有主动 Esc 或关闭按钮才关闭
    },

    // ==================== 图片粘贴 ====================

    _bindPasteEvents: function () {
      var self = this;
      // 监听整个面板的 paste 事件（textarea 自身不接受图片粘贴）
      this._el.addEventListener('paste', function (e) {
        var items = e.clipboardData && e.clipboardData.items;
        if (!items) return;
        for (var i = 0; i < items.length; i++) {
          if (items[i].type.indexOf('image') === 0) {
            e.preventDefault();
            self._handleImagePaste(items[i]);
            return;
          }
        }
      });
    },

    _handleImagePaste: function (item) {
      var self = this;
      var blob = item.getAsFile();
      if (!blob || blob.size > 10 * 1024 * 1024) {
        this._showToast('图片不能超过 10MB');
        return;
      }

      // 压缩大图后转 base64
      this._compressAndPreview(blob);
    },

    _compressAndPreview: function (blob) {
      var self = this;
      var reader = new FileReader();
      reader.onload = function (e) {
        var img = new Image();
        img.onload = function () {
          var canvas = document.createElement('canvas');
          var maxW = 1600, maxH = 1200;
          var w = img.width, h = img.height;
          if (w > maxW || h > maxH) {
            var ratio = Math.min(maxW / w, maxH / h);
            w = Math.round(w * ratio);
            h = Math.round(h * ratio);
          }
          canvas.width = w;
          canvas.height = h;
          var ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, w, h);
          var dataUrl = canvas.toDataURL('image/jpeg', 0.92);
          self._images.push({ dataUrl: dataUrl, width: w, height: h });
          self._renderImages();
        };
        img.src = e.target.result;
      };
      reader.readAsDataURL(blob);
    },

    _renderImages: function () {
      var self = this;
      if (this._images.length === 0) {
        this._imagesArea.classList.add('hidden');
        this._imagesArea.innerHTML = '';
        return;
      }
      this._imagesArea.classList.remove('hidden');
      this._imagesArea.innerHTML = this._images.map(function (img, idx) {
        return '<div class="ts-image-thumb">' +
          '<img src="' + img.dataUrl + '" alt="截图 ' + (idx + 1) + '" />' +
          '<button class="ts-image-remove" data-idx="' + idx + '" title="删除图片">×</button>' +
          '</div>';
      }).join('');

      this._imagesArea.querySelectorAll('.ts-image-remove').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var idx = parseInt(this.getAttribute('data-idx'));
          self._images.splice(idx, 1);
          self._renderImages();
        });
      });
    },

    /** 自动调整 textarea 高度 */
    _autoHeight: function () {
      this._textarea.style.height = 'auto';
      this._textarea.style.height = Math.max(80, Math.min(this._textarea.scrollHeight, 300)) + 'px';
    },

    // ==================== 拖拽面板 ====================

    _setupDrag: function () {
      var self = this;
      var titleBar = this._titleBar;
      var isDragging = false;
      var startX, startY, initialLeft, initialTop;
      var panel = this._el;

      // 双击标题栏 → 复位到默认位置
      titleBar.addEventListener('dblclick', function (e) {
        if (e.target.tagName === 'BUTTON') return;
        panel.style.left = '';
        panel.style.top = '';
        panel.style.right = '';
        panel.style.bottom = '';
      });

      titleBar.addEventListener('mousedown', function (e) {
        if (e.target.tagName === 'BUTTON') return;
        isDragging = true;
        var rect = panel.getBoundingClientRect();
        startX = e.clientX;
        startY = e.clientY;
        initialLeft = rect.left;
        initialTop = rect.top;
        panel.classList.add('ts-dragging-panel');

        function onMove(e) {
          if (!isDragging) return;
          var left = initialLeft + (e.clientX - startX);
          var top = initialTop + (e.clientY - startY);
          // 边界
          left = Math.max(0, Math.min(left, window.innerWidth - panel.offsetWidth));
          top = Math.max(0, Math.min(top, window.innerHeight - 60));
          panel.style.left = left + 'px';
          panel.style.top = top + 'px';
          panel.style.right = 'auto';
          panel.style.bottom = 'auto';
        }

        function onUp() {
          isDragging = false;
          panel.classList.remove('ts-dragging-panel');
          document.removeEventListener('mousemove', onMove);
          document.removeEventListener('mouseup', onUp);
        }

        document.addEventListener('mousemove', onMove);
        document.addEventListener('mouseup', onUp);
      });
    },

    // ==================== 标签管理 ====================

    _addTag: function (tagName) {
      if (!tagName) return;
      // 去掉前导 #
      tagName = tagName.replace(/^#+/, '').trim();
      if (!tagName) return;
      if (this._tags.length >= 10) return;
      if (this._tags.indexOf(tagName) !== -1) return;

      this._tags.push(tagName);
      this._renderTags();
    },

    _removeTag: function (tagName) {
      var idx = this._tags.indexOf(tagName);
      if (idx !== -1) {
        this._tags.splice(idx, 1);
        this._renderTags();
      }
    },

    _renderTags: function () {
      var self = this;
      var container = this._tagsContainer;
      container.innerHTML = '';

      this._tags.forEach(function (tag) {
        var chip = document.createElement('span');
        chip.className = 'ts-tag-chip';
        chip.innerHTML = '#' + helpers.escapeHtml(tag) +
          '<button class="ts-tag-remove" data-tag="' + helpers.escapeHtml(tag) + '">×</button>';
        container.appendChild(chip);
      });

      // 绑定删除按钮
      container.querySelectorAll('.ts-tag-remove').forEach(function (btn) {
        btn.addEventListener('click', function () {
          self._removeTag(this.getAttribute('data-tag'));
        });
      });
    },

    /** 从 textarea 内容中自动解析 #标签 */
    _parseInlineTags: function () {
      var parsed = helpers.parseTagsFromText(this._textarea.value);
      if (parsed.tags.length > 0) {
        parsed.tags.forEach(function (tag) {
          if (this._tags.indexOf(tag) === -1 && this._tags.length < 10) {
            this._tags.push(tag);
            this._renderTags();
          }
        }, this);
      }
    },

    // ==================== 保存 ====================

    _save: function () {
      var self = this;
      var rawContent = this._textarea.value.trim();
      if (!rawContent) {
        this._shakeTextarea();
        return;
      }

      // 最终解析标签（从内容和手动添加的合并）
      var parsed = helpers.parseTagsFromText(rawContent);
      var allTags = parsed.tags.slice();
      this._tags.forEach(function (t) {
        if (allTags.indexOf(t) === -1) {
          allTags.push(t);
        }
      });

      // 内容使用去除标签后的纯文本
      var content = parsed.content || rawContent;

      var noteData = {
        content: content,
        tags: allTags,
        images: this._images.length > 0 ? this._images.slice() : [],
        pageUrl: location.href,
        pageTitle: document.title || location.href
      };

      this._saveBtn.disabled = true;
      this._saveBtn.textContent = '保存中...';

      helpers.sendMessage(ACTIONS.SAVE_NOTE, noteData)
        .then(function (savedNote) {
          // 保存成功
          self._showToast('✅ 已保存');
          if (self._onSave) self._onSave(savedNote);

          // 延迟关闭
          setTimeout(function () {
            self.hide();
          }, 800);
        })
        .catch(function (err) {
          self._showToast('❌ 保存失败: ' + err.message);
          self._saveBtn.disabled = false;
          self._saveBtn.innerHTML = '保存 <kbd>Ctrl+Q</kbd>';
        });
    },

    _shakeTextarea: function () {
      var el = this._textarea;
      el.classList.add('ts-shake');
      el.focus();
      el.placeholder = '请先输入内容再保存';
      setTimeout(function () {
        el.classList.remove('ts-shake');
        el.placeholder = '记录你想到的测试场景...';
      }, 600);
    },

    _showToast: function (msg) {
      var toast = this._toast;
      toast.textContent = msg;
      toast.classList.remove('hidden');
      toast.classList.add('ts-toast-show');
      setTimeout(function () {
        toast.classList.remove('ts-toast-show');
        toast.classList.add('hidden');
      }, 2000);
    },

    // ==================== 显示/隐藏 ====================

    show: function () {
      this._ensureDOM();

      if (this._visible) return;
      this._visible = true;

      // 强制复位到 CSS 默认位置（清除拖拽产生的内联样式）
      this._el.style.left = '';
      this._el.style.top = '';
      this._el.style.right = '';
      this._el.style.bottom = '';
      this._el.style.width = '';
      this._el.style.height = '';

      // 清空图片
      this._images = [];
      if (this._imagesArea) {
        this._imagesArea.classList.add('hidden');
        this._imagesArea.innerHTML = '';
      }

      // 更新页面信息
      this._pageTitleEl.textContent = document.title || '无标题';
      this._pageUrlEl.textContent = location.href;

      // 重置状态
      this._textarea.value = '';
      this._textarea.style.height = 'auto';
      this._tags = [];
      this._renderTags();
      this._saveBtn.disabled = false;
      this._saveBtn.innerHTML = '保存 <kbd>Ctrl+Q</kbd>';

      // 显示面板
      this._el.classList.add('ts-visible');
      this._el.classList.remove('ts-hidden');

      // 聚焦 textarea
      setTimeout(function () {
        if (this._textarea) {
          this._textarea.focus();
        }
      }.bind(this), 150);

      if (this._onShow) this._onShow();
    },

    hide: function () {
      if (!this._visible || !this._el) return;
      this._visible = false;

      this._el.classList.add('ts-hidden');
      this._el.classList.remove('ts-visible');

      if (this._onClose) this._onClose();
    },

    toggle: function () {
      if (this._visible) {
        this.hide();
      } else {
        this.show();
      }
    },

    // ==================== 事件回调 ====================

    set onClose(fn) { this._onClose = fn; },
    get onClose() { return this._onClose; },
    set onShow(fn) { this._onShow = fn; },
    get onShow() { return this._onShow; },
    set onSave(fn) { this._onSave = fn; },
    get onSave() { return this._onSave; }
  };

  return NotePanel;
})();
