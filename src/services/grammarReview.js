// 국립국어원: 한글 맞춤법 제35항 붙임 2, 제42항.
// 범위를 좁힌 보조 검사이며 한국어 전체의 형태소 분석기를 대신하지 않는다.
export const GRAMMAR_RULE_SOURCES = {
  doe: 'https://www.korean.go.kr/front/onlineQna/onlineQnaView.do?mn_id=216&pageIndex=1&qna_seq=306423',
  su: 'https://www.korean.go.kr/front/onlineQna/onlineQnaView.do?mn_id=216&qna_seq=306081',
};
const RULES = [
  {
    id: 'doe-go', pattern: /(?<![가-힣A-Za-z0-9_])돼고(?=$|[\s.,!?;:…])/gu,
    original: '돼고', corrected: '되고', category: '헷갈리는 우리말',
    question: '이 낱말의 기본형을 떠올리고, 뒤에 붙은 말을 살펴볼까요?',
    hint: '기본형에서 변하지 않는 부분과 뒤에 붙은 부분을 나누어 생각해 보세요.',
    reason: "'되다'의 어간 '되-'에 어미 '-고'가 붙은 형태예요. '-어'가 붙은 형태가 아니므로 '되어'의 준말을 쓰지 않아요.",
    source: GRAMMAR_RULE_SOURCES.doe,
  },
  {
    id: 'hal-su', pattern: /(?<![가-힣A-Za-z0-9_])할수(?=\s+(?:있|없))/gu,
    original: '할수', corrected: '할 수', category: '띄어쓰기',
    question: '이 부분에는 뜻을 가진 말이 몇 개 있는지 생각해 볼까요?',
    hint: '능력이나 가능성을 뜻하는 의존 명사를 찾아 앞말과의 경계를 표시해 보세요.',
    reason: "가능성을 뜻하는 '수'는 의존 명사이므로 앞말과 띄어 써요. 한글 맞춤법 제42항에 따른 띄어쓰기예요.",
    source: GRAMMAR_RULE_SOURCES.su,
  },
];
function quotedRanges(text) {
  return [...text.matchAll(/“[^”]*”|‘[^’]*’|"[^"\n]*"|'[^'\n]*'|「[^」]*」|『[^』]*』/gu)]
    .map(match => [match.index, match.index + match[0].length]);
}
export function findVerifiedGrammarIssues(text) {
  const ranges = quotedRanges(text);
  const findings = [];
  for (const rule of RULES) {
    for (const match of text.matchAll(new RegExp(rule.pattern.source, 'gu'))) {
      if (ranges.some(([start, end]) => match.index >= start && match.index < end)) continue;
      if (findings.some(item => item.ruleId === rule.id)) continue;
      findings.push({
        ruleId: rule.id, original: rule.original, corrected: rule.corrected, category: rule.category,
        reason: rule.reason, question: rule.question, hint: rule.hint, teacherTip: rule.hint,
        ruleSource: rule.source, kind: 'required', confidence: 'high', preserveVoice: true,
        intentionalExpression: false,
      });
    }
  }
  return findings;
}
export function learnerGuidance(category) {
  if (category === '띄어쓰기') return {
    question: '어디에서 낱말을 나누면 좋을지 직접 표시해 볼까요?',
    hint: '문장에서 각 말의 역할을 생각하고, 낱말 사이의 경계를 찾아보세요.',
  };
  if (category === '주술 호응') return {
    question: '누가 또는 무엇이, 어떻게 한다는 문장인가요?',
    hint: '문장의 앞부분과 끝부분이 같은 뜻을 가리키는지 소리 내어 읽어 보세요.',
  };
  return {
    question: '표시된 낱말을 어떻게 쓰면 좋을지 먼저 생각해 볼까요?',
    hint: '낱말의 기본형과 문장 속 쓰임을 살펴보고, 스스로 고친 뒤 예시와 비교해 보세요.',
  };
}
export function includesCorrectionAnswer(text, corrections) {
  const value = typeof text === 'string' ? text.normalize('NFC').replace(/\s+/gu, ' ') : '';
  return corrections.some(card => card.kind === 'required' && card.corrected
    && value.includes(card.corrected.normalize('NFC').replace(/\s+/gu, ' ')));
}
export function reconcileVerifiedGrammar(feedback, originalEssay) {
  const findings = findVerifiedGrammarIssues(originalEssay);
  const cards = feedback.sentenceCorrections.flatMap(card => {
    const covered = findings.filter(finding => card.original.includes(finding.original));
    if (!covered.length || card.intentionalExpression) return [card];
    if (covered.some(finding => card.original === finding.original)) return [];
    const expected = covered.reduce((value, finding) => value.replaceAll(finding.original, finding.corrected), card.original);
    if (card.corrected === expected) return [];
    // 여러 교정이 섞인 AI 문장은 정답으로 단정하지 않고 교사와 확인한다.
    return [{ ...card, kind: 'optional', corrected: '', confidence: 'uncertain', preserveVoice: false,
      question: '이 문장으로 어떤 뜻을 전하고 싶었나요?',
      hint: '표시된 문법 카드를 먼저 살펴보고, 나머지 표현은 선생님과 함께 확인해 보세요.',
      reason: '여러 수정이 한 문장에 섞여 있어 글쓴이의 뜻을 먼저 확인해요.',
    }];
  });
  for (const finding of findings) {
    const exact = cards.findIndex(card => card.original === finding.original);
    if (exact >= 0 && cards[exact].intentionalExpression) continue;
    if (exact >= 0) cards[exact] = { ...cards[exact], ...finding };
    else if (!cards.some(card => card.kind === 'required'
      && card.original.includes(finding.original) && card.corrected.includes(finding.corrected))) cards.push(finding);
  }
  return { ...feedback, sentenceCorrections: cards };
}
