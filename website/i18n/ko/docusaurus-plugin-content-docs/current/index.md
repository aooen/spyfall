# 빠른 시작

3명 이상이면 시작할 수 있으며 인원 상한은 없습니다. 아래 명령은 Bun 1.4.5 기준입니다. 의존성 버전은 `bun.lock`으로 관리합니다.

```sh
bun install --frozen-lockfile
bun run build
bun start
```

[http://localhost:3000/](http://localhost:3000/)에서 이름을 정하고 방을 만드세요. 같은 네트워크의 친구는 `localhost` 대신 서버 PC의 LAN 주소를 입력해야 합니다. 한 PC에서 여러 명으로 테스트하려면 사이트 저장소가 서로 분리된 브라우저 프로필을 사용하세요.

직접 실행할 때도 `BASE_PATH`가 적용됩니다. `HOST`, `PORT`, `DB_PATH`의 기본값은 각각 `0.0.0.0`, `3000`, `data/spyfall.sqlite`입니다. `bun run dev`는 화면을 빌드하고 서버 변경을 감시합니다. 프런트엔드를 수정했다면 다시 빌드하고 서버를 재시작하세요.

- [게임 방법](./gameplay.md)에서 바보 역할과 투표 규칙을 확인하세요.
- [AI 참가자 연결](./mcp.md)에서 MCP로 참가하는 방법을 살펴보세요.
- [배포 안내](./deployment.md)에서 Docker와 리버스 프록시를 설정하세요.
- [다국어 지원](./localization.md)에서 JSON 파일로 언어를 추가하는 방법을 확인하세요.

## 문서 빌드와 검증

앱을 로컬에서 실행할 때는 Bun만 필요합니다. 이 문서를 함께 제공하려면 Node.js 22 이상을 설치하고 저장소 루트에서 `bun run docs:build`를 실행한 뒤 서버를 재시작하세요. 영어는 `/docs/`, 한국어는 `/docs/ko/`에서 볼 수 있습니다. 하위 경로에 설치했다면 앞에 `BASE_PATH`를 붙입니다. Docker 이미지는 문서를 포함합니다.

```sh
bun lint
bun fmt
bun run check
bun test
```

## 소스 구성

| 경로                                                                                                                                                                                    | 역할                                                     |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| [`client/`](https://github.com/aooen/spyfall/tree/master/client/)                                                                                                                       | Svelte 화면, 모바일 동기화, 개인 메모                    |
| [`server/engine.ts`](https://github.com/aooen/spyfall/blob/master/server/engine.ts)                                                                                                     | 역할 배정, 단계 전환, 투표와 판정, 개인별 공개 정보      |
| [`server/app.ts`](https://github.com/aooen/spyfall/blob/master/server/app.ts)                                                                                                           | Hono API, SQLite 트랜잭션, 중복 요청 처리와 롱 폴링      |
| [`shared.ts`](https://github.com/aooen/spyfall/blob/master/shared.ts)                                                                                                                   | 서버와 클라이언트가 공유하는 타입과 장소 목록            |
| [`scripts/build.ts`](https://github.com/aooen/spyfall/blob/master/scripts/build.ts)                                                                                                     | Bun 기반 Svelte 컴파일과 Tailwind CSS 빌드               |
| [`server/engine.test.ts`](https://github.com/aooen/spyfall/blob/master/server/engine.test.ts) · [`tests/http.test.ts`](https://github.com/aooen/spyfall/blob/master/tests/http.test.ts) | 게임 규칙, 권한, 13인·20인 진행, 재시작과 지연 요청 검증 |
| [`tests/screens.test.ts`](https://github.com/aooen/spyfall/blob/master/tests/screens.test.ts)                                                                                           | 역할 안내, 메모, 비공개 투표와 결과 화면 검증            |
