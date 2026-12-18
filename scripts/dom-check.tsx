// Смоук-тест DOM: сайт и игра должны монтироваться без ошибок (jsdom, без браузера).
// Ловит регрессии вида «белый экран / зависание на сплэше».
import { JSDOM } from 'jsdom';

type Check = { route: string; expect: string; forbid?: string };

const checks: Check[] = [
  { route: '/', expect: 'volonter.by', forbid: 'Не удалось загрузить приложение' },
  { route: '/#/game', expect: 'VIAZoner' },
];

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let fails = 0;

async function run(check: Check) {
  const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', {
    url: 'http://localhost' + check.route,
    pretendToBeVisual: true,
  });
  const w = dom.window as any;
  // API недоступен: как будто бэкенд не запущен
  w.fetch = () => new Promise((_, rej) => setTimeout(() => rej(new Error('offline')), 30));
  w.scrollTo = () => {};
  const g = globalThis as any;
  const setGlobal = (key: string, value: any) => {
    try { Object.defineProperty(g, key, { value, configurable: true, writable: true }); } catch { /* не критично */ }
  };
  g.window = w;
  setGlobal('document', w.document);
  setGlobal('navigator', w.navigator);
  setGlobal('location', w.location);
  setGlobal('localStorage', w.localStorage);
  g.HTMLElement = w.HTMLElement;
  g.Node = w.Node;
  g.Event = w.Event;
  g.MouseEvent = w.MouseEvent;
  g.KeyboardEvent = w.KeyboardEvent;
  g.getComputedStyle = w.getComputedStyle;
  g.requestAnimationFrame = (cb: any) => setTimeout(() => cb(Date.now()), 16);
  g.cancelAnimationFrame = (id: any) => clearTimeout(id);
  g.fetch = w.fetch;

  const errors: string[] = [];
  w.addEventListener('error', (e: any) => errors.push(String(e.message)));
  const origError = console.error;
  console.error = (...args: any[]) => { errors.push(args.map(String).join(' ')); };

  const React = (await import('react')).default;
  const { createRoot } = await import('react-dom/client');
  const App = (await import('../src/App')).default;
  const root = w.document.getElementById('root')!;
  createRoot(root).render(React.createElement(App));
  await sleep(900);

  const text = (w.document.body.textContent || '').replace(/\s+/g, ' ');
  const okText = text.includes(check.expect);
  const badError = !!check.forbid && text.includes(check.forbid);
  const crash = errors.some((e) => /is not a function|Cannot read|undefined is not/i.test(e));

  console.error = origError;
  if (okText && !badError && !crash) {
    console.log(`  ✓ ${check.route} — отрендерено, «${check.expect}» найден`);
  } else {
    fails++;
    console.log(`  ✗ ${check.route} — ожидали «${check.expect}»`);
    console.log('    текст:', text.slice(0, 180));
    if (errors.length) console.log('    ошибки:', errors.slice(0, 3).join(' | ').slice(0, 300));
  }
  w.close();
}

(async () => {
  for (const c of checks) await run(c);
  console.log(fails === 0 ? '\nOK: DOM-смоук пройден' : `\nОШИБОК: ${fails}`);
  process.exit(fails === 0 ? 0 : 1);
})();
