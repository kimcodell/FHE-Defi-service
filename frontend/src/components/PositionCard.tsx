import { useState } from "react";

import type { Health, Position } from "../hooks/usePosition";
import { formatAmount, shortHex } from "../lib/units";
import { Icon, TokenDot } from "./Icon";

/** 내 포지션: 서명(permit) 전에는 잠금 상태, 서명 후에는 복호화된 값 */
export function PositionCard({ position }: { position: Position }) {
  const [showOnChain, setShowOnChain] = useState(false);
  const { values, handles, hasPermit, grantPermit, permitAddresses } = position;

  const locked = !hasPermit;

  return (
    <section className="card" id="my-position" aria-labelledby="position-title">
      <div className="card-head">
        <h2 id="position-title">내 포지션</h2>
        <div className="head-actions">
          {hasPermit && position.isDecrypting && <span className="muted small">복호화 중…</span>}
          <span className="pill" title="공개 모의 오라클 가격">
            <TokenDot symbol="mETH" />
            1 mETH = {position.price !== undefined ? position.price.toLocaleString("ko-KR") : "—"} mUSDC
          </span>
        </div>
      </div>

      {!locked && values.liquidatedDebt !== undefined && values.liquidatedDebt > 0n && (
        <div className="liquidated">
          <strong>청산됐어요.</strong> 가격 하락으로 빚 {formatAmount(values.liquidatedDebt)} mUSDC가 담보{" "}
          {formatAmount(values.seizedCollateral ?? 0n)} mETH로 상계됐어요 (벌금 5% 포함, 누적).
          <span className="muted small"> 이 사실은 나만 볼 수 있어요. 블록체인에는 "점검됨"만 남아요.</span>
        </div>
      )}

      {position.readError && (
        <p className="warn" role="status">포지션을 새로 불러오지 못했어요. 잠시 후 다시 확인해 주세요.</p>
      )}
      <div className="overview">
        <dl className="stats">
          <Stat label="맡긴 담보" value={values.collateral} unit="mETH" locked={locked} />
          <Stat label="갚을 빚 (이자 포함)" value={values.debt} unit="mUSDC" locked={locked} emphasis />
          <Stat label="대출 한도" value={values.limit} unit="mUSDC" hint="담보 가치의 70%" locked={locked} />
          <Stat label="더 빌릴 수 있는 금액" value={values.available} unit="mUSDC" locked={locked} />
        </dl>

        {locked ? (
          <div className="reveal">
            <p>
              담보, 빚, 잔고는 블록체인에 <strong>암호문</strong>으로만 있어요. 처음 한 번 서명하면 이 앱이 내 값을
              복호화해요. 돈이 나가지 않는 서명이고 30일간 유지돼요.
            </p>
            <button
              className="btn primary"
              disabled={grantPermit.isPending || permitAddresses.length === 0}
              onClick={() => grantPermit.mutate(permitAddresses)}
            >
              <Icon name="unlock" />
              {grantPermit.isPending ? "지갑에서 서명해 주세요…" : "내 잔고·거래 결과 보기"}
            </button>
          </div>
        ) : (
          <HealthBar position={position} />
        )}
      </div>
      {grantPermit.error && <p className="error">{grantPermit.error.message}</p>}

      <dl className="stats compact">
        <Stat label="지갑 mETH" value={values.methBalance} unit="mETH" locked={locked} />
        <Stat label="지갑 mUSDC" value={values.musdcBalance} unit="mUSDC" locked={locked} />
        <div className="stat">
          <dt>마지막 대출 결과</dt>
          <dd>
            {locked ? (
              <span className="masked">
                <Icon name="lock" size={14} />
                ••••
              </span>
            ) : values.lastBorrowed === undefined ? (
              <span className="muted">—</span>
            ) : values.lastBorrowed === 0n ? (
              <span className="badge bad">거절 또는 없음</span>
            ) : (
              <span className="badge good">승인 {formatAmount(values.lastBorrowed)}</span>
            )}
          </dd>
        </div>
      </dl>
      {position.decryptError && <p className="error">복호화 실패: {position.decryptError.message}</p>}

      <button className={`link small${showOnChain ? " open" : ""}`} onClick={() => setShowOnChain((v) => !v)}>
        <Icon name="chevron" size={14} /> 공개 암호문·이자 지수 보기
      </button>
      {showOnChain && handles && (
        <div className="onchain">
          <p className="muted small">블록체인에 저장된 값은 아래 같은 암호문 핸들뿐이에요. 금액은 알 수 없습니다.</p>
          <ul className="mono small">
            <li>담보: {shortHex(handles.collateral, 10, 8)}</li>
            <li>빚: {shortHex(handles.scaledDebt, 10, 8)}</li>
            <li>대출 결과: {shortHex(handles.lastBorrowed, 10, 8)}</li>
            <li>청산 기록: {shortHex(handles.liquidatedDebt, 10, 8)}</li>
          </ul>
          <p className="muted small">
            공개 이자 지수:{" "}
            {position.borrowIndex !== undefined ? (Number(position.borrowIndex) / 2 ** 40).toFixed(8) : "—"} (연 10%
            고정, 시간만으로 정해져서 공개돼도 괜찮아요)
          </p>
        </div>
      )}
    </section>
  );
}

