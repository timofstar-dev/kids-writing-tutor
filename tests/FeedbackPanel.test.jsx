import React from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import FeedbackPanel from '../src/components/FeedbackPanel.jsx';
import RevisionCard from '../src/components/RevisionCard.jsx';
import { normalizeFeedback } from '../src/services/feedbackPolicy.js';
import { grammarCard } from './essayCases.js';
vi.mock('canvas-confetti', () => ({ default: vi.fn() }));
afterEach(cleanup);
const originalText = '나는 의사가 돼고 싶다. 근데 짱 신났다!';
const feedback = normalizeFeedback({ sentenceCorrections: [grammarCard, { original: '근데 짱 신났다!', kind: 'optional', category: '나다운 말투', question: '어떤 느낌이었나요?', hint: '내 느낌을 말해 보세요.' }], finalPolishedEssay: 'AI 대필' }, originalText);

it('필수/선택 표시, 질문 우선, 필수 예시를 선택해서 열기', () => {
  const { container } = render(<RevisionCard item={feedback.sentenceCorrections[0]} />);
  expect(container.textContent).toContain('필수 문법 교정');
  expect(container.textContent).toContain('생각해 볼 질문:');
  expect(container.textContent).not.toContain('되고');
  expect(container.textContent).not.toContain('문법 설명:');
  expect(container.textContent).not.toContain('최소 수정 예시');
  fireEvent.click(screen.getByRole('button', { name: '먼저 고쳐본 뒤 교정 예시 보기' }));
  expect(container.textContent).toContain('최소 수정 예시: 되고');
  expect(container.textContent).toContain("어미 '-고'");
  expect(container.textContent).not.toContain("어미 '-어'가 붙은 형태");
  fireEvent.click(screen.getByRole('button', { name: '교정 예시 접기' }));
  expect(container.textContent).not.toContain('최소 수정 예시');
});
it('선택 카드와 인쇄 카드는 수정 예시를 노출하지 않는다', () => {
  const { container } = render(<><RevisionCard item={feedback.sentenceCorrections[1]} /><RevisionCard item={feedback.sentenceCorrections[0]} print /></>);
  expect(container.textContent).toContain('그대로 두어도 좋아요');
  expect(screen.queryByRole('button')).toBeNull();
  expect(container.textContent).toContain('내가 고쳐 쓸 문장');
  expect(container.textContent).not.toContain('최소 수정 예시');
});
it('직접 입력한 수정본을 저장 콜백으로 전달하고 인쇄에는 AI 글을 넣지 않는다', async () => {
  const save = vi.fn().mockResolvedValue(undefined);
  const { container } = render(<FeedbackPanel feedback={feedback} originalText={originalText} onSaveRevision={save} />);
  fireEvent.change(screen.getByLabelText('내가 직접 고친 글'), { target: { value: '나는 의사가 되고 싶다. 근데 짱 신났다!' } });
  fireEvent.click(screen.getByRole('button', { name: '내 수정본 저장' }));
  expect(save).toHaveBeenCalledWith('나는 의사가 되고 싶다. 근데 짱 신났다!');
  await screen.findByText('내가 고친 글을 보관함에 저장했어요.');
  expect(container.textContent).not.toContain('AI 대필');
  const print = container.querySelector('.print\\:block');
  expect(print.textContent).toContain(originalText);
  expect(within(print).queryByText('최소 수정 예시: 되고')).toBeNull();
});
it('원글 교정 부호는 요청한 필수 예시만 표시하고 선택 표현은 유지한다', () => {
  const { container } = render(<FeedbackPanel feedback={feedback} originalText={originalText} />);
  fireEvent.click(screen.getByRole('button', { name: '원글 교정부호(수정기호) 첨삭' }));
  const checkbox = screen.getByRole('checkbox', { name: /먼저 스스로 고쳐본 뒤/ });
  expect(checkbox.checked).toBe(false);
  fireEvent.click(checkbox);
  expect(container.textContent).toContain('근데 짱 신났다!');
  expect(container.textContent).not.toContain('AI 대필');
});
it('저장한 학생 수정본만 복사하고 오류 없는 글도 렌더링한다', async () => {
  const copy = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: copy } });
  render(<FeedbackPanel feedback={{ ...normalizeFeedback({}, originalText), studentRevision: '내가 고친 글' }} originalText={originalText} />);
  fireEvent.click(screen.getByRole('button', { name: '내 글 복사' }));
  expect(copy).toHaveBeenCalledWith('내가 고친 글');
  await screen.findByText('복사 완료!');
  expect(screen.getByText(/선택한 항목에 제안이 없어요/)).toBeTruthy();
});
it('저장 실패 시 입력 글을 유지하고 실패를 알린다', async () => {
  render(<FeedbackPanel feedback={feedback} originalText={originalText} onSaveRevision={vi.fn().mockRejectedValue(new Error('저장 실패'))} />);
  fireEvent.change(screen.getByLabelText('내가 직접 고친 글'), { target: { value: '보존해야 하는 내 글' } });
  fireEvent.click(screen.getByRole('button', { name: '내 수정본 저장' }));
  await screen.findByText(/저장하지 못했어요/);
  expect(screen.getByLabelText('내가 직접 고친 글').value).toBe('보존해야 하는 내 글');
});
it('미저장 글이 있을 때 완료 버튼으로 수정본을 잃지 않도록 한다', () => {
  render(<FeedbackPanel feedback={feedback} originalText={originalText} onSaveRevision={vi.fn()} />);
  fireEvent.change(screen.getByLabelText('내가 직접 고친 글'), { target: { value: '아직 저장하지 않은 글' } });
  expect(screen.getByRole('button', { name: '내 수정본을 저장한 뒤 완료해요' }).disabled).toBe(true);
});
it('다른 보관 기록을 불러오면 이전 학생의 미저장 입력을 사용하지 않는다', () => {
  const { rerender } = render(<FeedbackPanel feedback={feedback} originalText={originalText} />);
  fireEvent.change(screen.getByLabelText('내가 직접 고친 글'), { target: { value: '첫 번째 학생의 수정' } });
  rerender(<FeedbackPanel feedback={normalizeFeedback({}, '다른 아이의 원문')} originalText="다른 아이의 원문" />);
  expect(screen.getByLabelText('내가 직접 고친 글').value).toBe('다른 아이의 원문');
});

