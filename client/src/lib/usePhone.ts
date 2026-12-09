import { useEffect, useState } from 'react';

export type PhoneMode = {
  /** スマホ（指で操作する小さい画面）か */
  phone: boolean;
  /** 縦向きか（スマホのゲーム画面は横向き専用） */
  portrait: boolean;
};

// 確認用：URL に ?phone=1 を付けると PC でもスマホ画面になる（読み込み時に一度だけ見る）
const FORCED = new URLSearchParams(location.search).get('phone') === '1';

function read(): PhoneMode {
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  // 向きを変えても変わらないように、画面の短い辺で決める（タブレットは PC と同じ画面）
  const shortSide = Math.min(window.screen.width, window.screen.height);
  return {
    phone: FORCED || (coarse && shortSide <= 540),
    portrait: window.innerHeight > window.innerWidth,
  };
}

export function usePhone(): PhoneMode {
  const [mode, setMode] = useState(read);
  useEffect(() => {
    const update = () =>
      setMode((m) => {
        const next = read();
        return next.phone === m.phone && next.portrait === m.portrait ? m : next;
      });
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
    };
  }, []);
  return mode;
}
