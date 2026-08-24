// 极简 hash 路由：四个页面 today / week / backlog / secretary。
// 路由只决定当前 view 字符串，真正渲染由 main.js 调度。

export const VIEWS = ['today', 'week', 'backlog', 'secretary', 'settings'];

export function currentView() {
  const hash = (location.hash || '').replace('#/', '').replace('#', '');
  return VIEWS.includes(hash) ? hash : 'today';
}

export function go(view) {
  if (!VIEWS.includes(view)) view = 'today';
  location.hash = '#/' + view;
}

// 监听路由变化，触发 onchange(view)。
export function onRouteChange(onchange) {
  window.addEventListener('hashchange', () => onchange(currentView()));
}
