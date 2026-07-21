/**
 * @express/log
 *
 * Logger for the ExpressJS ecosystem, built on top of Pino.
 *
 * Emits a single, consistent set of base fields (`service`, `version`, `env`,
 * `host`, `pid`, `runtime`, `logger.name`) across every project under
 * `expressjs`, `pillarjs`, and `jshttp`. Pure logs for now - no OpenTelemetry
 * or tracing plumbing - but the schema and child-logger API leave room for
 * per-request correlation fields (`req_id`, `trace_id`, `span_id`, ...)
 * to be layered on later via `logger.child({...})` without breaking shape.
 *
 * @example
 * ```ts
 * import { createLogger } from "@express/log";
 *
 * const logger = createLogger({ service: "my-api", version: "1.2.3" });
 * logger.info("request received");
 * ```
 */

export { createLogger } from "./logger.ts";
export { level } from "./levels.ts";
export type { Logger, LoggerOptions, LoggerTransport, LogFields } from "./types.ts";
export { defaultRedactionPaths, resolveRedact } from "./redaction.ts";
export type { RedactionConfig } from "./redaction.ts";
export { serializeError } from "./errors.ts";
export { resolveTransport } from "./transport.ts";
export { buildBaseFields } from "./fields.ts";
export type { Level } from "./levels.ts";
