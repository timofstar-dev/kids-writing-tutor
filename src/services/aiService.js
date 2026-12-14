import { GoogleGenAI } from '@google/genai';
import { buildEssayPrompt } from './essayPrompt.js';
import { normalizeFeedback } from './feedbackPolicy.js';
import { reconcileVerifiedGrammar } from './grammarReview.js';

/**
 * 7대 핵심 첨삭 기준:
 * 1. 문장의 뼈대가 되는 주술 호응관계 확인
 * 2. 반복되는 단어와 구절은 이제 그만!
 * 3. 고유한 어휘와 비유, 나다운 말투 보존
 * 4. 문장에 주어와 목적어가 없어서 이해가 안돼요
 * 5. 헷갈리는 우리말 바로써요 (의/에, 돼/되, 안/않, 로서/로써, 다르다/틀리다, 가르치다/가리키다, 맞히다/맞추다, 띄다/띠다, 낫다/낳다, 이었다/이였다, 체하다/채하다, 같은/같이 띄어쓰기 등)
 * 6. 긴문장 자르기
 * 7. 띄어쓰기
 */

// 안정적인 3.x 모델 우선 순위 목록 (트래픽 폭주 시 자동 폴백)
const STABLE_MODELS_CASCADE = [
  'gemini-3.1-flash-lite',
  'gemini-3.8-flash',
  'gemini-3.5-flash-lite',
  'gemini-3.6-flash'
];

/**
 * 사용자 친화적인 한국어 에러 메시지로 정제
 */
function formatErrorMessage(err) {
  const errMsg = err?.message || String(err);
  
  if (errMsg.includes('503') || errMsg.includes('high demand') || errMsg.includes('UNAVAILABLE')) {
    return '현재 구글 AI 서버에 일시적인 접속 폭주(503)가 발생했습니다. 잠시 후(약 5~10초 뒤) 다시 시도해주시면 정상 작동합니다.';
  }
  if (errMsg.includes('429') || errMsg.includes('RESOURCE_EXHAUSTED')) {
    return '단시간에 너무 많은 요청이 발생했습니다(429). 5초 정도 잠시 기다린 후 다시 눌러주세요.';
  }
  if (errMsg.includes('404') || errMsg.includes('not found')) {
    return '선택한 AI 모델을 사용할 수 없습니다. 상단 설정에서 최신 모델(Gemini 3.1 Flash Lite)로 변경해주세요.';
  }
  if (errMsg.includes('API_KEY_INVALID') || errMsg.includes('API key not valid')) {
    return 'Gemini API 키가 올바르지 않습니다. 상단 [키 등록 필요]에서 키를 다시 확인해주세요.';
  }
  if (errMsg.includes('JSON') || errMsg.includes('SyntaxError') || errMsg.includes('position') || errMsg.includes('non-whitespace character')) {
    return 'AI 응답 형식을 처리하는 중 일시적인 문자 오류가 발생했습니다. 상단의 [⚡ 안정적인 모델로 재시도] 또는 [첨삭 받기]를 한 번 더 눌러주세요.';
  }
  
  return errMsg;
}

/**
 * AI 응답 텍스트에서 순수한 JSON 객체를 정밀 추출하고 파싱
 * (Gemini가 JSON 본문 앞뒤에 마크다운이나 사족을 덧붙이는 현상을 100% 방어)
 */
