// 国を選ぶ画面（1936年元日の新聞の体裁）。第一面が主要国、第二面が小国。
// 1人用の画面とロビーの両方で使う：設定の切り替え・ボタン・右の欄は呼ぶ側が渡す。
import { useState, type ReactNode } from 'react';
import type { CountryId, CountryMeta } from '../../../../shared/types';
import { Flag } from '../Flag';
import { Marquee } from './Marquee';
import { Silhouette } from './Silhouette';

type Props = {
  countries: CountryMeta[];
  selected: CountryId | null;
  /** ほかの人が選んでいる国 → その人の名前（ロビー） */
  takenBy?: Map<CountryId, string>;
  /** 選んだ国に押す判子の文字 */
  stamp: string;
  /** 誰も選んでいない主要国に出す一言（ロビーの「AI」） */
  freeLabel?: string;
  onPick: (id: CountryId) => void;
  /** ダブルクリック（1人用：その国ですぐ始める） */
  onConfirm?: (id: CountryId) => void;
  /** 題字の右に出すもの（ロビーの招待コード）。なければ「第一面」など */
  mastRight?: ReactNode;
  /** 第一面の右の欄（ロビーの参加者）。なければ縦書きの見出し */
  lead?: ReactNode;
  /** 設定の切り替え（世界線・同盟・終わり方） */
  options: ReactNode;
  /** 記事と設定の間に出すもの（道の選択・ロビーの状況） */
  extra?: ReactNode;
  /** 右下のボタン */
  actions: ReactNode;
};

