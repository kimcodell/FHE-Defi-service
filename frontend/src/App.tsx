import { useConnect, useConnection, useConnectors, useSwitchChain } from "wagmi";

import { LendingWorkspace } from "./components/LendingWorkspace";
import { ActivityCard } from "./components/ActivityCard";
import { useActivityLog } from "./hooks/useActivityLog";
import { Header } from "./components/Header";
import { LiquidationCheckCard } from "./components/LiquidationCheckCard";
import { OraclePage } from "./components/OraclePage";
import { getAddresses, type ContractAddresses } from "./contracts";
import { usePosition, type Position } from "./hooks/usePosition";
import { appChain, CHAIN_LABEL, EXPLORER_URL } from "./config";
import { Icon, TokenDot } from "./components/Icon";
import { addressUrl } from "./lib/explorer";
import { useRoute } from "./lib/route";
import { hasBrowserWallet } from "./lib/wallet";

export default function App() {
  const { chainId, address } = useConnection();
  return <AppForAccount key={String(chainId) + ":" + (address ?? "")} />;
}

function AppForAccount() {
  const { isConnected, chainId, address } = useConnection();
  const addresses = getAddresses(chainId);
  const position = usePosition(addresses);
  const activityLog = useActivityLog(chainId, address);
  const route = useRoute();

  return (
    <div className="page">
      <Header route={route} />
      <main>
        {route === "oracle" ? (
          <OraclePage addresses={getAddresses(chainId ?? appChain.id)} position={position} />
        ) : !isConnected ? (
          <Welcome />
        ) : chainId !== appChain.id ? (
          <WrongNetwork />
        ) : !addresses ? (
          <Notice title={`아직 ${CHAIN_LABEL}에 배포되지 않았어요`}>
            <code>hardhat/</code>에서 <code>npx hardhat deploy --network sepolia</code> 후{" "}
            <code>npx hardhat frontend:export --network sepolia</code>를 실행하면 이 화면이 열립니다.
          </Notice>
        ) : (
          <AccountDashboard addresses={addresses} position={position} activityLog={activityLog} />
        )}
      </main>
      <footer className="muted small">
        수업 프로젝트 데모 · 테스트넷 전용 · 대출 한도 70% · 청산 기준 80% (빚 절반 상계, 벌금 5%) · 연 10% 고정 이자 ·
        가격은 데모용 모의 오라클
      </footer>
    </div>
  );
}

function AccountDashboard({ addresses, position, activityLog }: {
  addresses: ContractAddresses;
  position: Position;
  activityLog: ReturnType<typeof useActivityLog>;
}) {

  return (
    <>
      <LendingWorkspace position={position} onActivity={activityLog.add} />
      <ActivityCard activities={activityLog.activities} onClear={activityLog.clear} />
      <details className="lend-disclosure">
        <summary>데모 도구 및 컨트랙트</summary>
        <LiquidationCheckCard position={position} onActivity={activityLog.add} />
        {EXPLORER_URL && (
        <section className="contracts">
        <span className="muted small">컨트랙트 (Etherscan)</span>
        {(
          [
            ["대출 풀", addresses.PrivateLendingPool],
            ["mETH 토큰", addresses.MockETH],
            ["mUSDC 토큰", addresses.MockUSDC],
            ["가격 오라클", addresses.MockPriceOracle],
          ] as const
        ).map(
          ([label, addr]) =>
            addr && (
              <a key={label} className="pill" href={addressUrl(addr)} target="_blank" rel="noreferrer">
                {label} <Icon name="external" size={12} />
              </a>
            ),
        )}
          <span className="muted small">토큰 페이지에서도 누가 얼마를 가졌는지는 보이지 않아요</span>
        </section>
        )}
      </details>
    </>
  );
}

function Welcome() {
  const connectors = useConnectors();
  const connect = useConnect();
  const injected = hasBrowserWallet() ? connectors[0] : undefined;
  return (
    <section className="hero">
      <div className="hero-copy">
        <span className="eyebrow">
          <Icon name="shield" size={14} /> Zama FHE · {CHAIN_LABEL}
        </span>
        <h2>
          대출 금액은 암호화하고,
          <br />
          <span className="grad-text">결과는 내 지갑에서 확인</span>
        </h2>
        <p>
          금액은 내 브라우저에서 암호화돼서 보내지고, 컨트랙트는 암호를 풀지 않은 채 대출 한도를 계산해요. 결과는 나만
          열어 볼 수 있어요.
        </p>
        <ol className="steps">
          <li>MetaMask 연결</li>
          <li>mETH 담보 맡기기</li>
          <li>담보의 70%까지 빌리기</li>
          <li>갚고 담보 돌려받기</li>
        </ol>
        <div className="row">
          {injected ? (
            <button className="btn primary" disabled={connect.isPending} onClick={() => connect.mutate({ connector: injected })}>
              <Icon name="wallet" />
              {connect.isPending ? "연결 중…" : "지갑 연결하고 시작하기"}
            </button>
          ) : (
            <p className="warn">브라우저 지갑을 찾지 못했어요. MetaMask가 설치된 브라우저에서 이 페이지를 열고 새로고침하세요.</p>
          )}
        </div>
        {connect.error && <p className="error" role="alert">지갑 연결이 완료되지 않았어요. 지갑 팝업을 확인한 뒤 다시 시도하세요.</p>}
      </div>

      <div className="preview" aria-label="다른 사람에게 보이는 내 포지션 예시">
        <div className="card-head">
          <strong>내 포지션</strong>
          <span className="badge good">본인만 열람</span>
        </div>
        <div className="preview-row">
          <span className="who">
            <TokenDot symbol="mETH" /> 맡긴 담보
          </span>
          <span className="masked">
            <Icon name="lock" size={14} />
            ••••••
          </span>
        </div>
        <div className="preview-row">
          <span className="who">
            <TokenDot symbol="mUSDC" /> 빌린 금액
          </span>
          <span className="masked">
            <Icon name="lock" size={14} />
            ••••••
          </span>
        </div>
        <p className="muted small">블록체인에는 금액 대신 암호문만 남아요.</p>
      </div>
    </section>
  );
}

function WrongNetwork() {
  const switchChain = useSwitchChain();
  return (
    <Notice title={`${CHAIN_LABEL} 네트워크로 바꿔 주세요`}>
      이 화면은 {CHAIN_LABEL} 네트워크에서만 동작해요.
      <div className="row">
        <button
          className="btn primary"
          disabled={switchChain.isPending}
          onClick={() => switchChain.mutate({ chainId: appChain.id })}
        >
          {switchChain.isPending ? "전환 중…" : `${CHAIN_LABEL}로 전환`}
        </button>
      </div>
      {switchChain.isError && <p className="error" role="alert">자동 전환이 완료되지 않았어요. 지갑에서 {CHAIN_LABEL} 네트워크를 직접 선택해 주세요.</p>}
    </Notice>
  );
}

function Notice({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="card notice">
      <h2>{title}</h2>
      <div className="muted">{children}</div>
    </section>
  );
}
