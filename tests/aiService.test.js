import { beforeEach, describe, expect, it, vi } from 'vitest';
const { generateContent } = vi.hoisted(() => ({ generateContent: vi.fn() }));
vi.mock('@google/genai', () => ({ GoogleGenAI: class { models = { generateContent }; } }));
import { evaluateKidsEssay, extractTextFromImage, parseAiJsonResponse } from '../src/services/aiService.js';
import { essayCases, grammarCard } from './essayCases.js';

beforeEach(() => generateContent.mockReset());
describe('AI 서비스 연결 계약 (실제 모델 판단 검증과 별개)', () => {
  it.each(essayCases)('$id: 프롬프트와 반환 정책을 실제 서비스 경로에서 검증한다', async ({ text, requiredCount }) => {
    const cards = requiredCount ? [{ ...grammarCard, ...(text.includes('안되요') ? { original: '안되요', corrected: '안 돼요' } : {}) }] : [];
    generateContent.mockResolvedValue({ text: JSON.stringify({ sentenceCorrections: cards, finalPolishedEssay: 'AI 대필', studentRevision: 'AI 대필' }) });
    const result = await evaluateKidsEssay({ apiKey: 'test-key', essayText: text });
    const request = generateContent.mock.calls[0][0];
    expect(request.contents).toContain('최소 교정 개수는 없습니다');
    expect(request.contents).toContain('질문(question)');
    expect(request.contents).toContain('고유한 어휘, 비유');
    expect(request.contents).not.toContain('반드시 최소 5개');
    expect(request.contents).toContain(JSON.stringify(text));
    expect(result.finalPolishedEssay).toBe(text);
    expect(result).not.toHaveProperty('studentRevision');
    if (!requiredCount) expect(result.sentenceCorrections).toHaveLength(0);
  });
  it('응답 장애 시 기존 모델 폴백을 유지한다', async () => {
    generateContent.mockRejectedValueOnce(new Error('503 UNAVAILABLE')).mockResolvedValue({ text: '{"sentenceCorrections":[]}' });
    const result = await evaluateKidsEssay({ apiKey: 'test', essayText: '내 글', modelName: 'preferred' });
    expect(generateContent.mock.calls.map(([r]) => r.model)).toEqual(['preferred', 'gemini-3.1-flash-lite']);
    expect(result.originalEssay).toBe('내 글');
  });
  it('마크다운 응답과 후행 쉼표를 처리한다', () => {
    expect(parseAiJsonResponse('```json\n{"sentenceCorrections":[],}\n```')).toEqual({ sentenceCorrections: [] });
  });
  it('OCR은 원문 그대로 옮기는 기존 경로를 유지한다', async () => {
    generateContent.mockResolvedValue({ text: ' 짱 신났다! ' });
    expect(await extractTextFromImage({ apiKey: 'test', base64Image: 'data:image/png;base64,AAAA', mimeType: 'image/png' })).toBe('짱 신났다!');
    expect(generateContent.mock.calls[0][0].contents[0].inlineData.data).toBe('AAAA');
  });
});
