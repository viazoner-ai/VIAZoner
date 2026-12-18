import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './styles.css';

const rootElement = document.getElementById('root') as HTMLElement;
ReactDOM.createRoot(rootElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
// флаг для страховки от «вечного сплэша»
(window as any).__viazonerMounted = true;

// скрываем экран-загрузку, когда приложение смонтировалось
window.setTimeout(() => {
  const boot = document.getElementById('boot');
  if (boot) boot.classList.add('gone');
}, 350);

// PWA: регистрируем service worker (только в production/preview)
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {});
  });
}
