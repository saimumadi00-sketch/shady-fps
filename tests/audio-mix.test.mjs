// Mixing rules on a fake Web Audio graph: which cues the voice cap may drop, and what suppression muffles.
import test from "node:test";
import assert from "node:assert/strict";
import { AudioManager, MUFFLE_FLOOR } from "../src/audio.js";

// Minimal Web Audio stand-in: every node records what it connects to; params record targets.
function fakeAudio() {
  const nodes = [];
  const param = () => ({
    value: 0,
    targets: [],
    setValueAtTime() {},
    linearRampToValueAtTime() {},
    exponentialRampToValueAtTime() {},
    cancelScheduledValues() {},
    setTargetAtTime(v) {
      this.targets.push(v);
    },
  });
  const node = (type) => {
    const n = new Proxy(
      { type, out: [], connect(t) { n.out.push(t); }, disconnect() {}, start() {}, stop() {} },
      { get: (o, k) => (k in o ? o[k] : (o[k] = typeof k === "string" ? param() : undefined)) },
    );
    nodes.push(n);
    return n;
  };
  class Context {
    constructor() {
      this.sampleRate = 1000;
      this.currentTime = 1; // past play()'s 26 ms guard against doubled local shots
      this.state = "running";
      this.destination = node("destination");
      this.listener = {};
    }
    resume() { return Promise.resolve(); }
    createBuffer(channels, length) {
      return { duration: length / 1000, getChannelData: () => new Float32Array(length) };
    }
  }
  for (const t of ["Gain", "BiquadFilter", "DynamicsCompressor", "Convolver", "Oscillator", "BufferSource", "Panner", "WaveShaper"])
    Context.prototype["create" + t] = () => node(t);
  return { Context, nodes };
}
// Does any path lead from `from` to `to`?
const reaches = (from, to, seen = new Set()) =>
  from === to || (!seen.has(from) && (seen.add(from), from.out.some((n) => reaches(n, to, seen))));

function setup() {
  const fake = fakeAudio();
  globalThis.window = { AudioContext: fake.Context };
  globalThis.fetch = undefined; // no recordings: synthesized cues only
  const audio = new AudioManager({ values: { sound: true, volume: 80 } });
  audio.unlock();
  return { audio, fake };
}
const far = { x: 60, y: 1.6, z: 0 },
  near = { x: 12, y: 1.6, z: 0 };

test("the player's own cues still play when the world voice cap is full", () => {
  const { audio } = setup();
  audio.voices = 500;
  for (const kind of ["hit", "headshot", "kill", "hurt", "shot", "step"]) {
    const before = audio.voices;
    audio.play(kind, 0.5);
    assert.equal(audio.voices, before + 1, `${kind} was dropped`);
  }
});
test("audio the browser suspended mid-match is resumed by the next cue", () => {
  const { audio } = setup();
  let resumed = 0;
  audio.context.state = "suspended";
  audio.context.resume = () => (resumed++, Promise.resolve());
  audio.play("shot", 1);
  assert.equal(resumed, 1);
});
test("world cues are still capped so a big firefight cannot pile up sounds", () => {
  const { audio } = setup();
  audio.voices = 500;
  audio.play("step", 0.5, 0, far);
  audio.play("shot", 0.5, 0, far);
  assert.equal(audio.voices, 500);
});
test("nearby enemies' steps and shots play even when the cap is full", () => {
  const { audio } = setup();
  audio.voices = 500;
  audio.play("step", 0.5, 0, near);
  audio.play("shot", 0.5, 0, near);
  assert.equal(audio.voices, 502);
});
test("suppression muffles world sounds but not the player's own cues", () => {
  const { audio, fake } = setup();
  const dest = audio.context.destination;
  const outOf = (kind, source) => {
    const first = fake.nodes.length;
    audio.play(kind, 0.5, 0, source);
    return fake.nodes[first]; // play() creates its output gain first
  };
  const hit = outOf("hit", null),
    shot = outOf("shot", null),
    remote = outOf("shot", far);
  assert.ok(reaches(hit, dest) && !reaches(hit, audio.muffle), "hit marker bypasses the muffle");
  assert.ok(shot.out.includes(audio.master) && audio.reverb.out.length === 1 && audio.reverb.out[0] === audio.muffle, "own gun bypasses the muffle directly; shared reverb passes through it");
  assert.ok(reaches(remote, audio.muffle) && reaches(remote, dest), "world shot is muffled");
});
test("full suppression keeps the world audible above the muffle floor", () => {
  const { audio } = setup();
  audio.setMuffle(1);
  assert.equal(audio.muffle.frequency.targets.at(-1), MUFFLE_FLOOR);
  assert.ok(MUFFLE_FLOOR >= 4000);
});
