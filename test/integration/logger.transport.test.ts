import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { Writable } from "node:stream";

import { createLogger } from "../../src/logger.ts";
import type { LoggerOptions } from "../../src/types.ts";

/**
 * In-memory destination stream that buffers completed lines.
 */
class CaptureStream extends Writable {
  readonly lines: string[] = [];
  private buffer = "";

  override _write(chunk: Buffer | string, _enc: string, done: () => void): void {
    this.buffer += typeof chunk === "string" ? chunk : chunk.toString("utf8");
    let nl: number;
    while ((nl = this.buffer.indexOf("\n")) >= 0) {
      this.lines.push(this.buffer.slice(0, nl));
      this.buffer = this.buffer.slice(nl + 1);
    }
    done();
  }
}

const envSnapshot = { ...process.env };
before(() => {
  delete process.env.LOG_LEVEL;
  delete process.env.NODE_ENV;
});
after(() => {
  for (const k of Object.keys(process.env)) {
    if (!(k in envSnapshot)) delete process.env[k];
  }
  for (const [k, v] of Object.entries(envSnapshot)) {
    process.env[k] = v;
  }
});

describe("createLogger: transport branches", () => {
  describe('case "none" — stdout NDJSON', () => {
    it("emits NDJSON when transport is omitted and env is production", () => {
      const stream = new CaptureStream();
      const originalWrite = process.stdout.write.bind(process.stdout);
      process.stdout.write = ((chunk: string | Uint8Array) => {
        stream.write(typeof chunk === "string" ? chunk : Buffer.from(chunk).toString("utf8"));
        return true;
      }) as typeof process.stdout.write;

      try {
        const logger = createLogger({
          service: "stdout-svc",
          version: "1.0.0",
          env: "production",
        });
        logger.info("stdout hello");
      } finally {
        process.stdout.write = originalWrite;
      }

      assert.equal(stream.lines.length, 1);
      const line = JSON.parse(stream.lines[0]);
      assert.equal(line.service, "stdout-svc");
      assert.equal(line.version, "1.0.0");
      assert.equal(line.msg, "stdout hello");
      assert.equal(line.env, "production");
    });

    it('emits NDJSON when transport is explicitly "stdout"', () => {
      const stream = new CaptureStream();
      const originalWrite = process.stdout.write.bind(process.stdout);
      process.stdout.write = ((chunk: string | Uint8Array) => {
        stream.write(typeof chunk === "string" ? chunk : Buffer.from(chunk).toString("utf8"));
        return true;
      }) as typeof process.stdout.write;

      try {
        const logger = createLogger({
          service: "explicit-stdout",
          env: "development",
          transport: "stdout",
        });
        logger.warn("explicit stdout");
      } finally {
        process.stdout.write = originalWrite;
      }

      assert.equal(stream.lines.length, 1);
      const line = JSON.parse(stream.lines[0]);
      assert.equal(line.service, "explicit-stdout");
      assert.equal(line.level, "warn");
      assert.equal(line.msg, "explicit stdout");
    });
  });

  describe('case "transport" — pino-pretty', () => {
    it("creates a functional logger when env is development (pretty transport)", () => {
      // pino-pretty runs in a worker thread and writes to stderr (fd 2).
      // We only verify the logger is constructed and can emit without
      // throwing — capturing worker-thread output synchronously is not
      // practical.
      const logger = createLogger({
        service: "dev-svc",
        env: "development",
      });
      assert.equal(typeof logger.info, "function");
      assert.doesNotThrow(() => logger.info("dev hello"));
    });

    it('creates a functional logger with transport: "pretty"', () => {
      const logger = createLogger({
        service: "pretty-svc",
        env: "production",
        transport: "pretty",
      });
      assert.equal(typeof logger.info, "function");
      assert.doesNotThrow(() => logger.info("pretty hello"));
    });

    it("creates a functional logger with a TransportSingleOptions", () => {
      const logger = createLogger({
        service: "tsvc",
        env: "production",
        transport: {
          target: "pino-pretty",
          options: { destination: 2, colorize: false },
        },
      });
      assert.equal(typeof logger.info, "function");
      assert.doesNotThrow(() => logger.info("tsvc hello"));
    });
  });
});

describe("createLogger: validation (integration)", () => {
  it("throws when service is missing", () => {
    assert.throws(
      () => createLogger({} as LoggerOptions),
      /options\.service is required/,
    );
  });

  it("throws when service is empty", () => {
    assert.throws(
      () => createLogger({ service: "" }),
      /options\.service is required/,
    );
  });

  it("throws when options is null", () => {
    assert.throws(
      () => createLogger(null as unknown as LoggerOptions),
      /options must be an object/,
    );
  });
});
