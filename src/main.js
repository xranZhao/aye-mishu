// 应用入口：把路由、数据、会话、计时串起来。
//
// 启动流程：读设置 → 读任务 → 渲染当前页。
// 所有交互通过事件委托统一处理，避免内联 onclick 里塞逻辑。

import { currentView, go, onRouteChange } from './ui/router.js';
import { renderToday } from './ui/pages/today.js';
import { renderWeek } from './ui/pages/week.js';
import { renderBacklog } from './ui/pages/backlog.js';
import { renderSecretary } from './ui/pages/secretary.js';
import { renderSettings } from './ui/pages/settings.js';
import * as repo from './storage/repo.js';
import * as timerService from './application/timer-service.js';
import {
  createSession,
  handleInput,
  buildPlan,
  confirmPlan
} from './application/secretary-session.js';
import { createTask } from './domain/task.js';
import { setApiKey, getApiKey } from './ai/provider.js';
import { today } from './util/date.js';

const app = document.getElementById('app');

// 全局运行态
let tasks = [];
let timer = null;
let session = createSession();
let settings = { weeklyCapacityMinutes: 7 * 60 };

// —— 渲染主调度 ——
async function render() {
  const view = currentView();
  const nav = `
    <nav class="nav">
      <button class="${view === 'today' ? 'active' : ''}" data-nav="today"><span class="nav-icon">☀</span>今天</button>
      <button class="${view === 'week' ? 'active' : ''}" data-nav="week"><span class="nav-icon">▦</span>本周</button>
      <button class="secretary-tab ${view === 'secretary' ? 'active' : ''}" data-nav="secretary"><span class="nav-icon">✦</span>秘书</button>
      <button class="${view === 'backlog' ? 'active' : ''}" data-nav="backlog"><span class="nav-icon">▤</span>任务库</button>
      <button class="${view === 'settings' ? 'active' : ''}" data-nav="settings"><span class="nav-icon">⚙</span>设置</button>
    </nav>`;

  let body = '';
  if (view === 'today') {
    body = renderToday({ tasks, timer, go });
  } else if (view === 'week') {
    body = renderWeek({ tasks, go });
  } else if (view === 'backlog') {
    body = renderBacklog({ tasks });
  } else if (view === 'secretary') {
    body = renderSecretary({ session, go });
  } else if (view === 'settings') {
    body = renderSettings({ apiKey: getApiKey(), weeklyCapacityMinutes: settings.weeklyCapacityMinutes });
  }

  app.innerHTML = `<div class="page">${body}</div>${nav}`;
}

// —— 刷新数据并重绘 ——
async function refresh() {
  tasks = await repo.listTasks();
  timer = await repo.getTimer();
  settings = await repo.getSettings();
  await render();
}

// —— 交互处理 ——
async function handleAction(action, target) {
  const id = target.dataset?.id;

  if (action === 'go-secretary') { go('secretary'); return; }
  if (action === 'go-backlog') { go('backlog'); return; }
  if (action === 'go-week') { go('week'); return; }

  // 导航
  if (target.dataset?.nav) { go(target.dataset.nav); return; }

  // 秘书：发送
  if (action === 'send') {
    const input = document.getElementById('secretary-input');
    const text = input?.value?.trim();
    if (!text) return;
    if (input) input.value = '';
    const isFinishIntent = /开始排|就这些|帮我排|排一下|排这周|安排/.test(text);
    const result = await handleInput(session, text, { onUpdate: refresh });
    // 如果用户明确要排期，且理解到了候选，则继续生成提案。
    if (isFinishIntent && !result.failed && session.candidates.length) {
      try {
        await buildPlan(session, { onUpdate: refresh });
      } catch (_) { /* 已由 handleInput 状态机提示 */ }
    }
    await refresh();
    return;
  }

  // 秘书：手动点“开始排这周”
  if (action === 'build-plan') {
    if (session.candidates.length) {
      try { await buildPlan(session, { onUpdate: refresh }); } catch (_) {}
    }
    await refresh();
    return;
  }

  // 秘书：确认 / 放弃提案
  if (action === 'confirm-plan') {
    await confirmPlan(session);
    await refresh();
    return;
  }
  if (action === 'discard-plan') {
    session.plan = null;
    await refresh();
    return;
  }

  // 任务库：添加（本地快路径，不跑 AI）
  if (action === 'add') {
    const input = document.getElementById('backlog-input');
    const text = input?.value?.trim();
    if (!text) return;
    await repo.saveTask(createTask({ title: text, status: 'backlog' }));
    if (input) input.value = '';
    await refresh();
    return;
  }

  // 任务库：捞到本周（promote = 排到明天或本周第一个空位，简单起见排到今天）
  if (action === 'promote' && id) {
    const task = await repo.getTask(id);
    if (task) {
      task.status = 'planned';
      task.scheduledDate = today();
      await repo.saveTask(task);
      await refresh();
    }
    return;
  }

  // 任务库：删除
  if (action === 'delete' && id) {
    await repo.deleteTask(id);
    await refresh();
    return;
  }

  // 今天页：开始计时
  if (action === 'start' && id) {
    try { await timerService.startTimer(id); } catch (e) { alert(e.message); }
    await refresh();
    return;
  }

  // 今天页：完成
  if (action === 'done' && id) {
    const task = await repo.getTask(id);
    if (task) {
      task.status = 'done';
      task.completedAt = new Date().toISOString();
      await repo.saveTask(task);
    }
    await refresh();
    return;
  }

  // 计时：暂停 / 继续 / 结束
  if (action === 'pause') { await timerService.pauseTimer(); await refresh(); return; }
  if (action === 'resume') { await timerService.resumeTimer(); await refresh(); return; }
  if (action === 'stop') { await timerService.stopTimer(); await refresh(); return; }

  // 设置：保存
  if (action === 'save-settings') {
    const key = document.getElementById('setting-api-key')?.value?.trim() || '';
    const hours = Number(document.getElementById('setting-capacity')?.value || 0);
    setApiKey(key);
    if (hours > 0) {
      await repo.saveSetting('weeklyCapacityMinutes', Math.round(hours * 60));
    }
    settings = await repo.getSettings();
    await refresh();
    return;
  }
}

// —— 事件委托 ——
document.addEventListener('click', (event) => {
  const el = event.target.closest('[data-act], [data-nav]');
  if (!el) return;
  const action = el.dataset?.act || '';
  handleAction(action, el);
});

// —— 启动 ——
(async function init() {
  onRouteChange(refresh);
  await refresh();
})();
