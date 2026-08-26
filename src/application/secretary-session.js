// 秘书会话：编排“输入 → 理解/快路径 → 排期 → 确认”整条链路。
//
// 数据流闭环：
//   理解出的候选任务立即落库为 backlog（刷新不丢），
//   排期按任务 id 精确匹配，确认时改状态为 planned + scheduledDate。
//
// 状态机：
//   idle → quick(本地秒存) 或 understanding(跑AI) → planning(排期) → confirmed
//
// 核心原则（来自“响应与降级”设计）：
//   - 一句话能秒定的，走快路径，不碰 AI；
//   - AI 失败永不阻塞手动记录；
//   - 确认提案是纯本地事务，不再跑 AI。

import { understand } from '../ai/understand.js';
import { plan } from '../ai/plan.js';
import { tryQuickParse } from './quick-path.js';
import * as repo from '../storage/repo.js';
import { createTask } from '../domain/task.js';
import { today, inCurrentWeek } from '../util/date.js';

export const AI_STATUS = {
  IDLE: 'idle',
  PENDING: 'pending',
  STREAMING: 'streaming',
  SUCCESS: 'success',
  RETRY: 'retry',
  FAILED: 'failed'
};

// 排期指令：用户明确要「开始排」时，不跑 AI 理解、不覆盖已积累的候选。
const FINISH_INTENT = /开始排|就这些|帮我排|排一下|排这周|排计划|生成计划|帮我安排|安排一下|排一排/;

// 把 AI 返回的日期规整到本周内；空值/非法/不在本周的一律回退到今天，避免任务排成「空日期」凭空消失。
function normalizeDate(dateStr) {
  const s = String(dateStr || '');
  const ok = /^\d{4}-\d{2}-\d{2}$/.test(s) && s >= today() && inCurrentWeek(s);
  return ok ? s : today();
}

export function createSession() {
  return {
    candidates: [],     // [{ parent, children }]，均已落库为 backlog
    missingInfo: [],
    plan: null,         // { summary, scheduled, deferred, message }
    messages: [],       // 多轮对话历史 [{ role: 'user'|'assistant', text }]
    status: AI_STATUS.IDLE,
    error: null,
    lastRawInput: '',
    lastMessage: ''
  };
}

// 处理用户输入。返回 { replied, quick, failed }。
export async function handleInput(session, userText, { onUpdate } = {}) {
  const text = String(userText || '').trim();
  if (!text) return { session, replied: false };

  session.lastRawInput = text;
  session.messages.push({ role: 'user', text });

  // 0) 排期指令：不跑 AI 理解，直接进入排期信号。候选为空时提示先给任务。
  if (FINISH_INTENT.test(text)) {
    if (!session.candidates.length) {
      session.status = AI_STATUS.IDLE;
      session.lastMessage = '还没有候选任务，先告诉我你想做什么吧。';
      session.messages.push({ role: 'assistant', text: session.lastMessage });
      onUpdate?.(session);
      return { session, replied: true, finishIntent: true };
    }
    session.status = AI_STATUS.SUCCESS;
    session.lastMessage = '好的，我按你刚才说的开始排这周。';
    session.messages.push({ role: 'assistant', text: session.lastMessage });
    onUpdate?.(session);
    return { session, replied: true, finishIntent: true };
  }

  // 1) 快路径：明确单任务，秒存进任务库。
  const quick = tryQuickParse(text);
  if (quick) {
    await repo.saveTask(createTask(quick));
    session.status = AI_STATUS.IDLE;
    session.lastMessage = '已记进任务库：' + text + '（之后可以让秘书排期）';
    session.messages.push({ role: 'assistant', text: session.lastMessage });
    onUpdate?.(session);
    return { session, replied: true, quick: true };
  }

  // 2) 走 AI 理解层。
  session.status = AI_STATUS.PENDING;
  onUpdate?.(session);
  try {
    const result = await understand(text, {
      history: session.messages.slice(0, -1), // 带上本轮之前的历史，不含刚 push 的这句
      onStatus: status => { session.status = status; onUpdate?.(session); }
    });

    // 理解出的候选任务立即落库为 backlog，刷新不丢。
    for (const { parent, children } of result.candidates) {
      await repo.saveTask(parent);
      for (const child of children) {
        child.parentId = parent.id;
        await repo.saveTask(child);
      }
    }

    // 空候选不覆盖已积累的候选，避免一句话把之前理解的任务清空。
    if (result.candidates.length) {
      session.candidates = result.candidates;
    }
    session.missingInfo = result.missingInformation;
    session.lastMessage = result.assistantMessage || result.summary;
    session.messages.push({ role: 'assistant', text: session.lastMessage });
    session.status = AI_STATUS.SUCCESS;
    onUpdate?.(session);
    return { session, replied: true, understood: result };
  } catch (error) {
    session.status = AI_STATUS.FAILED;
    session.error = error.message;
    session.lastMessage = '出了点问题，重试或手动处理。';
    session.messages.push({ role: 'assistant', text: session.lastMessage });
    onUpdate?.(session);
    return { session, replied: true, failed: true };
  }
}

