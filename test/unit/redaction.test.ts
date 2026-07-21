import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  defaultRedactionPaths,
  resolveRedact,
} from "../../src/redaction.ts";

describe("defaultRedactionPaths", () => {
  it("includes the documented secret-bearing paths", () => {
    const expected = [
      "req.headers.authorization",
      "req.headers.cookie",
      "req.headers['x-api-key']",
      "password",
      "token",
      "accessToken",
      "refreshToken",
      "secret",
      "*.password",
      "*.token",
      "*.secret",
    ];
    assert.deepEqual([...defaultRedactionPaths], expected);
  });
});

describe("resolveRedact", () => {
  it("returns the defaults when no config is provided", () => {
    const resolved = resolveRedact(undefined);
    assert.deepEqual(resolved.paths, [...defaultRedactionPaths]);
    assert.equal(resolved.remove, undefined);
  });

  it("merges caller-supplied array paths on top of the defaults", () => {
    const resolved = resolveRedact(["user.ssn", "req.body.card"]);
    assert.ok(resolved.paths.includes("user.ssn"));
    assert.ok(resolved.paths.includes("req.body.card"));
    assert.ok(resolved.paths.includes("password"));
    assert.equal(resolved.remove, undefined);
  });

  it("merges { paths } object form on top of the defaults", () => {
    const resolved = resolveRedact({ paths: ["internal.secret"] });
    assert.ok(resolved.paths.includes("internal.secret"));
    assert.ok(resolved.paths.includes("token"));
    assert.equal(resolved.remove, undefined);
  });

  it("passes `remove: true` through to strip keys entirely", () => {
    const resolved = resolveRedact({ remove: true });
    assert.equal(resolved.remove, true);
  });

  it("omits `remove` when explicitly false", () => {
    const resolved = resolveRedact({ remove: false });
    assert.equal(resolved.remove, undefined);
  });

  it("handles an empty paths array", () => {
    const resolved = resolveRedact({ paths: [] });
    assert.deepEqual(resolved.paths, [...defaultRedactionPaths]);
  });

  it("does not mutate the default path list", () => {
    const before = [...defaultRedactionPaths];
    resolveRedact(["extra.path"]);
    assert.deepEqual([...defaultRedactionPaths], before);
  });
});
