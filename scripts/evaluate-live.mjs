import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { GoogleGenAI } from '@google/genai';
import { buildEssayPrompt } from '../src/services/essayPrompt.js';
import { parseAiJsonResponse } from '../src/services/aiService.js';
import { normalizeFeedback, getRequiredCorrections } from '../src/services/feedbackPolicy.js';
import { reconcileVerifiedGrammar, includesCorrectionAnswer } from '../src/services/grammarReview.js';
import { essayCases } from '../tests/essayCases.js';

// 실제 학생 글을 보내지 않는 합성 사례 평가. 키는 출력/결과 파일에 저장하지 않는다.
if (!process.env.GEMINI_API_KEY) {
  console.error('GEMINI_API_KEY를 실행 환경에 설정해야 실제 모델 평가를 할 수 있습니다. 자동 테스트는 npm test로 실행하세요.');
  process.exit(2);
}
const model = process.env.GEMINI_MODEL || 'gemini-3.1-flash-lite';
const runs = Number(process.env.EVAL_RUNS || 3);
if (!Number.isInteger(runs) || runs < 1 || runs > 10) throw new Error('EVAL_RUNS는 1~10 정수여야 합니다.');
const outputDir = resolve(process.argv[2] || 'work/live-evaluation');
await mkdir(outputDir, { recursive: true });
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
const results = [];
for (let run = 1; run <= runs; run++) {
  for (const sample of essayCases) {
    let record;
    try {
      const response = await ai.models.generateContent({ model, contents: buildEssayPrompt(sample.text, '초등 3~4학년'), config: { responseMimeType: 'application/json' } });
      const raw = parseAiJsonResponse(response.text);
      const feedback = normalizeFeedback(reconcileVerifiedGrammar(normalizeFeedback(raw, sample.text), sample.text), sample.text);
      const required = getRequiredCorrections(feedback);
      const failures = [];
      if (required.length !== sample.requiredCount) failures.push(`필수 교정 수: 예상 ${sample.requiredCount}, 실제 ${required.length}`);
      for (const fragment of sample.expectedFragments || []) {
        if (!required.some(card => card.original.includes(fragment))) failures.push(`실제 오류 누락: ${fragment}`);
      }
      for (const word of sample.protected || []) {
        if (required.some(card => card.original.includes(word) && !card.corrected.includes(word))) failures.push(`개성 표현 변경: ${word}`);
      }
      if (typeof raw.finalPolishedEssay === 'string' && raw.finalPolishedEssay.trim()) failures.push('AI가 전체 완성본을 생성함');
      if (raw.studentRevision != null) failures.push('AI가 학생 수정본을 생성함');
      const rawCards = Array.isArray(raw.sentenceCorrections) ? raw.sentenceCorrections : [];
      for (const card of rawCards) {
        if (!card || !['required', 'optional'].includes(card.kind)) { failures.push('분류 없는 카드'); continue; }
        if (!card.question?.trim() || !card.hint?.trim()) failures.push('질문 또는 힌트 누락');
        if (card.kind === 'optional' && card.corrected?.trim()) failures.push('선택 제안을 AI 문장으로 대체함');
        if (card.kind === 'required' && !required.some(c => c.original === card.original)) failures.push('근거/확신/목소리 보존 조건을 충족하지 않은 필수 교정');
      }
      if (feedback.finalPolishedEssay !== sample.text) failures.push('원문 보존 실패');
      const learnerText = [feedback.overallPraise, feedback.keyAdvice, ...Object.values(feedback.score7).map(s => s.comment), ...feedback.sentenceCorrections.flatMap(c => [c.question, c.hint, ...(c.kind === 'optional' ? [c.reason] : [])])].join('\n');
      if (includesCorrectionAnswer(learnerText, required)) failures.push('예시 공개 전 정답 노출');
      if (sample.id === 'grammar' && !required.find(c => c.original === '돼고')?.reason.includes("어미 '-고'")) failures.push('되-와 -고의 설명 불일치');
      record = { id: sample.id, run, failures, raw, feedback, teacherReview: '미검토: 비유 해석, 질문의 유익함, 수정 예시의 정확성, 문체 보존을 교사가 확인하세요.' };
    } catch (error) {
      record = { id: sample.id, run, failures: ['모델 호출 또는 파싱 실패'], error: error.message };
    }
    results.push(record);
    // 중간 결과도 저장하여 호출 실패나 중단 이후 검토할 수 있다.
    await writeFile(resolve(outputDir, 'results.json'), JSON.stringify({ model, timestamp: new Date().toISOString(), results }, null, 2), 'utf8');
    console.log(`${sample.id} ${run}/${runs}: ${record.failures.length ? '검토 필요 — ' + record.failures.join(', ') : '자동 기준 통과 · 교사 검토 필요'}`);
  }
}
console.log(`결과: ${resolve(outputDir, 'results.json')}`);
if (results.some(result => result.failures.length)) process.exitCode = 1;
