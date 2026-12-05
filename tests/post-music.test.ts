import assert from "node:assert/strict";
import { parsePostMusic, toPostMusic } from "../src/lib/post-music";

assert.equal(toPostMusic({ trackName: "Song" }), null, "no preview means not attachable");
assert.equal(toPostMusic({ trackName: "Song", previewUrl: "http://x/a.m4a" }), null, "insecure preview rejected");
const m = toPostMusic({ trackName: "Song", artistName: "Art", previewUrl: "https://x/a.m4a", artworkUrl100: "https://x/100x100bb.jpg" });
assert.equal(m?.artworkUrl, "https://x/300x300bb.jpg");
assert.deepEqual(parsePostMusic(m), m);
assert.equal(parsePostMusic({ title: "x", previewUrl: "javascript:alert(1)" }), null);
console.log("Passed: post music attach + parse rules.");
