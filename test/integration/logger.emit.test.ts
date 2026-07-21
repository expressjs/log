import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { Writable } from "node:stream";

import { createLogger } from "../../src/logger.ts";
import type { Logger, LoggerOptions, LoggerTransport } from "../../src/types.ts";

/**
 * In-memory destination stream. Each completed line (newline-terminated) is
 * pushed to `lines`. Used in place of `process.stdout` so tests can assert
 * against parsed JSON synchronously.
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

function makeCaptureStream(): CaptureStream & { write: (msg: string) => void } {
  const stream = new CaptureStream();
  return stream as CaptureStream & { write: (msg: string) => void };
}

/** Builds a logger that writes NDJSON to an in-memory capture stream. */
function makeLogger(opts: LoggerOptions): { logger: Logger; stream: CaptureStream } {
  const stream = makeCaptureStream();
  const logger = createLogger({ ...opts, transport: stream as unknown as LoggerTransport });
  return { logger, stream };
}

// `process.env` is shared across tests; snapshot and restore so test order
// does not leak LOG_LEVEL / NODE_ENV between cases.
const envSnapshot = { ...process.env };
before(() => {
  // Tests construct loggers with explicit env where it matters; clear the
  // ambient vars so defaults are deterministic.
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

describe("createLogger: end-to-end emission", () => {
  describe("standard fields", () => {
    it("emits every standard field in the JSON line", () => {
      const { logger, stream } = makeLogger({
        service: "my-api",
        version: "1.2.3",
        env: "production",
      });
      logger.info("request received");

      const line = JSON.parse(stream.lines[0]);
      assert.equal(line.level, "info");
      assert.equal(line.msg, "request received");
      assert.equal(line.service, "my-api");
      assert.equal(line.version, "1.2.3");
      assert.equal(line.env, "production");
      assert.equal(typeof line.host, "string");
      assert.ok(line.host.length > 0);
      assert.equal(line.pid, process.pid);
      assert.equal(line.runtime, `node@${process.version}`);
      assert.deepEqual(line.logger, { name: "my-api" });
      assert.equal(typeof line.time, "number");
    });

    it("omits `version` when not supplied", () => {
      const { logger, stream } = makeLogger({
        service: "svc",
        env: "production",
      });
      logger.info("hi");
      const line = JSON.parse(stream.lines[0]);
      assert.equal(line.version, undefined);
    });

    it("uses `service` as the default logger.name", () => {
      const { logger, stream } = makeLogger({
        service: "default-name",
        env: "production",
      });
      logger.info("hi");
      const line = JSON.parse(stream.lines[0]);
      assert.deepEqual(line.logger, { name: "default-name" });
    });

    it("honors an explicit `name` option", () => {
      const { logger, stream } = makeLogger({
        service: "svc",
        name: "http",
        env: "production",
      });
      logger.info("hi");
      const line = JSON.parse(stream.lines[0]);
      assert.deepEqual(line.logger, { name: "http" });
    });

    it("merges caller `base` fields into every line", () => {
      const { logger, stream } = makeLogger({
        service: "svc",
        env: "production",
        base: { region: "eu-west-1" },
      });
      logger.info("hi");
      const line = JSON.parse(stream.lines[0]);
      assert.equal(line.region, "eu-west-1");
      assert.equal(line.service, "svc");
    });

    it("emits the level as a string label, not a numeric value", () => {
      const { logger, stream } = makeLogger({
        service: "svc",
        env: "production",
      });
      logger.warn("hi");
      const line = JSON.parse(stream.lines[0]);
      assert.equal(line.level, "warn");
      assert.equal(typeof line.level, "string");
    });
  });

  describe("level filtering", () => {
    it("defaults to info: debug suppressed, info emitted", () => {
      const { logger, stream } = makeLogger({
        service: "svc",
        env: "production",
      });
      logger.debug("should not appear");
      logger.info("should appear");
      assert.equal(stream.lines.length, 1);
      const line = JSON.parse(stream.lines[0]);
      assert.equal(line.level, "info");
      assert.equal(line.msg, "should appear");
    });

    it("honors the LOG_LEVEL env var when level option is omitted", () => {
      process.env.LOG_LEVEL = "debug";
      try {
        const { logger, stream } = makeLogger({
          service: "svc",
          env: "production",
        });
        logger.debug("debug line");
        assert.equal(stream.lines.length, 1);
        const line = JSON.parse(stream.lines[0]);
        assert.equal(line.level, "debug");
      } finally {
        delete process.env.LOG_LEVEL;
      }
    });

    it("explicit level option takes precedence over LOG_LEVEL", () => {
      process.env.LOG_LEVEL = "debug";
      try {
        const { logger, stream } = makeLogger({
          service: "svc",
          env: "production",
          level: "warn",
        });
        logger.debug("hidden");
        logger.info("hidden");
        logger.warn("visible");
        assert.equal(stream.lines.length, 1);
        const line = JSON.parse(stream.lines[0]);
        assert.equal(line.level, "warn");
      } finally {
        delete process.env.LOG_LEVEL;
      }
    });
  });

  describe("env resolution", () => {
    it("defaults env to development when NODE_ENV is unset", () => {
      const { logger, stream } = makeLogger({ service: "svc" });
      logger.info("hi");
      const line = JSON.parse(stream.lines[0]);
      assert.equal(line.env, "development");
    });

    it("uses NODE_ENV when env option is omitted", () => {
      process.env.NODE_ENV = "staging";
      try {
        const { logger, stream } = makeLogger({ service: "svc" });
        logger.info("hi");
        const line = JSON.parse(stream.lines[0]);
        assert.equal(line.env, "staging");
      } finally {
        delete process.env.NODE_ENV;
      }
    });
  });

  describe("NDJSON shape", () => {
    it("emits a single parseable JSON line per call in production", () => {
      const { logger, stream } = makeLogger({
        service: "svc",
        env: "production",
      });
      logger.info("hi");
      assert.equal(stream.lines.length, 1);
      JSON.parse(stream.lines[0]);
    });
  });

  describe("child logger", () => {
    it("merges child bindings into every subsequent line without losing base fields", () => {
      const { logger, stream } = makeLogger({
        service: "svc",
        version: "1.0.0",
        env: "production",
      });
      const child = logger.child({ req_id: "abc" });
      child.info({ user_id: "u-1" }, "authenticated");

      const line = JSON.parse(stream.lines[0]);
      assert.equal(line.req_id, "abc");
      assert.equal(line.user_id, "u-1");
      assert.equal(line.service, "svc");
      assert.equal(line.version, "1.0.0");
      assert.deepEqual(line.logger, { name: "svc" });
    });

    it("grandchild bindings layer on top of child bindings", () => {
      const { logger, stream } = makeLogger({
        service: "svc",
        env: "production",
      });
      const child = logger.child({ req_id: "abc" });
      const grandchild = child.child({ trace_id: "t-1" });
      grandchild.info("hi");
      const line = JSON.parse(stream.lines[0]);
      assert.equal(line.req_id, "abc");
      assert.equal(line.trace_id, "t-1");
    });
  });

  describe("redaction", () => {
    it("masks `password` and `token` by default", () => {
      const { logger, stream } = makeLogger({
        service: "svc",
        env: "production",
      });
      logger.info({
        password: "hunter2",
        token: "abc.def.ghi",
        public: "ok",
      }, "auth attempt");

      const line = JSON.parse(stream.lines[0]);
      assert.equal(line.password, "[Redacted]");
      assert.equal(line.token, "[Redacted]");
      assert.equal(line.public, "ok");
    });

    it("merges caller-supplied paths on top of the defaults", () => {
      const { logger, stream } = makeLogger({
        service: "svc",
        env: "production",
        redact: ["user.ssn"],
      });
      logger.info({ user: { ssn: "000-00-0000", name: "ada" } }, "hi");

      const line = JSON.parse(stream.lines[0]);
      assert.equal(line.user.ssn, "[Redacted]");
      assert.equal(line.user.name, "ada");
    });

    it("strips matched keys entirely when remove: true", () => {
      const { logger, stream } = makeLogger({
        service: "svc",
        env: "production",
        redact: { paths: ["password"], remove: true },
      });
      logger.info({ password: "hunter2", public: "ok" }, "hi");

      const line = JSON.parse(stream.lines[0]);
      assert.equal(line.password, undefined);
      assert.equal(line.public, "ok");
    });
  });

  describe("error serializer", () => {
    it("produces err.type, err.message, err.stack", () => {
      const { logger, stream } = makeLogger({
        service: "svc",
        env: "production",
      });
      const err = new Error("boom");
      logger.error({ err }, "request failed");

      const line = JSON.parse(stream.lines[0]);
      assert.equal(line.err.type, "Error");
      assert.equal(line.err.message, "boom");
      assert.ok(typeof line.err.stack === "string");
      assert.ok(line.err.stack.includes("boom"));
    });

    it("includes `err.code` for Node system errors", () => {
      const { logger, stream } = makeLogger({
        service: "svc",
        env: "production",
      });
      const err = new Error("no such file");
      (err as NodeJS.ErrnoException).code = "ENOENT";
      logger.error({ err }, "io failed");

      const line = JSON.parse(stream.lines[0]);
      assert.equal(line.err.code, "ENOENT");
      assert.equal(line.err.type, "Error");
    });

    it("passes non-Error values through unchanged", () => {
      const { logger, stream } = makeLogger({
        service: "svc",
        env: "production",
      });
      logger.error({ err: { notAnError: true } }, "hi");

      const line = JSON.parse(stream.lines[0]);
      assert.deepEqual(line.err, { notAnError: true });
    });
  });
});
