// 理解层：把用户原话转成候选任务（含可选子任务拆解）。
// 返回标准化后的 { summary, candidates, missingInformation, assistantMessage }。

import { complete } from './provider.js';
import { understandSystem } from './prompts.js';
import { createTask } from '../domain/task.js';

function normalizeCandidates(items) {
  if (!Array.isArray(items)) return [];
  const result = [];
  items.forEach(item => {
    if (!item || !String(item.title || '').trim()) return;
    const parent = createTask({
      title: item.title,
      estimateMinutes: item.estimateMinutes,
      note: item.note || ''
    });
    // 若有 children，把它们作为父任务的子任务。
    const children = (Array.isArray(item.children) ? item.children : [])
      .filter(c => c && String(c.title || '').trim())
      .map(c => createTask({
        title: c.title,
        estimateMinutes: c.estimateMinutes,
        parentId: parent.id
      }));
    result.push({ parent, children });
  });
  return result;
}

// 理解用户原话。onStatus 用于 UI 状态机展示。
export async function understand(userText, { history = [], onStatus } = {}) {
  const result = await complete({
    system: understandSystem(),
    user: userText,
    history,
    onStatus
  });

  return {
    summary: String(result.summary || ''),
    candidates: normalizeCandidates(result.candidates),
    missingInformation: Array.isArray(result.missingInformation) ? result.missingInformation : [],
    assistantMessage: String(result.assistantMessage || result.summary || '')
  };
}
