# 한나루 (Hannaru)

[![CI](https://github.com/Edwardd-stack/Hannaru/actions/workflows/ci.yml/badge.svg)](https://github.com/Edwardd-stack/Hannaru/actions/workflows/ci.yml)

여러 제조사의 항만·물류 로봇을 한 화면에서 관제하는 플랫폼입니다. **현재 모든 로봇과 야드는 시뮬레이션입니다.**

![임무를 수행 중인 로봇이 보이는 시뮬레이션 야드를 관제탑에서 내려다본 실시간 지도](docs/images/live-map.jpg)

현재 단계: **1a 관제 핵심 기능 개발 중.** 로그인한 운영자가 임무를 만들어 배정하면, 로봇이 VDA 5050 주문을 받아 화물을 옮기고 그 과정이 지도에 실시간으로 보입니다. 수행 중인 임무를 취소할 수 있고, 로봇이 응답하지 않으면 알람이 표시됩니다. 모든 명령은 실행자, 시간, 결과와 함께 기록되고, 끝난 임무는 모든 상태 변경과 함께 다시 찾아볼 수 있습니다. 시뮬레이션 로봇 10대가 한 지도에서 동시에 임무를 수행하며, 다음 작업은 데모 영상과 README 정리입니다.
자세한 상태는 [docs/STATE.md](docs/STATE.md), 계획은 [docs/ROADMAP.md](docs/ROADMAP.md)에 있습니다.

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
| `docs/` | 현재 상태, 기술적 의사결정, 로드맵, 부하 측정 |

## 신경 쓴 부분

- 로봇 메시지는 모두 공식 스키마로 검사하고, 중복되거나 늦게 도착한 메시지는 SQL `UPDATE` 조건 하나로 걸러 냅니다.
- 로봇이 갑자기 꺼지면 MQTT Last Will로 "연결 끊김"을 표시합니다.
- 브라우저는 다시 연결될 때마다 현장(Room)에 먼저 참여한 뒤 전체 상태를 불러오므로, 그 사이의 변경을 놓치지 않습니다.
- 로그인 토큰은 스크립트가 읽을 수 없는 쿠키에 두고, 역할과 현장 권한은 요청마다 DB에서 확인합니다. 권한이 없는 현장은 GraphQL과 Socket.IO 모두에서 볼 수 없습니다.
- 두 운영자가 동시에 배정해도 임무 하나에 로봇 하나, 로봇 하나에 임무 하나만 배정됩니다. 조건부 `UPDATE`와 부분 유니크 인덱스로 DB가 보장하고, 동시 요청 10개를 보내는 테스트로 확인합니다.
- 주문을 보냈다고 임무가 진행되지는 않습니다. 로봇이 스스로 보고한 상태만 임무를 수락, 완료, 실패로 바꾸고, 실패하면 이유를 함께 보여 줍니다.
- 취소도 같은 원칙을 따릅니다. 로봇에 `cancelOrder`를 보내고, 로봇이 정지했다고 보고해야 임무가 취소됩니다. 그 전까지 로봇은 다른 임무를 받지 않습니다.
- 로봇이 10초 안에 주문을 수락하지 않거나 임무 중 60초 동안 보고가 없으면 임무를 실패로 처리하고 알람을 띄웁니다. 보고가 없다고 로봇이 멈춘 것은 아니므로, 돌아온 로봇이 종료된 임무를 계속 수행하고 있으면 자동으로 `cancelOrder`를 보냅니다.
- 명령은 실행 전에 먼저 기록하고, 끝나면 결과를 채웁니다. 거절된 명령도 남으며, 기록할 수 없는 명령은 실행하지 않습니다. 끝난 기록은 DB 트리거가 수정과 삭제를 막습니다.
- 임무의 상태 변경은 DB 트리거가 같은 트랜잭션에서 이력으로 남깁니다. 어떤 경로로 바뀌어도 빠지지 않고, 전송에 실패해 취소된 배정은 흔적을 남기지 않습니다.
- 로봇 10대가 쉬지 않고 임무를 수행하는 동안 부하를 측정했습니다. 60초 동안 유실된 보고는 없었고, 95%가 브로커에서 클라이언트까지 7ms 안에 도착했습니다. 노트북 한 대에서 잰 값이며, 한계(125대까지 정상, 150대부터 지연)와 추정 원인은 [docs/LOAD.md](docs/LOAD.md)에 적었습니다.
- 지도는 3D 라이브러리 없이 SVG로 그립니다. 현장의 지도 데이터를 관제탑에서 내려다본 원근 화면으로 변환하므로 새 현장도 같은 코드로 그려집니다. 배와 크레인, 컨테이너 수는 배경 그림이며 실제 데이터가 아닙니다.
- 테스트는 실제 PostgreSQL, Mosquitto, 시뮬레이터 컨테이너로 전체 흐름을 확인합니다.
- GitHub Actions는 Push마다 모든 테스트를 실행합니다. Playwright가 빌드된 API와 웹을 Chrome에서 열어, 운영자가 로그인해 임무를 배정하고 로봇이 완료할 때까지의 흐름을 확인합니다.

이유와 다른 선택지는 [docs/DECISIONS.md](docs/DECISIONS.md)에 정리했습니다.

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
docker build --target test --build-context contracts=contracts/vda5050 services/robot-simulator
```

## 참고

- MQTT 사용자 인증이 아직 없어 모든 포트는 `127.0.0.1`에서만 열립니다.
- 비상 정지와 충돌 방지는 로봇과 현장 제어기의 역할이며, 이 플랫폼이 대신하지 않습니다.
- 개발 과정에서 AI 코딩 도구를 사용했습니다.
