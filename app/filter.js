// Return the films that match the selected watch-status filter.
function filterMovies(movies, filter) {
  if (filter === "watched") return movies.filter((movie) => movie.watched);
  if (filter === "not-watched") return movies.filter((movie) => !movie.watched);
  return movies;
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { filterMovies };
}
