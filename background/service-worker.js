/**
 * TestSnap Service Worker
 * 消息路由、数据 CRUD 代理、导出处理
 */

// 导入共享模块
importScripts(
  '../storage/db.js',
  '../utils/constants.js',
  '../utils/helpers.js'
);

const ACTIONS = self.TestSnap.constants.ACTIONS;
const db = self.TestSnap.db;
const helpers = self.TestSnap.helpers;

/**
 * 消息路由
 */
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  const { action, payload } = request || {};

  // 异步处理，返回 true 表示异步响应
  handleAction(action, payload)
    .then((data) => {
      sendResponse({ success: true, data });
      // 更新/删除/保存后通知所有页面刷新角标
      if (action === ACTIONS.UPDATE_NOTE ||
          action === ACTIONS.DELETE_NOTE ||
          action === ACTIONS.SAVE_NOTE) {
        notifyTabsRefreshBadge();
      }
    })
    .catch((error) => sendResponse({ success: false, error: error.message }));

  return true; // 保持消息通道开启
});

/** 通知所有标签页刷新角标 */
function notifyTabsRefreshBadge() {
  chrome.tabs.query({}, (tabs) => {
    tabs.forEach((tab) => {
      if (tab.id) {
        chrome.tabs.sendMessage(tab.id, { action: 'refreshBadge' }).catch(() => {});
      }
    });
  });
}

/**
 * 消息分发处理
 */
async function handleAction(action, payload) {
  switch (action) {
    case ACTIONS.SAVE_NOTE:
      return await db.saveNote(payload);

    case ACTIONS.GET_NOTES:
      return await db.getNotes(payload || {});

    case ACTIONS.SEARCH_NOTES:
      return await db.searchNotes(payload && payload.keyword);

    case ACTIONS.GET_NOTE_BY_ID:
      return await db.getNoteById(payload && payload.id);

    case ACTIONS.UPDATE_NOTE:
      return await db.updateNote(payload.id, payload.updates);

    case ACTIONS.DELETE_NOTE:
      return await db.deleteNote(payload && payload.id);

    case ACTIONS.GET_TAGS:
      return await db.getTags();

    case ACTIONS.GET_DOMAINS:
      return await db.getDomains();

    case ACTIONS.GET_NOTE_COUNT:
      return await db.getNoteCount(payload && payload.status);

    case ACTIONS.EXPORT_NOTES:
      return await handleExport(payload && payload.format);

    default:
      throw new Error('未知操作: ' + action);
  }
}

/**
 * 导出处理：生成文件并触发下载
 */
async function handleExport(format) {
  const notes = await db.exportAllNotes();
  const fmt = format || 'markdown';
  let content, mimeType, filename;

  if (fmt === 'json') {
    content = JSON.stringify(notes, null, 2);
    mimeType = 'application/json';
    filename = 'testsnap-notes-' + formatDate(new Date()) + '.json';
  } else {
    // Markdown
    content = notesToMarkdown(notes);
    mimeType = 'text/markdown';
    filename = 'testsnap-notes-' + formatDate(new Date()) + '.md';
  }

  // 使用 Data URL 触发下载（Service Worker 中无法直接操作 DOM）
  const dataUrl = 'data:' + mimeType + ';charset=utf-8,' + encodeURIComponent(content);

  // 通过 chrome.downloads API 下载（需要 downloads 权限）
  // 替代方案：返回 dataUrl 让 sidepanel 处理下载
  return {
    dataUrl,
    filename,
    count: notes.length
  };
}

/**
 * 将笔记数组转为 Markdown
 */
function notesToMarkdown(notes) {
  let md = '# TestSnap 测试笔记导出\n\n';
  md += '> 导出时间: ' + helpers.formatFullTime(Date.now()) + '\n';
  md += '> 笔记数量: ' + notes.length + '\n\n';
  md += '---\n\n';

  notes.forEach((note, index) => {
    md += '## ' + (index + 1) + '. ' + (note.pageTitle || '无页面标题') + '\n\n';
    md += '- **内容**: ' + note.content + '\n';
    if (note.tags.length > 0) {
      md += '- **标签**: ' + note.tags.map(function (t) { return '#' + t; }).join(', ') + '\n';
    }
    md += '- **页面**: [' + note.pageUrl + '](' + note.pageUrl + ')\n';
    md += '- **域名**: ' + note.pageDomain + '\n';
    md += '- **状态**: ' + (note.status === 'resolved' ? '✅ 已处理' : '📝 待处理') + '\n';
    md += '- **创建时间**: ' + helpers.formatFullTime(note.createdAt) + '\n';
    md += '\n---\n\n';
  });

  return md;
}

function formatDate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return y + m + d;
}

/**
 * 扩展安装/更新处理
 */
chrome.runtime.onInstalled.addListener(() => {
  // 点击扩展图标 → 打开侧边栏
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true })
    .catch(() => {});
  console.log('TestSnap 扩展已安装/更新');
});

/**
 * 快捷键命令处理：Ctrl+Shift+N → 转发给当前页面的 content script
 */
chrome.commands.onCommand.addListener((command, tab) => {
  if (command === 'toggle-note-panel') {
    if (tab && tab.id) {
      chrome.tabs.sendMessage(tab.id, { action: 'togglePanel' })
        .catch(() => {
          // 页面可能不支持 content script（如 chrome:// 页面），静默忽略
        });
    }
  }
});

/**
 * 点击扩展图标：由 onInstalled 中的 setPanelBehavior 处理，直接打开侧边栏
 */
