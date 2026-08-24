// 任务领域模型。
//
// 状态机（v1 极简）：
//   backlog  —— 任务库，没日期、没估时也行，先存着
//   planned  —— 已排进本周某一天（scheduledDate 有值）
//   done     —— 已完成（completedAt 有值）
//
// 父子关系：
//   parentId 指向父任务。父任务是“容器”，只负责分组；子任务才是真正
//   执行、计时、打勾的最小单位。估时以子任务为准，父任务的总估时只是参考，
//   不参与容量计算，避免重复占用。

import { id } from '../util/id.js';

export function createTask(fields = {}) {
  const now = new Date().toISOString();
  return {
    id: fields.id || id(),
    title: String(fields.title || '').trim(),
    parentId: fields.parentId || null,
    status: fields.status || 'backlog', // backlog | planned | done
    estimateMinutes: Math.max(0, Number(fields.estimateMinutes) || 0),
    scheduledDate: fields.scheduledDate || '', // planned 时才有值，YYYY-MM-DD
    completedAt: fields.completedAt || '',       // done 时才有值
    createdAt: fields.createdAt || now,
    note: fields.note || '' // 可选备注
  };
}

// 一个任务是否还能继续推进（未被取消或删除）。
export function isActive(task) {
  return task && task.status !== 'done';
}

// 一个任务是否是“父容器”（有子任务）。
export function isParent(task, allTasks) {
  return allTasks.some(t => t.parentId === task.id);
}

// 取某任务的所有子任务，按创建顺序返回。
export function childrenOf(task, allTasks) {
  return allTasks.filter(t => t.parentId === task.id);
}

// 今天要做的任务（planned 且 scheduledDate 是今天）。
export function tasksForDate(allTasks, dateStr) {
  return allTasks
    .filter(t => t.status === 'planned' && t.scheduledDate === dateStr)
    .filter(t => !t.parentId || !isParent(t, allTasks)); // 父容器不单独出现
}

// 任务库里所有待排任务（backlog）。
export function backlogTasks(allTasks) {
  return allTasks.filter(t => t.status === 'backlog');
}
