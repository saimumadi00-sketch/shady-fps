// Bangla text: whole phrases, values inside sentences, dotted lists, and numerals.
import test from "node:test";
import assert from "node:assert/strict";
import { translate } from "../src/bangla.js";
import { WEAPONS } from "../src/weapons.js";
import { LOADOUTS } from "../src/loadouts.js";
import { TDM_MAPS } from "../src/maps/tdm-maps.js";
import { TeamManager } from "../src/match.js";
import { ACTIONS } from "../src/bindings.js";

test("phrases, values, lists and numerals", () => {
  for (const [english, bangla] of [
    ["  Deploy ", "  যুদ্ধে নামুন "],
    ["First to 30", "আগে ৩০ কিল"],
    ["Rahim got you with a headshot", "রহিম আপনাকে হেডশট করেছে"],
    ["You  ·  Karim", "আপনি  ·  করিম"],
    ["Low ammo · R to reload", "গুলি কম · R চেপে রিলোড"],
    ["07:00", "০৭:০০"],
    ["AK-74", "AK-74"],
    ["Something new", "Something new"],
    ["", ""],
  ])
    assert.equal(translate(english), bangla);
  // The page observer sees its own output, which must settle at once.
  for (const s of ["Deploy", "First to 30", "Rahim eliminated you"])
    assert.equal(translate(translate(s)), translate(s));
});

test("maps, classes, guns, keys and the squads all have Bangla", () => {
  for (const text of [
    ...TDM_MAPS.flatMap((m) => [m.name, m.location, m.tagline, m.description]),
    ...Object.values(LOADOUTS).flatMap((l) => [l.name, l.description]),
    ...WEAPONS.map((w) => w.description),
    ...TeamManager.createActors().map((a) => a.name),
    ...ACTIONS.map((a) => a.label),
  ])
    assert.match(translate(text), /[\u0980-\u09ff]/, text);
});
