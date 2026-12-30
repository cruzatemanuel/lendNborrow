/**
 * Emits a structured JSON info log line for Cloudflare Workers Logs.
 */
export function logInfo(payload: Record<string, unknown>): void {
  console.log(JSON.stringify({ level: 'info', ...payload }));
}

/**
 * Emits a structured JSON error log line for Cloudflare Workers Logs.
 */
export function logError(payload: Record<string, unknown>): void {
  console.error(JSON.stringify({ level: 'error', ...payload }));
}
