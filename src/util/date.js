// 日期工具：统一使用本地时区的 YYYY-MM-DD 字符串，避免时区偏移踩坑。
// 所有“周”都按周一为一周的第一天。

const DAY_MS = 24 * 60 * 60 * 1000;

// 把 Date 或时间字符串转成本地 YYYY-MM-DD。
export function isoDate(value) {
  const d = value ? new Date(value) : new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

// 某天对应的“周起点”（周一），返回 YYYY-MM-DD。
export function weekStartOf(value) {
  const d = value ? new Date(value) : new Date();
  const day = d.getDay() || 7; // 周日按 7 算
  d.setHours(12, 0, 0, 0); // 定到中午，避免夏令时/跨日问题
  d.setDate(d.getDate() - day + 1);
  return isoDate(d);
}

// 当前自然周周一。
export function currentWeekStart() {
  return weekStartOf(new Date());
}

// 下一周周一。
export function nextWeekStart() {
  return addDays(currentWeekStart(), 7);
}

// 在 YYYY-MM-DD 上加减天数。
export function addDays(dateStr, days) {
  const d = new Date(dateStr + 'T12:00:00');
  d.setDate(d.getDate() + days);
  return isoDate(d);
}

// 今天。
export function today() {
  return isoDate(new Date());
}

// 判断某天是否周六（休息日）。
export function isSaturday(dateStr) {
  const d = new Date(dateStr + 'T12:00:00');
  return d.getDay() === 6;
}

// 判断 dateStr 是否落在 [weekStart, weekStart+6] 这一周内。
export function inCurrentWeek(dateStr) {
  const start = currentWeekStart();
  const end = addDays(start, 6);
  return dateStr >= start && dateStr <= end;
}

// 把分钟数格式化为“1.5小时 / 45分钟”这样的可读文本。
export function formatMinutes(minutes) {
  const m = Math.max(0, Number(minutes) || 0);
  if (m === 0) return '未估时';
  if (m < 60) return `${m} 分钟`;
  const h = m / 60;
  return `${Number.isInteger(h) ? h : h.toFixed(1)} 小时`;
}

// 中文星期几。
export function weekdayCN(dateStr) {
  const d = new Date(dateStr + 'T12:00:00');
  return ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][d.getDay()];
}

export { DAY_MS };
