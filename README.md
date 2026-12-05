# 📕 김작가 AI 전자책 생성기 (웹 시범판)

주제 찾기부터 표지·조판·완성 파일까지, **8단계**로 전자책 한 권을 만드는 웹 앱입니다.
설치 없이 브라우저에서 바로 쓰며, 만든 원고는 이 브라우저(localStorage)에만 저장됩니다.

- 라이브: https://kimjongyeop-kimjakga-ai.vercel.app
- 제작: 김종엽 변호사

## 8단계

| 단계 | 내용 |
| --- | --- |
| 1. 주제 정하기 | **10개 탭 100개 분야**(법률 · AI·일 · 돈·커리어 · 부동산·세무·노무 · 창업·마케팅·콘텐츠 · 교육·학습·시험 · 건강·의학·웰니스 · IT·데이터·자동화 · 글쓰기·출판·브랜딩 · 삶, 각 10개) → 독자의 문제 → 나의 자리 → 저자 이력(음성 입력) → 후보 10·18·24개 → 기획 메모를 보고 선택 |
| 2. 근거 모으기 | 유튜브 댓글·전 세계 논문 토글, 깊이(가볍게/보통/깊게), **내 자료 파일 직접 첨부**(텍스트·PDF·한글 hwp/hwpx·워드·엑셀, 끌어다 놓기) 또는 붙여넣기 → 통합 인사이트 리포트 |
| 3. 목차 짜기 | 책 규모(실용 7장 · 단행본 15장 · 전문서 22장) 고르기 → 나를 먼저 인터뷰(최대 8문항) → 프롤로그·PART·에필로그 목차 → 자연어로 순서·제목·삭제 수정 |
| 4. 초고 집필 | 한 장 먼저(말투 확인) / 전부 쓰기, 장별 진행 상태, 직접 편집, 내 글·내 원고 반영(원고 파일 첨부) |
| 5. 퇴고·문체 | 친근한 대화체 / 전문가 신뢰체 / 실전 워크북체, 가독성 다듬기, 요약 박스 |
| 6. 표지 | 제목·부제·저자·배지 + 6가지 표지 스타일 실시간 미리보기 |
| 7. 본문 조판 | 판형(A4/B5/전자책 6:9), 글꼴, 여백, 포인트 컬러, 줄 간격 |
| 8. 출간 파일 | PDF 파일 내려받기(인쇄 대화상자 없이 실제 `.pdf` 생성·저장 · 휴대폰 대웅), PC용 인쇄, `.md` / `.html` / `.txt` 내려받기 |

그 밖에 **판매 페이지**(판매 카피·FAQ 생성)와 **실습 자료**(워크시트·체크리스트·보너스 부록) 메뉴가 있습니다.

## AI 엔진

- **기본 엔진(기본)**: API 키 없이도 8단계를 끝까지 완주합니다. 분야별 자료은행과 문장 엔진으로 목차·원고·상세페이지를 만듭니다. 원고는 장마다 1,200자 안팎으로 생성됩니다.
- **내 API 키 모드**: `AI 연결 설정`에서 **Gemini / Claude(Anthropic) / OpenAI** 키를 넣으면 브라우저에서 해당 API를 직접 호출해 실시간 생성합니다.
  - 키는 `localStorage`에만 저장되고 별도 서버로 전송되지 않습니다.
  - Anthropic은 브라우저 직접 호출(CORS 허용)이 필요합니다.
- **구독 웹 연동 모드 (API 키 불필요)**: 이미 쓰고 있는 **Claude(claude.ai) · ChatGPT · Gemini 웹 구독**을 그대로 씁니다.
  - 단계마다 앱이 지금 단계의 지시문(저자 프로필·법률 규칙·2단계 첨부 자료·앞 단계 문맥)을 모두 조립해 **프롬프트를 복사**해 주고, 서비스 웹을 새 창으로 엽니다.
  - 웹에서 받은 답변을 붙여넣으면 JSON 단계는 자동으로 읽어 반영하고(코드 블록·앞뒤 설명·쉼표 실수까지 너그럽게), 장 본문·퇴고는 `[근거 확인 필요]` 표기 등 기존 후처리를 그대로 적용합니다.
  - 4단계 장별 개요·초고, 5단계 다듬기·문체 교정은 장 목록에서 차례로 받아 넣습니다.
  - 전용 코드 인증(`ensureSession`)은 이 모드에서도 동일하게 적용됩니다.


## 전용 코드 · 관리자 승인제

첫 화면은 누구나 볼 수 있고, **전자책 작성(1~8단계)은 승인받은 전용 코드로만** 들어갑니다.

| 주소 | 내용 | 공개 여부 |
| --- | --- | --- |
| `/welcome.html` | 소개·8단계·대주제·분야·이용 안내(시범 운영)·전용 코드 입력 | 누구나 |
| `/gate.html` | 전용 코드 입력 | 누구나 |
| `/admin.html` | 관리자(비밀번호 로그인) — 신청 승인/보류/삭제, 코드 발급·중지·삭제·기록 | 누구나(비밀번호 필요) |
| `/guide.html` | 사용설명서(8단계·AI 연결 3가지·FAQ·문제 해결) + PDF 내려받기 | 누구나 |
| `/` | 작성 화면(Vite 앱) | 전용 코드 세션만 |

