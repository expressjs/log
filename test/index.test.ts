import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { hello } from "../src/index.ts";

describe("hello", () => {
  it("returns a greeting string", () => {
    assert.equal(hello(), "hello from @express/log");
  });

  it("returns a non-empty string", () => {
    assert.ok(hello().length > 0);
  });
});
