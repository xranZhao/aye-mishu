// 仓库层：把领域对象落到 IndexedDB。UI 和 AI 都不直接碰 db.js，
// 只通过这里的函数读写。

import * as db from './db.js';
import { createTask } from '../domain/task.js';

// —— 任务 ——

export async function listTasks() {
  return (await db.getAll('tasks')).map(t => createTask(t));
}

export async function getTask(taskId) {
  const t = await db.get('tasks', taskId);
  return t ? createTask(t) : null;
}

export async function saveTask(task) {
  await db.put('tasks', task);
  return task;
}

export async function saveTasks(tasks) {
  await db.putAll('tasks', tasks);
  return tasks;
}

export async function deleteTask(taskId) {
  await db.del('tasks', taskId);
}

// —— 计时记录 ——

export async function listTimeEntries() {
  return db.getAll('timeEntries');
}

export async function saveTimeEntry(entry) {
  await db.put('timeEntries', entry);
  return entry;
}

// —— 活跃计时器 ——

export async function getTimer() {
  return db.get('timer', 'active');
}

export async function saveTimer(timer) {
  await db.put('timer', timer);
  return timer;
}

export async function clearTimer() {
  await db.del('timer', 'active');
}

// —— 设置 ——

const DEFAULT_SETTINGS = {
  // 每周可用专注分钟数，第一版只用一个总容量。
  // apiKey 不存这里，统一由 ai/provider.js 的 localStorage 管理。
  weeklyCapacityMinutes: 7 * 60
};

export async function getSettings() {
  const stored = await db.getAll('settings');
  const map = {};
  stored.forEach(item => { map[item.key] = item.value; });
  return { ...DEFAULT_SETTINGS, ...map };
}

export async function saveSetting(key, value) {
  await db.put('settings', { key, value });
}

export async function saveSettings(settings) {
  await db.putAll('settings', Object.entries(settings).map(([key, value]) => ({ key, value })));
}

// —— 元信息 ——

export async function getMeta(key, fallback = undefined) {
  const m = await db.get('meta', key);
  return m?.value !== undefined ? m.value : fallback;
}

export async function saveMeta(key, value) {
  await db.put('meta', { key, value });
}
