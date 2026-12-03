# 📕 김작가 AI 전자책 생성기 (웹 시범판)

주제 찾기부터 표지·조판·완성 파일까지, **8단계**로 전자책 한 권을 만드는 웹 앱입니다.
설치 없이 브라우저에서 바로 쓰며, 만든 원고는 이 브라우저(localStorage)에만 저장됩니다.

- 라이브: https://kimjongyeop-kimjakga-ai.vercel.app
- 제작: 김종엽 변호사

## 8단계

| 단계 | 내용 |
| --- | --- |
| 1. 주제 정하기 | 7개 탭 42개 분야(법률 9 · AI·일 4 · 돈·커리어 5 · 부동산·세무·노무 5 · 창업·마케팅·콘텐츠 5 · 교육·학습·시험 5 · 삶 9) → 독자의 문제 → 나의 자리 → 저자 이력(음성 입력) → 후보 10·18·24개 → 기획 메모를 보고 선택 |
| 2. 근거 모으기 | 유튜브 댓글·전 세계 논문 토글, 깊이(가볍게/보통/깊게), **내 자료 파일 직접 첨부**(텍스트·PDF·한글 hwp/hwpx·워드·엑셀, 끌어다 놓기) 또는 붙여넣기 → 통합 인사이트 리포트 |
| 3. 목차 짜기 | 나를 먼저 인터뷰(최대 8문항) → 프롤로그·PART 5개·에필로그 목차 → 자연어로 순서·제목·삭제 수정 |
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