// 生成排期提案（“开始排”时调用）。返回提案，不写库。
export async function buildPlan(session, { onUpdate } = {}) {
  if (!session.candidates.length) {
    session.status = AI_STATUS.IDLE;
    session.lastMessage = '还没有候选任务，先告诉我你想做什么吧。';
    session.messages.push({ role: 'assistant', text: session.lastMessage });
    onUpdate?.(session);
    return null;
  }
  const settings = await repo.getSettings();
  const capacity = settings.weeklyCapacityMinutes;
  session.status = AI_STATUS.PENDING;
  onUpdate?.(session);
  try {
    const result = await plan(session.candidates, capacity, {
      onStatus: status => { session.status = status; onUpdate?.(session); }
    });
    session.plan = result;
    session.lastMessage = result.message || result.summary || '这是本周安排，确认后生效。';
    session.messages.push({ role: 'assistant', text: session.lastMessage });
    session.status = AI_STATUS.SUCCESS;
    onUpdate?.(session);
    return result;
  } catch (error) {
    session.status = AI_STATUS.FAILED;
    session.error = error.message;
    onUpdate?.(session);
    throw error;
  }
}

// 确认提案：纯本地事务，按 id 把任务从 backlog 改为 planned + scheduledDate。
export async function confirmPlan(session) {
  const planResult = session.plan;
  if (!planResult) return { scheduled: [], deferred: [] };

  const all = await repo.listTasks();
  const byId = new Map(all.map(t => [t.id, t]));
  const backlog = all.filter(t => t.status === 'backlog');

  const scheduled = [];
  const missed = [];
  for (const item of planResult.scheduled || []) {
    // 优先按 id 精确匹配；AI 漏带/改写了 id 时，退回用标题匹配 backlog 任务，避免静默丢任务。
    let task = item.id ? byId.get(item.id) : null;
    if (!task || task.status !== 'backlog') {
      task = backlog.find(t => t.title === item.title && !scheduled.some(s => s.id === t.id));
    }
    if (!task) { missed.push(item.title); continue; }

    task.status = 'planned';
    task.scheduledDate = normalizeDate(item.scheduledDate); // 空/非法/不在本周 → 回退今天，不产生「空日期」任务
    if (Number.isFinite(+item.estimateMinutes) && +item.estimateMinutes > 0) {
      task.estimateMinutes = Math.max(0, +item.estimateMinutes);
    }
    await repo.saveTask(task);
    scheduled.push(task);
  }

  session.plan = null;
  if (scheduled.length) {
    session.lastMessage = '已排好 ' + scheduled.length + ' 件任务，可在「今天」「本周」查看。';
    session.messages.push({ role: 'assistant', text: session.lastMessage });
  }
  if (missed.length) {
    session.lastMessage = '有几项没找到对应任务、暂未排上：' + missed.join('、');
    session.messages.push({ role: 'assistant', text: session.lastMessage });
  }
  return { scheduled, deferred: planResult.deferred || [], missed };
}
