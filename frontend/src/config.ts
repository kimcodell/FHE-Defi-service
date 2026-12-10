import { createConfig as createZamaConfig } from "@zama-fhe/react-sdk/wagmi";
import { sepolia as sepoliaFhe } from "@zama-fhe/sdk/chains";
import { web } from "@zama-fhe/sdk/web";
import { createConfig, http } from "wagmi";
import { hardhat, sepolia } from "wagmi/chains";
import { injected } from "wagmi/connectors";

/**
 * 실행 모드
 * - 기본 (`npm run dev`, Vercel 배포): Sepolia + Zama 테스트넷 relayer
 * - 로컬 (`npm run dev:local`): 노트북의 Hardhat 체인(`npx hardhat node`) + 로컬 FHE 브리지(FHE 모의 엔진).
 *   Zama 서버 없이 같은 컨트랙트를 돌린다. 암호화·KMS 복호화는 흉내만 낸다 (데모 예비용).
 */
export const IS_LOCAL = import.meta.env.MODE === "localchain";

/** 이 앱이 쓰는 체인 (지갑이 다른 체인이면 전환을 안내한다) */
export const appChain = IS_LOCAL ? hardhat : sepolia;
export const CHAIN_LABEL = IS_LOCAL ? "로컬 Hardhat" : "Sepolia";

/** RPC: Sepolia는 무료 공개 노드(API 키 불필요, hardhat/ 배포 설정과 같은 주소), 로컬은 hardhat node */
export const SEPOLIA_RPC_URL = "https://ethereum-sepolia-rpc.publicnode.com";
export const LOCAL_RPC_URL = "http://127.0.0.1:8545";
/** 블록 탐색기. 로컬 체인에는 없다 */
export const EXPLORER_URL: string | undefined = IS_LOCAL ? undefined : "https://sepolia.etherscan.io";

/** 지갑 연결 (MetaMask 등 브라우저 지갑). 체인은 모드에 따라 하나만 쓴다 */
export const wagmiConfig = createConfig({
  chains: [appChain],
  connectors: [injected()],
  transports: { [sepolia.id]: http(SEPOLIA_RPC_URL), [hardhat.id]: http(LOCAL_RPC_URL) },
});

/**
 * Zama SDK: 브라우저에서 금액을 암호화하고, 내 암호문을 복호화한다 (Sepolia 모드만).
 * Sepolia 릴레이어는 API 키 없이 열려 있어서 프리셋 그대로 쓴다.
 * 로컬 모드는 Zama SDK를 쓰지 않고 src/lib/localFhe.ts가 로컬 FHE 브리지로 대신한다.
 */
export const zamaConfig = IS_LOCAL
  ? undefined
  : createZamaConfig({
      chains: [sepoliaFhe],
      wagmiConfig,
      relayers: { [sepoliaFhe.id]: web() },
      telemetry: false,
    });

declare module "wagmi" {
  interface Register {
    config: typeof wagmiConfig;
  }
}
