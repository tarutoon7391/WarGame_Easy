// 地域の恵み（ヨーロッパ以外の地域を押さえたときの上乗せ）の一覧。PC は生産パネル、スマホは生産パネルの「地域」から開く
import {
  ASIA_BONUS,
  ASIA_TITLE,
  REGION_FULL,
  REGION_HALF,
  REGIONS,
  type RegionId,
  describeBonus,
  hasAsiaBonus,
  regionBonusAt,
  regionBonusTotal,
  regionShares,
} from '../../../shared/regions';
import type { CountryId, GameView } from '../../../shared/types';
import { Paged } from './phone/Paged';
import { Bar } from './ui';

export type RegionRow = {
  id: RegionId;
  name: string;
  title: string;
  share: number;
  tier: 0 | 1 | 2;
  /** 制覇したときの恵み */
  full: string;
  /** 今もらっている恵み */
  now: string;
};

/** 地域ごとの支配率と段階（押さえている地域が先、あとは名前の順のまま） */
export function regionRows(view: GameView, me: CountryId): RegionRow[] {
  const shares = regionShares(Object.values(view.states), me);
  const tiers = view.countries[me]?.regions ?? {};
  const rows = REGIONS.map((r) => {
    const tier = (tiers[r.id] ?? 0) as 0 | 1 | 2;
    return {
      id: r.id,
      name: r.name,
      title: r.title,
      share: shares[r.id]?.share ?? 0,
      tier,
      full: describeBonus(regionBonusAt(r.id, 2)),
      now: tier ? describeBonus(regionBonusAt(r.id, tier)) : '',
    };
  });
  return rows.sort((a, b) => b.tier - a.tier || b.share - a.share);
}

const TIER_LABEL = ['', '半分', '制覇'] as const;
const pct = (x: number) => `${Math.round(x * 100)}%`;

/** 支配率のバー（半分・制覇の目盛りつき） */
function ShareBar({ share, tier }: { share: number; tier: 0 | 1 | 2 }) {
  return (
    <span className="region-bar">
      <Bar value={share} color={tier === 2 ? '#7fc98f' : tier === 1 ? '#c9b26a' : '#7d8a99'} title={`支配率 ${pct(share)}`} />
      <i style={{ left: `${REGION_HALF * 100}%` }} />
      <i style={{ left: `${REGION_FULL * 100}%` }} />
    </span>
  );
}

/** 今もらっている恵みの合計（なければ null） */
export function regionSummary(view: GameView, me: CountryId): string | null {
  const t = regionBonusTotal(view.countries[me]?.regions);
  const s = describeBonus(t);
  return s || null;
}

/** PC：生産パネルの一覧 */
export function RegionList({ view, me }: { view: GameView; me: CountryId }) {
  const rows = regionRows(view, me);
  const summary = regionSummary(view, me);
  const asia = hasAsiaBonus(view.countries[me]?.regions);
  return (
    <div className="region-list">
      <div className="hint">
        ヨーロッパ以外の地域は、州（自分のもともとの領土を除く）を{pct(REGION_HALF)}押さえると恵みの半分、{pct(REGION_FULL)}で制覇して全部と勝利点がもらえます。勝利点の大きい州ほど重く数えます。
      </div>
      {summary && (
        <div className="region-now">
          いまの恵み：<b>{summary}</b>
        </div>
      )}
      {rows.map((r) => (
        <div key={r.id} className={`region-row t${r.tier}`}>
          <span className="region-name">{r.name}</span>
          <ShareBar share={r.share} tier={r.tier} />
          <span className="region-pct">{pct(r.share)}</span>
          <span className={`region-tier t${r.tier}`}>{TIER_LABEL[r.tier] || '—'}</span>
          <span className="region-bonus muted small" title={r.title}>
            「{r.title}」制覇で {r.full}
          </span>
        </div>
      ))}
      <div className={`region-row asia ${asia ? 't2' : ''}`}>
        <span className="region-name">{ASIA_TITLE}</span>
        <span className="region-bonus muted small">
          東アジア・東南アジア・南アジアをすべて制覇すると、さらに {describeBonus(ASIA_BONUS)}
          {asia ? '（達成）' : ''}
        </span>
      </div>
    </div>
  );
}

/** スマホ：ページ送りの一覧 */
export function PhoneRegionList({ view, me }: { view: GameView; me: CountryId }) {
  const rows = regionRows(view, me);
  return (
    <Paged
      items={rows}
      rowH={40}
      gap={4}
      keyOf={(r) => r.id}
      render={(r) => (
        <div className={`ph-region t${r.tier}`}>
          <span className="region-name">{r.name}</span>
          <ShareBar share={r.share} tier={r.tier} />
          <span className="region-pct">{pct(r.share)}</span>
          <span className={`region-tier t${r.tier}`}>{TIER_LABEL[r.tier] || '—'}</span>
          <span className="ph-region-bonus">{r.tier ? `いま ${r.now}` : `制覇で ${r.full}`}</span>
        </div>
      )}
    />
  );
}
