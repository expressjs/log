import type { Logger as PinoLogger, DestinationStream, TransportSingleOptions } from "pino";

import type { Level } from "./levels.ts";
import type { RedactionConfig } from "./redaction.ts";

/**
 * A Pino logger with the standard {@express/log} base fields baked in.
 *
 * Consumers should treat this as an opaque logger: call `.info/.warn/...` and
 * use `.child(bindings)` to attach scoped context (e.g. `req_id`,
 * `trace_id`).
 */
export type Logger = PinoLogger;

/**
 * Transport config accepted by {@link createLogger}.
 *
 * - `"stdout"` - emit NDJSON to `process.stdout` (default in production).
 * - `"pretty"` - emit prettified, colorized output to `process.stderr` via
 *   `pino-pretty` (default in development).
 * - A {@link DestinationStream} - write directly to an in-process stream.
 *   Useful for tests and adapters that need synchronous access to log lines.
 * - A Pino {@link TransportSingleOptions} - forwarded verbatim to Pino, e.g.
 *   `{ target: "pino-pretty", options: { destination: 2 } }`.
 */
export type LoggerTransport =
  | "stdout"
  | "pretty"
  | DestinationStream
  | TransportSingleOptions;

/**
 * Options for {@link createLogger}.
 */
export interface LoggerOptions {
  /**
   * Service identifier. **Required.** Emitted as the `service` field on
   * every log line and used as the default `logger.name`.
   */
  service: string;
  /**
   * Optional logger name surfaced as `logger.name`. Defaults to `service`.
   */
  name?: string;
  /**
   * Service version surfaced as `version`. Consumers typically pass the
   * `version` from their `package.json`.
   */
  version?: string;
  /**
   * Environment surfaced as `env`. Defaults to `process.env.NODE_ENV` or
   * `"development"` when unset.
   */
  env?: string;
  /**
   * Minimum level to emit. Defaults to `process.env.LOG_LEVEL` or `"info"`.
   */
  level?: Level;
  /**
   * Additional redaction paths merged on top of
   * {@link defaultRedactionPaths}. Pass `{ remove: true }` to strip matched
   * keys entirely instead of masking them.
   */
  redact?: RedactionConfig;
  /**
   * Override the transport selection. When omitted, the transport is
   * derived from {@link env}: `"development"` selects `pino-pretty` to
   * `stderr`, anything else selects NDJSON to `stdout`.
   */
  transport?: LoggerTransport;
  /**
   * Extra base fields merged into every log line, alongside the standard
   * fields. Useful for static deployment metadata (e.g. `region`, `az`).
   * Caller-supplied keys override defaults.
   */
  base?: Record<string, unknown>;
}

/**
 * Shape of every emitted log line. Documented so consumers (and downstream
 * log shippers) can rely on a stable contract.
 *
 * Reserved correlation fields (`req_id`, `trace_id`, `span_id`, `user_id`,
 * `tenant_id`) are intentionally omitted here: they are populated by child
 * logger bindings, not by the core, and may be absent on any given line.
 */
export interface LogFields {
  /** Epoch milliseconds. */
  time: number;
  /** Level label (e.g. `info`, `error`). */
  level: string;
  /** Free-form message. */
  msg: string;
  /** Service identifier. */
  service: string;
  /** Service version, if provided. */
  version?: string;
  /** Environment. */
  env: string;
  /** Hostname at logger creation. */
  host: string;
  /** Operating-system process id. */
  pid: number;
  /** Runtime identifier, e.g. `node@v24.0.0`. */
  runtime: string;
  /** Logger name (nested under `logger`). */
  logger: { name: string };
}
