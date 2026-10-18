import { describe, expect, it } from 'vitest';
import { normalizeFeedback, getStudentText, getRequiredCorrections } from '../src/services/feedbackPolicy.js';
import { generateFullProofreadTokens, getProofreadStats } from '../src/services/proofreadingEngine.js';
import { essayCases, grammarCard } from './essayCases.js';

describe('학생 목소리와 필수/선택 분류', () => {
  it.each(essayCases.filter(c => c.requiredCount === 0))('$id: 오류 없는 글의 카드를 억지로 채우지 않는다', ({ text, protected: words }) => {
    const result = normalizeFeedback({ sentenceCorrections: [], finalPolishedEssay: 'AI가 전부 다시 쓴 글', studentRevision: 'AI의 글' }, text);
    expect(result.sentenceCorrections).toEqual([]);
    expect(getStudentText(result, text)).toBe(text);
    expect(result.finalPolishedEssay).toBe(text);
    for (const word of words) expect(result.finalPolishedEssay).toContain(word);
  });
  it('확실한 실제 문법 오류는 최소 수정 예시와 규칙을 유지한다', () => {
    const text = essayCases.find(c => c.id === 'grammar').text;
    const result = normalizeFeedback({ sentenceCorrections: [grammarCard, { ...grammarCard, original: '할수', corrected: '할 수', category: '띄어쓰기', reason: "의존 명사 '수'는 띄어 써요." }] }, text);
    expect(getRequiredCorrections(result)).toHaveLength(2);
    expect(result.sentenceCorrections.map(c => c.corrected)).toEqual(['되고', '할 수']);
    expect(result.finalPolishedEssay).toBe(text); // 교정 예시는 원문에 자동 반영되지 않는다.
    expect(normalizeFeedback(result, text)).toEqual(result);
  });
  it.each([
    { category: '구어체→문어체' }, { category: '반복 줄이기' }, { confidence: 'uncertain' },
    { preserveVoice: false }, { intentionalExpression: true }, { reason: '' }, { kind: undefined },
  ])('불확실하거나 문체를 바꾸는 카드는 선택 질문으로 낮춘다: %j', fields => {
    const result = normalizeFeedback({ sentenceCorrections: [{ ...grammarCard, ...fields }] }, '나는 의사가 돼고 싶다.');
    expect(result.sentenceCorrections[0].kind).toBe('optional');
    expect(result.sentenceCorrections[0].corrected).toBe('');
    expect(getRequiredCorrections(result)).toEqual([]);
  });
  it('비유와 구어체를 바꾸는 선택 제안은 교정 부호에 들어가지 않는다', () => {
    const text = essayCases.find(c => c.id === 'mixed').text;
    const result = normalizeFeedback({ sentenceCorrections: [
      { original: '작은 고래', corrected: '작은 꿈', category: '표현 탐색', kind: 'optional', question: '고래는 어떤 느낌인가요?', hint: '내 느낌을 말해 보세요.' },
      { ...grammarCard, original: '안되요', corrected: '안 돼요', category: '맞춤법' },
    ] }, text);
    const tokens = generateFullProofreadTokens(text, getRequiredCorrections(result));
    expect(tokens.flat().filter(t => t.type === 'text').map(t => t.text).join('')).toContain('작은 고래');
    expect(getProofreadStats(tokens).totalCount).toBeGreaterThan(0);
    expect(result.finalPolishedEssay).toBe(text);
  });
  it('원문에 없는 카드, 중복 카드, 잘못된 응답도 안전하게 처리한다', () => {
    expect(normalizeFeedback(null, '내 글').sentenceCorrections).toEqual([]);
    const result = normalizeFeedback({ sentenceCorrections: [null, { original: 42 }, grammarCard, grammarCard, { ...grammarCard, original: '없는 문장' }] }, '돼고');
    expect(result.sentenceCorrections).toHaveLength(1);
    expect(result.score7.spacing.status).toBe('확인 필요');
  });
  it('구형 기록의 AI 완성본을 학생 수정본으로 사용하지 않는다', () => {
    const legacy = normalizeFeedback({ finalPolishedEssay: '매우 즐거웠습니다.', sentenceCorrections: [{ original: '짱 신났다!', corrected: '매우 즐거웠습니다.', category: '구어체→문어체' }] }, '짱 신났다!');
    expect(legacy.sentenceCorrections[0].kind).toBe('optional');
    expect(getStudentText(legacy, '짱 신났다!')).toBe('짱 신났다!');
    expect(getStudentText({ ...legacy, studentRevision: '' }, '짱 신났다!')).toBe('');
  });
  it('반복과 문체의 주의를 선택 관찰로 바꾸고 미수정 상태를 완료로 표시하지 않는다', () => {
    const result = normalizeFeedback({ score7: { writtenStyle: { status: '주의' }, noRepetition: { status: '주의' }, spacing: { status: '고쳤어요' } } }, '근데 짱 신났다!');
    expect(result.score7.writtenStyle.status).toBe('선택');
    expect(result.score7.noRepetition.status).toBe('선택');
    expect(result.score7.spacing.status).toBe('확인 필요');
  });
});
