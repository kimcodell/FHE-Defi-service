import { task } from "hardhat/config";
import type { TaskArguments } from "hardhat/types";

/**
 * 거래 여러 건을 나란히 보여 준다: 상태, 가스, 남긴 이벤트, 입력 데이터 길이.
 * Etherscan이 없는 로컬 체인에서 "승인과 거절이 똑같이 보인다"를 확인할 때 쓴다.
 *
 *   npx hardhat tx:compare --network localhost --hashes 0xaaa…,0xbbb…
 */
/** fhEVM 시스템 컨트랙트 (로컬 모의 주소 = Sepolia 설정과 다름) */
const FHE_SYSTEM: Record<string, string> = {
  "0xe3a9105a3a932253a70f126eb1e3b589c643dd24": "FHE연산",
  "0x50157cffd6bbfa2dece204a89ec419c23ef5755d": "ACL",
  "0x92c920834ec8941d2c77d188936e1f7a6f49c127": "FHE연산",
  "0xf0ffdc93b7e186bc2f8cb3daa75d86d1930a433d": "ACL",
};

task("tx:compare", "Shows several transactions side by side (status, gas, events) — e.g. approved vs rejected borrow")
  .addParam("hashes", "Comma-separated transaction hashes")
  .setAction(async function ({ hashes }: TaskArguments, hre) {
    const names = ["MockETH", "MockUSDC", "MockPriceOracle", "PrivateLendingPool"];
    const contracts = await Promise.all(
      names.map(async (n) => {
        const d = await hre.deployments.getOrNull(n);
        return d ? { name: n, address: d.address.toLowerCase(), iface: new hre.ethers.Interface(d.abi) } : undefined;
      }),
    );
    const rows = [];
    for (const hash of String(hashes)
      .split(",")
      .map((h) => h.trim())
      .filter(Boolean)) {
      const [tx, receipt] = await Promise.all([
        hre.ethers.provider.getTransaction(hash),
        hre.ethers.provider.getTransactionReceipt(hash),
      ]);
      if (!tx || !receipt) throw new Error(`Transaction not found: ${hash}`);
      const target = contracts.find((c) => c && c.address === tx.to?.toLowerCase());
      const fn = target?.iface.parseTransaction({ data: tx.data })?.name ?? tx.data.slice(0, 10);
      const events = receipt.logs.map((log) => {
        const c = contracts.find((x) => x && x.address === log.address.toLowerCase());
        const parsed = c?.iface.parseLog(log);
        if (parsed) return parsed.name;
        return FHE_SYSTEM[log.address.toLowerCase()] ?? `${log.address.slice(0, 8)}…`;
      });
      // 연속된 같은 이벤트는 묶는다: FHE 연산×14, ACL×2, …
      const grouped: string[] = [];
      for (const e of events) {
        const last = grouped.at(-1);
        const m = last?.match(/^(.*)×(\d+)$/);
        if (last === e) grouped[grouped.length - 1] = `${e}×2`;
        else if (m && m[1] === e) grouped[grouped.length - 1] = `${e}×${Number(m[2]) + 1}`;
        else grouped.push(e);
      }
      // 실행 가스 = 전체 가스 − 기본 21,000 − 입력 데이터 비용(0 바이트 4, 그 외 16). 입력 내용과 무관한 비교
      const bytes = hre.ethers.getBytes(tx.data);
      const calldataGas = bytes.reduce((sum, b) => sum + (b === 0 ? 4n : 16n), 0n);
      rows.push({
        tx: `${hash.slice(0, 10)}…`,
        call: `${target?.name ?? tx.to}.${fn}`,
        status: receipt.status === 1 ? "success" : "reverted",
        gasUsed: receipt.gasUsed.toString(),
        execGas: (receipt.gasUsed - 21000n - calldataGas).toString(),
        events: `${events.length}개: ${grouped.join(" → ")}`,
      });
    }
    console.table(rows);
    console.log("금액은 어디에도 없다: 입력은 암호문 핸들과 증명뿐이고, 이벤트에는 주소와 암호문 핸들만 남는다.");
    console.log("execGas = 전체 가스에서 입력 데이터 비용을 뺀 값 (암호문 바이트 내용에 따른 차이를 뺀 실행 비용).");
  });
