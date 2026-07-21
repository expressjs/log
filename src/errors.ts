import { stdSerializers, type SerializerFn } from "pino";

/**
 * Default error serializer.
 *
 * Wraps Pino's `stdSerializers.err` (which already produces `type`,
 * `message`, `stack`, plus cause chains and aggregate errors) and layers in
 * the Node `code` property when present, since Node system errors
 * (`ENOENT`, `ECONNRESET`, ...) carry actionable context in `err.code` that
 * is otherwise lost on the standard serializer.
 *
 * Non-Error values are returned unchanged so callers can pass arbitrary
 * objects through `{ err }` without a throw.
 */
export const serializeError: SerializerFn = (err: unknown): unknown => {
  const serialized = stdSerializers.err(err as Error);

  if (
    serialized === null
    || typeof serialized !== "object"
    || typeof err !== "object"
    || err === null
  ) {
    return serialized;
  }

  const raw = err as Record<string, unknown>;
  const out = serialized as Record<string, unknown>;

  if (typeof raw.code === "string" && out.code === undefined) {
    out.code = raw.code;
  }
  return out;
};
