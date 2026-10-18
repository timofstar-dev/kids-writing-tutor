import { IDBFactory, IDBObjectStore } from 'fake-indexeddb';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { saveHistoryItem, getAllHistory, importHistoryBackup } from '../src/services/historyStorage.js';
import { normalizeFeedback, getStudentText } from '../src/services/feedbackPolicy.js';
beforeEach(() => vi.stubGlobal('indexedDB', new IDBFactory()));
afterEach(() => vi.restoreAllMocks());

it('학생 원문과 직접 고친 글을 별도로 보관하고 같은 기록에 갱신한다', async () => {
  const essayText = '근데 의사가 돼고 싶다.';
  const feedback = normalizeFeedback({}, essayText);
  const first = await saveHistoryItem({ essayText, feedback });
  await saveHistoryItem({ ...first, feedback: { ...feedback, studentRevision: '근데 의사가 되고 싶다.' } });
  const records = await getAllHistory();
  expect(records).toHaveLength(1);
  expect(records[0].essayText).toBe(essayText);
  expect(getStudentText(records[0].feedback, essayText)).toBe('근데 의사가 되고 싶다.');
});
it('새 필드를 넣어도 기존 백업 복원과 구형 기록을 유지한다', async () => {
  const backup = JSON.stringify([
    { id: 'old', essayText: '짱 신났다!', feedback: { finalPolishedEssay: '매우 즐거웠습니다.' } },
    { id: 'new', essayText: '할수 있다.', feedback: { studentRevision: '할 수 있다.' } },
  ]);
  expect(await importHistoryBackup(backup)).toBe(2);
  const records = await getAllHistory();
  expect(records.find(r => r.id === 'old').feedback.finalPolishedEssay).toBe('매우 즐거웠습니다.'); // 보관 데이터 자체는 삭제하지 않는다.
  const old = records.find(r => r.id === 'old');
  expect(getStudentText(normalizeFeedback(old.feedback, old.essayText), old.essayText)).toBe('짱 신났다!');
  expect(records.find(r => r.id === 'new').feedback.studentRevision).toBe('할 수 있다.');
});
it('쓰기 요청 이후 트랜잭션이 취소되면 저장 성공으로 보고하지 않는다', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const originalPut = IDBObjectStore.prototype.put;
  vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (...args) {
    const request = originalPut.apply(this, args);
    request.addEventListener('success', () => this.transaction.abort());
    return request;
  });
  await expect(saveHistoryItem({ essayText: '학생의 글' })).rejects.toThrow('저장 트랜잭션이 취소되었습니다.');
  expect(await getAllHistory()).toEqual([]);
});
