// Отдельная точка входа: только игра, без сайта, стора и API.
// Открывается по адресу /game.html (в отличие от сайта с маршрутом #/game).
import React from 'react';
import ReactDOM from 'react-dom/client';
import './styles.css';
import GamePage from './pages/GamePage';

const rootElement = document.getElementById('root') as HTMLElement;
// StrictMode намеренно не используется: двойное монтирование создаёт второй WebGL-контекст
ReactDOM.createRoot(rootElement).render(<GamePage />);
(window as any).__viazonerMounted = true;
