import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { resolveTransport } from "../../src/transport.ts";
import type { LoggerTransport } from "../../src/types.ts";

describe("resolveTransport", () => {
  it("selects pino-pretty when env is development and transport is omitted", () => {
    const result = resolveTransport(undefined, "development");
    assert.equal(result.kind, "transport");
    if (result.kind !== "transport") return;
    assert.equal(result.transport.target, "pino-pretty");
    assert.equal(result.transport.options?.destination, 2);
  });

  it("selects stdout NDJSON when env is production and transport is omitted", () => {
    const result = resolveTransport(undefined, "production");
    assert.equal(result.kind, "none");
  });

  it("defaults to stdout when env is undefined-y", () => {
    assert.equal(resolveTransport(undefined, "").kind, "none");
  });

  it('honors an explicit "stdout" override in development', () => {
    const result = resolveTransport("stdout", "development") as { kind: string };
    assert.equal(result.kind, "none");
  });

  it('honors an explicit "pretty" override in production', () => {
    const result = resolveTransport("pretty", "production");
    assert.equal(result.kind, "transport");
    if (result.kind !== "transport") return;
    assert.equal(result.transport.target, "pino-pretty");
  });

  it("passes a DestinationStream through as a stream destination", () => {
    const stream = { write(_msg: string) {} };
    const result = resolveTransport(stream as LoggerTransport, "production");
    assert.equal(result.kind, "stream");
    if (result.kind !== "stream") return;
    assert.equal(result.stream, stream);
  });

  it("passes a TransportSingleOptions through verbatim", () => {
    const transport: LoggerTransport = {
      target: "pino/file",
      options: { destination: "/tmp/log" },
    };
    const result = resolveTransport(transport, "production");
    assert.equal(result.kind, "transport");
    if (result.kind !== "transport") return;
    assert.equal(result.transport.target, "pino/file");
    assert.equal(result.transport.options?.destination, "/tmp/log");
  });

  it("rejects an invalid transport shape", () => {
    assert.throws(
      () => resolveTransport({ bogus: true } as unknown as LoggerTransport, "production"),
      /Invalid transport/,
    );
  });
});
