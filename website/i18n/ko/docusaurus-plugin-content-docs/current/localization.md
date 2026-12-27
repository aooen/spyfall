# 언어 추가하기

같은 방에 있는 참여자끼리도 서로 다른 언어를 쓸 수 있습니다. 장소 ID와 직업 순서는 모든 언어에서 같습니다.

## 표시 언어 선택

1. 이름 입력 화면에서 직접 선택한 언어를 우선합니다. 브라우저가 사이트별로 이 선택을 기억합니다.
2. 처음 방문하면 서버가 브라우저의 `Accept-Language`와 언어별 선호도를 확인합니다. 예를 들어 `ko-KR`은 `ko`로도 인식합니다.
3. 지원하는 언어를 찾지 못했을 때만 `PUBLIC_DEFAULT_LOCALE`을 적용합니다. 기본값은 `en`입니다.

기본 언어를 바꾸려면 프로젝트 루트의 `.env`에 `PUBLIC_DEFAULT_LOCALE=ko`를 넣고 `bun run build` 또는 `docker compose up -d --build --wait`로 다시 빌드하세요. Bun으로 직접 실행할 때는 서버를 재시작하세요. 영어를 선호하는 브라우저에서는 여전히 영어로 열립니다. `PUBLIC_`으로 시작하는 변수는 브라우저 번들에 포함될 수 있으므로 비밀 키에 이 접두사를 쓰지 마세요.

## JSON 파일 번역

프랑스어를 예로 들어 보겠습니다. 영어 파일 두 개를 소문자 언어 코드로 복사하세요.

```sh
cp locales/en.json locales/fr.json
cp assets/en.json assets/fr.json
```

- `locales/fr.json`의 `languageName`을 `Français`로 바꾸고 값만 번역하세요. 키와 `{count}`, `{label}` 같은 치환 변수는 유지합니다.
- `assets/fr.json`에서 장소의 `name`과 `jobs` 항목을 번역하세요. 52개 장소의 ID와 순서, 직업의 개수와 중복 항목, 순서가 같아야 같은 카드가 표시됩니다. [Adriano의 Spyfall 저장소](https://github.com/adrianocola/spyfall)에서 가져온 자료의 [원본 MIT 고지](https://github.com/aooen/spyfall/blob/master/assets/LICENSE-spyfall.txt)를 유지하세요.
- `bun run build`를 실행하면 파일을 검증하고 `locales/index.ts`를 자동 생성합니다. 이 파일은 직접 수정하지 않고 새 번역과 함께 제출하세요.
- 서버를 재시작한 뒤 이름 입력 화면에서 언어를 바꾸고 한 판을 진행해 보세요. 휴대폰에서 긴 문구가 잘 보이는지, 새 브라우저 프로필에서 자동 감지가 되는지도 확인하세요.

이 Docusaurus 문서의 언어 전환과 번역은 게임 JSON과 별개입니다.
