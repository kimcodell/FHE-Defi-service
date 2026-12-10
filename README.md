# FHE Private Lending

금액이 암호화된 담보 대출 서비스. Zama fhEVM + OpenZeppelin ERC-7984 기밀 토큰 기반.

## 폴더 구조

| 폴더                              | 내용                                                                        | 상태                                             |
| --------------------------------- | --------------------------------------------------------------------------- | ------------------------------------------------ |
| [`hardhat/`](hardhat/README.md)   | 스마트 컨트랙트, 테스트, 배포 스크립트                                      | 완료 (토큰, 대출 풀, 가격 오라클, 블라인드 청산) |
| [`frontend/`](frontend/README.md) | React 웹 화면 (Sepolia 전용)                                                | 완료 (포지션·거래·청산 점검·거래 기록)           |
| [`keeper/`](keeper/README.md)     | 청산 점검 봇. 가격이 2% 떨어지면·하루마다 모든 포지션을 `poke`, 결과는 모름 | 완료                                             |

Zama 테스트넷이 멈췄을 때는 같은 컨트랙트·웹·봇을 노트북의 Hardhat 체인에서 돌리는
로컬 모드로 시연할 수 있다 (아래 [방법 B](#방법-b-내-컴퓨터에서-전부-실행하기-zama-서버-없이), FHE 모의 엔진이라 실제 암호화는 아님).

## 처음부터 실행하기

| 방법                               | 필요한 것                 | 이럴 때                                                              |
| ---------------------------------- | ------------------------- | -------------------------------------------------------------------- |
| **A. 배포된 웹에서 써 보기**       | 브라우저 + 지갑           | 설치 없이 바로 써 보고 싶을 때                                       |
| **B. 내 컴퓨터에서 전부 실행하기** | 브라우저 + 지갑 + Node.js | **직접 검증할 때 (추천)**, 코드를 고치거나 Zama 테스트넷이 멈췄을 때 |

> **검증하실 분은 방법 B를 사용해 주세요.** 방법 A는 테스트 토큰(mETH·mUSDC) 발행과 오라클 가격 변경을 저희 팀 지갑만 할 수 있어서
> 저희 팀의 협조가 필요합니다. 방법 B는 직접 배포한 계정이 토큰 발행자이자 오라클 소유자가 되므로, 팀의 도움 없이 예치부터
> 대출·거절·청산까지 모든 기능을 혼자 확인할 수 있습니다.

### 1단계: 지갑 설치 (A, B 공통)

블록체인 서비스는 아이디·비밀번호 대신 **지갑**으로 로그인하고 거래에 서명한다. 여기서는 MetaMask를 쓴다.

1. 크롬(또는 엣지, 브레이브)에서 <https://metamask.io/download>에 들어가 브라우저 확장 프로그램을 설치한다.
2. 브라우저 오른쪽 위 퍼즐 아이콘에서 MetaMask를 고정하고 연다.
3. **새 지갑 만들기**를 고르고 비밀번호를 정한다.
4. 화면에 나오는 **비밀 복구 문구(단어 12개)**를 종이에 적어 둔다. 이 문구를 아는 사람은 지갑의 모든 자산을 가져갈 수 있으니 누구에게도 알려 주지 않는다.

> 이 프로젝트는 테스트넷 전용이다. 실제 돈이 든 지갑 대신 **테스트용 새 지갑**을 쓰는 것을 권장한다.

### 방법 A: 배포된 웹에서 써 보기 (Sepolia 테스트넷)

> 토큰 지급(A-3)과 청산 시연(A-5)에 저희 팀의 협조가 필요합니다. 혼자 검증하시려면 [방법 B](#방법-b-내-컴퓨터에서-전부-실행하기-zama-서버-없이)를 사용해 주세요.

**A-1. 테스트 네트워크 켜기**
MetaMask 왼쪽 위 네트워크 선택 → "테스트 네트워크 표시"를 켜고 **Sepolia**를 고른다.

**A-2. 가스비용 테스트 ETH 받기**
거래할 때마다 수수료(가스비)가 든다. Sepolia의 ETH는 가치가 없는 테스트용이라 **faucet**(무료 지급 사이트)에서 받는다.

1. MetaMask에서 내 지갑 주소(`0x…`)를 복사한다.
2. Sepolia faucet(예: [Sepolia Faucet Site](https://sepolia-faucet.pk910.de/))에 주소를 붙여 넣고 받는다. 0.1 ETH 정도면 충분하다.
   faucet마다 로그인이나 조건이 다를 수 있다.

**A-3. 테스트 토큰(mETH, mUSDC) 받기**
담보용 mETH와 대출용 mUSDC는 이 프로젝트가 만든 토큰이라 **팀(배포자)만 발행**할 수 있다. 팀에 지갑 주소를 알려 주면 보내 준다.

```bash
# 팀원이 hardhat/ 폴더에서 실행 (10 mETH + 1,000 mUSDC, 금액은 암호화돼서 보내진다)
npx hardhat team:fund --network sepolia --to <받을 지갑 주소>
```

토큰 금액은 암호화돼 있어서 MetaMask 잔고에는 보이지 않는다. 웹에서 확인한다.

**A-4. 웹에서 써 보기**
<https://fhe-defi.vercel.app>에 들어간다.

1. 오른쪽 위 **지갑 연결** → MetaMask에서 연결을 승인한다.
2. **내 잔고·거래 결과 보기** → MetaMask에서 서명한다. 돈이 나가지 않는 서명이고, 이 서명으로 내 암호문만 내 브라우저에서 열린다.
3. **담보 맡기기**: 처음 한 번은 "mETH 사용 권한 부여" 거래를 승인한 뒤 금액(예: 5)을 넣고 예치한다.
4. **빌리기**: 한도 안에서 빌려 본다. 한도를 넘게 요청하면 에러 없이 0이 지급된다.
5. **갚기 → 담보 돌려받기**: "전액" 버튼으로 갚고, 빚이 0이 되면 담보를 돌려받는다.

각 거래는 "브라우저 암호화 → 지갑 승인 → 블록 확인" 순서로 진행되고 수십 초쯤 걸린다.

**A-5. 청산까지 보려면 (팀 협조 필요)**
예치·대출·상환만 써 볼 때는 봇이 필요 없다. 청산을 보려면 두 가지가 더 필요하다.

1. **가격 내리기**: 가격 오라클은 소유자(배포한 팀 지갑)만 바꿀 수 있다. 팀이 웹 "가격 오라클" 탭에서 3,000 → 2,400으로 내린다.
2. **점검 호출**: 컨트랙트는 스스로 청산하지 않는다. 누군가 점검 함수 `poke`를 불러야 그 안에서 청산된다.
   - **청산 점검 봇**이 켜져 있으면 가격 하락을 감지해 자동으로 부른다 (아래).
   - 봇이 꺼져 있으면 웹 "데모 도구 및 컨트랙트" 안의 **청산 점검** 버튼으로 누구나 직접 부를 수 있다.

**청산 점검 봇을 Sepolia에서 켜기** (팀원용)

```bash
cd keeper
npm install
cp .env.example .env   # 처음 한 번
```

`.env`의 `KEEPER_PRIVATE_KEY`에 **봇 전용 지갑**의 개인키를 넣는다. 테스트 ETH만 든 새 지갑을 쓰고(점검 1건에 가스 약 160만),
`.env`는 git에 올라가지 않는다. 그다음 봇을 켜 둔다.

```bash
PRICE_POLL_SECONDS=10 npm start   # 가격을 10초마다 확인. Ctrl+C로 종료
```

켜자마자 한 바퀴 점검하고, 이후 가격이 2% 이상 떨어지면 다시 점검한다. `npm run start:local`은 로컬 체인(방법 B)용이라
Sepolia에서는 아무것도 하지 않는다. 자세한 규칙은 [keeper/README.md](keeper/README.md)에 있다.

> 암호화나 "내 잔고·거래 결과 보기"가 계속 실패하면 Zama 테스트넷 relayer 장애일 수 있다
> ([상태 페이지](https://status.zama.org)). 이때는 방법 B로 실행한다.

### 방법 B: 내 컴퓨터에서 전부 실행하기 (Zama 서버 없이)

노트북에 블록체인을 띄우고, 같은 컨트랙트·웹·청산 점검 봇을 돌린다. 실제 FHE 대신 Zama의 **모의 엔진**을 써서 암호화는 흉내만
내지만, 컨트랙트 로직(에러 없이 0, 블라인드 청산)은 같다.

|               | Sepolia (방법 A, 기본)        | 로컬 (방법 B)                           |
| ------------- | ----------------------------- | --------------------------------------- |
| 체인          | Ethereum Sepolia              | `npm run local:node` (체인 ID 31337)    |
| 암호화·복호화 | Zama relayer + KMS (실제 FHE) | Hardhat FHE 모의 엔진 + 로컬 FHE 브리지 |
| 웹 실행       | `npm run dev` / Vercel        | `npm run dev:local`                     |
| 봇 실행       | `npm start`                   | `npm run start:local`                   |
| 거래 비교     | Etherscan                     | `npx hardhat tx:compare`                |

```
브라우저 (localhost:5173)
  ├─ 지갑(MetaMask) ── 거래·서명 ──> Hardhat 노드 (127.0.0.1:8545, FHE 모의 컨트랙트 포함)
  └─ 암호화·복호화 요청 ─────────> 로컬 FHE 브리지 (127.0.0.1:8546)
청산 점검 봇 (start:local) ─────────> Hardhat 노드
```

- 브리지(`hardhat/scripts/local-fhe-bridge.mjs`)는 Zama의 공식 모의 도구 `@fhevm/mock-utils`로 암호화 입력과 본인 복호화를
  처리한다. 브라우저용 Zama SDK의 로컬 모드는 다른 로컬 환경(Foundry 기반)을 기준으로 만들어져서 Hardhat 노드와 맞지 않는다.
- 복호화 흐름은 Sepolia와 같다: 지갑으로 EIP-712 서명 → 권한(ACL)이 있는 값만 열린다.
- 로컬 봇은 개인키 없이 Hardhat 노드가 서명해 주는 테스트 계정 #2로 거래를 보낸다 (`keeper/.env`의 봇 키는 쓰지 않는다).
- 발표에서 쓸 때는 "같은 컨트랙트를 로컬 모의 모드로 보여 드린다"고 밝힌다. 실제 암호화와 KMS 복호화는 일어나지 않는다.

**B-1. 준비물 설치**

- **Node.js 22.18 이상**: <https://nodejs.org>에서 LTS 버전을 설치한다. 터미널에서 `node -v`로 확인한다.
- **Git**: <https://git-scm.com> (macOS는 터미널에서 `git`을 처음 실행하면 설치 안내가 나온다).
- **터미널**: macOS는 "터미널" 앱. Windows는 [WSL](https://learn.microsoft.com/windows/wsl/install)(Ubuntu)을 권장한다
  (아래 명령 중 `PRICE_POLL_SECONDS=10 npm …`처럼 앞에 설정을 붙이는 형식이 Windows 기본 터미널에서는 동작하지 않는다).

**B-2. 코드 받기와 설치** (처음 한 번)

```bash
git clone https://github.com/kimcodell/FHE-Defi-service.git
cd FHE-Defi-service
cd hardhat && npm install && cd ..
cd frontend && npm install && cd ..
cd keeper && npm install && cd ..
```

**B-3. 터미널 4개를 열어 순서대로 실행**

```bash
# 터미널 1: 로컬 블록체인 (켜 둔다)
cd hardhat
npm run local:node
```

맨 위에 `Account #0`부터 테스트 계정 20개와 각 계정의 `Private Key`가 출력된다. 이 키들은 전 세계가 아는 **공개 테스트 키**라서
이 로컬 체인에서만 쓴다.

```bash
# 터미널 2: 컨트랙트 배포 → 테스트 토큰 지급 → 로컬 FHE 브리지 (브리지는 켜 둔다)
cd hardhat
npm run local:deploy
npx hardhat team:fund --network localhost --to 0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266
npm run local:bridge
```

```bash
# 터미널 3: 청산 점검 봇 (가격을 10초마다 확인, 켜 둔다)
cd keeper
PRICE_POLL_SECONDS=10 npm run start:local
```

```bash
# 터미널 4: 웹 (켜 둔다)
cd frontend
npm run dev:local
```

**B-4. MetaMask를 로컬 체인에 연결**

1. MetaMask 네트워크 선택 → **네트워크 추가 → 직접 추가**:
   네트워크 이름 `Hardhat Local`, RPC URL `http://127.0.0.1:8545`, 체인 ID `31337`, 통화 기호 `ETH`.
2. 계정 선택 → **계정 가져오기** → 터미널 1에 출력된 **`Account #0`의 `Private Key`**를 붙여 넣는다.
   이 계정(`0xf39F…2266`)에는 테스트 ETH 10,000개가 있고, B-3에서 토큰도 받았고, 가격 오라클 소유자라 가격도 바꿀 수 있다.

**B-5. 써 보기**
<http://localhost:5173>에 들어가 계정 #0으로 연결한다. 헤더에 "로컬 Hardhat"이 보이면 된다.

1. 방법 A의 A-4와 같은 순서로 예치 → 대출 → 거절을 해 본다.
2. **청산 시연**: "가격 오라클" 탭에서 가격을 3,000 → 2,400으로 내린다. 10초쯤 뒤 터미널 3에 "가격 하락 … 한 바퀴"가 찍히고,
   "대출" 탭에서 "청산됐어요"가 나에게만 보인다. (바로 점검하려면 "데모 도구 및 컨트랙트" 안의 청산 점검 버튼)
3. **두 거래 비교** (Etherscan 대신): 웹 "거래 기록"에서 승인·거절 거래의 해시를 복사해 `hardhat/`에서 실행한다.

   ```bash
   npx hardhat tx:compare --network localhost --hashes <승인 거래>,<거절 거래>
   ```

   이벤트 순서와 `execGas`(입력 데이터 비용을 뺀 실행 가스)가 같고, 금액은 어디에도 없다.
   (2026-12-08 확인: 승인·거절 모두 이벤트 36개, execGas 625,639)

**B-6. 다시 실행할 때**
터미널 1을 끄면 로컬 체인이 초기화된다. 다시 켠 뒤 B-3의 터미널 2부터 다시 실행하고, MetaMask 설정 → 고급 →
"활동 탭 데이터 지우기"를 한 번 눌러 준다 (안 하면 nonce 오류로 거래가 실패한다).

**B-7. 문제 해결**

| 증상                                         | 원인과 해결                                                                |
| -------------------------------------------- | -------------------------------------------------------------------------- |
| "로컬 FHE 브리지에 연결할 수 없어요"         | 터미널 2의 `npm run local:bridge`가 꺼져 있다                              |
| MetaMask 거래가 nonce 오류로 실패            | 체인이 초기화됐다. MetaMask 설정 → 고급 → "활동 탭 데이터 지우기"          |
| 웹에 "아직 로컬 Hardhat에 배포되지 않았어요" | 노드를 다시 켠 뒤 `npm run local:deploy`를 다시 실행한다                   |
| 가스비(ETH)가 부족하다                       | 계정 #0을 쓰거나, 로컬 노드에 `hardhat_setBalance`로 잔고를 넣는다         |
| 가격 오라클 탭에서 가격을 못 바꾼다          | 오라클 소유자(배포한 계정 #0)만 바꿀 수 있다                               |
| 새로고침 후 금액이 다시 가려짐               | 로컬 모드는 서명을 메모리에만 둔다. "내 잔고·거래 결과 보기"를 다시 누른다 |

> 로컬 실행 후 **Sepolia에 다시 배포**할 때는 `hardhat/`에서 `npx hardhat clean && npx hardhat compile --network sepolia`로
> 먼저 다시 컴파일한다. 로컬용 컴파일 결과물에는 로컬 모의 컨트랙트 주소가 들어 있다.

## 개발자용

각 폴더는 각자 `package.json`과 `node_modules`를 가진다. 작업할 폴더로 들어가서 `npm install` 한다.

```bash
cd hardhat
npm install
npm test
```

## 두 폴더의 연결

웹 화면은 컨트랙트를 호출하기 위해 `hardhat/`에서 만들어지는 두 가지가 필요하다.

- **ABI**: 컨트랙트 함수 목록 (`hardhat/artifacts/`)
- **배포 주소**: 네트워크별 컨트랙트 위치 (`hardhat/deployments/`)

`hardhat/`에서 배포 후 `npx hardhat frontend:export --network sepolia`를 실행하면 둘을
`frontend/src/contracts/`로 복사한다.

## Sepolia 배포 준비

배포 지갑의 개인키는 저장소가 아니라 Hardhat 설정 파일(`~/Library/Preferences/hardhat-nodejs/vars.json`)에 저장한다.

```bash
cd hardhat
npx hardhat vars set SEPOLIA_PRIVATE_KEY   # 테스트 ETH가 있는 개발용 지갑
npx hardhat deploy --network sepolia
npx hardhat frontend:export --network sepolia
```

RPC는 기본으로 무료 공개 노드(`ethereum-sepolia-rpc.publicnode.com`)를 쓴다. `INFURA_API_KEY`나 `SEPOLIA_RPC_URL`을 설정하면 그쪽을 쓴다.

## CI

`hardhat/` 변경이 main에 푸시되거나 PR이 열리면 GitHub Actions가 린트·컴파일·테스트를 돌린다 ([.github/workflows/contracts.yml](.github/workflows/contracts.yml)).
