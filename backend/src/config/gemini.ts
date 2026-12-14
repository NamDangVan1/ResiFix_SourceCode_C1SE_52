import { readGeminiEnv } from './env';

type GeminiPurpose = 'chat' | 'classification' | 'technician-guidance' | 'transcription';
type GeminiKeyStatus = 'PRESENT' | 'MISSING' | 'EMPTY' | 'PLACEHOLDER';

export function getGeminiConfig(purpose: GeminiPurpose) {
  const rawKey = readGeminiEnv('GEMINI_API_KEY');
  const key = rawKey?.trim();
  let keyStatus: GeminiKeyStatus = 'PRESENT';
  if (rawKey === undefined) keyStatus = 'MISSING';
  else if (!key) keyStatus = 'EMPTY';
  else if (key.includes('YOUR_GEMINI_API_KEY') || key === 'mock-key-for-test') keyStatus = 'PLACEHOLDER';

  const classificationModel = readGeminiEnv('GEMINI_CLASSIFICATION_MODEL')?.trim();
  const models = {
    chat: readGeminiEnv('GEMINI_CHAT_MODEL')?.trim() || classificationModel,
    classification: classificationModel,
    'technician-guidance': readGeminiEnv('GEMINI_TECHNICIAN_GUIDANCE_MODEL')?.trim() || classificationModel,
    transcription: readGeminiEnv('GEMINI_TRANSCRIPTION_MODEL')?.trim(),
  };
  return {
    apiKey: keyStatus === 'PRESENT' ? key : undefined,
    keyStatus,
    modelName: models[purpose] || 'gemini-3.1-flash-lite',
  };
}
