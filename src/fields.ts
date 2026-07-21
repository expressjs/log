import { hostname } from "node:os";

/**
 * Builds the standard base bindings emitted on every log line.
 *
 * Returned object is spread into Pino's `base` option. Caller-supplied
 * `base` overrides are merged on top, so consumers can replace any default
 * (e.g. `version`) without losing the others.
 *
 * `pid` and `host` are captured at logger creation time: a long-lived
 * process does not re-evaluate them on every log line, which matches the
 * semantics of Pino's own defaults.
 */
export function buildBaseFields(input: {
  service: string;
  name: string;
  version: string | undefined;
  env: string;
  base: Record<string, unknown> | undefined;
}): Record<string, unknown> {
  const { service, name, version, env, base } = input;

  const standard: Record<string, unknown> = {
    service,
    env,
    host: hostname(),
    pid: process.pid,
    runtime: `node@${process.version}`,
    logger: { name },
  };
  if (version !== undefined) {
    standard.version = version;
  }

  if (base === undefined) {
    return standard;
  }

  // Shallow-merge with caller overrides winning. The `logger` object is
  // replaced wholesale if the caller provides one - this is intentional so
  // consumers can fully control the nested shape if needed.
  return { ...standard, ...base };
}
