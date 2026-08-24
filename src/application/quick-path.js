// 本地快路径：识别“明确的、单任务的、有明确时间”的输入，本地秒存，不跑 AI。
// 用于任务库的“随手记”。原话照存，AI 在后台兜底修正。
//
// 触发条件（全部满足才走快路径）：
//   1. 句子短（<= 40 字）；
//   2. 含一个明确的动词（做/弄/搞/写/学/整理/联系/看/买/交/还/预约/提醒…）；
//   3. 不含“拆解/拆成/排/安排/计划/这周/明天之前/几个任务”等需要 AI 理解的复杂词。

const VERBS = ['做', '弄', '搞', '写', '学', '整理', '联系', '看', '买', '交', '还', '预约', '提醒', '记得', '去', '完成', '提交', '下载', '修', '补', '寄', '申请'];
const COMPLEX = ['拆', '排', '安排', '计划', '这周', '下周', '明天', '几天', '几件', '多个', '任务', '优先', '截止', '依赖', '先'];

export function tryQuickParse(text) {
  const t = String(text || '').trim();
  if (!t) return null;
  if (t.length > 40) return null; // 太长，交给 AI
  if (COMPLEX.some(w => t.includes(w))) return null; // 涉及排期/拆解，交给 AI
  if (!VERBS.some(v => t.includes(v))) return null; // 没有明确动作

  return {
    title: t,
    estimateMinutes: 0,
    status: 'backlog'
  };
}
