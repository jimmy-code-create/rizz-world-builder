import assert from "node:assert/strict";
import { MAX_POST_IMAGES, postImages, validatePostImages } from "../src/lib/post-quality";

const photo = new File(["photo"], "photo.jpg", { type: "image/jpeg" });
assert.equal(MAX_POST_IMAGES, 6);
assert.doesNotThrow(() => validatePostImages(Array.from({ length: 6 }, () => photo)));
assert.throws(() => validatePostImages(Array.from({ length: 7 }, () => photo)), /six/);
assert.throws(() => validatePostImages([new File([], "empty.jpg", { type: "image/jpeg" })]), /50MB/);
assert.throws(() => validatePostImages([new File(["video"], "clip.mp4", { type: "video/mp4" })]), /image/);
assert.deepEqual(postImages({ media_url: "legacy.jpg", media_type: "image" }), ["legacy.jpg"]);
assert.deepEqual(postImages({ media_url: "first.jpg", media_urls: ["first.jpg", "second.jpg"] }), ["first.jpg", "second.jpg"]);
assert.deepEqual(postImages({ media_url: "clip.mp4", media_type: "video" }), []);
console.log("Passed: six-photo limit, file validation, gallery order, legacy images, and reel preservation.");