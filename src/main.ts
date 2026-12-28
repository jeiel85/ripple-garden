import './ui/style.css';
import { Game } from './game.ts';
const game = new Game(document.getElementById('ui')!, document.getElementById('sea') as HTMLCanvasElement); if (import.meta.env.DEV || new URLSearchParams(location.search).has('probe')) Object.assign(window, { game });
game.start().catch((e: unknown) => { console.error(e); const b = document.createElement('p'); b.style.cssText = 'position:fixed;inset:auto 24px 40%;text-align:center'; b.textContent = navigator.language.startsWith('ko') ? '이 기기에서는 화면을 그릴 수 없습니다. WebGL2가 필요합니다.' : 'This device cannot draw the game. WebGL2 is needed.'; document.body.append(b); });
if ('serviceWorker' in navigator && import.meta.env.PROD && !('Capacitor' in window)) void navigator.serviceWorker.register('./sw.js').catch((e: unknown) => console.warn('sw', e));
