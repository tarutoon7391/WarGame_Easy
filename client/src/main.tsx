import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles.css';

/**
 * 画面の高さを、いま見えている高さに合わせる。
 * iPhone の「ホーム画面に追加」で開いて向きを変えると、ページの高さが前の向きのまま残ったり、
 * 少しずれた位置で止まったりして、上に空白ができることがある。向きが変わるたびに測り直し、いちばん上へ戻す
 */
function fitHeight() {
  const h = window.visualViewport?.height ?? window.innerHeight;
  document.documentElement.style.setProperty('--app-h', `${Math.round(h)}px`);
  if (window.scrollX !== 0 || window.scrollY !== 0) window.scrollTo(0, 0);
}
function fitSoon() {
  fitHeight();
  // 向きが変わった直後は高さがまだ古いことがあるので、少し待ってからもう一度測る
  for (const ms of [100, 300, 700]) setTimeout(fitHeight, ms);
}
fitHeight();
window.addEventListener('resize', fitSoon);
window.addEventListener('orientationchange', fitSoon);
window.visualViewport?.addEventListener('resize', fitSoon);
window.addEventListener('pageshow', fitSoon);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
