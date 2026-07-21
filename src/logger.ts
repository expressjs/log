import pino, { type LoggerOptions as PinoLoggerOptions } from "pino";

import { buildBaseFields } from "./fields.ts";
import { serializeError } from "./errors.ts";
import { level as LEVELS, type Level } from "./levels.ts";
import { resolveRedact } from "./redaction.ts";
import { resolveTransport } from "./transport.ts";
import type { Logger, LoggerOptions } from "./types.ts";

/**
 * Resolves the effective level: explicit option > `LOG_LEVEL` env > `info`.
 */
function resolveLevel(option: Level | undefined): Level {
  if (option !== undefined) {
    return option;
  }
  const fromEnv = process.env.LOG_LEVEL;
  if (typeof fromEnv === "string" && fromEnv.length > 0) {
    return fromEnv as Level;
  }
  return LEVELS.info;
}

/**
 * Resolves the effective env: explicit option > `NODE_ENV` > `development`.
 */
function resolveEnv(option: string | undefined): string {
  if (option !== undefined) {
    return option;
  }
  return process.env.NODE_ENV ?? "development";
}

/**
 * Creates a {@link Logger} with the standard {@express/log} base fields
 * baked in.
 *
 * @example
 * ```ts
 * import { createLogger } from "@express/log";
 *
 * const logger = createLogger({ service: "my-api", version: "1.2.3" });
 * logger.info("request received");
 *
 * const reqLogger = logger.child({ req_id: "abc" });
 * reqLogger.info({ user_id: "u-1" }, "authenticated");
 * ```
 *
 * @throws {TypeError} if `service` is missing or empty.
 */
export function createLogger(options: LoggerOptions): Logger {
  if (options === null || typeof options !== "object") {
    throw new TypeError("createLogger: options must be an object");
  }
  const service = options.service;
  if (typeof service !== "string" || service.length === 0) {
    throw new TypeError(
      "createLogger: options.service is required and must be a non-empty string",
    );
  }

  const name = options.name ?? service;
  const env = resolveEnv(options.env);
  const resolvedLevel = resolveLevel(options.level);
  const base = buildBaseFields({
    service,
    name,
    version: options.version,
    env,
    base: options.base,
  });
  const redact = resolveRedact(options.redact);
  const transport = resolveTransport(options.transport, env);

  const pinoOptions: PinoLoggerOptions = {
    base,
    level: resolvedLevel,
    redact,
    // Emit the level as a string label (`info`) rather than the integer
    // numeric value, so downstream consumers do not need to know Pino's
    // level mapping.
    formatters: {
      level: (label: string) => ({ level: label }),
    },
    serializers: {
      err: serializeError,
    },
  };

  switch (transport.kind) {
    case "none":
      return pino(pinoOptions);
    case "transport":
      return pino({ ...pinoOptions, transport: transport.transport });
    case "stream":
      return pino(pinoOptions, transport.stream);
  }
}
