# 한나루 (Hannaru)

[![CI](https://github.com/Edwardd-stack/Hannaru/actions/workflows/ci.yml/badge.svg)](https://github.com/Edwardd-stack/Hannaru/actions/workflows/ci.yml)

여러 제조사의 항만·물류 로봇을 한 화면에서 관제하는 플랫폼입니다. 개인 프로젝트이며, **모든 로봇과 야드는 시뮬레이션입니다.**

**[▶ 라이브 데모: hannaru.duckdns.org](https://hannaru.duckdns.org)** · "데모 계정으로 둘러보기"를 누르면 가입 없이 바로 사용할 수 있습니다. 방문자가 함께 쓰는 화면이며, 데이터는 매일 새벽 4시에 초기화됩니다.

**[📋 개발 계획과 작업 기록 (Notion)](https://impossible-archduke-b94.notion.site/Hannaru-Project-445c6228918a811795f6eb35af76d3e1)** · 단계별 작업, 기술적 의사결정, 트러블슈팅을 정리했습니다.

[![운영 화면: 임무를 배정받은 로봇 세 대가 시뮬레이션 야드에서 화물을 옮기는 모습](docs/images/demo.webp)](docs/images/demo.mp4?raw=true)

**[▶ 전체 데모 영상 내려받기 (MP4, 1분 51초, 2.4MB)](docs/images/demo.mp4?raw=true)** · 로그인부터 임무 완료, 로봇 무응답과 알람, 이력 조회까지 한 번에 촬영했습니다. 로봇 속도는 기본값의 3배(6 m/s)입니다.

## 무엇을 하나요

- **실시간 지도**: 로봇 10대의 위치, 배터리, 연결 상태를 보여 줍니다.
- **임무**: 만들고, 배정하고, 취소합니다. 로봇은 VDA 5050 주문을 받아 화물을 옮깁니다.
- **알람**: 로봇이 응답하지 않으면 임무를 실패로 처리하고 화면에 알립니다.
- **이력과 명령 기록**: 임무의 모든 상태 변경과, 누가 언제 어떤 명령을 내렸는지 찾아볼 수 있습니다.
- **권한**: 운영자, 현장 관리자, 시스템 관리자. 권한이 있는 현장만 볼 수 있습니다.

1a 단계(관제 핵심)를 마쳤고, 다음은 1b 단계(협업)입니다. [현재 상태와 한계](docs/STATE.md) · [로드맵](docs/ROADMAP.md)

## 구조

```mermaid
flowchart LR
  R[로봇 시뮬레이터<br/>Python] <-->|MQTT · VDA 5050| M[Mosquitto]
  M <--> A[NestJS API]
  A --> D[(PostgreSQL)]
  A -->|Socket.IO| W[Next.js 지도]
  W -->|GraphQL| A
```

| 폴더 | 내용 |
|---|---|
| `backend/` | NestJS 12, TypeORM, GraphQL, Socket.IO, MQTT |
| `frontend/` | Next.js 16 (Pages Router), Apollo Client, MUI, SCSS, 한국어·영어 |
| `services/robot-simulator/` | Python 로봇 시뮬레이터 |
| `contracts/vda5050/` | VDA 5050 3.0.1 공식 JSON 스키마 |
| `infra/production/` | 서버 한 대에 배포하기 위한 Caddy, Mosquitto 설정과 점검 스크립트 |
| `docs/` | 현재 상태, 기술적 의사결정, 로드맵, 부하 측정, 배포 |

## 해결한 문제

### 명령을 보냈다고 로봇이 실행한 것은 아니다

로봇이 스스로 보고한 상태만 임무를 수락, 완료, 실패로 바꿉니다. 취소도 로봇이 정지했다고 보고해야 끝나며, 그 전까지 로봇은 다른 임무를 받지 않습니다.

```mermaid
sequenceDiagram
  actor 운영자
  participant API as NestJS API
  participant 로봇
  운영자->>API: 임무 배정
  API->>로봇: 주문 (order)
  Note over API: 로봇 응답 대기
  로봇-->>API: 상태 보고 (state): 주문 수락
  Note over API: 수행 중
  로봇-->>API: 상태 보고 (state): 작업 완료
  Note over API: 완료
```

### 로봇이 응답하지 않는다

![로봇이 응답하지 않아 알람이 뜨고 연결이 끊긴 로봇이 빨간색으로 표시된 화면](docs/images/alarm.jpg)

- 10초 안에 주문을 수락하지 않거나 임무 중 60초 동안 보고가 없으면 임무를 실패로 처리하고 알람을 띄웁니다.
- 연결이 끊기면 MQTT Last Will로 "연결 끊김"을 표시합니다.
- 보고가 없다고 로봇이 멈춘 것은 아닙니다. 돌아온 로봇이 이미 끝난 임무를 수행하고 있으면 자동으로 `cancelOrder`를 보냅니다.

### 두 운영자가 동시에 배정한다

임무 하나에 로봇 하나, 로봇 하나에 임무 하나만 배정됩니다. 조건부 `UPDATE`와 부분 유니크 인덱스로 DB가 보장하고, 동시 요청 10개를 보내는 테스트로 확인합니다.

### 메시지가 중복되거나 늦게 도착한다

모든 로봇 메시지를 공식 스키마로 검사하고, 중복되거나 늦은 메시지는 SQL `UPDATE` 조건 하나로 걸러 냅니다. 브라우저는 다시 연결될 때마다 현장(Room)에 먼저 참여한 뒤 전체 상태를 불러오므로 그 사이의 변경을 놓치지 않습니다.

### 기록을 믿을 수 있어야 한다

- 명령은 실행 전에 먼저 기록하고 끝나면 결과를 채웁니다. 거절된 명령도 남으며, 끝난 기록은 DB 트리거가 수정과 삭제를 막습니다.
- 임무의 상태 변경은 DB 트리거가 같은 트랜잭션에서 이력으로 남기므로, 어떤 경로로 바뀌어도 빠지지 않습니다.

### 권한이 없으면 볼 수 없어야 한다

로그인 토큰은 스크립트가 읽을 수 없는 쿠키에 둡니다. 역할과 현장 권한은 GraphQL 요청과 Socket.IO 현장 참여마다 DB에서 확인합니다.

### 외부에 공개해도 안전해야 한다

- 서버에서는 Caddy(HTTPS)만 외부에 열리고, DB와 MQTT는 Docker 내부 네트워크에만 있습니다.
- 로봇마다 MQTT 계정이 따로 있어 자기 토픽만 사용할 수 있습니다. 다른 로봇인 척 보고할 수 없습니다.
- 한 주소에서 로그인에 10번 실패하면 15분 동안 차단하고, 권한을 잃은 사용자의 실시간 연결은 30초 안에 끊습니다.

각 결정의 이유와 다른 선택지는 [docs/DECISIONS.md](docs/DECISIONS.md)에 정리했습니다.

## 확인한 결과

| 확인 | 결과 |
|---|---|
| Backend E2E (실제 PostgreSQL, Mosquitto, 시뮬레이터) | 54개 |
| 시뮬레이터 pytest | 15개 |
| Frontend Vitest | 10개 |
| 브라우저 테스트 (Playwright, 빌드된 API와 웹) | 2개 |
| 운영 구성 (HTTPS, MQTT 권한, 로그인 제한, 데모 방문) | 점검 스크립트와 브라우저 테스트 1개 |
| 부하: 로봇 10대, 60초 | 유실 0건, 95%가 브로커에서 클라이언트까지 7ms 안에 도착 |
| 부하 한계 | 125대까지 정상, 150대부터 약 3초 지연 |

GitHub Actions가 Push마다 모든 테스트를 실행합니다. 부하는 노트북 한 대에서 잰 값이며 자세한 내용은 [docs/LOAD.md](docs/LOAD.md)에 있습니다.

## 실행

Docker와 Node.js 22 이상이 필요합니다. `.env`의 비밀번호와 `JWT_SECRET`(32자 이상)은 먼저 바꿔 주세요.

```bash
cp .env.example .env
docker compose up -d --wait
npm --prefix backend ci
npm --prefix frontend ci
```

터미널 두 개에서 각각 실행합니다.

```bash
npm --prefix backend run start:dev
npm --prefix frontend run dev
```

API가 처음 시작되면 테이블이 만들어집니다. 그다음 데모 데이터를 넣고 로봇 10대를 켭니다.

```bash
npm --prefix backend run seed
docker compose --profile sim up -d --build robot-simulator
```

http://localhost:3000 에서 로그인하면 지도를 볼 수 있습니다. 비밀번호는 `.env`의 `DEMO_PASSWORD`입니다.

| 아이디 | 역할 | 볼 수 있는 현장 |
|---|---|---|
| `admin` | 시스템 관리자 | 전체 |
| `manager` | 현장 관리자 | 야드 A, 창고 B |
| `operator` | 운영자 | 야드 A |

## 테스트

```bash
npm --prefix backend run test:e2e
npm --prefix frontend test
npm --prefix frontend run test:browser   # Google Chrome 필요, 개발용 API와 웹을 먼저 끕니다
npm --prefix backend run load   # 부하 측정: 개발용 API와 시뮬레이터를 먼저 끕니다
npm --prefix frontend run demo:video   # 데모 영상 다시 촬영: ffmpeg 필요, 개발용 API와 웹을 먼저 끕니다
docker build --target test --build-context contracts=contracts/vda5050 services/robot-simulator
```

## 참고

- 지도의 배와 크레인, 컨테이너 수는 배경 그림이며 실제 데이터가 아닙니다.
- 로봇끼리 서로 통과합니다. 구간 예약과 충돌 회피는 이후 단계(1c)에서 만듭니다.
- 개발용 MQTT에는 사용자 인증이 없어 모든 포트가 `127.0.0.1`에서만 열립니다. 서버 구성은 [docs/DEPLOY.md](docs/DEPLOY.md)를 보세요.
- 비상 정지와 충돌 방지는 로봇과 현장 제어기의 역할이며, 이 플랫폼이 대신하지 않습니다.
- 개발 과정에서 AI 코딩 도구를 사용했습니다.
