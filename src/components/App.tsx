import { useCallback, useEffect, useRef, useState } from 'react';
import { audio } from '../audio';
import { ROLES, zoneAt } from '../config';
import type { Renderer, ViewState } from '../renderer';
import { loadSave, patchSave } from '../save';
import { dollars, Simulation } from '../simulation';
import type { Role, RunState, UpgradeId } from '../types';
import { Avatar } from './Avatar';
import { GameCanvas } from './GameCanvas';
import { Icon } from './Icon';
import { EventCards, PaTicker, QuickBar } from './Overlays';
import { CrewPanel, LogPanel, UpgradePanel } from './Panels';
import { ShiftReport } from './ShiftReport';
import { BADGE, TitleOverlay } from './TitleOverlay';
import { TopBar } from './TopBar';

type Tab = 'crew' | 'upgrades' | 'log';

export function App() {
  const [save, setSave] = useState(loadSave);
  const [screen, setScreen] = useState<'title' | 'game'>('title');
  const [paused, setPaused] = useState(false);
  const [speed, setSpeed] = useState<1 | 2>(1);
  const [selected, setSelected] = useState<number | null>(null);
  const [tab, setTab] = useState<Tab>('crew');
  const [muted, setMuted] = useState(save.muted);
  const [music, setMusic] = useState(save.music);
  const [drag, setDrag] = useState<{ id: number; x: number; y: number } | null>(null);
  const [, setTick] = useState(0);

  const [firstSim] = useState(() => new Simulation({ demo: true }));
  const simRef = useRef(firstSim);
  const viewRef = useRef<ViewState>({ selected: null, dragging: null, dragPoint: null, hover: null });
  const rendererRef = useRef<Renderer | null>(null);
  const rateRef = useRef(1);
  const reported = useRef<Simulation['report']>(null);
  const suppressClick = useRef(false);

  const sim = simRef.current;
  const refresh = useCallback(() => setTick((t) => t + 1), []);
  viewRef.current.selected = screen === 'game' ? selected : null;
  rateRef.current = screen === 'title' ? 1 : paused ? 0 : speed;

  /** After a report the saved run should open on the next shift. */
  const persist = useCallback(() => {
    const s = simRef.current;
    if (s.demo) return;
    const run = s.toRun();
    if (s.mode === 'report') run.shift += 1;
    setSave(patchSave({ run, highest: Math.max(loadSave().highest, s.shift), best: Math.max(loadSave().best, s.best) }));
  }, []);

  // HUD refresh at 8 Hz. The canvas runs on its own 60 fps loop.
  useEffect(() => {
    const id = window.setInterval(() => {
      const s = simRef.current;
      if (s.report && reported.current !== s.report) {
        reported.current = s.report;
        setSelected(null);
        persist();
      }
      refresh();
    }, 125);
    const saver = window.setInterval(() => { if (simRef.current.mode === 'playing') persist(); }, 4000);
    window.addEventListener('pagehide', persist);
    return () => { window.clearInterval(id); window.clearInterval(saver); window.removeEventListener('pagehide', persist); };
  }, [persist, refresh]);

  useEffect(() => {
    audio.setMuted(muted);
    audio.setMusic(music);
  }, [muted, music]);

  useEffect(() => {
    if (import.meta.env.DEV) Object.assign(window, { __sim: () => simRef.current, __renderer: () => rendererRef.current });
  }, []);

  // Browsers only allow audio after a gesture.
  useEffect(() => {
    const unlock = () => { audio.unlock(); audio.startMusic(); };
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    return () => { window.removeEventListener('pointerdown', unlock); window.removeEventListener('keydown', unlock); audio.stopMusic(); };
  }, []);

  const launch = (run: RunState | null) => {
    audio.unlock();
    const s = new Simulation({ run, best: loadSave().best });
    s.onSound = (n) => audio.play(n);
    simRef.current = s;
    reported.current = null;
    audio.play('shiftStart');
    setSelected(null);
    setPaused(false);
    setTab('crew');
    setScreen('game');
    persist();
  };
  const goHome = () => {
    persist();
    simRef.current = new Simulation({ demo: true });
    setSelected(null);
    setScreen('title');
  };

  const select = useCallback((id: number | null) => {
    setSelected(id);
    if (id !== null) setTab('crew');
  }, []);
  const setRole = useCallback((id: number, r: Role) => { simRef.current.assignRole(id, r); refresh(); }, [refresh]);
  const act = (id: number) => { const c = simRef.current.actOnEvent(id); if (c) setSelected(c.id); refresh(); };
  const locate = (x: number, y: number) => rendererRef.current?.focus({ x, y });
  const buy = (id: UpgradeId) => { if (simRef.current.buy(id)) { persist(); refresh(); } };
  const hire = (i: number) => { if (simRef.current.hire(i)) { persist(); refresh(); } };

  // One pointer-driven drag for mouse and touch, from the crew list or the floor.
  const beginDrag = useCallback((id: number, start: { clientX: number; clientY: number }, live: boolean) => {
    let active = live;
    const update = (x: number, y: number) => {
      setDrag({ id, x, y });
      const v = viewRef.current;
      v.dragging = id;
      const floor = document.querySelector<HTMLElement>('[data-floor]');
      const over = document.elementFromPoint(x, y);
      const r = floor?.getBoundingClientRect();
      v.dragPoint = r && over?.closest('[data-floor]') ? rendererRef.current?.toWorld(x - r.left, y - r.top) ?? null : null;
      document.querySelectorAll('[data-role].drop').forEach((el) => el.classList.remove('drop'));
      over?.closest('[data-role]')?.classList.add('drop');
    };
    const move = (e: PointerEvent) => {
      if (!active && Math.hypot(e.clientX - start.clientX, e.clientY - start.clientY) < 7) return;
      if (!active) setSelected(id);
      active = true;
      update(e.clientX, e.clientY);
    };
    const end = (e: PointerEvent) => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      document.querySelectorAll('[data-role].drop').forEach((el) => el.classList.remove('drop'));
      const point = viewRef.current.dragPoint;
      viewRef.current.dragging = null;
      viewRef.current.dragPoint = null;
      setDrag(null);
      if (!active || e.type === 'pointercancel') return;
      suppressClick.current = true;
      window.setTimeout(() => { suppressClick.current = false; }, 0);
      const role = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-role]')?.dataset.role as Role | undefined;
      if (role) simRef.current.assignRole(id, role);
      else if (point) { const z = zoneAt(point); if (z) simRef.current.assignZone(id, z); }
      setSelected(id);
      refresh();
    };
    if (live) { setSelected(id); update(start.clientX, start.clientY); }
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  }, [refresh]);

  useEffect(() => {
    const place = () => rendererRef.current?.setInset(screen === 'title' && window.innerWidth > 900 ? 380 : 0);
    place();
    if (screen !== 'title') return;
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, [screen]);

  const inGame = screen === 'game';
  const playing = inGame && sim.mode === 'playing';

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (!playing || e.ctrlKey || e.metaKey || e.altKey) return;
      const crew = simRef.current.crew;
      if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) setPaused((p) => !p); }
      else if (e.key === 'Tab') {
        e.preventDefault();
        setSelected((cur) => { const i = crew.findIndex((c) => c.id === cur); return crew[(i + (e.shiftKey ? crew.length - (i < 0 ? 0 : 1) : 1)) % crew.length].id; });
        setTab('crew');
      } else if (e.key === 'Escape') setSelected(null);
      else if (/^[1-5]$/.test(e.key) && selected !== null) setRole(selected, ROLES[Number(e.key) - 1].id);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [playing, selected, setRole]);

  const toggleMute = () => setMuted((m) => { setSave(patchSave({ muted: !m })); return !m; });
  const toggleMusic = () => setMusic((m) => { setSave(patchSave({ music: !m })); return !m; });

  const crewSel = sim.crew.find((c) => c.id === selected) ?? null;
  const urgent = sim.events.filter((e) => !e.acted).length;
  const affordable = sim.bank >= 360;

  return (
    <div className={`app ${inGame ? 'in-game' : 'at-title'} ${drag ? 'is-dragging' : ''}`} onClickCapture={(e) => { if (suppressClick.current) { e.preventDefault(); e.stopPropagation(); } }}>
      {inGame && (
        <TopBar sim={sim} paused={paused} speed={speed} muted={muted} music={music} onPause={() => setPaused((p) => !p)}
          onSpeed={(s) => { setSpeed(s); setPaused(false); }} onMute={toggleMute} onMusic={toggleMusic} onHome={goHome} />
      )}
      <div className="stage">
        <GameCanvas simRef={simRef} viewRef={viewRef} rendererRef={rendererRef} rateRef={rateRef} interactive={playing} onSelect={select}
          onDragCrew={(id, e) => beginDrag(id, e, true)} />
        {inGame && (
          <>
            <PaTicker sim={sim} />
            <div className="floating-cards"><EventCards sim={sim} limit={3} onAct={act} onLocate={locate} /></div>
            <div className="zoom" role="group" aria-label="카메라">
              <button onClick={() => rendererRef.current?.zoomBy(1.35)} aria-label="확대"><Icon name="plus" size={16} width={2.8} /></button>
              <button onClick={() => rendererRef.current?.zoomBy(1 / 1.35)} aria-label="축소"><Icon name="minus" size={16} width={2.8} /></button>
              <button onClick={() => rendererRef.current?.fit()} aria-label="화면 중앙"><Icon name="target" size={16} width={2.4} /></button>
            </div>
            {paused && playing && <button className="paused" onClick={() => setPaused(false)}><b>일시정지</b>지시는 계속 내릴 수 있어요. Space로 재개합니다.</button>}
          </>
        )}
      </div>
      {inGame && (
        <>
          <QuickBar sim={sim} selected={crewSel} dragging={!!drag} onRole={(r) => crewSel && setRole(crewSel.id, r)} onCoffee={() => buy('coffee')} />
          <aside className="sidebar">
            <div className="safe"><span>금고</span><b>{dollars(sim.bank)}</b></div>
            <div className="tabs" role="tablist">
              {([['crew', '직원'], ['upgrades', '업그레이드'], ['log', '이벤트']] as const).map(([id, label]) => (
                <button key={id} role="tab" aria-selected={tab === id} className={tab === id ? 'on' : ''} onClick={() => setTab(id)}>
                  {label}
                  {id === 'log' && urgent > 0 && <em>{urgent}</em>}
                  {id === 'upgrades' && affordable && <em className="dotty" />}
                </button>
              ))}
            </div>
            <div className="panel-body" role="tabpanel">
              {tab === 'crew' && <CrewPanel sim={sim} selected={selected} onSelect={(id) => setSelected((c) => (c === id ? null : id))} onRole={setRole} onBreak={(id) => { sim.toggleBreak(id); refresh(); }} onHire={hire} onDrag={(id, e) => beginDrag(id, e, false)} />}
              {tab === 'upgrades' && <UpgradePanel sim={sim} onBuy={buy} />}
              {tab === 'log' && <LogPanel sim={sim} onAct={act} onLocate={locate} />}
            </div>
            <footer className="badge">{BADGE}</footer>
          </aside>
        </>
      )}
      {!inGame && (
        <>
          <TitleOverlay save={save} onNew={() => launch(null)} onContinue={() => launch(loadSave().run)} />
          <button className={`iconbtn title-mute ${muted ? 'off' : ''}`} onClick={toggleMute} aria-label={muted ? '소리 켜기' : '음소거'}><Icon name={muted ? 'mute' : 'sound'} size={19} /></button>
          <footer className="badge corner">{BADGE}</footer>
        </>
      )}
      {inGame && sim.mode === 'report' && <ShiftReport sim={sim} onBuy={buy} onNext={() => { sim.nextShift(); reported.current = null; setPaused(false); rendererRef.current?.fit(); persist(); refresh(); }} />}
      {drag && (() => { const c = sim.crew.find((x) => x.id === drag.id); return c ? <div className="ghost-crew" style={{ transform: `translate(${drag.x}px, ${drag.y}px)` }}><Avatar look={c.look} role={c.role} /><b>{c.name.split(' ')[0]}</b></div> : null; })()}
    </div>
  );
}
