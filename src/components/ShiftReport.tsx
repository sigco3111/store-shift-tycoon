import { UPGRADES, shiftDef } from '../config';
import { dollars, money, type Simulation } from '../simulation';
import { Icon } from './Icon';
import { UpgradePanel } from './Panels';

const Row = ({ k, v, strong }: { k: string; v: string; strong?: boolean }) => <div className={`rrow ${strong ? 'strong' : ''}`}><dt>{k}</dt><i /><dd>{v}</dd></div>;

export function ShiftReport({ sim, onBuy, onNext }: { sim: Simulation; onBuy: (id: (typeof UPGRADES)[number]['id']) => void; onNext: () => void }) {
  const r = sim.report;
  if (!r) return null;
  const s = r.stats;
  const next = shiftDef(r.shift + 1);
  return (
    <div className="modal" role="dialog" aria-modal="true" aria-label="교대 마감 보고서">
      <div className="report">
        <section className="receipt">
          <header>
            <h2>{r.shift}교대 보고서</h2>
            <p>{r.shiftName}</p>
          </header>
          <div className="stars" role="img" aria-label={`별 ${r.stars}개 (5개 만점)`}>
            {[1, 2, 3, 4, 5].map((n) => <span key={n} className={n <= r.stars ? 'lit' : ''} style={{ animationDelay: `${0.15 + n * 0.16}s` }}><Icon name="star" size={38} width={1.4} fill="currentColor" /></span>)}
          </div>
          <p className="verdict">{r.verdict}</p>
          <dl>
            <Row k={`매출 (목표 ${dollars(r.goal)})`} v={money(s.revenue)} strong />
            <Row k="상품 원가" v={money(-(s.revenue - s.gross))} />
            <Row k="직원 인건비" v={money(-s.wages)} />
            <Row k="하역·주차장 보너스" v={money(s.bonus)} />
            <Row k={`지역 매니저 점검 ${s.dm === 'none' ? '' : `(${s.dmScore}/6)`}`} v={s.dm === 'pass' ? money(s.dmBonus) : s.dm === 'fail' ? '“음.”' : '방문 없음'} />
            <Row k="교대 이익" v={money(r.profit)} strong />
          </dl>
          <dl>
            <Row k="만족도" v={`${Math.round(r.satisfaction)}%`} />
            <Row k="평균 대기 시간" v={`${r.avgWait.toFixed(1)}초`} />
            <Row k="응대한 손님" v={String(s.served)} />
            <Row k="분노 이탈" v={String(s.stormed)} />
            <Row k="온라인 정시 처리" v={`${s.onTime + s.late}건 중 ${s.onTime}건`} />
            <Row k="닦은 바닥" v={`${s.spillsTotal}곳 중 ${s.spillsMopped}곳`} />
            <Row k="회수한 카트" v={String(s.cartsReturned)} />
            <Row k="정리한 되돌림 상품" v={String(s.goBacksCleared)} />
          </dl>
          <p className={`best ${r.newBest ? 'new' : ''}`}>{r.newBest ? `최고 기록 갱신: ${money(r.best)}` : `최고 교대 기록: ${money(r.best)}`}</p>
          <div className="barcode" aria-hidden="true" />
        </section>
        <section className="shop">
          <header><h2>본사가 가져가기 전에 쓰세요</h2><p>금고에 <b>{dollars(sim.bank)}</b></p></header>
          <div className="shop-list"><UpgradePanel sim={sim} onBuy={onBuy} shopOnly /></div>
          <div className="nextup">
            <p><b>내일: {next.name}</b>{next.blurb}</p>
            <button className="big" onClick={onNext}>다음 교대 시작</button>
          </div>
        </section>
      </div>
    </div>
  );
}
