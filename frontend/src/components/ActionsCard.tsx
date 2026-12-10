import { useImperativeHandle, useRef, useState, type Ref } from "react";
import type { Address, Hex } from "viem";
import { BaseError } from "viem";
import { useConfig, useWriteContract } from "wagmi";
import { waitForTransactionReceipt } from "wagmi/actions";

import { poolAbi, tokenAbi } from "../contracts";
import type { Position } from "../hooks/usePosition";
import { EXPLORER_URL } from "../config";
import { txUrl } from "../lib/explorer";
import type { LendingAction } from "../lib/lendingStep";
import { useEncrypt } from "../lib/fhe";
import { formatAmount, parseAmount, shortHex } from "../lib/units";
import type { Activity } from "./ActivityCard";
import { Icon, TokenDot } from "./Icon";

type Kind = LendingAction;
export type ActionsCardHandle = { select: (next: Kind) => void };
type PendingStep = "encrypting" | "signing" | "confirming";
type Step = PendingStep | "idle" | "done" | "error";

const TRANSACTION_PHASES: { id: PendingStep; label: string }[] = [
  { id: "encrypting", label: "브라우저 암호화" },
  { id: "signing", label: "지갑 승인" },
  { id: "confirming", label: "블록 확인" },
];

function TransactionProgress({ phase, encrypts }: { phase: PendingStep; encrypts: boolean }) {
  const phases = encrypts ? TRANSACTION_PHASES : TRANSACTION_PHASES.slice(1);
  const active = phases.findIndex(({ id }) => id === phase);

  return (
    <div className="tx-progress" aria-label="거래 진행 상황">
      <ol className="tx-phases">
        {phases.map(({ id, label }, index) => (
          <li key={id} aria-current={id === phase ? "step" : undefined} data-complete={index < active}>
            <span className="tx-phase-number" aria-hidden="true">{index < active ? "✓" : index + 1}</span>
            {label}{index < active && <span className="sr-only"> 완료</span>}
          </li>
        ))}
      </ol>
      {/* The SDK reports completion, not a percentage. */}
      {phase === "encrypting" && <progress className="tx-meter" aria-label="브라우저 암호화 진행 중" />}
      <p className="muted small" role="status">{STEP_TEXT[phase]}</p>
    </div>
  );
}

/** 입력칸 위에 붙는 동사 */
const TAB_VERB: Record<Kind, string> = {
  deposit: "맡길",
  borrow: "빌릴",
  repay: "갚을",
  withdraw: "돌려받을",
};

const TABS: { kind: Kind; label: string; unit?: "mETH" | "mUSDC" }[] = [
  { kind: "deposit", label: "담보 맡기기", unit: "mETH" },
  { kind: "borrow", label: "빌리기", unit: "mUSDC" },
  { kind: "repay", label: "갚기", unit: "mUSDC" },
  { kind: "withdraw", label: "담보 돌려받기" },
];

const STEP_TEXT: Record<Step, string> = {
  idle: "",
  encrypting: "금액을 암호화하고 증명을 준비하고 있어요.",
  signing: "지갑에서 트랜잭션을 승인해 주세요",
  confirming: "블록에 기록되기를 기다리고 있어요.",
  done: "거래 확인됨",
  error: "실패",
};

const OPERATOR_DAYS = 30;