const HEALTH_TEXT: Record<Health, string> = {
  none: "빚 없음",
  safe: "안전",
  caution: "주의 — 더 빌릴 수 없어요",
  danger: "청산 위험 — 다음 점검 때 청산돼요",
};

/** 건전성: 빚 ÷ 담보 가치. 70%(대출 한도)와 80%(청산 기준)에 선을 표시한다 */
function HealthBar({ position }: { position: Position }) {
  const { health, ratioPermille, liquidationPrice } = position.values;
  if (health === undefined) return null;
  const pct = ratioPermille !== undefined ? ratioPermille / 10 : 0;
  return (
    <div className="health">
      <div className="health-head">
        <span className="muted small">빚 ÷ 담보 가치</span>
        <span className={`badge health-${health}`}>
          {health === "none" ? HEALTH_TEXT.none : `${pct.toFixed(1)}% · ${HEALTH_TEXT[health]}`}
        </span>
      </div>
      <div className="health-track" aria-hidden="true">
        <div className={`health-fill health-${health}`} style={{ width: `${Math.min(pct, 100)}%` }} />
        <span className="health-mark" style={{ left: "70%" }} title="대출 한도 70%" />
        <span className="health-mark danger" style={{ left: "80%" }} title="청산 기준 80%" />
      </div>
      <div className="health-legend muted small">
        <span>0%</span>
        <span className="to-left" style={{ left: "70%" }}>
          한도 70%
        </span>
        <span className="to-right" style={{ left: "80%" }}>
          청산 80%
        </span>
      </div>
      {liquidationPrice !== undefined && (
        <p className="muted small">
          mETH 가격이 <strong>{liquidationPrice.toLocaleString("ko-KR")} mUSDC</strong> 아래로 내려가면 청산돼요 (빚의
          절반을 담보로 상계, 벌금 5%).
        </p>
      )}
    </div>
  );
}

function Stat({
  label,
  value,
  unit,
  hint,
  emphasis,
  locked,
}: {
  label: string;
  value: bigint | undefined;
  unit: string;
  hint?: string;
  emphasis?: boolean;
  locked?: boolean;
}) {
  return (
    <div className={`stat${emphasis ? " emphasis" : ""}`}>
      <dt>
        {label}
        {hint && <span className="muted small"> · {hint}</span>}
      </dt>
      <dd>
        {locked ? (
          <span className="masked" aria-label="암호화됨">
            <Icon name="lock" size={14} />
            ••••••
          </span>
        ) : value === undefined ? (
          <span className="skeleton" aria-label="불러오는 중" />
        ) : (
          <>
            <span className="num">{formatAmount(value)}</span> <span className="unit">{unit}</span>
          </>
        )}
      </dd>
    </div>
  );
}
