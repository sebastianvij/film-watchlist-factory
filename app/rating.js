// Keep only whole star ratings from 1 to 5; missing or invalid values are unrated.
function normalizeRating(rating) {
  return Number.isInteger(rating) && rating >= 1 && rating <= 5 ? rating : null;
}

// Return the visual state for the five stars shown for a film.
function getStarState(rating) {
  const normalizedRating = normalizeRating(rating);
  return Array.from({ length: 5 }, (_, index) => normalizedRating !== null && index < normalizedRating);
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { normalizeRating, getStarState };
}
