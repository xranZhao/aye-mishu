// 排期层：把候选任务排进本周。
// 返回 { summary, scheduled, deferred, message }。

import { complete } from './provider.js';
import { planSystem } from './prompts.js';
import { today } from '../util/date.js';

// 把候选任务压平成给 AI 的输入：每个子任务（或没有 children 的普通任务）带 id。
// 父任务（容器）不单独排，只作为分组标题出现在子任务 title 里。
function flattenCandidates(candidates) {
  const flat = [];
  candidates.forEach(({ parent, children }) => {
    if (children.length) {
      children.forEach(c => {
        flat.push({ id: c.id, title: c.title, estimateMinutes: c.estimateMinutes });
      });
    } else {
      flat.push({ id: parent.id, title: parent.title, estimateMinutes: parent.estimateMinutes });
    }
  });
  return flat;
}

export async function plan(candidates, weeklyCapacityMinutes, { onStatus } = {}) {
  const flat = flattenCandidates(candidates);
  const input = JSON.stringify({
    today: today(),
    capacityMinutes: weeklyCapacityMinutes,
    candidates: flat
  });

  const result = await complete({
    system: planSystem(weeklyCapacityMinutes),
    user: input,
    onStatus
  });

  return {
    summary: String(result.summary || ''),
    scheduled: Array.isArray(result.scheduled) ? result.scheduled : [],
    deferred: Array.isArray(result.deferred) ? result.deferred : [],
    message: String(result.message || result.summary || '')
  };
}
