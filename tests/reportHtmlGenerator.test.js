import { expect, it, vi } from 'vitest';
import { openRecordInNewWindow } from '../src/services/reportHtmlGenerator.js';
import { grammarCard } from './essayCases.js';

function renderReport(overrides = {}) {
  const write = vi.fn();
  vi.spyOn(window, 'open').mockReturnValue({ document: { open: vi.fn(), write, close: vi.fn() } });
  openRecordInNewWindow({ essayText: '나는 의사가 돼고 싶다.', title: '내 글', studentName: '학생', createdAt: '2026-10-12', feedback: { sentenceCorrections: [grammarCard], finalPolishedEssay: 'AI 대필' }, ...overrides });
  return write.mock.calls[0][0];
}
it('보관함 새창/인쇄 보고서에서도 질문과 원문을 보여준다', () => {
  const html = renderReport();
  expect(html).toContain('나는 의사가 돼고 싶다.');
  expect(html).toContain('생각해 볼 질문');
  expect(html).toContain('필수 문법 교정');
  expect(html).not.toContain('AI 대필');
  expect(html).not.toContain('고친 문장 ⭕');
});
it('학생이 저장한 수정본은 별도로 표시하며 구형 기록도 원문을 사용한다', () => {
  expect(renderReport({ feedback: { studentRevision: '내가 직접 고친 문장', finalPolishedEssay: 'AI 대필' } })).toContain('내가 직접 고친 문장');
  expect(renderReport({ feedback: { finalPolishedEssay: 'AI 대필', sentenceCorrections: [{ original: '돼고', corrected: '되고' }] } })).toContain('선택 표현 제안');
});
it('학생의 글과 모델 질문에 있는 HTML은 실행 가능한 태그가 되지 않는다', () => {
  const html = renderReport({ title: '<img src=x onerror=alert(1)>', essayText: '<script>alert(1)</script>', feedback: { studentRevision: '<script>evil()</script>', sentenceCorrections: [{ original: '<script>alert(1)</script>', question: '<img src=x onerror=alert(1)>', hint: '<b>힌트</b>' }] } });
  expect(html).not.toContain('<script>');
  expect(html).not.toContain('<img src=x');
  expect(html).toContain('&lt;script&gt;');
  expect(html).toContain('&lt;img src=x');
});
it('인쇄 보고서의 기본 힌트와 이유에 필수 교정의 정답이 드러나지 않는다', () => {
  const html = renderReport({ essayText: '나는 의사가 돼고 싶다. 할수 있다.', feedback: { sentenceCorrections: [
    { ...grammarCard, reason: '되고가 정답이에요.', hint: '되고라고 써요.' },
    { ...grammarCard, original: '할수', corrected: '할 수', category: '띄어쓰기', reason: '할 수라고 써요.', hint: '할 수가 맞아요.' },
  ], overallPraise: '의사가 되고 싶군요.', keyAdvice: '할 수라고 쓰세요.' } });
  expect(html).not.toContain('되고');
  expect(html).not.toContain('할 수');
  expect(html).toContain('생각해 볼 질문');
});
