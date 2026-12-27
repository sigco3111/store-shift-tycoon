import { useState } from 'react';
import { dollars } from '../simulation';
import type { SaveData } from '../types';
import { Icon } from './Icon';

export const BADGE = 'Claude Opus 5.6 Medium으로 제작';

export function TitleOverlay({ save, onNew, onContinue }: { save: SaveData; onNew: () => void; onContinue: () => void }) {
  const [confirm, setConfirm] = useState(false);
  const run = save.run;
  return (
    <div className="title-wrap">
      <main className="title-card">
        <div className="awning" aria-hidden="true" />
        <div className="title-body">
          <h1><span>스토어 시프트</span> 타이쿤</h1>
          <p className="tagline">문제 투성이 통로 열여덟 개, 진짜 매장은 여섯 줄. 당신이 매니저입니다.</p>
          {run ? (
            <div className="cta">
              <button className="big" onClick={onContinue}>{run.shift}교대 이어하기<small>{run.mid ? '근무 중' : '개점 준비'}, 금고 {dollars(run.bank)}</small></button>
              {confirm
                ? <div className="confirm"><span>저장된 진행이 지워집니다.</span><button onClick={onNew}>처음부터</button><button onClick={() => setConfirm(false)}>그대로 두기</button></div>
                : <button className="ghost" onClick={() => setConfirm(true)}>새 커리어</button>}
            </div>
          ) : (
            <div className="cta"><button className="big" onClick={onNew}>1교대 시작</button></div>
          )}
          <ul className="howto">
            <li><span style={{ background: '#2f86c9' }}><Icon name="crew" size={19} /></span><p><b>직원을 움직이세요.</b> 직원을 누른 뒤 <kbd>1</kbd>~<kbd>5</kbd> 키를 누르거나, 매장으로 바로 끌어다 놓으세요.</p></li>
            <li><span style={{ background: '#e2492f' }}><Icon name="pa" size={19} /></span><p><b>안내방송에 응답하세요.</b> 쏟은 것, 가격 확인, 떠도는 카트를 손님이 화나기 전에 처리하세요.</p></li>
            <li><span style={{ background: '#2f9a5d' }}><Icon name="star" size={19} /></span><p><b>마감까지 버티세요.</b> 돈을 벌고, 직원을 뽑고, 업그레이드를 사서 별 다섯 개를 노리세요.</p></li>
          </ul>
          {save.best > 0 && <p className="records"><span>최고 매출 <b>{dollars(save.best)}</b></span><span>최고 교대 <b>{save.highest}</b></span></p>}
        </div>
      </main>
    </div>
  );
}
