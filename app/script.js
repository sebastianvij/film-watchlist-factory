const STORAGE_KEY = "film-watchlist";

const addForm = document.querySelector("#add-form");
const titleInput = document.querySelector("#movie-title");
const message = document.querySelector("#form-message");
const movieList = document.querySelector("#movie-list");
const emptyState = document.querySelector("#empty-state");
const filmCount = document.querySelector("#film-count");

let movies = loadMovies();

function loadMovies() {
  try {
    const savedMovies = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    if (!Array.isArray(savedMovies)) return [];

    return savedMovies.filter(
      (movie) => movie && typeof movie.title === "string" && typeof movie.watched === "boolean"
    );
  } catch {
    return [];
  }
}

function saveMovies() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(movies));
}

function renderMovies() {
  movieList.replaceChildren();
  emptyState.hidden = movies.length > 0;
  filmCount.textContent = `${movies.length} ${movies.length === 1 ? "film" : "films"}`;

  movies.forEach((movie, index) => {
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

    const removeButton = document.createElement("button");
    removeButton.type = "button";
    removeButton.className = "remove-button";
    removeButton.dataset.index = index;
    removeButton.textContent = "Remove";
    removeButton.setAttribute("aria-label", `Remove ${movie.title}`);

    item.append(checkbox, title, removeButton);
    movieList.append(item);
  });
}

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

  movies.push({ title, watched: false });
  saveMovies();
  renderMovies();
  titleInput.value = "";
  message.textContent = "";
  titleInput.focus();
});

movieList.addEventListener("change", (event) => {
  if (event.target.matches('input[type="checkbox"]')) {
    const index = Number(event.target.dataset.index);
    movies[index].watched = event.target.checked;
    saveMovies();
    renderMovies();
  }
});

movieList.addEventListener("click", (event) => {
  const removeButton = event.target.closest(".remove-button");
  if (!removeButton) return;

  const index = Number(removeButton.dataset.index);
  movies.splice(index, 1);
  saveMovies();
  renderMovies();
});

renderMovies();
