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

export const AI_STATUS = {
  IDLE: 'idle',
  PENDING: 'pending',
  STREAMING: 'streaming',
  SUCCESS: 'success',
  RETRY: 'retry',
  FAILED: 'failed'
};

export function createSession() {
  return {
    candidates: [],     // [{ parent, children }]，均已落库为 backlog
    missingInfo: [],
    plan: null,         // { summary, scheduled, deferred, message }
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

  // 1) 快路径：明确单任务，秒存进任务库。
  const quick = tryQuickParse(text);
  if (quick) {
    await repo.saveTask(createTask(quick));
    session.status = AI_STATUS.IDLE;
    session.lastMessage = '已记进任务库：' + text + '（之后可以让秘书排期）';
    onUpdate?.(session);
    return { session, replied: true, quick: true };
  }

  // 2) 走 AI 理解层。
  session.status = AI_STATUS.PENDING;
  onUpdate?.(session);
  try {
    const result = await understand(text, {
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

    session.candidates = result.candidates;
    session.missingInfo = result.missingInformation;
    session.lastMessage = result.assistantMessage || result.summary;
    session.status = AI_STATUS.SUCCESS;
    onUpdate?.(session);
    return { session, replied: true, understood: result };
  } catch (error) {
    session.status = AI_STATUS.FAILED;
    session.error = error.message;
    onUpdate?.(session);
    return { session, replied: true, failed: true };
  }
}

// 生成排期提案（“开始排”时调用）。返回提案，不写库。
export async function buildPlan(session, { onUpdate } = {}) {
  const settings = await repo.getSettings();
  const capacity = settings.weeklyCapacityMinutes;
  session.status = AI_STATUS.PENDING;
  onUpdate?.(session);
  try {
    const result = await plan(session.candidates, capacity, {
      onStatus: status => { session.status = status; onUpdate?.(session); }
    });
    session.plan = result;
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

  const scheduled = [];
  for (const item of planResult.scheduled || []) {
    const taskId = item.id;
    const task = taskId ? await repo.getTask(taskId) : null;
    if (!task) continue;
    task.status = 'planned';
    task.scheduledDate = item.scheduledDate || '';
    if (Number.isFinite(+item.estimateMinutes)) task.estimateMinutes = Math.max(0, +item.estimateMinutes);
    await repo.saveTask(task);
    scheduled.push(task);
  }

  session.plan = null;
  return { scheduled, deferred: planResult.deferred || [] };
}
