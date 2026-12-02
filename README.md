# 찍히면 안돼! (Don't Get Caught!)

교실 전자칠판(마스터 화면)과 술래의 스마트폰(1대 전용 카메라 단말기)을 실시간으로 연결해 진행하는 **교실용 실시간 술래잡기 카메라 게임 웹 애플리케이션**입니다.

---

## 주요 기능

- **실시간 마스터-모바일 동기화 (`Express + Socket.io`)**
  - 전자칠판(`/`)에 대형 QR 코드 생성 및 **단 1대의 술래 스마트폰(`/camera?room=XXXX`)만 연결 허용** (추가 접속 자동 차단)
  - 영구 DB 없이 서버 메모리(RAM)에만 현재 라운드 사진 임시 보관 → 새 라운드 시작 또는 게임 종료 시 서버/클라이언트 메모리 즉시 완전 삭제(GC 유도)
- **교실 전자칠판 마스터 화면 (`100vw x 100vh` 풀스크린 고정, 스크롤 없음)**
  - 라운드 제한 시간 10초 단위 증감 (기본 30초), 3초 카운트다운 + Web Audio API 내장 긴장감 BGM 신디사이저 (외부 오디오 링크 의존 없음)
  - 라운드 종료 직후 여학생 캐릭터의 역동적 3-포즈(웅크려 찍기 · 점프하며 찍기 · 앉아서 찍기) SVG/CSS 루프 애니메이션 로딩 화면
  - 풀스크린 결과 갤러리: 키보드 좌/우 화살표 & 화면 화살표 슬라이드, 원하는 영역 클릭 확대 및 마우스 탐색, 우측 상단 '게임 종료' 및 하단 '다음 라운드 진행' 버튼
- **술래 스마트폰 카메라 단말기 (세로 모드 Portrait 고정)**
  - 접속 즉시 `Screen Wake Lock API` 활성화로 화면 꺼짐 방지
  - 후면 카메라(`facingMode: 'environment'`), 높은 프레임레이트(`frameRate: { ideal: 60, min: 30 }`)로 모션 블러 최소화
  - **셔터 딜레이 0초**: 촬영 시 네트워크 전송 없이 로컬 메모리 `<canvas>` 배열에 즉시 캡처 (셔터음 + 화이트 플래시 피드백, 최대 20장)
  - 라운드 종료 시 일괄 리사이징(최대 너비 1024px) 및 JPEG 압축(품질 0.8) 후 Socket.io로 한 번에 전송
- **브라우저 내 AI 전신 보조 판정 (`MediaPipe Pose Landmarker`)**
  - 다중 인물 감지(`numPoses: 10`), 교실 노이즈 오인식 방지 임계값(`minPoseDetectionConfidence: 0.65`, `minPosePresenceConfidence: 0.65`)
  - 각 인물의 **머리(코/눈)**와 **하체 끝단(발목/발뒤꿈치)** 관절이 모두 신뢰도 0.6 이상으로 화면 내부에 존재할 때 '전신 감지됨'으로 판별
  - 뼈대(Skeleton) 오버레이 토글(버튼 또는 `S` 키) 및 상단 판정 배지 표시

---

## 로컬 실행 방법

```bash
# 1. 루트(서버) 의존성 설치
npm install

# 2. 클라이언트 의존성 설치 및 프로덕션 빌드
npm run build

# 3. 서버 실행 (http://localhost:3000)
npm start
```

개발 모드로 따로 띄우고 싶을 때:
```bash
# 터미널 1 (백엔드 서버: 포트 3000)
npm run dev:server

# 터미널 2 (Vite 프론트엔드: 포트 5173, /socket.io 자동 프록시)
npm run dev:client
```

---

## GitHub 연동 및 Render.com 배포 가이드

모바일 브라우저에서 카메라(`getUserMedia`)와 `Screen Wake Lock` API를 안정적으로 사용하려면 **HTTPS** 환경이 필수입니다. Render.com은 기본 HTTPS를 무료로 제공합니다.

1. 이 프로젝트를 GitHub 저장소에 Push합니다.
2. [Render.com](https://render.com) 대시보드에서 **New + → Blueprint** (또는 **Web Service**)를 선택하고 GitHub 저장소를 연결합니다.
3. 저장소 루트의 `render.yaml`을 자동 인식하며, 수동 Web Service로 설정할 경우 아래 값을 입력합니다:
   - **Runtime**: `Node`
   - **Plan**: `Free`
   - **Build Command**: `npm install && npm run build`
   - **Start Command**: `npm start`
4. 배포 완료 후 발급된 `https://<서비스명>.onrender.com` 주소로 교실 전자칠판에서 접속하고, 화면의 QR 코드를 술래 스마트폰으로 스캔하면 바로 게임을 시작할 수 있습니다.
