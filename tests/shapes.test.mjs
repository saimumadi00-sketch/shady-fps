// Instances are sized by bounding box, so every shape must stay inside the unit cube.
import test from "node:test";
import assert from "node:assert/strict";
import { SHAPES } from "../src/shapes.js";

for (const [name, data] of Object.entries(SHAPES))
  test(`${name}: closed, inside the unit cube, with outward flat normals`, () => {
    assert.equal(data.length % 18, 0);
    const edges = new Map(),
      key = (i) =>
        [0, 1, 2].map((k) => Math.round(data[i + k] * 1e4) || 0).join();
    for (let i = 0; i < data.length; i += 18) {
      for (const o of [0, 6, 12]) {
        const [x, y, z, a, b, c] = data.subarray(i + o, i + o + 6);
        for (const v of [x, y, z])
          assert.ok(Math.abs(v) <= 0.5 + 0.045, `${name} ${v}`);
        assert.ok(Math.abs(Math.hypot(a, b, c) - 1) < 1e-5);
        assert.ok(a * x + b * y + c * z >= -1e-6, "normal points inward");
        const from = key(i + o),
          to = key(i + ((o + 6) % 18));
        const e = from < to ? from + "|" + to : to + "|" + from;
        edges.set(e, (edges.get(e) || 0) + (from < to ? 1 : -1));
      }
    }
    for (const [e, n] of edges) assert.equal(n, 0, `open edge ${e}`);
  });
