const test = require("node:test");
const assert = require("node:assert/strict");
const { normalizeRating, getStarState } = require("./rating.js");

test("films without a valid whole rating remain unrated", () => {
  for (const value of [undefined, null, 0, 6, 2.5, "4"]) {
    assert.equal(normalizeRating(value), null);
  }
  assert.deepEqual(getStarState(null), [false, false, false, false, false]);
});

test("ratings from one through five highlight the matching number of stars", () => {
  for (let rating = 1; rating <= 5; rating += 1) {
    assert.equal(normalizeRating(rating), rating);
    assert.deepEqual(getStarState(rating), Array.from({ length: 5 }, (_, index) => index < rating));
  }
});
