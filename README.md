# 블루마블 온라인

설치 없이 2–4명이 각자 기기에서 함께하는 교실용 보드게임입니다. GitHub Pages가 화면을 제공하고, Firebase Realtime Database가 방과 게임 진행을 연결합니다.

배포 예정 주소: https://iooi303648-bot.github.io/bluemarble/

첫 적용은 PR 병합 후 **Settings → Pages → main /docs**를 선택합니다. 수업이 끝난 뒤 적용해 주세요.

- [선생님 안내와 배포 순서](CLASSROOM_GUIDE.txt)
- [자동 검사와 실제 접속 검사 결과](TEST_RESULTS.txt)

## 로컬 실행

Node.js 22 이상을 사용합니다. 추가 패키지 설치는 필요하지 않습니다.

```sh
npm run dev
npm test
npm run simulate
npm run build
node --test tests/build.test.mjs
```

`dist/`는 화면과 게임 소스, `docs/`는 Pages 배포 파일입니다. 빌드마다 고유한 파일 주소를 만들어 옛 파일이 섞이지 않게 합니다. 기존 Node 서버 파일과 `npm start` 명령도 보존했습니다.

실제 Firebase 두 세션 연결·복귀·시간 초과를 확인했고, 5,000판 자동 검사를 통과했습니다. 실제 학교 기기와 Chrome–Edge 조합은 아직 확인하지 못했습니다.

현재 Firebase 프로젝트의 기존 공개 읽기·쓰기 규칙을 사용합니다. 게임에 비밀 손패나 미리 저장하는 다음 주사위는 없지만, 직접 데이터베이스를 조작하는 요청을 막는 서버 인증 구조는 제공하지 않습니다. 자세한 범위는 검사 결과와 선생님 안내를 확인해 주세요.
