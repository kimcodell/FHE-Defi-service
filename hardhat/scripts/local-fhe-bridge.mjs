// 로컬 데모용 FHE 브리지 (Zama 서버 없이 시연할 때만 쓴다)
//
// `npx hardhat node`의 FHE 모의 엔진을 브라우저가 쓸 수 있게, 암호화 입력과 본인 복호화를
// @fhevm/mock-utils(Zama의 공식 모의 도구)로 대신 처리하는 작은 HTTP 서버.
//
//   cd hardhat
//   npx hardhat node                      # 터미널 1
//   node scripts/local-fhe-bridge.mjs     # 터미널 2 (http://127.0.0.1:8546)
//
// 웹은 `npm run dev:local`일 때만 이 브리지를 부른다. Sepolia 모드와 Vercel 배포에는 영향이 없다.
// 모의 모드라 실제 암호화·KMS 복호화는 일어나지 않는다 (값은 Hardhat 노드의 모의 DB에 평문으로 있다).
/* global process, console */
import http from "node:http";

import { MockFhevmInstance } from "@fhevm/mock-utils";
import { ethers } from "ethers";

const RPC_URL = process.env.RPC_URL ?? "http://127.0.0.1:8545";
const PORT = Number(process.env.BRIDGE_PORT ?? 8546);
const DURATION_DAYS = 1;

const provider = new ethers.JsonRpcProvider(RPC_URL);
let instancePromise;

async function getInstance() {
  if (!instancePromise) {
    instancePromise = (async () => {
      const meta = await provider.send("fhevm_relayer_metadata", []);
      const kms = new ethers.Contract(
        meta.KMSVerifierAddress,
        ["function eip712Domain() view returns (bytes1,string,string,uint256,address,bytes32,uint256[])"],
        provider,
      );
      const input = new ethers.Contract(
        meta.InputVerifierAddress,
        ["function eip712Domain() view returns (bytes1,string,string,uint256,address,bytes32,uint256[])"],
        provider,
      );
      const kmsDomain = await kms.eip712Domain();
      const inputDomain = await input.eip712Domain();
      return MockFhevmInstance.create(
        provider,
        provider,
        {
          aclContractAddress: meta.ACLAddress,
          chainId: Number(meta.chainId),
          gatewayChainId: Number(kmsDomain[3]),
          inputVerifierContractAddress: meta.InputVerifierAddress,
          kmsContractAddress: meta.KMSVerifierAddress,
          verifyingContractAddressDecryption: kmsDomain[4],
          verifyingContractAddressInputVerification: inputDomain[4],
        },
        { inputVerifierProperties: {}, kmsVerifierProperties: {} },
      );
    })().catch((e) => {
      instancePromise = undefined;
      throw e;
    });
  }
  return instancePromise;
}

const hex = (u8) => ethers.hexlify(u8);
const toJson = (_k, v) => (typeof v === "bigint" ? v.toString() : v);

// 브라우저가 서명할 복호화 요청 (EIP-712). 키쌍은 요청마다 새로 만든다.
async function prepareDecrypt({ contractAddresses }) {
  const instance = await getInstance();
  const { publicKey, privateKey } = instance.generateKeypair();
  const startTimestamp = Math.floor(Date.now() / 1000);
  const eip712 = instance.createEIP712(publicKey, contractAddresses, startTimestamp, DURATION_DAYS);
  return { publicKey, privateKey, startTimestamp, durationDays: DURATION_DAYS, eip712 };
}

const routes = {
  "/health": async () => {
    await getInstance();
    return { ok: true };
  },
  // { contractAddress, userAddress, values: ["5000000", ...] } → { handles: [0x…], inputProof: 0x… }
  "/encrypt": async ({ contractAddress, userAddress, values }) => {
    const instance = await getInstance();
    const input = instance.createEncryptedInput(contractAddress, userAddress);
    for (const v of values) input.add64(BigInt(v));
    const { handles, inputProof } = await input.encrypt();
    return { handles: handles.map(hex), inputProof: hex(inputProof) };
  },
  // { contractAddresses } → 서명할 EIP-712와 이번 요청의 키쌍
  "/decrypt/prepare": prepareDecrypt,
  // { handles: [{handle, contractAddress}], userAddress, signature, permit } → { values: { handle: "123" } }
  "/decrypt": async ({ handles, userAddress, signature, permit }) => {
    const instance = await getInstance();
    const result = await instance.userDecrypt(
      handles,
      permit.privateKey,
      permit.publicKey,
      signature.replace(/^0x/, ""),
      permit.contractAddresses,
      userAddress,
      permit.startTimestamp,
      permit.durationDays,
    );
    return { values: result };
  },
};

http
  .createServer(async (req, res) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Headers", "content-type");
    if (req.method === "OPTIONS") return res.end();
    const route = routes[req.url ?? ""];
    if (!route) {
      res.statusCode = 404;
      return res.end(JSON.stringify({ error: "not found" }));
    }
    try {
      let body = "";
      for await (const chunk of req) body += chunk;
      const out = await route(body ? JSON.parse(body) : {});
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify(out, toJson));
    } catch (e) {
      console.error(req.url, e);
      res.statusCode = 500;
      res.end(JSON.stringify({ error: e?.shortMessage ?? e?.message ?? String(e) }));
    }
  })
  .listen(PORT, "127.0.0.1", () => console.log(`로컬 FHE 브리지: http://127.0.0.1:${PORT} (노드 ${RPC_URL})`));
