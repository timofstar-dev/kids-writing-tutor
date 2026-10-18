# ✏️ 우현글쌤 (Kids Writing Tutor)
> 초등학생 글쓰기 완성을 위한 맞춤형 AI 첨삭 교실 웹 프로그램

---

## 🌟 주요 기능
1. **7대 핵심 글쓰기 첨삭 엔진**:
   - 주술 호응 관계 확인
   - 반복의 강조와 리듬 살피기
   - 학생 고유의 어휘·비유·구어체와 나다운 말투 보존
   - 문맥 속 뜻의 전달을 확인하고, 불확실하면 의도를 질문하기
   - 헷갈리는 우리말 맞춤법 12선 (돼/되, 의/에, 안/않, 로서/로써, 다르다/틀리다 등)
   - 소리 내어 읽으며 문장 호흡 살피기
   - 또박또박 띄어쓰기 규정 교정
2. **다양한 입력 지원**:
   - 직접 텍스트 타이핑 & `.txt` 파일 업로드
   - 스캔 공책(PDF·사진) 분할 대조 뷰어 및 **✨ AI 손글씨 자동 판독 (OCR)**
3. **학습자 맞춤형 리포트 & 출력**:
   - 다정한 칭찬 스탬프 및 격려 총평
   - 필수 문법 교정과 선택 표현 제안을 구분하는 질문·힌트 카드 (최소 개수 강제 없음)
   - 먼저 스스로 고친 뒤 필요한 경우에만 최소 문법 교정 예시 보기
   - AI 완성본 대신 학생이 직접 쓴 수정본 저장·복사·인쇄
   - **초등 200자 원고지 격자 뷰어**
   - A4 인쇄용 맞춤 학습지 출력
4. **첨삭 기록 보관함 (영구 로그)**:
   - 브라우저 로컬 데이터베이스(IndexedDB)에 날짜/시간/학생명/글제목과 함께 영구 자동 저장
   - 원클릭으로 과거 첨삭 내용 및 리포트를 새 창/새 탭에서 즉시 열람 및 인쇄
   - JSON 백업 파일 다운로드 및 복원 기능 지원

---

## 🛠️ 기술 스택
- **Frontend**: React 19, Vite, TailwindCSS v4
- **AI**: `@google/genai` (Google Gemini API - 자동 폴백 캐스케이드 탑재)
- **PDF & Document**: `pdfjs-dist`
- **Database**: Browser IndexedDB (로컬 영구 저장)
- **Icons & Effects**: `lucide-react`, `canvas-confetti`

## 학생의 목소리를 보존하는 첨삭

학생의 원문을 유지하고, 질문과 힌트를 읽은 뒤 학생이 직접 수정합니다. 선택 제안은 그대로 두어도 좋습니다. 기존 보관함의 AI 완성본도 학생 수정본으로 사용하지 않습니다.

`npm test`로 정책·서비스·화면·저장·인쇄 테스트를 실행합니다. 실제 모델 평가는 `GEMINI_API_KEY` 환경 변수를 설정한 뒤 `npm run evaluate:live`로 실행할 수 있습니다. 자동 테스트 통과가 실제 모델의 판단이나 수업 효과를 입증하지는 않습니다. 자세한 학습 설계와 교사 검토 기준은 [설계·검증 안내](docs/student-voice.md)를 참고하세요.

---

## 🚀 로컬 실행 방법
```bash
# 1. 의존성 설치
npm install

# 2. 환경변수 설정 (.env 파일 생성)
# VITE_GEMINI_API_KEY=your_api_key_here

# 3. 로컬 개발 서버 실행
npm run dev
```

---

## ☁️ Cloudflare Pages 배포 설정
- **Framework Preset**: `Vite`
- **Build Command**: `npm run build`
- **Build Output Directory**: `dist`
- **Environment Variables**:
  - `VITE_GEMINI_API_KEY`: Google AI Studio에서 발급받은 Gemini API 키 입력
