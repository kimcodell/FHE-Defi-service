export type LendingAction = "deposit" | "borrow" | "repay" | "withdraw";

export type LendingStep = {
  kind: LendingAction | "unlock" | "fund" | "loading" | "retry";
  title: string;
  description: string;
  cta?: string;
};

export function getLendingStep(input: {
  hasPermit: boolean;
  isLoading: boolean;
  readFailed: boolean;
  decryptFailed: boolean;
  collateral?: bigint;
  debt?: bigint;
  methBalance?: bigint;
  lastBorrowed?: bigint;
}): LendingStep {
  const { collateral, debt, methBalance, lastBorrowed } = input;

  if (input.readFailed || input.decryptFailed) {
    return {
      kind: "retry",
      title: "잔액 확인 실패",
      description: input.readFailed
        ? "잔액 정보를 불러오지 못했습니다."
        : "잔액 정보를 복호화하지 못했습니다.",
      cta: "다시 시도",
    };
  }

  if (!input.hasPermit) {
    return {
      kind: "unlock",
      title: "조회 권한 필요",
      description: "지갑에서 서명하면 내 잔고와 대출 결과를 볼 수 있어요. 이 서명에 수수료는 들지 않아요.",
      cta: "조회 허용",
    };
  }

  const loading: LendingStep = {
    kind: "loading",
    title: "잔액 확인 중",
    description: "다음 단계에 필요한 잔액을 확인하고 있습니다.",
  };

  if (input.isLoading || collateral === undefined || debt === undefined) {
    return loading;
  }

  if (debt > 0n) {
    return {
      kind: "repay",
      title: "대출 상환",
      description: "남은 대출금 중 상환할 금액을 선택하세요.",
      cta: "상환하기",
    };
  }

  if (collateral > 0n) {
    if (debt === 0n && (lastBorrowed ?? 0n) > 0n) {
      return {
        kind: "withdraw",
        title: "담보 인출",
        description: "남은 빚이 없어요. 맡긴 담보를 전부 돌려받을 수 있어요.",
        cta: "담보 돌려받기",
      };
    }

    return {
      kind: "borrow",
      title: "담보 대출",
      description: "예치한 mETH를 담보로 빌릴 금액을 선택하세요.",
      cta: "대출받기",
    };
  }

  if (collateral === 0n && methBalance === 0n) {
    return {
      kind: "fund",
      title: "예치용 mETH 받기",
      description: "지갑에 담보로 쓸 테스트 mETH가 없어요. 토큰을 받은 뒤 예치할 수 있어요.",
      cta: "테스트 토큰 받는 법",
    };
  }

  if (collateral === 0n && methBalance !== undefined && methBalance > 0n) {
    return {
      kind: "deposit",
      title: "mETH 예치",
      description: "지갑의 mETH 중 담보로 예치할 금액을 선택하세요.",
      cta: "예치하기",
    };
  }

  return loading;
}