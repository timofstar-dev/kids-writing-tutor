import { useState } from 'react';

export default function RevisionCard({ item, print = false }) {
  const [showExample, setShowExample] = useState(false);
  return (
    <article className="p-4 rounded-xl border border-slate-200 space-y-2 break-inside-avoid">
      <strong>{item.kind === 'required' ? '필수 문법 교정' : '선택 표현 제안 · 그대로 두어도 좋아요'} · {item.category}</strong>
      <p className="whitespace-pre-wrap">내 표현: {item.original}</p>
      <p>생각해 볼 질문: {item.question}</p>
      <p>힌트: {item.hint}</p>
      {item.kind !== 'required' && item.reason && <p className="text-sm text-slate-600">이유: {item.reason}</p>}
      {!print && item.kind === 'required' && item.corrected && (
        <>
          <button type="button" className="text-sm text-indigo-700 underline" onClick={() => setShowExample(value => !value)} aria-expanded={showExample}>
            {showExample ? '교정 예시 접기' : '먼저 고쳐본 뒤 교정 예시 보기'}
          </button>
          {showExample && <div className="no-print space-y-2">
            <p>최소 수정 예시: {item.corrected}</p>
            {item.reason && <p>문법 설명: {item.reason}</p>}
            {item.ruleSource && <a className="underline text-indigo-700" href={item.ruleSource} target="_blank" rel="noreferrer">국립국어원 규칙 확인</a>}
          </div>}
        </>
      )}
      {print && <p className="border-b border-slate-300 py-3">내가 고쳐 쓸 문장: </p>}
    </article>
  );
}