- 잠금은 `middleware.js`가 맡습니다. 서명된 세션 쿠키(`kg_s`, HMAC-SHA256)가 없거나, 코드가 중지·만료면 `/`와 `/assets/*`를 내주지 않고 `/welcome.html`·`/gate.html`로 보냅니다.
- 코드를 중지하면 미들웨어가 저장소를 15초 캐시로 다시 읽고(`GATE_CACHE_MS`), 앱도 열 때·탭 복귀 때·AI 호출 직전에 `/api/session`으로 다시 확인해 바로 막힙니다.
- 저장소는 Vercel Blob의 JSON 한 개(코드·신청·기록)입니다. `BLOB_PATH_SECRET`이 경로에 들어가 주소를 추측할 수 없습니다.
- 신청이 들어오면 승인 한 번으로 코드가 자동 발급되고, 관리자 화면에서 메일 문구가 채워진 `메일 쓰기` 링크를 바로 쓸 수 있습니다.

### 환경변수 (Vercel 프로젝트 설정)

| 이름 | 설명 |
| --- | --- |
| `SESSION_SECRET` | 쿠키 서명 키(32자 이상) |
| `BLOB_PATH_SECRET` | Blob 저장 경로에 넣는 비밀 문자열(16자 이상) |
| `ADMIN_PASSWORD` | 관리자 비밀번호(12자 이상, 이 값 없이는 로그인 불가) |
| `GATE` | `on`이면 잠금. production에만 켭니다(미리보기·로컬은 열림) |
| `BLOB_READ_WRITE_TOKEN` | Blob 스토어를 연결하면 자동 생성 |

### 파일

```
middleware.js        잠금(공개 주소만 통과)
lib/core.js          서명 쿠키·저장소·코드 규칙
api/session.js       코드 인증·확인·해지
api/apply.js         사용 신청 접수
api/admin.js         관리자(로그인·신청·코드·기록)
public/welcome.html  첫 화면(정적)
public/gate.html     코드 입력
public/admin.html    관리자 화면
public/guide.html    사용설명서(공개) — 화면 캡처는 public/guide/, PDF는 public/downloads/
src/lib/session.ts   앱 쪽 세션 확인
src/session.tsx      작성 화면을 세션 안에서만 연다
tools/               로컬 시험 서버·시험 스크립트·화면 캡처
```

### 내 PC에서 시험하기

```bash
npm run build
bash tools/test-gate.sh       # 차단·신청·승인·코드 인증 18개 항목
LOCAL_DB=1 GATE=on SESSION_SECRET=... ADMIN_PASSWORD=... node tools/dev-gate-server.mjs
# http://localhost:8099 → 첫 화면
```

`npm run dev`(5173)에서는 잠금을 건너뜁니다(서버 함수가 없어서). 분야 목록을 고치면 `public/welcome.html`의 분야 칩도 함께 손봐 주세요.

## 개발

준비물: **Node.js 20 이상**(LTS 권장), npm. Windows·macOS·Linux 모두 같은 순서로 설치합니다.

1. 저장소 받기: `git clone https://github.com/kjy71111/kimjongyeop-kimjakga-ai.git`
2. 폴더로 이동한 뒤 `npm install` (`--force` 불필요. 운영체제에 맞는 빌드 도구가 자동으로 골라집니다)
3. `npm run dev` 후 브라우저에서 http://localhost:5173 열기
4. 배포용 빌드는 `npm run build` → `dist/`

API 키는 `.env`에 두지 않습니다. 앱 안 `AI 연결 설정`에서 넣으며, 키 없이도 기본 엔진으로 동작합니다.

## 내 자료 파일 첨부

2단계 ‘근거 모으기’와 4단계 ‘이미 써 둔 원고’에서 파일을 끌어다 놓거나 골라 붙일 수 있습니다. 뽑은 글은 3·4·5단계 AI 요청에 참고자료로 함께 전달됩니다.

| 형식 | 읽는 방법 |
| --- | --- |
| `.txt` `.md` `.csv` `.json` | UTF-8 / EUC-KR(CP949) 자동 판별 |
| `.pdf` | pdfjs-dist로 쪽별 글자 추출(글자 없는 스캔 PDF는 안내) |
| `.hwpx` | jszip으로 `Contents/section*.xml` 문단 추출 |
| `.hwp` | OLE2 복합문서에서 `BodyText/Section*`·`PrvText` 추출(암호·손상 시 안내) |
| `.docx` | jszip으로 `word/document.xml` 문단 추출 |
| `.xlsx` `.xls` | SheetJS로 시트별 행 텍스트 변환 |

파일은 **브라우저 안에서만** 읽고 외부 서버로 보내지 않습니다. 뽑은 글은 localStorage에 저장되며, 파일 한 개당 앞 30,000자까지만 담습니다(최대 10개·25MB).

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # dist/
npm run preview
```

- Vite + React 19 + TypeScript + Tailwind CSS 3
- 모바일 390px · PC 1280px 반응형 (가로 스크롤 없음)
- 완성 파일(PDF)은 `src/lib/bookPdf.ts`가 표지·목차·본문을 캔버스에 직접 조판해 쪽 단위로 나누고 jsPDF로 묶는다(한국어 글꼴·판형·여백 그대로, 쪽넘김에서 줄이 잘리지 않음). PC에서는 `@media print` 조판(`src/components/PrintBook.tsx`)으로 인쇄할 수 있다.

## 구조

```
src/
  data/        27개 분야(fieldsLaw · fieldsWork · fieldsGeneral) · 세부 고민 카드 · 자료은행(angles/lexicon)
  engine/      demo.ts(기본 엔진 생성 엔진) · ai.ts(실시간 API 호출)
  steps/       Step1~Step8
  pages/       판매 페이지 · 실습 자료
  components/  사이드바 · 진행 단계 · 표지 · 인쇄 조판 · UI
  lib/         한국어 조사·문체 처리, 음성 인식, 내보내기(.md/.html/.txt), PDF 조판·생성(bookPdf.ts)
```
