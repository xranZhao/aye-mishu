// 生成唯一 ID。优先使用 crypto.randomUUID，降级为时间戳 + 随机串。
export function id() {
  return crypto.randomUUID
    ? crypto.randomUUID()
    : Date.now() + '-' + Math.random().toString(16).slice(2);
}