/** 赤ペンの丸（選んだ国の名前を囲む） */
function Pen() {
  return (
    <svg className="np-pen" viewBox="0 0 300 100" preserveAspectRatio="none" aria-hidden="true">
      <path
        d="M16,54 C8,20 90,6 160,7 C240,8 294,26 288,54 C282,84 190,95 120,93 C60,91 12,80 20,46 C26,26 70,14 110,11"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

export function Newspaper({ countries, selected, takenBy, stamp, freeLabel, onPick, onConfirm, mastRight, lead, options, extra, actions }: Props) {
  const majors = countries.filter((c) => !c.minor);
  const minors = countries.filter((c) => c.minor);
  const chosen = countries.find((c) => c.id === selected) ?? null;
  // 小国を選んでいるときは、小国の面から開く
  const [page, setPage] = useState<1 | 2>(() => (chosen?.minor ? 2 : 1));

  // 小国は地域ごとの欄に分ける（並びはサーバーから来た順）
  const regions: { name: string; list: CountryMeta[] }[] = [];
  for (const c of minors) {
    const name = c.region ?? 'その他';
    let r = regions.find((x) => x.name === name);
    if (!r) regions.push((r = { name, list: [] }));
    r.list.push(c);
  }
  const last = regions[regions.length - 1];
  // 最後の欄の余ったマス（6列のとき）は広告で埋める
  const spare = last ? (6 - (last.list.length % 6)) % 6 : 0;

  return (
    <div className={`np page${page}`}>
      <header className="np-mast">
        <h1>世界日報</h1>
        <span className="np-date">昭和十一年（一九三六年）一月一日　水曜日</span>
        <span className="np-right">
          {mastRight}
          <span className="np-page">
            {page === 1 ? (
              <>
                第一面<small>定価　一部五銭</small>
              </>
            ) : (
              <>
                <small>第二面</small>小国の部
              </>
            )}
          </span>
        </span>
      </header>

      <div className="np-body">
        {page === 1 ? (
          <>
            <div className="np-grid">
              {majors.map((c) => {
                const on = c.id === selected;
                const by = takenBy?.get(c.id);
                return (
                  <button
                    key={c.id}
                    className={`np-art ${on ? 'on' : ''} ${by ? 'taken' : ''}`}
                    disabled={!!by}
                    onClick={() => onPick(c.id)}
                    onDoubleClick={() => onConfirm?.(c.id)}
                  >
                    <span className="np-pic">
                      <Silhouette id={c.id} name={c.name} />
                    </span>
                    <span className="np-name">
                      <Flag id={c.id} color={c.color} name={c.name} size="lg" />
                      <b>{c.name}</b>
                      {on && <Pen />}
                    </span>
                    <Marquee className="np-sum">{c.summary}</Marquee>
                    <span className="np-st">
                      民需{c.civFactories}　軍需{c.milFactories}　師団{c.divisions}
                      {!on && !by && freeLabel && <em>{freeLabel}</em>}
                    </span>
                    {on && <span className="np-stamp">{stamp}</span>}
                    {by && <span className="np-stamp other">{by}さん</span>}
                  </button>
                );
              })}
            </div>
            <aside className={`np-lead ${lead ? 'custom' : ''}`}>
              {lead ?? (
                <>
                  <div className="np-h">列強、岐路に立つ</div>
                  <div className="np-s">
                    欧州に、極東に、戦雲ひろがる。
                    <br />
                    貴方はどの国を率いるか。
                  </div>
                </>
              )}
            </aside>
          </>
        ) : (
          <>
            <div className="np-list">
              {regions.map((r) => (
                <section key={r.name}>
                  <div className="np-sh">
                    <b>{r.name}</b>
                    <span>{r.list.length}か国</span>
                  </div>
                  <div className="np-cells">
                    {r.list.map((c) => {
                      const on = c.id === selected;
                      const by = takenBy?.get(c.id);
                      return (
                        <button
                          key={c.id}
                          className={`np-cell ${on ? 'on' : ''} ${by ? 'taken' : ''}`}
                          disabled={!!by}
                          onClick={() => onPick(c.id)}
                          onDoubleClick={() => onConfirm?.(c.id)}
                        >
                          <span className="np-cs">
                            <Silhouette id={c.id} name={c.name} capital={c.capitalId} />
                          </span>
                          <span className="np-ct">
                            <b className={c.name.length >= 9 ? 'xxlong' : c.name.length >= 8 ? 'xlong' : c.name.length >= 7 ? 'long' : ''}>
                              <Flag id={c.id} color={c.color} name={c.name} size="sm" />
                              {c.name}
                            </b>
                            <span>
                              {by ? `${by}さん` : `工場${c.civFactories + c.milFactories} 師団${c.divisions}${c.kindShort ? `｜${c.kindShort}` : ''}`}
                            </span>
                          </span>
                          {on && <Pen />}
                        </button>
                      );
                    })}
                    {r === last && spare >= 3 && (
                      <div className="np-ad" style={{ gridColumn: `span ${spare}` }}>
                        <b>急告</b>
                        <span>
                          名将求ム。小国ヲ率ヰテ列強ニ挑ム者。経験不問。
                          <br />
                          弱キ国ホド国家方針ノ効キ目大ナリ。　世界日報社
                        </span>
                      </div>
                    )}
                  </div>
                </section>
              ))}
            </div>
            <aside className="np-side">
              <div className="np-lb">選んだ国</div>
              {chosen?.minor ? (
                <>
                  <div className="np-pic">
                    <Silhouette id={chosen.id} name={chosen.name} capital={chosen.capitalId} />
                    <span className="np-stamp">{stamp}</span>
                  </div>
                  <h2 className={chosen.name.length > 6 ? 'long' : ''}>
                    <Marquee key={chosen.id}>{chosen.name}</Marquee>
                  </h2>
                  <Marquee key={`t${chosen.id}`} className="np-tag">
                    <Flag id={chosen.id} color={chosen.color} name={chosen.name} size="lg" />
                    {chosen.kind && <b>{chosen.kind}</b>}
                    <span>首都 {chosen.capital}</span>
                  </Marquee>
                  <div className="np-st">
                    民需{chosen.civFactories}　軍需{chosen.milFactories}　師団{chosen.divisions}　州{chosen.states}
                  </div>
                  {chosen.focusNames && chosen.focusNames.length > 0 && (
                    <div className="np-fc">
                      <small>国家方針（全十六）</small>
                      <Marquee key={chosen.id}>{chosen.focusNames.join('・')} ほか</Marquee>
                    </div>
                  )}
                  {chosen.focusScale !== undefined && (
                    <div className="np-note">
                      <Marquee key={chosen.id}>
                        弱い国ほど方針の効果が大きい：この国は <b>{chosen.focusScale}倍</b>
                      </Marquee>
                    </div>
                  )}
                </>
              ) : (
                <p className="np-empty">
                  左の一覧から国を選んでください。
                  {chosen && (
                    <>
                      <br />
                      いまは主要国の{chosen.name}を選んでいます。
                    </>
                  )}
                </p>
              )}
            </aside>
          </>
        )}
      </div>

      {extra && <div className="np-extra">{extra}</div>}
      <div className="np-opts">{options}</div>

      <footer className="np-foot">
        <button className="np-turn" onClick={() => setPage(page === 1 ? 2 : 1)}>
          {page === 1 ? `小国${minors.length}か国の欄は次面へ ▸` : '◂ 第一面（主要国）へ'}
        </button>
        <div className="np-acts">{actions}</div>
      </footer>
    </div>
  );
}
