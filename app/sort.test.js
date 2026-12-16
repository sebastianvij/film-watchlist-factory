const test = require("node:test");
const assert = require("node:assert/strict");
const { sortMovies } = require("./sort.js");

const movies = [
  { title: "Zebra", watched: false },
  { title: "apple", watched: true },
  { title: "Mango", watched: false },
];

test("default order returns films in their original order", () => {
  assert.deepEqual(sortMovies(movies, "default"), movies);
});

test("title sort orders films alphabetically without changing the source list", () => {
  assert.deepEqual(sortMovies(movies, "title-asc"), [movies[1], movies[2], movies[0]]);
  assert.deepEqual(movies.map((movie) => movie.title), ["Zebra", "apple", "Mango"]);
});
