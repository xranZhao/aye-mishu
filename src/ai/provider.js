// AI Provider：统一封装 DeepSeek 调用。
//
// 关键设计（针对旧版“慢、易卡死”）：
//   1. 默认关闭 thinking / reasoning_effort，降低首字延迟；
//   2. 20 秒超时 + 自动重试 1 次；
//   3. 状态机回调 onStatus，UI 据此显示“思考中 / 输出中 / 失败可手动排”；
//   4. 支持流式 onDelta，自然语言字段边生成边显示；
//   5. 模型名可配置，默认 deepseek-chat（DeepSeek 官方稳定模型名）。

const API_URL = 'https://api.deepseek.com/chat/completions';
const DEFAULT_MODEL = 'deepseek-chat';
const TIMEOUT_MS = 20000;

// 把非流式响应文本里的 JSON 抽出来。
function extractJson(text) {
  const trimmed = String(text || '').trim();
  // 优先找第一个 { 到最后一个 } 之间的内容（容忍 markdown 代码块包裹）。
  const start = trimmed.indexOf('{');
  const end = trimmed.lastIndexOf('}');
  if (start >= 0 && end > start) {
    return trimmed.slice(start, end + 1);
  }
  return trimmed.replace(/^```json\s*/i, '').replace(/```\s*$/, '').trim();
}

// 调用一次（非流式），返回解析后的对象。失败抛 Error。
// onStatus(phase) 供 UI 展示状态。
export async function complete({ system, user, model = DEFAULT_MODEL, history = [], onStatus } = {}) {
  let lastError = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      onStatus?.('pending');
      const response = await fetch(API_URL, {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + (await getApiKey())
        },
        body: JSON.stringify({
          model,
          temperature: 0.3,
          messages: [
            { role: 'system', content: system },
            ...history.slice(-20).map(m => ({ role: m.role, content: m.text })),
            { role: 'user', content: user }
          ]
        })
      });
      clearTimeout(timer);
      const raw = await response.text();
      if (!response.ok) {
        throw new Error('HTTP_' + response.status);
      }
      const data = JSON.parse(raw);
      const content = data.choices?.[0]?.message?.content;
      if (!content) throw new Error('EMPTY');
      onStatus?.('success');
      return JSON.parse(extractJson(content));
    } catch (error) {
      clearTimeout(timer);
      lastError = error;
      if (attempt === 0) {
        onStatus?.('retry');
        continue; // 重试一次
      }
      onStatus?.('failed');
      throw mapError(error);
    }
  }
  throw mapError(lastError);
}

// 流式调用：每收到一段就回调 onDelta(text)。
export async function stream({ system, user, model = DEFAULT_MODEL, onDelta, onStatus } = {}) {
  onStatus?.('streaming');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(API_URL, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + (await getApiKey())
      },
      body: JSON.stringify({
        model,
        temperature: 0.3,
        stream: true,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user }
        ]
      })
    });
    if (!response.ok) throw new Error('HTTP_' + response.status);
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      // SSE 按行解析
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith('data:')) continue;
        const payload = trimmed.slice(5).trim();
        if (payload === '[DONE]') continue;
        try {
          const json = JSON.parse(payload);
          const delta = json.choices?.[0]?.delta?.content;
          if (delta) onDelta(delta);
        } catch (_) {
          // 忽略无法解析的片段
        }
      }
    }
    onStatus?.('success');
  } catch (error) {
    clearTimeout(timer);
    onStatus?.('failed');
    throw mapError(error);
  } finally {
    clearTimeout(timer);
  }
}

// 把底层错误映射成用户能看懂的中文提示。
function mapError(error) {
  const name = String(error?.name || '');
  const msg = String(error?.message || '');
  if (name === 'AbortError') return new Error('请求超时');
  if (msg.startsWith('HTTP_401')) return new Error('API Key 无效或已过期');
  if (msg.startsWith('HTTP_402')) return new Error('账户余额不足');
  if (msg.startsWith('HTTP_429')) return new Error('请求过于频繁，请稍后再试');
  if (msg.startsWith('HTTP_5')) return new Error('服务暂时不可用');
  if (msg === 'INVALID_JSON' || msg.includes('JSON')) return new Error('返回内容无法解析');
  return new Error('网络异常，请检查连接');
}

// API Key 存 localStorage（单独放，避免每次开库才读 key）。
let _cachedKey = null;
export function setApiKey(key) {
  _cachedKey = key || '';
  if (key) localStorage.setItem('weijin-api-key', key);
  else localStorage.removeItem('weijin-api-key');
}
export function getApiKey() {
  if (_cachedKey) return _cachedKey;
  _cachedKey = localStorage.getItem('weijin-api-key') || '';
  return _cachedKey;
}
