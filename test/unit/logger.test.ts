import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";

import { createLogger } from "../../src/logger.ts";
import type { LoggerOptions, LoggerTransport } from "../../src/types.ts";

/** Minimal DestinationStream that discards output — used for unit tests. */
function nullStream(): LoggerTransport {
  return { write(_msg: string) {} } as unknown as LoggerTransport;
}


// `process.env` is shared across tests; snapshot and restore so test order
// does not leak LOG_LEVEL / NODE_ENV between cases.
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

describe("createLogger: option validation and resolution", () => {
  describe("required `service` option", () => {
    it("throws when options is missing service", () => {
      assert.throws(
        () => createLogger({} as LoggerOptions),
        /options\.service is required/,
      );
    });

    it("throws when service is an empty string", () => {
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

    it("throws when options is a primitive", () => {
      assert.throws(
        () => createLogger(42 as unknown as LoggerOptions),
        /options must be an object/,
      );
    });

    it("accepts a non-empty service string", () => {
      const logger = createLogger({
        service: "svc",
        env: "production",
        transport: nullStream(),
      });
      assert.equal(typeof logger.info, "function");
    });
  });

  describe("level resolution precedence", () => {
    it("explicit level option takes precedence over LOG_LEVEL env", () => {
      process.env.LOG_LEVEL = "debug";
      try {
        const logger = createLogger({
          service: "svc",
          env: "production",
          level: "warn",
          transport: nullStream(),
        });
        assert.equal(logger.level, "warn");
      } finally {
        delete process.env.LOG_LEVEL;
      }
    });

    it("honors LOG_LEVEL env when level option is omitted", () => {
      process.env.LOG_LEVEL = "debug";
      try {
        const logger = createLogger({
          service: "svc",
          env: "production",
          transport: nullStream(),
        });
        assert.equal(logger.level, "debug");
      } finally {
        delete process.env.LOG_LEVEL;
      }
    });

    it("defaults to info when neither option nor env is set", () => {
      const logger = createLogger({
        service: "svc",
        env: "production",
        transport: nullStream(),
      });
      assert.equal(logger.level, "info");
    });
  });

  describe("env resolution precedence", () => {
    it("explicit env option takes precedence over NODE_ENV", () => {
      process.env.NODE_ENV = "staging";
      try {
        const logger = createLogger({
          service: "svc",
          env: "production",
          transport: nullStream(),
        });
        // env is internal to the factory; we assert via the child logger's
        // bindings to confirm the option flowed through without relying on
        // emission.
        const bindings = logger.bindings();
        assert.equal(bindings.env, "production");
      } finally {
        delete process.env.NODE_ENV;
      }
    });

    it("uses NODE_ENV when env option is omitted", () => {
      process.env.NODE_ENV = "staging";
      try {
        const logger = createLogger({
          service: "svc",
          transport: nullStream(),
        });
        const bindings = logger.bindings();
        assert.equal(bindings.env, "staging");
      } finally {
        delete process.env.NODE_ENV;
      }
    });

    it("defaults to development when neither option nor NODE_ENV is set", () => {
      const logger = createLogger({
        service: "svc",
        transport: nullStream(),
      });
      const bindings = logger.bindings();
      assert.equal(bindings.env, "development");
    });
  });

  describe("name resolution", () => {
    it("uses service as the default name", () => {
      const logger = createLogger({
        service: "my-svc",
        env: "production",
        transport: nullStream(),
      });
      const bindings = logger.bindings();
      assert.deepEqual(bindings.logger, { name: "my-svc" });
    });

    it("honors an explicit name option", () => {
      const logger = createLogger({
        service: "svc",
        name: "http",
        env: "production",
        transport: nullStream(),
      });
      const bindings = logger.bindings();
      assert.deepEqual(bindings.logger, { name: "http" });
    });
  });

  describe("transport selection", () => {
    it('creates a logger with transport: "stdout" (case "none")', () => {
      const logger = createLogger({
        service: "svc",
        env: "production",
        transport: "stdout",
      });
      assert.equal(typeof logger.info, "function");
      assert.equal(logger.level, "info");
    });

    it("creates a logger with a TransportSingleOptions (case \"transport\")", () => {
      // Uses pino-pretty as the target; we only verify the logger is
      // constructed without throwing. No emission — the worker thread
      // is detached and cleaned up on process exit.
      const logger = createLogger({
        service: "svc",
        env: "production",
        transport: {
          target: "pino-pretty",
          options: { destination: 2 },
        },
      });
      assert.equal(typeof logger.info, "function");
    });

    it('creates a logger with transport: "pretty"', () => {
      const logger = createLogger({
        service: "svc",
        env: "production",
        transport: "pretty",
      });
      assert.equal(typeof logger.info, "function");
    });
  });
});
