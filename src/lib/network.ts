/**
 * Detects "the network itself is unreachable" errors (no internet, DNS failure, blocked request).
 * Retrying these cannot help and multiplies the failed requests, so callers fail fast on them.
 */
export function isNetworkUnreachable(error: unknown, depth = 0): boolean {
  if (depth > 5 || error === null || error === undefined) return false
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true
  if (typeof error === 'string') return /failed to fetch|networkerror|err_name_not_resolved|err_internet_disconnected|fetch failed|enotfound|getaddrinfo|load failed/i.test(error)
  if (typeof error !== 'object') return false
  const record = error as { name?: unknown; message?: unknown; shortMessage?: unknown; details?: unknown; cause?: unknown }
  const text = [record.name, record.shortMessage, record.message, record.details].filter((part): part is string => typeof part === 'string').join(' ')
  return isNetworkUnreachable(text, depth + 1) || isNetworkUnreachable(record.cause, depth + 1)
}

export const NETWORK_UNREACHABLE_MESSAGE =
  'Could not reach the BNB testnet RPC. Check your internet connection, VPN or DNS, then try again. If it keeps failing, check VITE_BNB_TESTNET_RPC_URL in .env.local.'
