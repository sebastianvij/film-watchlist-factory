const STORAGE_KEY = "film-watchlist";

const addForm = document.querySelector("#add-form");
const titleInput = document.querySelector("#movie-title");
const message = document.querySelector("#form-message");
const movieList = document.querySelector("#movie-list");
const emptyState = document.querySelector("#empty-state");
const filmCount = document.querySelector("#film-count");
const watchFilter = document.querySelector("#watch-filter");
const filmSort = document.querySelector("#film-sort");

let movies = loadMovies();
let currentFilter = "all";
let currentSort = "default";

// Load only valid saved entries; malformed or unavailable local storage starts with an empty list.
function loadMovies() {
  try {
    const savedMovies = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    if (!Array.isArray(savedMovies)) return [];

    return savedMovies.filter(
      (movie) => movie && typeof movie.title === "string" && typeof movie.watched === "boolean"
    ).map((movie) => ({ ...movie, rating: normalizeRating(movie.rating) }));
  } catch {
    return [];
  }
}

// Save the current list so film titles and watched status persist in this browser.
function saveMovies() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(movies));
}

// Rebuild the list and its empty state and count after each change.
function renderMovies() {
  movieList.replaceChildren();
  const visibleMovies = filterMovies(sortMovies(movies, currentSort), currentFilter);
  emptyState.hidden = visibleMovies.length > 0;
  filmCount.textContent = currentFilter === "all"
    ? `${movies.length} ${movies.length === 1 ? "film" : "films"}`
    : `${visibleMovies.length} of ${movies.length} films`;

  if (visibleMovies.length === 0) {
    emptyState.textContent = movies.length === 0
      ? "Your watchlist is empty. Add a film to get started."
      : "No films match this filter.";
  }

  visibleMovies.forEach((movie) => {
    const index = movies.indexOf(movie);
    const item = document.createElement("li");
    item.className = `movie-item${movie.watched ? " watched" : ""}`;

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = movie.watched;
    checkbox.dataset.index = index;
    checkbox.setAttribute("aria-label", `Mark ${movie.title} as watched`);

    const title = document.createElement("span");
    title.className = "movie-title";
    title.textContent = movie.title;

    const rating = document.createElement("div");
    rating.className = "star-rating";
    rating.setAttribute("role", "group");
    rating.setAttribute("aria-label", `Rating for ${movie.title}`);

    getStarState(movie.rating).forEach((isFilled, starIndex) => {
      const value = starIndex + 1;
      const star = document.createElement("button");
      star.type = "button";
      star.className = `rating-star${isFilled ? " selected" : ""}`;
      star.dataset.index = index;
      star.dataset.rating = value;
      star.textContent = isFilled ? "★" : "☆";
      star.setAttribute("aria-label", `Rate ${movie.title} ${value} ${value === 1 ? "star" : "stars"}`);
      star.setAttribute("aria-pressed", String(movie.rating === value));
      rating.append(star);
    });

    const removeButton = document.createElement("button");
    removeButton.type = "button";
    removeButton.className = "remove-button";
    removeButton.dataset.index = index;
    removeButton.textContent = "Remove";
    removeButton.setAttribute("aria-label", `Remove ${movie.title}`);

    item.append(checkbox, title, rating, removeButton);
    movieList.append(item);
  });
}

// Validate new titles before adding them, then save and refresh the visible list.
addForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const title = titleInput.value.trim();

  if (!title) {
    message.textContent = "Enter a movie title to add it.";
    titleInput.focus();
    return;
  }

  const alreadyExists = movies.some(
    (movie) => movie.title.toLowerCase() === title.toLowerCase()
  );

  if (alreadyExists) {
    message.textContent = "That movie is already in your watchlist.";
    titleInput.focus();
    return;
  }

  movies.push({ title, watched: false, rating: null });
  saveMovies();
  renderMovies();
  titleInput.value = "";
  message.textContent = "";
  titleInput.focus();
});

// Keep the selected filter for this page session and immediately refresh the list.
watchFilter.addEventListener("change", () => {
  currentFilter = watchFilter.value;
  renderMovies();
});

// Keep the selected sort for this page session and immediately refresh the list.
filmSort.addEventListener("change", () => {
  currentSort = filmSort.value;
  renderMovies();
});

// Persist checkbox changes and refresh the row styling.
movieList.addEventListener("change", (event) => {
  if (event.target.matches('input[type="checkbox"]')) {
    const index = Number(event.target.dataset.index);
    movies[index].watched = event.target.checked;
    saveMovies();
    renderMovies();
  }
});

// Remove the selected film, then persist and refresh the list.
movieList.addEventListener("click", (event) => {
  const star = event.target.closest(".rating-star");
  if (star) {
    const index = Number(star.dataset.index);
    movies[index].rating = Number(star.dataset.rating);
    saveMovies();
    renderMovies();
    return;
  }

  const removeButton = event.target.closest(".remove-button");
  if (!removeButton) return;

  const index = Number(removeButton.dataset.index);
  movies.splice(index, 1);
  saveMovies();
  renderMovies();
});

renderMovies();
