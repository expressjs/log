import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { level } from "../../src/levels.ts";

describe("level", () => {
  it("exposes the six standard pino level labels", () => {
    assert.deepEqual({ ...level }, {
      trace: "trace",
      debug: "debug",
      info: "info",
      warn: "warn",
      error: "error",
      fatal: "fatal",
    });
  });

  it("is a readonly const object (values match keys)", () => {
    for (const key of Object.keys(level) as (keyof typeof level)[]) {
      assert.equal(level[key], key);
    }
  });
});
