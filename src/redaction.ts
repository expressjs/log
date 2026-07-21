/**
 * Default redaction paths applied to every log line.
 *
 * These cover the most common secret-bearing fields in HTTP-style services
 * (authorization headers, cookies, API keys) plus a set of generic
 * secret-looking keys (`password`, `token`, `secret`, ...) including the
 * wildcarded nested variants.
 *
 * Callers may merge their own paths via {@link LoggerOptions.redact} or
 * replace the censor behavior entirely.
 */
export const defaultRedactionPaths: readonly string[] = [
  "req.headers.authorization",
  "req.headers.cookie",
  "req.headers['x-api-key']",
  "password",
  "token",
  "accessToken",
  "refreshToken",
  "secret",
  "*.password",
  "*.token",
  "*.secret",
];

/**
 * Normalised redaction configuration accepted by {@link createLogger}.
 *
 * - `string[]` - additional paths merged on top of {@link defaultRedactionPaths}.
 * - `{ paths?: string[]; remove?: boolean }` - additional paths merged on top
 *   of the defaults; when `remove` is `true`, the matched keys are stripped
 *   entirely instead of being masked with the default censor.
 */
export type RedactionConfig = string[] | { paths?: string[]; remove?: boolean };

/**
 * Merges caller-supplied redaction config with the default paths.
 *
 * Returns the Pino-shaped `{ paths, remove }` object. The default censor
 * (`[Redacted]`) is left untouched so callers can rely on a stable mask.
 */
export function resolveRedact(
  config: RedactionConfig | undefined,
): { paths: string[]; remove?: boolean } {
  if (config === undefined) {
    return { paths: [...defaultRedactionPaths] };
  }

  if (Array.isArray(config)) {
    return { paths: [...defaultRedactionPaths, ...config] };
  }

  const extra = config.paths ?? [];
  const merged: { paths: string[]; remove?: boolean } = {
    paths: [...defaultRedactionPaths, ...extra],
  };
  if (config.remove === true) {
    merged.remove = true;
  }
  return merged;
}