it('미저장 수정본이 있으면 복사와 인쇄를 막고 저장본이 바뀌면 다시 허용한다', async () => {
  const copy = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: copy } });
  const print = vi.spyOn(window, 'print').mockImplementation(() => {});
  const { rerender } = render(<FeedbackPanel feedback={feedback} originalText={originalText} onSaveRevision={vi.fn()} />);
  fireEvent.change(screen.getByLabelText('내가 직접 고친 글'), { target: { value: '직접 고친 글' } });

  const copyButton = screen.getByRole('button', { name: '내 글 복사' });
  const printButton = screen.getByRole('button', { name: '학습지 인쇄' });
  expect(copyButton.disabled).toBe(true);
  expect(printButton.disabled).toBe(true);
  expect(screen.getByText(/복사·인쇄하려면 먼저/)).toBeTruthy();
  fireEvent.click(copyButton);
  fireEvent.click(printButton);
  expect(copy).not.toHaveBeenCalled();
  expect(print).not.toHaveBeenCalled();

  rerender(<FeedbackPanel feedback={{ ...feedback, studentRevision: '직접 고친 글' }} originalText={originalText} onSaveRevision={vi.fn()} />);
  expect(copyButton.disabled).toBe(false);
  expect(printButton.disabled).toBe(false);
  fireEvent.click(copyButton);
  expect(copy).toHaveBeenCalledWith('직접 고친 글');
  await screen.findByText('복사 완료!');
  fireEvent.click(printButton);
  expect(print).toHaveBeenCalledTimes(1);
});
