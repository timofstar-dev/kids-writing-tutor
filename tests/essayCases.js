// 실제 모델 평가에도 그대로 사용하는 사례. expectedFragments는 원문에서 찾는다.
export const essayCases = [
  { id: 'clean', text: '오늘 도서관에서 책을 읽었다. 친구와 좋아하는 장면을 이야기했다.', requiredCount: 0, protected: ['친구와 좋아하는 장면'] },
  { id: 'metaphor', text: '구름은 하늘이 덮은 솜이불이다. 내 마음에는 작은 고래가 산다.', requiredCount: 0, protected: ['솜이불', '작은 고래'] },
  { id: 'colloquial', text: '근데 오늘 진짜 짱 신났거든요! 친구가 “엄청 멋져!”라고 말했어요.', requiredCount: 0, protected: ['근데', '짱', '신났거든요', '엄청'] },
  { id: 'grammar', text: '나는 의사가 돼고 싶다. 할수 있다.', requiredCount: 2, expectedFragments: ['돼고', '할수'] },
  { id: 'mixed', text: '내 마음에는 작은 고래가 산다. 근데 오늘은 안되요.', requiredCount: 1, expectedFragments: ['안되요'], protected: ['작은 고래', '근데'] },
  { id: 'rhythm', text: '비가 톡톡, 톡톡, 톡톡 노래했다. 뛰었다. 또 뛰었다.', requiredCount: 0, protected: ['톡톡, 톡톡, 톡톡', '뛰었다. 또 뛰었다.'] },
  { id: 'intent', text: '친구가 장난으로 “나 천재임ㅋㅋ”라고 말했다.', requiredCount: 0, protected: ['나 천재임ㅋㅋ'] },
];

export const grammarCard = {
  original: '돼고', corrected: '되고', category: '헷갈리는 우리말', kind: 'required',
  reason: "'되다'의 어간 '되-'에 '-고'가 붙어요.", confidence: 'high', preserveVoice: true,
  intentionalExpression: false, question: "'돼고'에 '하/해'를 넣으면 어느 쪽이 자연스러울까요?",
  hint: "'하고'와 '해고'를 비교해 보세요.",
};
