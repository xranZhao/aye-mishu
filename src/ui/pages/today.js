// 今天页：显示今天要做的任务 + 计时入口。

import { tasksForDate } from '../../domain/task.js';
import { today, weekdayCN, formatMinutes } from '../../util/date.js';
import { esc } from '../util.js';
import { currentMs } from '../../application/timer-service.js';

export function renderToday({ tasks, timer, onStart, onPause, onResume, onStop, onDone, go }) {
  const dateStr = today();
  const items = tasksForDate(tasks, dateStr);
  const activeTask = timer ? tasks.find(t => t.id === timer.taskId) : null;

  let timerBlock = '';
  if (timer && activeTask) {
    const running = timer.running;
    const seconds = Math.floor(currentMs(timer) / 1000);
    const mm = String(Math.floor(seconds / 60)).padStart(2, '0');
    const ss = String(seconds % 60).padStart(2, '0');
    timerBlock = `
      <div class="panel timer-panel">
        <div class="timer-task-title">${esc(activeTask.title)}</div>
        <div class="timer-clock">${mm}:${ss}</div>
        <div class="row timer-btns">
          ${running
            ? `<button class="btn-secondary" data-act="pause">暂停</button>
               <button class="btn-primary" data-act="stop">结束</button>`
            : `<button class="btn-primary" data-act="resume">继续</button>
               <button class="btn-secondary" data-act="stop">结束</button>`}
        </div>
      </div>`;
  }

  const list = items.length
    ? items.map(t => `
        <div class="task-item">
          <div class="item-main">
            <div class="item-title">${esc(t.title)}</div>
            <div class="meta">${t.estimateMinutes ? formatMinutes(t.estimateMinutes) : '未估时'}</div>
          </div>
          <div class="item-actions">
            <button class="btn-sm" data-act="start" data-id="${t.id}" title="开始计时">▶</button>
            <button class="btn-sm" data-act="done" data-id="${t.id}" title="完成">✓</button>
          </div>
        </div>`).join('')
    : `<div class="empty-state">
        <div class="empty-icon">☕</div>
        <div class="empty-label">今天没有安排</div>
        <div class="empty-hint">去秘书页告诉它你想做什么</div>
      </div>`;

  return `
    <div class="masthead">
      <div>
        <div class="brand">未尽</div>
        <div class="brand-subtitle">今天 · ${weekdayCN(dateStr)}</div>
      </div>
      <button class="leaf-mark" data-nav="settings" aria-label="设置">✦</button>
    </div>
    <div class="date-line">${dateStr}</div>

    ${timerBlock}

    <div class="panel">
      <div class="panel-label"><span class="emoji">✓</span> 今天要做</div>
      ${list}
    </div>

    <div class="quick-actions">
      <button class="btn-secondary" data-act="go-secretary">告诉秘书</button>
      <button class="btn-secondary" data-act="go-backlog">记到任务库</button>
    </div>
  `;
}
