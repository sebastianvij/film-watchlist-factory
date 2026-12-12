# Film Watchlist

A small browser-based app for keeping track of films you want to watch. Add titles, mark films as watched, and remove films from your list. The watchlist is saved in your browser.

## Technologies Used

- HTML for the page structure
- CSS for the layout and styling
- Vanilla JavaScript for watchlist interactions
- `localStorage` for saving the list in the browser

The app has no backend, database, external libraries, or installation dependencies.

## Setup Instructions

1. Clone or download this repository.
2. Open the repository's `app` folder.
3. Open `app/index.html` in a web browser.

No build step or local server is required.

## Usage Instructions

- Enter a film title in the **Movie title** field and select **Add movie** (or press Enter).
- Each film appears in **Your films**. Blank titles and duplicate titles are not added; duplicate checking ignores letter case.
- Select a film's checkbox to mark it as watched or to return it to unwatched status.
- Select **Remove** to delete a film from the list.
- Your list and watched status are saved in the browser's local storage and are restored when you reopen the app in that browser.

## Contribution Guidelines

- Follow the repository's `AGENTS.md` instructions and keep changes within the approved issue scope.
- Create a branch for each issue using the name `issue-N`, where `N` is the issue number. Do not work directly on `main` or push directly to it.
- Make a descriptive commit on the issue branch.
- Open a Pull Request targeting `main`. Include a summary and test results, and add `Closes #N` to the description.
- Leave Pull Request approval and merging to a human reviewer. Contributors must not approve or merge their own work.
