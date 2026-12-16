const test = require("node:test");
const assert = require("node:assert/strict");
const { filterMovies } = require("./filter.js");

const movies = [
  { title: "Watched film", watched: true },
  { title: "Unwatched film", watched: false },
];

test("All returns every film", () => {
  assert.deepEqual(filterMovies(movies, "all"), movies);
});

test("Watched returns only watched films", () => {
  assert.deepEqual(filterMovies(movies, "watched"), [movies[0]]);
});

test("Not Watched returns only unwatched films", () => {
  assert.deepEqual(filterMovies(movies, "not-watched"), [movies[1]]);
});

test("filtering does not modify the source list", () => {
  filterMovies(movies, "watched");
  assert.deepEqual(movies, [
    { title: "Watched film", watched: true },
    { title: "Unwatched film", watched: false },
  ]);
});
