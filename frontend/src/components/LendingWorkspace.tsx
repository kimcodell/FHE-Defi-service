import { useRef, useState } from "react";

import { CHAIN_LABEL } from "../config";
import type { Position } from "../hooks/usePosition";
import { getLendingStep } from "../lib/lendingStep";
import { ActionsCard, type ActionsCardHandle } from "./ActionsCard";
import type { Activity } from "./ActivityCard";
import { PositionCard } from "./PositionCard";

export function LendingWorkspace({ position, onActivity }: {
  position: Position;
  onActivity: (activity: Activity) => void;
}) {
  const [fundingOpen, setFundingOpen] = useState(false);
  const [addressStatus, setAddressStatus] = useState("");
  const actions = useRef<ActionsCardHandle>(null);
  const actionPanel = useRef<HTMLDivElement>(null);
  const walletAddress = useRef<HTMLInputElement>(null);
  const positionSummary = useRef<HTMLDivElement>(null);
  const { values } = position;
  const step = getLendingStep({
    hasPermit: position.hasPermit,
    isLoading: position.isLoading,
    readFailed: Boolean(position.readError),
    decryptFailed: Boolean(position.decryptError),
    ...values,
  });
  function showPositionSummary() {
    positionSummary.current?.focus();
  }

  async function copyTestAddress() {
    if (!position.user) return;
    try {
      await navigator.clipboard.writeText(position.user);
      setAddressStatus("테스트 지갑 주소를 복사했어요.");
    } catch {
      walletAddress.current?.select();
      setAddressStatus("자동 복사를 할 수 없어요. 선택된 주소를 직접 복사해 주세요.");
    }
  }

  function runPrimary() {
    switch (step.kind) {
      case "loading": return;
      case "unlock": return;
      case "retry":
        position.retryReads();
        return;
      case "fund":
        setAddressStatus("");
        setFundingOpen((open) => !open);
        return;
      default:
        actions.current?.select(step.kind);
        actionPanel.current?.focus();
    }
  }

  return (
    <div className="lending-workspace">
      <div className="lend-overview">
        {step.kind !== "unlock" && (
          <section className="lend-guide-strip" aria-labelledby="lend-title">
            <div>
              <h2 id="lend-title">{step.title}</h2>
              <p>{step.description}</p>
            </div>
            {step.cta && (
              <button type="button" className="btn ghost small" onClick={runPrimary}
                aria-expanded={step.kind === "fund" ? fundingOpen : undefined}
                aria-controls={step.kind === "fund" ? "funding-guide" : undefined}>
                {step.cta}
              </button>
            )}
            {step.kind === "fund" && fundingOpen && (
              <div className="lend-funding" id="funding-guide">
                <strong>테스트 토큰 두 종류는 용도가 달라요.</strong>
                <p>mETH는 담보용이에요. 팀 운영자에게 테스트 지갑 주소를 알려주고 mETH를 요청하세요. 거래 수수료에는 별도의 {CHAIN_LABEL} ETH가 필요해요.</p>
                {position.user && (
                  <>
                    <label className="lend-address-label" htmlFor="lend-test-address">연결된 테스트 지갑 주소</label>
                    <div className="lend-address-row">
                      <input id="lend-test-address" ref={walletAddress} value={position.user} readOnly spellCheck={false} />
                      <button type="button" className="btn ghost small" onClick={copyTestAddress}>주소 복사</button>
                    </div>
                    {addressStatus && <p className="small" role="status">{addressStatus}</p>}
                  </>
                )}
              </div>
            )}
          </section>
        )}
        <div className="grid lending-grid">
          <div className="lend-panel" ref={positionSummary} tabIndex={-1}>
            <PositionCard position={position} />
          </div>
          <div id="lend-actions" className="lend-panel" ref={actionPanel} tabIndex={-1}>
            <ActionsCard ref={actions} position={position} onActivity={onActivity} onShowPosition={showPositionSummary} />
          </div>
        </div>
      </div>
    </div>
  );
}
