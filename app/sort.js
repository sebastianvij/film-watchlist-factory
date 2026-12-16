// Return films in the selected display order without changing the saved list.
function sortMovies(movies, sort) {
  if (sort === "title-asc") {
    return [...movies].sort((first, second) =>
      first.title.localeCompare(second.title, undefined, { sensitivity: "base" })
    );
  }

  return movies;
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { sortMovies };
}
