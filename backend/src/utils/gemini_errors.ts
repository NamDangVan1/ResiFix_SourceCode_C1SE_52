import { GoogleGenerativeAIAbortError, GoogleGenerativeAIFetchError } from '@google/generative-ai';

export function getGeminiFailureReason(error: unknown): string {
  if (error instanceof GoogleGenerativeAIAbortError) return 'GEMINI_TIMEOUT';
  if (error instanceof GoogleGenerativeAIFetchError) {
    if (error.status === 429) return 'GEMINI_QUOTA_EXCEEDED';
    if (error.status === 401 || error.errorDetails?.some((detail) => /^API_KEY_/.test(detail.reason ?? ''))) {
      return 'GEMINI_API_KEY_REJECTED';
    }
    if (error.status === 403) return 'GEMINI_ACCESS_DENIED';
    if (error.status === 404) return 'GEMINI_MODEL_UNAVAILABLE';
    if (error.status && error.status >= 500) return 'GEMINI_UPSTREAM_UNAVAILABLE';
  } else if (error instanceof Error) {
    if (error.message === 'EMPTY_GEMINI_RESPONSE') return 'EMPTY_GEMINI_RESPONSE';
    if (error.name === 'AbortError' || error.name === 'TimeoutError') return 'GEMINI_TIMEOUT';
    if (/fetch failed|network error|ENOTFOUND|EAI_AGAIN|ECONN(?:RESET|REFUSED)/i.test(error.message)) {
      return 'GEMINI_NETWORK_ERROR';
    }
  }
  return 'GEMINI_CALL_FAILED';
}
