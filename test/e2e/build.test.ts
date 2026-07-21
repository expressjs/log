import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, resolve as pathResolve } from "node:path";

const repoRoot = pathResolve(dirname(fileURLToPath(import.meta.url)), "..", "..");

/**
 * End-to-end smoke tests.
 *
 * Unlike the unit and integration suites, these tests:
 *  1. Require the built `dist/` artifact (the test:e2e script runs `tsc` first).
 *  2. Spawn a real Node subprocess that imports `./dist/index.js` as a consumer
 *     would, exercising the package manifest, the emitted ESM, and the
 *     transport lifecycle (including the `pino-pretty` worker thread writing
 *     to fd 2).
 *
 * They catch build/manifest/runtime-ESM regressions that in-process tests
 * (which import `src/*.ts` directly) cannot.
 */

/** Runs `node -e <script>` in the repo root, returning { stdout, stderr, status }. */
function runNode(script: string, env: NodeJS.ProcessEnv = {}): {
  stdout: string;
  stderr: string;
  status: number | null;
} {
  const result = spawnSync(process.execPath, ["-e", script], {
    cwd: repoRoot,
    env: { ...process.env, ...env },
    encoding: "utf8",
  });
  return {
    stdout: result.stdout ?? "",
    stderr: result.stderr ?? "",
    status: result.status,
  };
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

describe("e2e: built artifact", () => {
  describe("NDJSON to stdout (production)", () => {
    it("emits a single parseable JSON line with all standard fields", () => {
      const script = `
        import('./dist/index.js').then((m) => {
          m.createLogger({ service: 'e2e-svc', version: '1.0.0', env: 'production' }).info('hello');
        });
      `;
      const { stdout, status } = runNode(script, { NODE_ENV: "production" });
      assert.equal(status, 0);

      const lines = stdout.trim().split("\n");
      assert.equal(lines.length, 1, `expected exactly one line, got: ${JSON.stringify(stdout)}`);

      const line = JSON.parse(lines[0]);
      assert.equal(line.level, "info");
      assert.equal(line.msg, "hello");
      assert.equal(line.service, "e2e-svc");
      assert.equal(line.version, "1.0.0");
      assert.equal(line.env, "production");
      assert.equal(typeof line.host, "string");
      assert.ok(line.host.length > 0);
      assert.equal(typeof line.pid, "number");
      assert.ok(typeof line.runtime === "string" && line.runtime.startsWith("node@"));
      assert.deepEqual(line.logger, { name: "e2e-svc" });
      assert.equal(typeof line.time, "number");
    });

    it("emits the level as a string label", () => {
      const { stdout, status } = runNode(`
        import('./dist/index.js').then((m) => {
          m.createLogger({ service: 'lvl', env: 'production' }).warn('careful');
        });
      `, { NODE_ENV: "production" });
      assert.equal(status, 0);
      const line = JSON.parse(stdout.trim());
      assert.equal(line.level, "warn");
      assert.equal(typeof line.level, "string");
    });

    it("child logger preserves base fields and merges bindings", () => {
      const { stdout, status } = runNode(`
        import('./dist/index.js').then((m) => {
          const l = m.createLogger({ service: 'child-svc', version: '2.0.0', env: 'production' });
          l.child({ req_id: 'r-1', trace_id: 't-1' }).info({ user_id: 'u-1' }, 'req');
        });
      `, { NODE_ENV: "production" });
      assert.equal(status, 0);
      const line = JSON.parse(stdout.trim());
      assert.equal(line.service, "child-svc");
      assert.equal(line.version, "2.0.0");
      assert.equal(line.req_id, "r-1");
      assert.equal(line.trace_id, "t-1");
      assert.equal(line.user_id, "u-1");
    });

    it("redacts secret fields by default", () => {
      const { stdout, status } = runNode(`
        import('./dist/index.js').then((m) => {
          m.createLogger({ service: 'redact', env: 'production' })
            .info({ password: 'hunter2', token: 'abc', public: 'ok' }, 'auth');
        });
      `, { NODE_ENV: "production" });
      assert.equal(status, 0);
      const line = JSON.parse(stdout.trim());
      assert.equal(line.password, "[Redacted]");
      assert.equal(line.token, "[Redacted]");
      assert.equal(line.public, "ok");
    });

    it("serializes errors with type, message, stack, and code", () => {
      const { stdout, status } = runNode(`
        import('./dist/index.js').then((m) => {
          const err = new Error('boom');
          err.code = 'ECONNRESET';
          m.createLogger({ service: 'err-svc', env: 'production' }).error({ err }, 'failed');
        });
      `, { NODE_ENV: "production" });
      assert.equal(status, 0);
      const line = JSON.parse(stdout.trim());
      assert.equal(line.err.type, "Error");
      assert.equal(line.err.message, "boom");
      assert.equal(line.err.code, "ECONNRESET");
      assert.ok(typeof line.err.stack === "string");
    });
  });

  describe("pino-pretty to stderr (development)", () => {
    it("writes pretty-formatted output to stderr in development", () => {
      const { stderr, status } = runNode(`
        import('./dist/index.js').then((m) => {
          m.createLogger({ service: 'dev-svc', env: 'development' }).info('dev hello');
        });
      `, { NODE_ENV: "development" });
      assert.equal(status, 0);
      // pino-pretty produces multi-line, human-readable output on stderr.
      // We assert on the presence of the service name and message rather
      // than exact formatting, which is pino-pretty's concern.
      assert.ok(stderr.includes("dev hello"), `expected stderr to contain the message, got: ${JSON.stringify(stderr)}`);
      assert.ok(stderr.includes("dev-svc"), `expected stderr to contain the service name, got: ${JSON.stringify(stderr)}`);
    });

    it("keeps stdout empty in development (output goes to stderr)", () => {
      const { stdout, status } = runNode(`
        import('./dist/index.js').then((m) => {
          m.createLogger({ service: 'dev-stdout', env: 'development' }).info('quiet stdout');
        });
      `, { NODE_ENV: "development" });
      assert.equal(status, 0);
      assert.equal(stdout.trim(), "");
    });
  });

  describe("LOG_LEVEL env var", () => {
    it("honors LOG_LEVEL=debug to emit debug lines", () => {
      const { stdout, status } = runNode(`
        import('./dist/index.js').then((m) => {
          m.createLogger({ service: 'lvl-env', env: 'production' }).debug('debug-line');
        });
      `, { NODE_ENV: "production", LOG_LEVEL: "debug" });
      assert.equal(status, 0);
      const line = JSON.parse(stdout.trim());
      assert.equal(line.level, "debug");
      assert.equal(line.msg, "debug-line");
    });
  });

  describe("validation", () => {
    it("exits non-zero when service is missing", () => {
      const { status, stderr } = runNode(`
        import('./dist/index.js').then((m) => {
          m.createLogger({});
        });
      `);
      assert.notEqual(status, 0);
      assert.match(stderr, /options\.service is required/);
    });
  });
});
