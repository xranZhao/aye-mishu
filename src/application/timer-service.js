// 计时服务：开始 / 暂停 / 继续 / 结束。
//
// 活跃计时器存 IndexedDB 的 timer store（单条，key='active'），
// 这样刷新页面、切后台都不会丢计时状态。

import * as repo from '../storage/repo.js';
import { id } from '../util/id.js';

const ACTIVE_KEY = 'active';

// 启动计时：只允许同时跑一个任务。返回新的计时器对象。
export async function startTimer(taskId) {
  const existing = await repo.getTimer();
  if (existing) throw new Error('已有正在计时的任务，请先结束或暂停它');
  const timer = {
    id: ACTIVE_KEY,
    taskId,
    startedAt: Date.now(),
    accumulatedMs: 0, // 累计已投入（不含本次进行中）
    running: true
  };
  await repo.saveTimer(timer);
  return timer;
}

// 暂停：停表，保留累计时间，仍停留在专注状态。
export async function pauseTimer() {
  const timer = await repo.getTimer();
  if (!timer || !timer.running) return timer;
  timer.accumulatedMs += Date.now() - timer.startedAt;
  timer.running = false;
  await repo.saveTimer(timer);
  return timer;
}

// 继续：从暂停处累计，不从零开始。
export async function resumeTimer() {
  const timer = await repo.getTimer();
  if (!timer || timer.running) return timer;
  timer.startedAt = Date.now();
  timer.running = true;
  await repo.saveTimer(timer);
  return timer;
}

// 结束：结算总时长，写一条 timeEntry，清空活跃计时器。
// 返回 { timer, entry, totalMs }。
export async function stopTimer() {
  const timer = await repo.getTimer();
  if (!timer) return null;
  const totalMs = (timer.accumulatedMs || 0) + (timer.running ? Date.now() - timer.startedAt : 0);
  const entry = {
    id: id(),
    taskId: timer.taskId,
    startedAt: timer.startedAt,
    endedAt: Date.now(),
    durationMs: totalMs
  };
  await repo.saveTimeEntry(entry);
  await repo.clearTimer();
  return { timer, entry, totalMs };
}

// 当前活跃计时器的实时毫秒数（含进行中的部分）。用于 UI 显示。
export function currentMs(timer) {
  if (!timer) return 0;
  return (timer.accumulatedMs || 0) + (timer.running ? Date.now() - timer.startedAt : 0);
}
