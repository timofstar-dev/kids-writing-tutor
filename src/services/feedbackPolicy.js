export const SCORE_KEYS = ['subjectPredicate', 'noRepetition', 'writtenStyle', 'subjectObject', 'trickyKorean', 'splitLongSentence', 'spacing'];
const GRAMMAR_CATEGORIES = new Set(['주술 호응', '헷갈리는 우리말', '맞춤법', '띄어쓰기']);
const asText = value => typeof value === 'string' ? value : '';

// AI 응답과 이전 보관함 기록 모두 같은 정책으로 읽는다. 분류가 없으면 선택 제안이다.
export function normalizeFeedback(raw, originalEssay = '') {
  const source = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const seen = new Set();
  const sentenceCorrections = (Array.isArray(source.sentenceCorrections) ? source.sentenceCorrections : [])
    .filter(item => item && typeof item === 'object')
    .map(item => {
      const original = asText(item.original);
      const required = item.kind === 'required' && item.confidence === 'high'
        && GRAMMAR_CATEGORIES.has(item.category) && asText(item.reason).trim()
        && item.preserveVoice === true && item.intentionalExpression !== true
        && asText(item.corrected).trim() && item.corrected !== original;
      return {
        original, kind: required ? 'required' : 'optional',
        confidence: required ? 'high' : 'uncertain', preserveVoice: required,
        intentionalExpression: item.intentionalExpression === true,
        category: asText(item.category) || '표현 탐색',
        corrected: required ? asText(item.corrected) : '',
        reason: asText(item.reason),
        question: asText(item.question) || '이 표현으로 어떤 느낌이나 뜻을 전하고 싶었나요?',
        hint: asText(item.hint) || asText(item.teacherTip) || '소리 내어 읽고, 내 뜻이 잘 전해지는지 생각해 보세요.',
        teacherTip: asText(item.hint) || asText(item.teacherTip),
      };
    })
    .filter(item => {
      if (!item.original.trim() || !originalEssay.includes(item.original) || seen.has(item.original)) return false;
      seen.add(item.original);
      return true;
    });
  const score7 = Object.fromEntries(SCORE_KEYS.map(key => {
    const score = source.score7?.[key];
    const status = ['좋아요', '주의', '선택'].includes(score?.status) ? score.status : '확인 필요';
    const styleObservation = ['noRepetition', 'writtenStyle', 'subjectObject', 'splitLongSentence'].includes(key);
    return [key, {
      status: styleObservation && status === '주의' ? '선택' : status,
      comment: asText(score?.comment) || '선생님과 함께 살펴보세요.',
    }];
  }));
  return {
    feedbackVersion: 2, originalEssay,
    stamp: asText(source.stamp) || '생각이 반짝여요', score7,
    overallPraise: asText(source.overallPraise), keyAdvice: asText(source.keyAdvice),
    sentenceCorrections,
    // 이전 소비자와의 호환 필드. AI가 쓴 완성본은 절대 채택하지 않는다.
    finalPolishedEssay: originalEssay,
  };
}

// 학생 수정본은 AI 응답이 아니라 학생의 직접 입력을 저장한 별도 필드이다.
export function getStudentText(feedback, originalEssay = '') {
  return typeof feedback?.studentRevision === 'string' ? feedback.studentRevision : originalEssay;
}

export function getRequiredCorrections(feedback) {
  return feedback.sentenceCorrections.filter(item => item.kind === 'required');
}
