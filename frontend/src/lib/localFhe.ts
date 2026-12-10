import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Address, Hex } from "viem";
import { useConnection, useSignTypedData } from "wagmi";

/**
 * 로컬 데모 모드(`npm run dev:local`)에서 Zama SDK 대신 쓰는 암호화·복호화.
 *
 * Hardhat 노드의 FHE 모의 엔진은 브라우저 SDK와 직접 맞물리지 않아서, hardhat/scripts/local-fhe-bridge.mjs가
 * Zama의 공식 모의 도구(@fhevm/mock-utils)로 암호화 입력과 본인 복호화를 대신 처리한다.
 * 흐름은 Sepolia와 같다: 금액 암호화 → 컨트랙트 호출, 지갑으로 복호화 요청에 서명 → 내 값만 연다.
 */
export const LOCAL_BRIDGE_URL = "http://127.0.0.1:8546";

async function post<T>(path: string, body: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(LOCAL_BRIDGE_URL + path, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error(
      "로컬 FHE 브리지에 연결할 수 없어요. hardhat/에서 `node scripts/local-fhe-bridge.mjs`를 실행해 주세요.",
    );
  }
  const json = (await res.json()) as T & { error?: string };
  if (!res.ok) throw new Error(json.error ?? `${path} 요청이 실패했어요.`);
  return json;
}

/** sdk.encrypt와 같은 모양: 금액을 (컨트랙트, 내 주소)에 묶인 암호문 핸들 + 증명으로 만든다 */
export async function localEncrypt(params: {
  values: { type: "euint64"; value: bigint }[];
  contractAddress: Address;
  userAddress: Address;
}): Promise<{ encryptedValues: Hex[]; inputProof: Hex }> {
  const { handles, inputProof } = await post<{ handles: Hex[]; inputProof: Hex }>("/encrypt", {
    contractAddress: params.contractAddress,
    userAddress: params.userAddress,
    values: params.values.map((v) => v.value.toString()),
  });
  return { encryptedValues: handles, inputProof };
}

type Eip712 = {
  domain: { name: string; version: string; chainId: string; verifyingContract: Address };
  types: Record<string, { name: string; type: string }[]>;
  primaryType: string;
  message: {
    publicKey: Hex;
    contractAddresses: Address[];
    startTimestamp: string;
    durationDays: string;
    extraData: Hex;
  };
};
type Prepared = { publicKey: string; privateKey: string; startTimestamp: number; durationDays: number; eip712: Eip712 };
type Permit = Omit<Prepared, "eip712"> & { contractAddresses: Address[]; signature: Hex };

/** 서명한 복호화 권한 (지갑 주소별, 새로고침하면 다시 서명) */
const permits = new Map<string, Permit>();
const covers = (p: Permit, addrs: Address[]) =>
  addrs.every((a) => p.contractAddresses.some((c) => c.toLowerCase() === a.toLowerCase()));

export function useLocalHasPermit(
  { contractAddresses }: { contractAddresses: Address[] },
  opts?: { enabled?: boolean },
) {
  const { address } = useConnection();
  return useQuery({
    queryKey: ["local-permit", address, contractAddresses],
    queryFn: () => {
      const p = address ? permits.get(address.toLowerCase()) : undefined;
      return Boolean(p && covers(p, contractAddresses));
    },
    enabled: (opts?.enabled ?? true) && Boolean(address),
  });
}

export function useLocalGrantPermit() {
  const { address } = useConnection();
  const { signTypedDataAsync } = useSignTypedData();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (contractAddresses: Address[]) => {
      if (!address) throw new Error("지갑을 연결해 주세요.");
      const { eip712, ...prepared } = await post<Prepared>("/decrypt/prepare", { contractAddresses });
      const { EIP712Domain: _domainType, ...types } = eip712.types;
      const signature = await signTypedDataAsync({
        domain: { ...eip712.domain, chainId: Number(eip712.domain.chainId) },
        types,
        primaryType: eip712.primaryType,
        message: {
          ...eip712.message,
          startTimestamp: BigInt(eip712.message.startTimestamp),
          durationDays: BigInt(eip712.message.durationDays),
        },
      } as Parameters<typeof signTypedDataAsync>[0]);
      permits.set(address.toLowerCase(), { ...prepared, contractAddresses, signature });
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["local-permit"] }),
  });
}

export function useLocalDecryptValues(
  inputs: { encryptedValue: Hex; contractAddress: Address }[],
  opts?: { enabled?: boolean },
) {
  const { address } = useConnection();
  return useQuery({
    queryKey: ["local-decrypt", address, inputs.map((i) => i.encryptedValue)],
    queryFn: async () => {
      const permit = address ? permits.get(address.toLowerCase()) : undefined;
      if (!address || !permit) throw new Error("먼저 '내 값 열어 보기'로 서명해 주세요.");
      const { values } = await post<{ values: Record<string, string | boolean> }>("/decrypt", {
        handles: inputs.map((i) => ({ handle: i.encryptedValue, contractAddress: i.contractAddress })),
        userAddress: address,
        signature: permit.signature,
        permit,
      });
      const out: Record<string, bigint> = {};
      for (const i of inputs) {
        const v = values[i.encryptedValue] ?? values[i.encryptedValue.toLowerCase()];
        if (v !== undefined) out[i.encryptedValue] = BigInt(v);
      }
      return out;
    },
    enabled: (opts?.enabled ?? true) && Boolean(address) && inputs.length > 0,
    staleTime: Infinity,
  });
}
