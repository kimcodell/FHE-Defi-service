import * as zama from "@zama-fhe/react-sdk";

import { IS_LOCAL } from "../config";
import * as local from "./localFhe";

/**
 * 암호화·복호화 훅의 진입점. 모드는 빌드 때 정해지는 상수라 훅 규칙을 어기지 않는다.
 * - Sepolia: Zama SDK (테스트넷 relayer + KMS)
 * - 로컬: 로컬 FHE 브리지 (src/lib/localFhe.ts)
 */
export const useHasPermit = (IS_LOCAL ? local.useLocalHasPermit : zama.useHasPermit) as typeof zama.useHasPermit;
export const useGrantPermit = (
  IS_LOCAL ? local.useLocalGrantPermit : zama.useGrantPermit
) as typeof zama.useGrantPermit;
export const useDecryptValues = (IS_LOCAL
  ? local.useLocalDecryptValues
  : zama.useDecryptValues) as unknown as typeof zama.useDecryptValues;

/** 금액을 암호문 핸들 + 증명으로 만드는 함수 (sdk.encrypt와 같은 모양) */
export const useEncrypt: () => typeof local.localEncrypt = IS_LOCAL
  ? () => local.localEncrypt
  : () => {
      const sdk = zama.useZamaSDK();
      return (params) => sdk.encrypt(params) as ReturnType<typeof local.localEncrypt>;
    };
