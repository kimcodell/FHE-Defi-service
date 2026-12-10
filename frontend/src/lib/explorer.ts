import { EXPLORER_URL } from "../config";

/** 블록 탐색기 링크 (Sepolia Etherscan). 로컬 체인에는 탐색기가 없어서 undefined */
export const txUrl = (hash: string) => (EXPLORER_URL ? `${EXPLORER_URL}/tx/${hash}` : undefined);
export const addressUrl = (address: string) => (EXPLORER_URL ? `${EXPLORER_URL}/address/${address}` : undefined);
