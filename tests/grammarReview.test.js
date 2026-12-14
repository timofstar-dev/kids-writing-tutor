import { describe, expect, it } from 'vitest';
import { findVerifiedGrammarIssues, reconcileVerifiedGrammar, includesCorrectionAnswer } from '../src/services/grammarReview.js';
import { normalizeFeedback, getRequiredCorrections } from '../src/services/feedbackPolicy.js';
import { essayCases, grammarCard } from './essayCases.js';

const text = '나는 의사가 돼고 싶다. 할수 있다.';
const review = raw => normalizeFeedback(reconcileVerifiedGrammar(normalizeFeedback(raw, text), text), text);
describe('실제 운영 실패 사례 회귀 검사', () => {
  it('AI가 띄어쓰기를 놓쳐도 실제 두 오류를 각각 보충하고 진단을 일치시킨다', () => {
    const result = review({ sentenceCorrections: [grammarCard], score7: { spacing: { status: '좋아요', comment: '띄어쓰기가 좋아요.' } } });
    expect(getRequiredCorrections(result).map(card => card.original)).toEqual(['돼고', '할수']);
    expect(result.score7.spacing.status).toBe('주의');
    expect(result.score7.trickyKorean.status).toBe('주의');
    expect(result.finalPolishedEssay).toBe(text);
    expect(normalizeFeedback(result, text)).toEqual(result);
  });
  it('잘못된 수정문과 -어 설명을 검증된 -고 설명으로 교체한다', () => {
    const result = review({ sentenceCorrections: [{ ...grammarCard, corrected: '돼서', reason: "'-어'가 붙은 형태이므로 되고라고 써요.", hint: '되고가 정답이에요.', question: '되고로 바꿀까요?' }] });
    const card = result.sentenceCorrections.find(c => c.original === '돼고');
    expect(card.corrected).toBe('되고');
    expect(card.reason).toContain("어미 '-고'");
    expect(card.reason).not.toContain("'-어'가 붙은 형태이므로");
    expect(card.ruleSource).toContain('korean.go.kr');
    expect(card.question + card.hint).not.toContain('되고');
  });
  it('AI가 필수 교정을 전부 놓쳐도 정확한 규칙 범위의 두 카드만 보충한다', () => {
    expect(review({ sentenceCorrections: [] }).sentenceCorrections).toHaveLength(2);
  });
  it('총평·조언·진단·선택 카드의 정답 누출도 차단한다', () => {
    const result = review({ sentenceCorrections: [grammarCard], overallPraise: '의사가 되고 싶다는 꿈이 멋져요.', keyAdvice: '할 수 있다고 적어요.', score7: { writtenStyle: { status: '좋아요', comment: '되고라고 쓰면 좋아요.' } } });
    expect(includesCorrectionAnswer(result.overallPraise + result.keyAdvice + result.score7.writtenStyle.comment, result.sentenceCorrections)).toBe(false);
    for (const card of result.sentenceCorrections) expect(includesCorrectionAnswer(card.question + card.hint, result.sentenceCorrections)).toBe(false);
  });
  it.each(essayCases.filter(c => c.requiredCount === 0))('$id의 개성 표현에는 보조 규칙을 만들지 않는다', ({ text: input }) => {
    expect(findVerifiedGrammarIssues(input)).toEqual([]);
  });
  it.each(['할 수 있다.', '할수록 재미있다.', '철수 있다.', '“할수 있다”라는 말을 그대로 인용했다.', '친구는 “돼고”라고 일부러 말했다.', "'돼고'의 표기를 설명했다.", '브랜드돼고는 가게 이름이다.'])('반례: %s', input => {
    expect(findVerifiedGrammarIssues(input)).toEqual([]);
  });
  it('AI가 의도적인 표기라고 확인한 구절을 보조 규칙으로 강제하지 않는다', () => {
    const feedback = normalizeFeedback({ sentenceCorrections: [{ ...grammarCard, intentionalExpression: true }] }, text);
    const result = reconcileVerifiedGrammar(feedback, text);
    expect(result.sentenceCorrections.find(c => c.original === '돼고').kind).toBe('optional');
  });
  it('검증 규칙이 없는 필수 카드도 AI 정답 질문·힌트를 그대로 표시하지 않는다', () => {
    const result = normalizeFeedback({ sentenceCorrections: [{ ...grammarCard, original: '됬다', corrected: '됐다', question: '됐다라고 쓸까요?', hint: '됐다가 정답이에요.' }] }, '참 잘됬다.');
    expect(result.sentenceCorrections[0].hint).not.toContain('됐다');
    expect(result.sentenceCorrections[0].question).not.toContain('됐다');
  });
  it('AI가 두 오류를 한 문장 카드로 합쳐도 규칙별 카드와 정확한 설명으로 나눈다', () => {
    const result = review({ sentenceCorrections: [{ ...grammarCard, original: text, corrected: '나는 의사가 되고 싶다. 할 수 있다.', reason: "어미 '-어'가 붙었어요." }] });
    expect(getRequiredCorrections(result).map(card => card.original)).toEqual(['돼고', '할수']);
    expect(result.sentenceCorrections).toHaveLength(2);
    expect(result.sentenceCorrections[0].reason).toContain("어미 '-고'");
  });
});
