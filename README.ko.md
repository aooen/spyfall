# 스파이폴

[English](README.md) · [문서](https://ro.me.kr/spy/docs/ko/) · [게임 방법](https://ro.me.kr/spy/docs/ko/gameplay/) · [개발 프롬프트](PROMPTS.ko.md)

직접 서버를 열어 함께 즐기는 추리 게임입니다. **3명부터 시작할 수 있고 인원 상한은 없습니다.** 각자 휴대폰으로 카드를 확인하고, 서로 질문을 주고받은 뒤 스파이를 지목하세요. 스파이에게 정답을 들키지 않고도 내가 장소를 안다는 걸 증명할 수 있을까요?

|                       대기실                       |                     개인 역할 카드                      |                     익명 투표                     |
| :------------------------------------------------: | :-----------------------------------------------------: | :-----------------------------------------------: |
| ![방 설정과 참여자 목록](screenshots/ko/lobby.png) | ![본인만 볼 수 있는 역할 카드](screenshots/ko/card.png) | ![투표 후보와 참여 현황](screenshots/ko/vote.png) |

- **모바일 최적화** — 회원가입 없이 휴대폰 브라우저에서 참여하세요. 혼자만 볼 수 있는 메모를 남기고, 화면이 꺼졌다가 켜져도 같은 자리로 돌아올 수 있습니다.
- **바보 역할** — 바보는 그럴듯한 시민 카드를 받지만 장소가 다릅니다. 스파이와 바보를 함께 넣거나 스파이 대신 바보만 넣을 수 있습니다.
- **AI 참가자** — [MCP 서버](https://ro.me.kr/spy/docs/ko/mcp/)를 켜면 AI도 자기 카드를 확인하고 투표하거나 장소를 추측할 수 있습니다. 방장은 사람이 맡습니다.
- **한국어와 영어** — 각자 이름 입력 화면에서 언어를 바꿀 수 있습니다. 처음 접속하면 브라우저의 언어 설정을 따릅니다. 지원하는 언어가 없으면 기본적으로 영어로 표시합니다.

## 빠른 시작

[Bun](https://bun.sh/)을 설치한 뒤 아래 명령을 실행하세요. Bun 1.4.5에서 확인했습니다.

```sh
git clone https://github.com/aooen/spyfall.git
cd spyfall
bun install --frozen-lockfile
bun run build
bun start
```

[localhost:3000](http://localhost:3000/)에서 이름을 입력하고 방을 만드세요. **PC 한 대로 체험하려면** 브라우저 프로필 두 개를 더 열어 각각 다른 이름으로 같은 방에 들어가세요. 같은 프로필의 탭끼리는 참여 정보를 공유합니다. 대기실에 세 명이 모이면 게임을 시작할 수 있습니다.

친구들과 함께라면 같은 와이파이에 연결한 휴대폰에서 `http://<PC의 내부 IP 주소>:3000/`으로 접속하세요. 게임이 끝날 때까지 서버를 켜 두세요.

## 운영과 개발

Bun과 Hono로 만든 서버 하나가 Svelte 화면과 게임 API를 함께 제공합니다. 방과 게임 진행 상태는 SQLite에 저장합니다. 로컬에서 바로 실행할 때는 설정 파일이 필요 없습니다.

- [배포 안내](https://ro.me.kr/spy/docs/ko/deployment/)에서 Docker Compose, HTTPS, 데이터 보관과 `BASE_PATH` 설정 방법을 확인하세요. 환경변수 예시는 [.env.example](.env.example)에 있습니다.
- [AI 참가자 연결](https://ro.me.kr/spy/docs/ko/mcp/)에서 `MCP_ENABLED=true` 설정, 접근 제한과 Streamable HTTP 클라이언트 연결 방법을 확인하세요.
- [다국어 지원](https://ro.me.kr/spy/docs/ko/localization/)에서 JSON 파일을 복사해 언어를 추가하고 빌드 시 `PUBLIC_DEFAULT_LOCALE`로 기본 언어를 바꾸는 방법을 확인하세요.

코드를 수정하면 `bun lint`, `bun fmt`, `bun run check`, `bun test`를 실행하세요. Docusaurus 문서도 로컬에서 보려면 Node.js 22 이상을 설치하고 `bun run docs:build`를 실행한 뒤 서버를 시작하거나 재시작하세요. 기본 설정에서는 [localhost:3000/docs/ko/](http://localhost:3000/docs/ko/)에서 볼 수 있습니다.

## 라이선스와 자료 출처

이 저장소의 코드와 문서는 [MIT 라이선스](LICENSE)를 따르며, 아래와 같은 외부 자료와 서드파티 종속성은 각자의 라이선스를 따릅니다.

[assets/](assets/)의 장소와 직업 자료는 [adrianocola/spyfall](https://github.com/adrianocola/spyfall)에서 가져왔습니다. 원본 자료의 저작권자는 Adriano(© 2014)이며 [원본 MIT 라이선스 고지](assets/LICENSE-spyfall.txt)를 유지합니다. [한국어 목록](assets/ko.json)은 원본의 한국어 자료를 정리한 것입니다. [영어 목록](assets/en.json)은 언어가 달라도 카드의 장소와 직업이 일치하도록 한국어 목록의 장소 52곳과 직업 439개를 순서대로 번역했습니다.

이 프로젝트는 보드게임 _Spyfall_(Alexandr Ushan / Hobby World)에서 영감을 받아 만든 비공식·비상업적 오픈소스 프로젝트로, 원작자 및 출판사와 아무런 관련이 없습니다. 미국 등 각 관할권에 등록된 상표권을 존중하며, 저장소 이름 `spyfall`은 단순 코드명입니다. 권리자의 요청이 있을 경우 프로젝트 명칭은 언제든 변경할 수 있습니다.
