import type { DestinationStream, TransportSingleOptions } from "pino";

import type { LoggerTransport } from "./types.ts";

/** Pino transport target for the bundled prettifier. */
const PRETTY_TARGET = "pino-pretty";

/**
 * Resolves the transport selection for a logger.
 *
 * Returns one of:
 * - `{ kind: "none" }` - emit NDJSON to `process.stdout` via Pino's default
 *   destination.
 * - `{ kind: "transport"; transport }` - forward to a Pino worker-thread
 *   transport (used for `pino-pretty` and caller-supplied transport configs).
 * - `{ kind: "stream"; stream }` - write to an in-process
 *   {@link DestinationStream} (used by tests and adapters).
 *
 * When `transport` is omitted the env drives the choice: `development`
 * selects `pino-pretty` to `stderr`; anything else selects NDJSON to stdout.
 */
export function resolveTransport(
  transport: LoggerTransport | undefined,
  env: string,
):
  | { kind: "none" }
  | { kind: "transport"; transport: TransportSingleOptions }
  | { kind: "stream"; stream: DestinationStream } {
  if (transport === undefined) {
    if (env === "development") {
      return {
        kind: "transport",
        transport: {
          target: PRETTY_TARGET,
          options: { destination: 2, colorize: true, translateTime: "SYS:HH:MM:ss.l" },
        },
      };
    }
    return { kind: "none" };
  }

  if (transport === "stdout") {
    return { kind: "none" };
  }

  if (transport === "pretty") {
    return {
      kind: "transport",
      transport: {
        target: PRETTY_TARGET,
        options: { destination: 2, colorize: true, translateTime: "SYS:HH:MM:ss.l" },
      },
    };
  }

  // DestinationStream is an object with a `write` method; TransportSingleOptions
  // requires a `target` string. The branches are mutually exclusive.
  if (typeof transport === "object" && transport !== null) {
    if ("target" in transport && typeof transport.target === "string") {
      return { kind: "transport", transport: transport as TransportSingleOptions };
    }
    if ("write" in transport && typeof transport.write === "function") {
      return { kind: "stream", stream: transport as DestinationStream };
    }
  }

  throw new TypeError(
    `Invalid transport: expected "stdout", "pretty", a DestinationStream, or a Pino TransportSingleOptions. Received ${
      transport === null ? "null" : typeof transport
    }`,
  );
}
