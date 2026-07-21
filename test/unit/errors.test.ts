import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { serializeError } from "../../src/errors.ts";

describe("serializeError", () => {
  it("produces type, message, and stack for a plain Error", () => {
    const err = new Error("boom");
    const serialized = serializeError(err) as Record<string, unknown>;
    assert.equal(serialized.type, "Error");
    assert.equal(serialized.message, "boom");
    assert.ok(typeof serialized.stack === "string");
    assert.ok((serialized.stack as string).includes("boom"));
  });

  it("uses the constructor name as type for subclassed errors", () => {
    class CustomError extends Error {
      constructor(message: string) {
        super(message);
        this.name = "CustomError";
      }
    }
    const serialized = serializeError(new CustomError("nope")) as Record<string, unknown>;
    assert.equal(serialized.type, "CustomError");
    assert.equal(serialized.message, "nope");
  });

  it("includes `code` for Node system errors", () => {
    const err = new Error("no such file");
    (err as NodeJS.ErrnoException).code = "ENOENT";
    const serialized = serializeError(err) as Record<string, unknown>;
    assert.equal(serialized.code, "ENOENT");
    assert.equal(serialized.type, "Error");
  });

  it("does not overwrite `code` when the serializer already produced one", () => {
    // pino-std-serializers copies own enumerable props onto the serialized
    // object, so `code` already lands there. We only fill it in if missing.
    const err = new Error("x");
    (err as NodeJS.ErrnoException).code = "ECONNRESET";
    const serialized = serializeError(err) as Record<string, unknown>;
    assert.equal(serialized.code, "ECONNRESET");
  });

  it("passes non-Error values through unchanged", () => {
    assert.deepEqual(serializeError({ notAnError: true } as unknown), { notAnError: true });
  });

  it("passes primitives through unchanged", () => {
    assert.equal(serializeError("string-error" as unknown), "string-error");
    assert.equal(serializeError(42 as unknown), 42);
    assert.equal(serializeError(null as unknown), null);
    assert.equal(serializeError(undefined as unknown), undefined);
  });

  it("preserves additional own enumerable properties on the error", () => {
    const err = new Error("x");
    (err as unknown as Record<string, unknown>).extra = "value";
    const serialized = serializeError(err) as Record<string, unknown>;
    assert.equal(serialized.extra, "value");
  });

  it("fills in `code` when it is non-enumerable on the error", () => {
    // pino-std-serializers copies own enumerable properties via `for...in`,
    // so a non-enumerable `code` would NOT be copied onto the serialized
    // output. Our guard then fills it in from `raw.code`.
    const err = new Error("system failure");
    Object.defineProperty(err, "code", {
      value: "ENOENT",
      enumerable: false,
      writable: true,
      configurable: true,
    });
    const serialized = serializeError(err) as Record<string, unknown>;
    assert.equal(serialized.code, "ENOENT");
  });

  it("does not set `code` when the error has no code property", () => {
    const err = new Error("plain");
    const serialized = serializeError(err) as Record<string, unknown>;
    assert.equal(serialized.code, undefined);
  });
});
