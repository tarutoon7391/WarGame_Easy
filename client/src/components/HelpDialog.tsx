import { useState } from 'react';

const PAGES: { title: string; lines: string[] }[] = [
  {
    title: '目的',
    lines: [
      '1936年1月1日から1939年12月31日まで。1日は3秒（速度は変えられます）。',
      '終了日に、支配している州の勝利点の合計が一番多い国が勝ち。',
      'ほかの4か国をすべて降伏させれば、その時点で勝ち。',
      '首都を占領された国は降伏します。自分の首都は必ず守りましょう。',
    ],
  },
  {
    title: '師団と戦闘',
    lines: [
      '自国の師団がいる州をクリック → 隣の州をクリックで移動。敵の州なら攻撃です。',
      '歩兵は守りに強く（防御15）、戦車は攻めに強い（攻撃25）。',
      '防御側の組織力がすべて0になると退却し、攻撃側が州を占領します。',
      '同じ道を向かい合って進む敵とは、道の途中でぶつかります。深く進んでいた側が攻め、相手は押し戻されて自分の州を守ります。',
      '山（×0.6）・川（×0.8）・海上ルート（×0.5）は攻める側に不利です。',
    ],
  },
  {
    title: '戦線と攻勢',
    lines: [
      '「軍」タブで師団を「〇〇国との国境」に割り当てると、自動で国境の州に並びます。',
      '攻勢をONにすると、割り当てた師団が勝てそうな敵州へ自動で攻め込み続けます。',
      '手動で動かした師団は割り当てから外れます。',
    ],
  },
  {
    title: '生産・国家方針・外交',
    lines: [
      '民需工場は工場の建設に、軍需工場は師団の生産に使います。完成した師団は首都に出ます。',
      '国家方針は1つ35日。工場や攻撃力などの効果があります。',
      '宣戦布告は準備日数のあとに開戦。同盟国は自動で参戦します。',
      '同盟は相手が受けると成立します。',
    ],
  },
  {
    title: 'みんなで遊ぶ',
    lines: [
      '「みんなで遊ぶ」でルームを作り、招待コードか招待リンクを友達に送ります。最大5人。',
      'ロビーで国を選びます（1国1人・早い者勝ち）。だれも選ばなかった国はAIが動かします。',
      '速度と一時停止はホストが操作します（ホストが切断中のときは、だれでも操作できます）。',
      '接続が切れても、同じブラウザで開き直せば続きから戻れます。そのあいだも時間は進みます。',
      'メニューから退出すると、あなたの国はAIが引き継ぎます。',
    ],
  },
];

export function HelpDialog({ onClose }: { onClose: () => void }) {
  const [page, setPage] = useState(0);
  const p = PAGES[page];
  return (
    <div className="modal-back" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-tabs">
          {PAGES.map((x, i) => (
            <button key={x.title} className={`tab ${i === page ? 'active' : ''}`} onClick={() => setPage(i)}>
              {x.title}
            </button>
          ))}
        </div>
        <div className="modal-body fade-in" key={page}>
          <ul>
            {p.lines.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
          <div className="help-keys">キー操作：Space 一時停止／1〜4 速度／Esc 選択解除／ホイール 拡大縮小・ドラッグで移動</div>
        </div>
        <div className="modal-foot">
          <button className="btn" onClick={onClose}>
            閉じる
          </button>
        </div>
      </div>
    </div>
  );
}
