/**
 * Stable level labels re-exported so consumers do not need to depend on
 * `pino` directly for typing.
 *
 * The string values mirror Pino's built-in level labels. Keeping them as a
 * const object lets the public API evolve independently of Pino internals.
 */
export const level = {
  trace: "trace",
  debug: "debug",
  info: "info",
  warn: "warn",
  error: "error",
  fatal: "fatal",
} as const;

export type Level = (typeof level)[keyof typeof level];
