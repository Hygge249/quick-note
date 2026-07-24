/**
 * TestSnap IndexedDB 存储层
 * 仅在 Service Worker 上下文中使用（通过 importScripts 加载）
 */
(function (global) {
  'use strict';

  const DB_NAME = 'TestSnapDB';
  const DB_VERSION = 1;
  const MAX_NOTES = 5000;

  let dbInstance = null;

  /**
   * 打开/创建数据库
   * @returns {Promise<IDBDatabase>}
   */
  function openDB() {
    if (dbInstance) {
      return Promise.resolve(dbInstance);
    }

    return new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = (event) => {
        const db = event.target.result;

        // notes 存储
        if (!db.objectStoreNames.contains('notes')) {
          const notesStore = db.createObjectStore('notes', { keyPath: 'id' });
          notesStore.createIndex('by_created', 'createdAt', { unique: false });
          notesStore.createIndex('by_domain', 'pageDomain', { unique: false });
          notesStore.createIndex('by_status', 'status', { unique: false });
          notesStore.createIndex('by_tags', 'tags', { unique: false, multiEntry: true });
        }

        // tags 存储
        if (!db.objectStoreNames.contains('tags')) {
          db.createObjectStore('tags', { keyPath: 'name' });
        }
      };

      request.onsuccess = (event) => {
        dbInstance = event.target.result;
        resolve(dbInstance);
      };

      request.onerror = (event) => {
        reject(new Error('无法打开数据库: ' + event.target.error.message));
      };
    });
  }

  /**
   * 生成 UUID v4
   */
  function generateId() {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
      const r = Math.random() * 16 | 0;
      const v = c === 'x' ? r : (r & 0x3 | 0x8);
      return v.toString(16);
    });
  }

  /**
   * 从 URL 中提取域名
   */
  function extractDomain(url) {
    try {
      return new URL(url).hostname;
    } catch (e) {
      return url;
    }
  }

  // ==================== CRUD 操作 ====================

  /**
   * 保存一条笔记
   */
  async function saveNote({ content, tags, images, pageUrl, pageTitle }) {
    const db = await openDB();
    const now = Date.now();
    const note = {
      id: generateId(),
      content: content.trim(),
      tags: tags || [],
      images: images || [],
      pageUrl: pageUrl || '',
      pageTitle: pageTitle || '',
      pageDomain: extractDomain(pageUrl || ''),
      status: 'pending',
      pinned: false,
      createdAt: now,
      updatedAt: now
    };

    return new Promise((resolve, reject) => {
      const tx = db.transaction('notes', 'readwrite');
      const store = tx.objectStore('notes');

      // 先检查数量上限
      const countReq = store.count();
      countReq.onsuccess = () => {
        if (countReq.result >= MAX_NOTES) {
          reject(new Error('笔记数量已达上限（' + MAX_NOTES + '条），请清理后再添加。'));
          return;
        }
        const addReq = store.add(note);
        addReq.onsuccess = () => {
          // 同步更新标签汇总
          updateTags(db, tags);
          resolve(note);
        };
        addReq.onerror = () => reject(new Error('保存失败: ' + addReq.error.message));
      };
      countReq.onerror = () => reject(new Error('计数失败: ' + countReq.error.message));
    });
  }

  /**
   * 更新标签汇总表
   */
  function updateTags(db, tagNames) {
    const tx = db.transaction('tags', 'readwrite');
    const store = tx.objectStore('tags');
    tagNames.forEach((name) => {
      store.put({ name, updatedAt: Date.now() });
    });
  }

  /**
   * 获取笔记列表
   */
  async function getNotes({ status, domain, tags, sortBy, limit, offset } = {}) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('notes', 'readonly');
      const store = tx.objectStore('notes');
      const request = store.getAll();

      request.onsuccess = () => {
        let notes = request.result;

        // 筛选
        if (status && status !== 'all') {
          notes = notes.filter((n) => n.status === status);
        }
        if (domain) {
          notes = notes.filter((n) => n.pageDomain === domain);
        }
        if (tags && tags.length > 0) {
          notes = notes.filter((n) =>
            tags.every((t) => n.tags.includes(t))
          );
        }

        // 排序：默认按创建时间倒序，置顶优先
        const sort = sortBy || 'createdAt_desc';
        if (sort === 'createdAt_desc') {
          notes.sort((a, b) => {
            if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
            return b.createdAt - a.createdAt;
          });
        } else if (sort === 'createdAt_asc') {
          notes.sort((a, b) => {
            if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
            return a.createdAt - b.createdAt;
          });
        } else if (sort === 'domain') {
          notes.sort((a, b) => {
            if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
            return a.pageDomain.localeCompare(b.pageDomain);
          });
        }

        // 分页
        const start = offset || 0;
        const end = limit ? start + limit : notes.length;
        resolve(notes.slice(start, end));
      };

      request.onerror = () => reject(new Error('查询失败: ' + request.error.message));
    });
  }

  /**
   * 搜索笔记（按关键词匹配内容、标签、页面标题）
   */
  async function searchNotes(keyword) {
    if (!keyword || !keyword.trim()) {
      return getNotes();
    }
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('notes', 'readonly');
      const store = tx.objectStore('notes');
      const request = store.getAll();

      request.onsuccess = () => {
        const kw = keyword.toLowerCase().trim();
        const notes = request.result.filter((n) => {
          return (
            n.content.toLowerCase().includes(kw) ||
            n.tags.some((t) => t.toLowerCase().includes(kw)) ||
            n.pageTitle.toLowerCase().includes(kw) ||
            n.pageDomain.toLowerCase().includes(kw)
          );
        });
        notes.sort((a, b) => {
          if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
          return b.createdAt - a.createdAt;
        });
        resolve(notes);
      };

      request.onerror = () => reject(new Error('搜索失败: ' + request.error.message));
    });
  }

  /**
   * 获取单条笔记
   */
  async function getNoteById(id) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('notes', 'readonly');
      const store = tx.objectStore('notes');
      const request = store.get(id);
      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => reject(new Error('查询失败: ' + request.error.message));
    });
  }

  /**
   * 更新笔记
   */
  async function updateNote(id, updates) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('notes', 'readwrite');
      const store = tx.objectStore('notes');
      const getReq = store.get(id);

      getReq.onsuccess = () => {
        const note = getReq.result;
        if (!note) {
          reject(new Error('笔记不存在'));
          return;
        }
        const updated = {
          ...note,
          ...updates,
          id: note.id,        // 不可变
          createdAt: note.createdAt, // 不可变
          updatedAt: Date.now()
        };
        // 如果内容被更新，重新提取域名
        if (updates.pageUrl) {
          updated.pageDomain = extractDomain(updates.pageUrl);
        }
        const putReq = store.put(updated);
        putReq.onsuccess = () => {
          if (updates.tags) {
            updateTags(db, updates.tags);
          }
          resolve(updated);
        };
        putReq.onerror = () => reject(new Error('更新失败: ' + putReq.error.message));
      };

      getReq.onerror = () => reject(new Error('查询失败: ' + getReq.error.message));
    });
  }

  /**
   * 删除笔记
   */
  async function deleteNote(id) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('notes', 'readwrite');
      const store = tx.objectStore('notes');
      const request = store.delete(id);
      request.onsuccess = () => resolve(true);
      request.onerror = () => reject(new Error('删除失败: ' + request.error.message));
    });
  }

  /**
   * 获取所有标签列表
   */
  async function getTags() {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('tags', 'readonly');
      const store = tx.objectStore('tags');
      const request = store.getAll();
      request.onsuccess = () => {
        const tags = request.result || [];
        tags.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
        resolve(tags.map((t) => t.name));
      };
      request.onerror = () => reject(new Error('获取标签失败: ' + request.error.message));
    });
  }

  /**
   * 获取所有不重复的域名列表
   */
  async function getDomains() {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('notes', 'readonly');
      const store = tx.objectStore('notes');
      const request = store.getAll();
      request.onsuccess = () => {
        const domains = [...new Set(request.result.map((n) => n.pageDomain).filter(Boolean))];
        domains.sort();
        resolve(domains);
      };
      request.onerror = () => reject(new Error('获取域名列表失败: ' + request.error.message));
    });
  }

  /**
   * 获取笔记总数（可按状态统计）
   */
  async function getNoteCount(status) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('notes', 'readonly');
      const store = tx.objectStore('notes');
      const request = store.getAll();
      request.onsuccess = () => {
        const notes = request.result;
        if (!status || status === 'all') {
          resolve(notes.length);
        } else {
          resolve(notes.filter((n) => n.status === status).length);
        }
      };
      request.onerror = () => reject(new Error('计数失败: ' + request.error.message));
    });
  }

  /**
   * 导出所有笔记为数组
   */
  async function exportAllNotes() {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('notes', 'readonly');
      const store = tx.objectStore('notes');
      const request = store.getAll();
      request.onsuccess = () => {
        resolve(request.result.sort((a, b) => b.createdAt - a.createdAt));
      };
      request.onerror = () => reject(new Error('导出失败: ' + request.error.message));
    });
  }

  // 挂载到全局 TestSnap 命名空间
  global.TestSnap = global.TestSnap || {};
  global.TestSnap.db = {
    saveNote,
    getNotes,
    searchNotes,
    getNoteById,
    updateNote,
    deleteNote,
    getTags,
    getDomains,
    getNoteCount,
    exportAllNotes,
    MAX_NOTES
  };
})(typeof self !== 'undefined' ? self : this);
