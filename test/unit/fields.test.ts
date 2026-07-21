import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { hostname } from "node:os";

import { buildBaseFields } from "../../src/fields.ts";

describe("buildBaseFields", () => {
  it("returns all standard fields", () => {
    const base = buildBaseFields({
      service: "my-api",
      name: "http",
      version: "1.2.3",
      env: "production",
      base: undefined,
    });

    assert.equal(base.service, "my-api");
    assert.equal(base.env, "production");
    assert.equal(base.host, hostname());
    assert.equal(base.pid, process.pid);
    assert.equal(base.runtime, `node@${process.version}`);
    assert.deepEqual(base.logger, { name: "http" });
    assert.equal(base.version, "1.2.3");
  });

  it("omits `version` when not supplied", () => {
    const base = buildBaseFields({
      service: "svc",
      name: "svc",
      version: undefined,
      env: "production",
      base: undefined,
    });
    assert.equal(base.version, undefined);
  });

  it("includes `version` when supplied", () => {
    const base = buildBaseFields({
      service: "svc",
      name: "svc",
      version: "0.0.0",
      env: "production",
      base: undefined,
    });
    assert.equal(base.version, "0.0.0");
  });

  it("merges caller `base` fields on top of the standard fields", () => {
    const base = buildBaseFields({
      service: "svc",
      name: "svc",
      version: undefined,
      env: "production",
      base: { region: "eu-west-1", az: "eu-west-1a" },
    });
    assert.equal(base.region, "eu-west-1");
    assert.equal(base.az, "eu-west-1a");
    assert.equal(base.service, "svc");
    assert.equal(base.env, "production");
  });

  it("caller `base` overrides win over standard fields", () => {
    const base = buildBaseFields({
      service: "svc",
      name: "svc",
      version: "1.0.0",
      env: "production",
      base: { version: "9.9.9" },
    });
    assert.equal(base.version, "9.9.9");
  });

  it("caller-supplied `logger` replaces the default nested object", () => {
    const base = buildBaseFields({
      service: "svc",
      name: "svc",
      version: undefined,
      env: "production",
      base: { logger: { name: "custom", extra: true } },
    });
    assert.deepEqual(base.logger, { name: "custom", extra: true });
  });

  it("does not mutate the caller-supplied base object", () => {
    const callerBase = { region: "eu-west-1" };
    buildBaseFields({
      service: "svc",
      name: "svc",
      version: undefined,
      env: "production",
      base: callerBase,
    });
    assert.deepEqual(callerBase, { region: "eu-west-1" });
  });
});
