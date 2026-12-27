import type { ReactNode } from 'react';
import { CART_FLEET, PHASES, SHIFT_LENGTH } from '../config';
import { dollars, type Simulation } from '../simulation';
import { Icon } from './Icon';

interface Props {
  sim: Simulation; paused: boolean; speed: 1 | 2; muted: boolean; music: boolean;
  onPause: () => void; onSpeed: (s: 1 | 2) => void; onMute: () => void; onMusic: () => void; onHome: () => void;
}

function Kpi({ label, short, value, sub, tone }: { label: string; short?: string; value: string; sub?: ReactNode; tone?: 'good' | 'warn' | 'bad' }) {
  return (
    <div className={`kpi ${tone ?? ''}`}>
      <span className="kpi-label"><span className="long">{label}</span><span className="short">{short ?? label}</span></span>
      <span className="kpi-value">{value}</span>
      {sub && <span className="kpi-sub">{sub}</span>}
    </div>
  );
}

const tone = (v: number, good: number, warn: number) => (v >= good ? 'good' : v >= warn ? 'warn' : 'bad');

export function TopBar({ sim, paused, speed, muted, music, onPause, onSpeed, onMute, onMusic, onHome }: Props) {
  const s = sim.stats;
  const mood = sim.satisfaction >= 72 ? '좋음' : sim.satisfaction >= 48 ? '투덜' : '폭동 직전';
  return (
    <header className="topbar">
      <button className="brand" onClick={onHome} title="저장하고 타이틀로 돌아가기">
        <span className="brand-mark"><Icon name="carts" size={20} width={2.6} /></span>
        <span className="brand-text"><b>스토어 시프트</b><i>타이쿤</i></span>
      </button>

      <div className="shiftbox">
        <div className="shiftline"><b>{sim.shift}교대</b><span className="clock">{sim.clock}</span></div>
        <div className="phasebar" role="progressbar" aria-label="교대 진행도" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((sim.time / SHIFT_LENGTH) * 100)}>
          {PHASES.map((p, i) => {
            const start = i ? PHASES[i - 1].end : 0;
            const f = Math.max(0, Math.min(1, (sim.time - start) / (p.end - start)));
            return <span key={p.name} className={`phase p${i}`} style={{ flexGrow: p.end - start }}><i style={{ width: `${f * 100}%` }} /></span>;
          })}
        </div>
        <span className="phasename">{PHASES[sim.phase].name}</span>
      </div>

      <div className="kpis">
        <Kpi label="매출" value={dollars(s.revenue)} sub={<>이익 {dollars(sim.profit)}</>} />
        <Kpi label="만족도" short="좋음" value={`${Math.round(sim.satisfaction)}%`} sub={mood} tone={tone(sim.satisfaction, 72, 48)} />
        <Kpi label="평균 대기" short="대기" value={`${Math.round(sim.avgWait)}s`} sub={`${sim.customers.filter((c) => c.state === 'queue').length}명 대기`} tone={tone(-sim.avgWait, -9, -16)} />
        <Kpi label="카트" value={`${sim.bay}/${CART_FLEET}`} sub={`주차장 ${sim.corralTotal}대`} tone={tone(sim.bay, 9, 4)} />
        <Kpi label="온라인 정시" short="온라인" value={`${Math.round(sim.onTimePct)}%`} sub={`${sim.orders.filter((o) => o.state === 'open').length}건 진행`} tone={tone(sim.onTimePct, 85, 60)} />
      </div>

      <div className="controls">
        <div className="seg" role="group" aria-label="Game speed">
          <button className={paused ? 'on' : ''} onClick={onPause} aria-pressed={paused} title="일시정지/재개 (Space)" aria-label={paused ? 'Resume' : '일시정지'}><Icon name={paused ? 'play' : 'pause'} size={17} width={2.8} /></button>
          <button className={!paused && speed === 1 ? 'on' : ''} aria-pressed={!paused && speed === 1} onClick={() => onSpeed(1)}>1x</button>
          <button className={!paused && speed === 2 ? 'on' : ''} aria-pressed={!paused && speed === 2} onClick={() => onSpeed(2)}>2x</button>
        </div>
        <button className={`iconbtn music ${music ? '' : 'off'}`} onClick={onMusic} aria-pressed={music} title="매장 음악" aria-label="매장 음악"><Icon name="music" size={17} /></button>
        <button className={`iconbtn ${muted ? 'off' : ''}`} onClick={onMute} aria-pressed={muted} title={muted ? '소리 켜기' : '음소거'} aria-label={muted ? '소리 켜기' : '음소거'}><Icon name={muted ? 'mute' : 'sound'} size={18} /></button>
      </div>
    </header>
  );
}
