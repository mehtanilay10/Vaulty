import { AI_RETRY_BASE_DELAY_MS, AI_RETRY_MAX_DELAY_MS } from "./config";
import { AiErrorCode, classifyAiError } from "./error-codes";

export interface AiRetrySchedule {
  attempts: number;
  availableAt: Date;
}

export function calculateRetrySchedule(attempts: number): AiRetrySchedule {
  const exponentialDelay = AI_RETRY_BASE_DELAY_MS * Math.pow(2, attempts);
  const jitter = Math.random() * 1000;
  const delay = Math.min(exponentialDelay + jitter, AI_RETRY_MAX_DELAY_MS);
  const availableAt = new Date(Date.now() + delay);
  return { attempts: attempts + 1, availableAt };
}

export function shouldRetry(error: unknown, attempts: number, maxAttempts: number): boolean {
  if (attempts >= maxAttempts) return false;
  const { code } = classifyAiError(error);
  const retryable = new Set<AiErrorCode>([
    AiErrorCode.RATE_LIMIT,
    AiErrorCode.SERVER_ERROR,
    AiErrorCode.TIMEOUT,
    AiErrorCode.DOWNLOAD_ERROR,
    AiErrorCode.UPLOAD_ERROR,
  ]);
  return retryable.has(code);
}
