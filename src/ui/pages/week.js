// 本周页：周一到周日，每天显示安排的任务。

import { tasksForDate } from '../../domain/task.js';
import { currentWeekStart, addDays, formatMinutes, isSaturday } from '../../util/date.js';
import { esc } from '../util.js';

const WEEKDAYS = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];

export function renderWeek({ tasks, go }) {
  const start = currentWeekStart();
  let days = '';
  for (let i = 0; i < 7; i++) {
    const dateStr = addDays(start, i);
    const items = tasksForDate(tasks, dateStr);
    const rest = isSaturday(dateStr);
    const dayHtml = rest
      ? `<div class="rest-row">休息 · 不排工作</div>`
      : (items.length
          ? items.map(t => `
              <div class="task-item">
                <div class="item-main">
                  <div class="item-title">${esc(t.title)}</div>
                  <div class="meta">${t.estimateMinutes ? formatMinutes(t.estimateMinutes) : ''}</div>
                </div>
              </div>`).join('')
          : `<div class="day-empty">—</div>`);

    days += `
      <div class="day-card">
        <div class="day-head">
          ${WEEKDAYS[i]} ${dateStr.slice(5)}
          ${items.length ? `<b>${items.length} 件</b>` : ''}
        </div>
        ${dayHtml}
      </div>`;
  }

  return `
    <div class="topbar">
      <div>
        <div class="brand">本周</div>
        <div class="subtitle">${start} 起</div>
      </div>
    </div>
    <div class="week-calendar">${days}</div>
    <div class="quick-actions">
      <button class="btn-secondary" data-act="go-secretary">调整本周安排</button>
    </div>
  `;
}