export function parseAiJsonResponse(rawText) {
  if (!rawText || !rawText.trim()) {
    throw new Error('AI 응답 내용이 비어 있습니다.');
  }

  let text = rawText.trim();

  // 1. 마크다운 코드 블록 표기 제거
  text = text.replace(/^```json\s*/i, '').replace(/^```\s*/i, '');
  text = text.replace(/\s*```$/i, '');

  // 2. 가장 바깥쪽의 시작 중괄호 '{' 와 끝 중괄호 '}'를 찾아 그 사이의 순수 JSON만 슬라이스
  // (예: Unexpected non-whitespace character after JSON at position ... 방지)
  const firstBrace = text.indexOf('{');
  const lastBrace = text.lastIndexOf('}');

  if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
    text = text.substring(firstBrace, lastBrace + 1);
  }

  // 3. 1차 표준 JSON 파싱 시도
  try {
    return JSON.parse(text);
  } catch (err1) {
    // 4. 후행 쉼표(trailing comma: `,}` 또는 `,]`) 등 문법 결함 정제 후 2차 시도
    try {
      const sanitized = text
        .replace(/,\s*([}\]])/g, '$1') // trailing comma 제거
        .replace(/[\u0000-\u001F\u007F-\u009F]/g, (ch) => {
          if (ch === '\n' || ch === '\r' || ch === '\t') return ch;
          return '';
        });
      return JSON.parse(sanitized);
    } catch (err2) {
      console.warn('JSON 정밀 파싱 실패, 원본 발췌:', text.slice(0, 300));
      throw new Error(`AI 응답 형식(JSON) 파싱 오류: ${err1.message}`);
    }
  }
}

export async function evaluateKidsEssay({ apiKey, essayText, grade = '초등 전학년', modelName = 'gemini-3.1-flash-lite' }) {
  if (!apiKey || !apiKey.trim()) {
    throw new Error('Gemini API 키가 입력되지 않았습니다. 상단에서 API 키를 확인해주세요.');
  }

  const ai = new GoogleGenAI({ apiKey });

  const prompt = buildEssayPrompt(essayText, grade);

  // 요청 모델을 우선으로 하고, 오류 발생 시 대체 모델들로 순차적 자동 시도
  const modelsToTry = [modelName, ...STABLE_MODELS_CASCADE.filter(m => m !== modelName)];
  let lastError = null;

  for (let i = 0; i < modelsToTry.length; i++) {
    const currentModel = modelsToTry[i];
    try {
      const response = await ai.models.generateContent({
        model: currentModel,
        contents: prompt,
        config: {
          responseMimeType: "application/json",
        }
      });

      const rawText = response.text;
      const result = parseAiJsonResponse(rawText);

      const reviewed = reconcileVerifiedGrammar(normalizeFeedback(result, essayText), essayText);
      return normalizeFeedback(reviewed, essayText);

    } catch (err) {
      lastError = err;
      const isHighDemand = err.message?.includes('503') || err.message?.includes('high demand') || err.message?.includes('UNAVAILABLE') || err.message?.includes('429');
      const isJsonParseError = err.message?.includes('JSON') || err.name === 'SyntaxError' || err.message?.includes('position');
      const isModelNotFound = err.message?.includes('404');
      
      // 재시도 가능한 오류(트래픽 초과, 모델 미지원, 일시적 JSON 파싱 결함)일 경우 다음 모델로 자동 폴백
      if ((isHighDemand || isJsonParseError || isModelNotFound) && i < modelsToTry.length - 1) {
        console.warn(`[우현글쌤] ${currentModel} 오류 (${err.message}). 다음 안정 모델(${modelsToTry[i + 1]})로 자동 전환 재시도 중...`);
        // 짧은 대기 후 다음 모델 시도
        await new Promise(res => setTimeout(res, 600));
        continue;
      }

      // 다른 심각한 에러이거나 마지막 모델인 경우 루프 종료
      break;
    }
  }

  console.error('AI 첨삭 최종 오류:', lastError);
  throw new Error(formatErrorMessage(lastError));
}

/**
 * 손글씨/스캔 이미지(또는 PDF 렌더링 캔버스)를 Gemini Vision으로 텍스트 추출 (OCR)
 */
export async function extractTextFromImage({ apiKey, base64Image, mimeType = 'image/jpeg', modelName = 'gemini-3.1-flash-lite' }) {
  if (!apiKey || !apiKey.trim()) {
    throw new Error('Gemini API 키가 필요합니다.');
  }

  const ai = new GoogleGenAI({ apiKey });

  // Base64 header prefix 제거
  const cleanBase64 = base64Image.replace(/^data:image\/\w+;base64,/, '');

  const prompt = `
이 이미지는 초등학생이 공책이나 원고지에 손으로 쓴 글(또는 인쇄된 글)입니다.
글씨가 삐뚤빼뚤하거나 오타가 있더라도 원래 학생이 쓴 글자 그대로 한국어 텍스트로 정확하게 판독(OCR)하여 옮겨 적어주세요.
- 줄바꿈과 문단 구분을 최대한 원본 그대로 유지하세요.
- 다른 부가 설명이나 인사말 없이 오직 판독된 글 텍스트만 출력하세요.
`;

  const modelsToTry = [modelName, ...STABLE_MODELS_CASCADE.filter(m => m !== modelName)];
  let lastError = null;

  for (let i = 0; i < modelsToTry.length; i++) {
    const currentModel = modelsToTry[i];
    try {
      const response = await ai.models.generateContent({
        model: currentModel,
        contents: [
          {
            inlineData: {
              data: cleanBase64,
              mimeType: mimeType
            }
          },
          prompt
        ]
      });

      return response.text ? response.text.trim() : '';
    } catch (err) {
      lastError = err;
      const isHighDemand = err.message?.includes('503') || err.message?.includes('high demand') || err.message?.includes('UNAVAILABLE') || err.message?.includes('429');
      if (isHighDemand && i < modelsToTry.length - 1) {
        console.warn(`[우현글쌤 OCR] ${currentModel} 모델 트래픽 초과. 대체 모델(${modelsToTry[i + 1]})로 시도...`);
        await new Promise(res => setTimeout(res, 800));
        continue;
      }
      if (err.message?.includes('404') && i < modelsToTry.length - 1) {
        continue;
      }
      break;
    }
  }

  console.error('손글씨 판독 최종 오류:', lastError);
  throw new Error(formatErrorMessage(lastError) || '손글씨 이미지 인식에 실패했습니다. 직접 타이핑하시거나 텍스트 파일로 입력해주세요.');
}
