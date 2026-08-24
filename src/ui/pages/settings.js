// 设置页：API Key + 每周容量。第一版就这两样。

import { esc } from '../util.js';

export function renderSettings({ apiKey, weeklyCapacityMinutes }) {
  const hours = Math.max(0, Math.round((weeklyCapacityMinutes || 0) / 60 * 10) / 10);
  return `
    <div class="topbar">
      <div>
        <div class="brand">设置</div>
        <div class="subtitle">连接 DeepSeek 才能用秘书</div>
      </div>
    </div>

    <div class="setting-card">
      <div class="eyebrow">DeepSeek API Key</div>
      <p>只保存在这台设备，不会上传或写进代码。</p>
      <div class="field">
        <input id="setting-api-key" type="password" placeholder="sk-..." value="${esc(apiKey)}" />
      </div>
    </div>

    <div class="setting-card">
      <div class="eyebrow">每周可用专注时间</div>
      <div class="field">
        <input id="setting-capacity" type="number" min="1" step="1" value="${hours}" />
        <label>小时（比如 7 表示每周 7 小时）</label>
      </div>
    </div>

    <button class="btn-primary" data-act="save-settings">保存设置</button>
  `;
}
