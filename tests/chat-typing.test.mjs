import assert from "node:assert/strict";
import { activeTypers, typingLabel, TYPING_EXPIRES_MS, TYPING_KEEPALIVE_MS } from "../src/lib/chat-typing-model.mjs";

assert.equal(typingLabel(["Jimmy"]), "Jimmy is typing…");
assert.equal(typingLabel(["Jimmy", "Sam"]), "Jimmy and Sam are typing…");
assert.equal(typingLabel(["Jimmy", "Sam", "Alex"]), "3 people are typing…");
assert.equal(typingLabel([]), "");
assert.deepEqual(activeTypers([{ id: "self", expiresAt: 6000 }, { id: "expired", expiresAt: 1000 }, { id: "peer", expiresAt: 5000 }], 2000, "self"), [{ id: "peer", expiresAt: 5000 }]);
assert.ok(TYPING_KEEPALIVE_MS < TYPING_EXPIRES_MS, "continuous typing must refresh before expiration");
console.log("Typing labels, self filtering, expiration, and continuous keep-alive passed.");