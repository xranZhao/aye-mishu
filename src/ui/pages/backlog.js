// 任务库页：随手记的池子，不估时、无日期。可捞到本周 / 删除。

import { backlogTasks } from '../../domain/task.js';
import { esc } from '../util.js';

export function renderBacklog({ tasks, onAdd, onPromote, onDelete }) {
  const items = backlogTasks(tasks);
  const list = items.length
    ? items.map(t => `
        <div class="task-item">
          <div class="item-main">
            <div class="item-title">${esc(t.title)}</div>
          </div>
          <div class="item-actions">
            <button class="btn-sm" data-act="promote" data-id="${t.id}" title="捞到这周">↑</button>
            <button class="btn-sm" data-act="delete" data-id="${t.id}" title="删除">✕</button>
          </div>
        </div>`).join('')
    : `<div class="empty-state">
        <div class="empty-icon">🗂️</div>
        <div class="empty-label">任务库是空的</div>
        <div class="empty-hint">想到什么先记下来，以后再排</div>
      </div>`;

  return `
    <div class="topbar">
      <div>
        <div class="brand">任务库</div>
        <div class="subtitle">想到就记，以后再做</div>
      </div>
    </div>
    <div class="quick-text-row">
      <input id="backlog-input" placeholder="比如：记得弄汽车保险" />
      <button class="btn-primary" data-act="add">记下</button>
    </div>
    <div class="task-list">${list}</div>
  `;
}