export function ActionsCard({ position, onActivity, onShowPosition, ref }: {
  position: Position;
  onActivity: (a: Activity) => void;
  onShowPosition?: () => void;
  ref?: Ref<ActionsCardHandle>;
}) {
  const [kind, setKind] = useState<Kind>("deposit");
  const [input, setInput] = useState("");
  const [step, setStep] = useState<Step>("idle");
  const [encrypts, setEncrypts] = useState(false);
  const inFlight = useRef(false);
  const [failedPhase, setFailedPhase] = useState<PendingStep>();
  const [error, setError] = useState<string>();
  const [lastTx, setLastTx] = useState<{ hash: Hex; handle?: Hex; borrowBefore?: Hex; isBorrow?: boolean }>();

  const encrypt = useEncrypt();
  const config = useConfig();
  const write = useWriteContract();

  const { user, pool, values, operators } = position;
  const tab = TABS.find((t) => t.kind === kind)!;
  const busy = step === "encrypting" || step === "signing" || step === "confirming";
  const parsed = tab.unit ? parseAmount(input) : undefined;

  // 예치는 mETH, 상환은 mUSDC를 풀이 가져가야 하므로 operator 권한이 필요하다
  const operatorGranted =
    kind === "deposit" ? operators?.meth : kind === "repay" ? operators?.musdc : true;

  function selectTab(next: Kind) {
    if (busy || next === kind) return;
    setKind(next);
    setInput("");
    setStep("idle");
    setError(undefined);
    setLastTx(undefined);
  }

  useImperativeHandle(ref, () => ({ select: selectTab }));

  async function run(
    action: (advance: (next: PendingStep) => void) => Promise<{ hash: Hex; handle?: Hex }>,
    record: Omit<Activity, "id" | "at" | "hash" | "handle">,
    start: "encrypting" | "signing" = "signing",
    isBorrow = false,
  ) {
    if (inFlight.current) return false;
    inFlight.current = true;
    let phase: PendingStep = start;
    function advance(next: PendingStep) {
      phase = next;
      setStep(next);
    }
    setEncrypts(start === "encrypting");
    setFailedPhase(undefined);
    advance(start);
    setError(undefined);
    setLastTx(undefined);
    const borrowBefore = isBorrow ? position.handles?.lastBorrowed : undefined;
    try {
      const { hash, handle } = await action(advance);
      setLastTx({ hash, handle, borrowBefore, isBorrow });
      advance("confirming");
      const receipt = await waitForTransactionReceipt(config, { hash });
      if (receipt.status !== "success") throw new Error("트랜잭션이 실패했어요 (reverted)");
      setStep("done");
      onActivity({ ...record, id: hash, at: new Date(), hash, handle });
      // A confirmed receipt is not a failed transaction if the next read fails.
      void position.refetch().catch(() => undefined);
      return true;
    } catch (e) {
      setFailedPhase(phase);
      setStep("error");
      setError(e instanceof BaseError ? e.shortMessage : e instanceof Error ? e.message : String(e));
      return false;
    } finally {
      inFlight.current = false;
    }
  }

  async function grantOperator() {
    if (busy || operatorGranted !== false) return;
    const token: Address = kind === "deposit" ? position.tokens.meth : position.tokens.musdc;
    const until = Math.floor(Date.now() / 1000) + OPERATOR_DAYS * 24 * 60 * 60;
    await run(
      async () => {
        const hash = await write.mutateAsync({
          address: token,
          abi: tokenAbi,
          functionName: "setOperator",
          args: [pool, until],
        });
        return { hash };
      },
      { label: `${kind === "deposit" ? "mETH" : "mUSDC"} 사용 권한 부여` },
    );
  }

  async function submit() {
    if (!user || busy || operatorGranted !== true) return;
    if (kind === "withdraw") {
      await run(
        async () => {
          const hash = await write.mutateAsync({
            address: pool,
            abi: poolAbi,
            functionName: "withdrawCollateral",
          });
          return { hash };
        },
        { label: "담보 돌려받기 요청" },
      );
      return;
    }
    if (!parsed || "error" in parsed) return;
    const confirmed = await run(
      async (advance) => {
        // 1. 금액을 (대출 풀, 내 주소)에 묶인 암호문으로 만든다 — 평문은 브라우저 밖으로 나가지 않는다
        const { encryptedValues, inputProof } = await encrypt({
          values: [{ type: "euint64", value: parsed.value }],
          contractAddress: pool,
          userAddress: user,
        });
        const handle = encryptedValues[0]!;
        // 2. 암호문 + 증명만 컨트랙트로 보낸다
        advance("signing");
        const hash = await write.mutateAsync({
          address: pool,
          abi: poolAbi,
          functionName: kind,
          args: [handle, inputProof],
        });
        return { hash, handle };
      },
      {
        label: tab.label,
        amountText: `${formatAmount(parsed.value)} ${tab.unit}`,
      },
      "encrypting",
      kind === "borrow",
    );
    if (confirmed) setInput("");
  }

  // 빠른 입력: 빌리기는 남은 한도의 99.9%(전송까지 붙는 이자 여유), 갚기는 빚 + 여유분 (지갑 잔고 한도)
  const quickFill = (() => {
    if (kind === "borrow" && values.available !== undefined && values.available > 0n)
      return { label: "최대", value: (values.available * 999n) / 1000n };
    if (kind === "repay" && values.debt !== undefined && values.debt > 0n && values.musdcBalance !== undefined) {
      // 조회한 뒤 블록에 담길 때까지도 이자가 붙는다. 이자는 빚에 비례하므로 여유분도 빚에 비례하게 잡는다:
      // max(0.01 mUSDC, 빚의 0.01%). 0.01%는 연 10% 이자로 약 8시간 45분치. 더 보낸 몫은 컨트랙트가 가져가지 않는다.
      const buffer = values.debt / 10_000n > 10_000n ? values.debt / 10_000n : 10_000n;
      const target = values.debt + buffer;
      return {
        label: target <= values.musdcBalance ? "전액 상환" : "잔고만큼",
        value: target < values.musdcBalance ? target : values.musdcBalance,
      };
    }
    if (kind === "deposit" && values.methBalance !== undefined && values.methBalance > 0n)
      return { label: "전부", value: values.methBalance };
    return undefined;
  })();

  const warning = (() => {
    if (!parsed || "error" in parsed) return undefined;
    if (kind === "borrow" && values.available !== undefined && parsed.value > values.available)
      return "남은 한도보다 많아요. 이대로 보내면 거절되어 0원이 지급돼요 (실패 여부도 숨기기 위해 에러를 내지 않아요).";
    if (kind === "deposit" && values.methBalance !== undefined && parsed.value > values.methBalance)
      return "지갑 mETH보다 많아요. 이대로 보내면 0이 예치돼요.";
    if (kind === "repay" && values.musdcBalance !== undefined && parsed.value > values.musdcBalance)
      return "지갑 mUSDC보다 많아요. 이대로 보내면 아무것도 갚아지지 않아요.";
    return undefined;
  })();

  // 빚은 0인데 담보가 잠겨 있으면 → 담보 돌려받기 안내
  const canWithdraw = values.debt === 0n && values.collateral !== undefined && values.collateral > 0n;

  const borrowResult =
    lastTx?.isBorrow && step === "done" && lastTx.borrowBefore !== undefined &&
    position.handles?.lastBorrowed !== lastTx.borrowBefore
      ? values.lastBorrowed
      : undefined;

  return (
    <section className="card">
      <div className="card-head">
        <h2>거래 선택</h2>
      </div>

      {operatorGranted == null && (
        <p className="help" role="status">
          대출 풀의 {tab.unit} 사용 권한을 확인하고 있어요. 조회가 지연되면 새로고침해 주세요.
        </p>
      )}
      {!position.hasPermit && (
        <p className="help">거래 결과를 보려면 내 포지션에서 먼저 조회 권한을 허용해 주세요.</p>
      )}
      {kind === "deposit" && position.hasPermit && values.methBalance === 0n && (
        <p className="warn">지갑에 테스트 mETH가 없어요. 팀 운영자에게 테스트 토큰을 받은 뒤 담보를 맡겨 주세요.</p>
      )}
      <div className="tabs" role="group" aria-label="거래 선택">
        {TABS.map((t, index) => (
          <button
            key={t.kind}
            type="button"
            aria-pressed={t.kind === kind}
            className={`tab${t.kind === kind ? " active" : ""}`}
            onClick={() => selectTab(t.kind)}
            disabled={busy}
          >
            {index + 1}. {t.label}
          </button>
        ))}
      </div>

      <TabHelp kind={kind} position={position} />

      {kind === "repay" && canWithdraw && (
        <div className="nudge">
          <p>
            <strong>빚을 모두 갚았어요.</strong> 담보 {formatAmount(values.collateral!)} mETH는 아직 대출 풀에 잠겨
            있어요. 돌려받기는 별도 거래예요.
          </p>
          <button className="btn primary" disabled={busy} onClick={() => selectTab("withdraw")}>
            담보 돌려받으러 가기 →
          </button>
        </div>
      )}

      {operatorGranted === false && (
        <div className="setup">
          <p>
            처음 한 번, 대출 풀이 내 {kind === "deposit" ? "mETH" : "mUSDC"}를 옮길 수 있게 권한을 줘야 해요. (일반
            토큰의 "approve"에 해당, {OPERATOR_DAYS}일간 유효)
          </p>
          <button className="btn primary" disabled={busy} onClick={grantOperator}>
            {busy ? "처리 중…" : "권한 주기"}
          </button>
        </div>
      )}
      {operatorGranted === true && (
        <form
          className="form"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          {tab.unit && (
            <div className="field">
              <div className="swap-box">
                <span className="swap-top">
                  <span>{TAB_VERB[kind]} 금액</span>
                  {quickFill && (
                    <button
                      type="button"
                      className="chip"
                      disabled={busy}
                      onClick={() => setInput(formatAmount(quickFill.value).replaceAll(",", ""))}
                    >
                      {quickFill.label}
                    </button>
                  )}
                </span>
                <span className="swap-main">
                  <input
                    aria-label={TAB_VERB[kind] + " 금액 (" + tab.unit + ")"}
                    inputMode="decimal"
                    placeholder="0"
                    value={input}
                    disabled={busy}
                    onChange={(e) => setInput(e.target.value)}
                  />
                  <span className="token-pill">
                    <TokenDot symbol={tab.unit} />
                    {tab.unit}
                  </span>
                </span>
                <span className="swap-bottom">
                  <span>
                    <Icon name="lock" size={12} /> 보내기 전에 브라우저에서 암호화돼요
                  </span>
                </span>
              </div>
              {input && parsed && "error" in parsed && <span className="error small">{parsed.error}</span>}
              {warning && <span className="warn small">{warning}</span>}
            </div>
          )}

          <button
            type="submit"
            className="btn primary wide"
            disabled={busy || (tab.unit !== undefined && (!parsed || "error" in parsed))}
          >
            {!busy && <Icon name="lock" />}
            {busy ? "처리 중…" : tab.unit ? `암호화해서 ${tab.label}` : tab.label}
          </button>
        </form>
      )}

      {busy && <TransactionProgress phase={step} encrypts={encrypts} />}
      {step === "done" && (
        <div className="result" role="status">
          {lastTx?.isBorrow ? (
            borrowResult === undefined ? (
              <p className="muted">
                {position.isDecrypting ? "거래는 블록에 기록됐고 결과를 읽는 중이에요." : "거래는 블록에 기록됐어요. 지급 여부는 내 포지션의 마지막 대출 결과에서 확인하세요."}
              </p>
            ) : borrowResult > 0n ? (
              <p className="badge good">승인 — {formatAmount(borrowResult)} mUSDC를 받았어요</p>
            ) : (
              <p className="badge bad">거절 — 한도를 넘어서 0원이 지급됐어요</p>
            )
          ) : (
            <p className="muted">거래가 블록에 기록됐어요. 실제 반영된 금액은 내 포지션에서 확인하세요.</p>
          )}
          {onShowPosition && (
            <button type="button" className="btn ghost small" onClick={onShowPosition}>
              잔고·대출 결과 보기
            </button>
          )}
          {lastTx && (
            <div className="explorer-box">
              {EXPLORER_URL && (
                <a className="btn ghost small" href={txUrl(lastTx.hash)} target="_blank" rel="noreferrer">
                  Etherscan에서 이 거래 확인 <Icon name="external" size={12} />
                </a>
              )}
              {lastTx.handle && (
                <p className="muted small">
                  블록체인에는 금액 대신 이 암호문만 기록됐어요:{" "}
                  <span className="mono">{shortHex(lastTx.handle, 10, 8)}</span>
                </p>
              )}
            </div>
          )}
        </div>
      )}
      {step === "error" && error && (
        <div className="error" role="alert">
          <p>{lastTx ? "거래가 제출됐지만 성공을 확인하지 못했어요. 다시 요청하기 전에 거래 상태를 확인하세요." : failedPhase === "encrypting" ? "브라우저 암호화를 완료하지 못했어요. 네트워크를 확인한 뒤 다시 시도하세요. 지갑으로 거래를 보내지는 않았어요." : "요청을 완료하지 못했어요. 지갑 상태를 확인한 뒤 다시 시도하세요."}</p>
          {lastTx && EXPLORER_URL && <a href={txUrl(lastTx.hash)} target="_blank" rel="noreferrer">Etherscan에서 상태 확인</a>}
          <details><summary>오류 상세</summary>{error}</details>
        </div>
      )}
    </section>
  );
}

