// 秘书页：唯一的对话/排期入口。
// 状态驱动渲染：候选任务 → 排期提案 → 确认。

import { esc } from '../util.js';
import { formatMinutes } from '../../util/date.js';
import { AI_STATUS } from '../../application/secretary-session.js';

function statusText(status) {
  switch (status) {
    case AI_STATUS.PENDING: return '思考中…';
    case AI_STATUS.STREAMING: return '正在整理…';
    case AI_STATUS.RETRY: return '重试中…';
    case AI_STATUS.FAILED: return '出错了，可手动处理';
    default: return '';
  }
}

function candidatesHtml(session) {
  if (!session.candidates.length) return '';
  const rows = session.candidates.map(({ parent, children }) => {
    if (children.length) {
      return `
        <div class="candidate">
          <div class="candidate-parent">${esc(parent.title)}</div>
          <div class="candidate-children">
            ${children.map(c => `<span class="chip">${esc(c.title)} ${c.estimateMinutes ? '· ' + formatMinutes(c.estimateMinutes) : ''}</span>`).join('')}
          </div>
        </div>`;
    }
    return `
      <div class="candidate">
        <div class="candidate-parent">${esc(parent.title)} ${parent.estimateMinutes ? '<small>· ' + formatMinutes(parent.estimateMinutes) + '</small>' : ''}</div>
      </div>`;
  }).join('');
  return `<div class="candidates">${rows}</div>`;
}

function planHtml(session) {
  if (!session.plan) return '';
  const p = session.plan;
  const scheduledRows = (p.scheduled || []).map(s => `
    <div class="plan-row">
      <span class="plan-date">${esc(String(s.scheduledDate || '').slice(5))}</span>
      <span class="plan-title">${esc(s.title)}</span>
      <span class="plan-est">${s.estimateMinutes ? formatMinutes(s.estimateMinutes) : ''}</span>
    </div>`).join('');

  const deferredRows = (p.deferred || []).length
    ? `<div class="plan-deferred">以后再做：${p.deferred.map(d => esc(d)).join('、')}</div>`
    : '';

  return `
    <div class="proposal">
      <div class="proposal-kicker">本周安排 · 你确认后生效</div>
      <p class="proposal-summary">${esc(p.summary)}</p>
      <div class="plan-list">${scheduledRows}</div>
      ${deferredRows}
      <button class="btn-primary" data-act="confirm-plan">确认这份安排</button>
      <button class="btn-text" data-act="discard-plan">再调整</button>
    </div>`;
}

export function renderSecretary({ session, go }) {
  const busy = session.status === AI_STATUS.PENDING || session.status === AI_STATUS.STREAMING || session.status === AI_STATUS.RETRY;
  const status = statusText(session.status);
  const errorHtml = session.status === AI_STATUS.FAILED && session.error
    ? `<div class="ai-error-card"><b>${esc(session.error)}</b></div>`
    : '';

  return `
    <div class="topbar secretary-head">
      <div>
        <div class="brand">秘书</div>
        <div class="subtitle">${status || '告诉它你想做什么'}</div>
      </div>
    </div>

    <div class="conversation">
      ${session.lastMessage ? `<div class="message assistant"><div class="message-body">${esc(session.lastMessage)}</div></div>` : ''}
      ${session.lastRawInput ? `<div class="message user"><div class="message-body">${esc(session.lastRawInput)}</div></div>` : ''}
    </div>

    ${errorHtml}
    ${candidatesHtml(session)}
    ${planHtml(session)}

    ${session.candidates.length && !session.plan ? `<button class="btn-primary" data-act="build-plan" ${busy ? 'disabled' : ''}>${busy ? status : '开始排这周'}</button>` : ''}

    <div class="secretary-bottom-bar">
      <div class="input-dock chat-compose">
        <input id="secretary-input" placeholder="说说你的任务，或一句“开始排”" ${busy ? 'disabled' : ''} />
        <button class="send" data-act="send" ${busy ? 'disabled' : ''}>↑</button>
      </div>
    </div>
  `;
}
