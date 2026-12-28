/**
 * Which addresses the app may open for a caller.
 *
 * @module lib/web-address
 */

/**
 * Parses an http or https address, or returns undefined for anything else.
 * Other schemes, such as file:, can show the app's own files and access token.
 */
export function parseWebAddress(address: string, base?: string): URL | undefined {
  if (!URL.canParse(address, base)) return undefined
  const url = new URL(address, base)
  return ['http:', 'https:'].includes(url.protocol) ? url : undefined
}