function TabHelp({ kind, position }: { kind: Kind; position: Position }) {
  const v = position.values;
  const show = (x: bigint | undefined, unit: string) => (x === undefined ? "••••" : `${formatAmount(x)} ${unit}`);
  switch (kind) {
    case "deposit":
      return (
        <p className="help">
          맡긴 mETH 1개당{" "}
          {position.price !== undefined ? ((Number(position.price) * 7) / 10).toLocaleString("ko-KR") : "—"} mUSDC까지
          빌릴 수 있어요 (현재 가격의 70%). 지갑: <strong>{show(v.methBalance, "mETH")}</strong>
        </p>
      );
    case "borrow":
      return (
        <p className="help">
          더 빌릴 수 있는 금액: <strong>{show(v.available, "mUSDC")}</strong>. 한도를 넘으면 0원이 지급돼요.
        </p>
      );
    case "repay":
      return (
        <p className="help">
          갚을 빚: <strong>{show(v.debt, "mUSDC")}</strong>. 더 많이 보내도 빚만큼만 가져가요.
        </p>
      );
    case "withdraw":
      return (
        <p className="help">
          빚이 0이면 맡긴 담보(<strong>{show(v.collateral, "mETH")}</strong>)를 전부 돌려받아요. 빚이 남아 있으면 0이
          돌아와요.
        </p>
      );
  }
}
