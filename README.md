# Film Watchlist
 
A small browser-based app for keeping track of films you want to watch, and the software factory that builds it. The app is built and extended by a coding agent (Codex) through GitHub Issues, n8n workflows and a small runner. A human approves every task and reviews every pull request.
 
## The app
 
Add titles, mark films as watched, rate them, filter and sort the list, and remove films. The watchlist is saved in your browser.
 
### Technologies Used
 
- HTML for the page structure
- CSS for the layout and styling
- Vanilla JavaScript for watchlist interactions
- `localStorage` for saving the list in the browser
 
The app has no backend, database, external libraries, or installation dependencies.
 
### Setup Instructions
 
1. Clone or download this repository.
2. Open the repository's `app` folder.
3. Open `app/index.html` in a web browser.
 
No build step or local server is required.
 
### Usage Instructions
 
- Enter a film title in the **Movie title** field and select **Add movie** (or press Enter).
- Each film appears in **Your films**. Blank titles and duplicate titles are not added; duplicate checking ignores letter case.
- Select a film's checkbox to mark it as watched or to return it to unwatched status.
- Select 1 to 5 stars to rate a film. New films start unrated.
- Use **Filter films** to show all films, only watched films, or only films not yet watched.
- Use **Sort films** to show the list in its default order or by title (A-Z).
- Select **Remove** to delete a film from the list.
- Your films, their watched status and ratings are saved in the browser's local storage and are restored when you reopen the app in that browser. The selected filter and sort order apply to the current page session only.
 
### Tests
 
Run the unit tests with Node.js (no packages needed):
 
```
node --test app/*.test.js
```
 
## The software factory
 
Every task is an issue in this repository, and its label is its state:
 
```
Ideas -> Refining -> Ready for approval -> Approved -> Building -> Your QA -> Done
                                              ^            |
                                              |            +-> Waiting for you (the agent asks a question)
                                              +----------------- Stuck (failure or more than 30 minutes)
```
 
Only a human moves a task to `Approved` and merges a pull request.
 
| Part | Where | What it does |
|---|---|---|
| n8n workflows | `n8n/workflows/` | 01 refines ideas into specifications with OpenAI and handles feedback, 02 hands approved tasks to the runner, 03 follows pull requests (`Your QA`, `Done`), 04 collects results from the runner (pull request, question or stuck) |
| Runner | `runner/` | A small Node.js HTTP service called by n8n. It checks out branch `issue-N`, starts Codex, stops it after 30 minutes, checks the result itself (is there a change, do the tests pass), and pushes the branch |
| Coding agent | Codex CLI | Implements the approved specification in the runner's own clone |
| Instructions for the agent | `AGENTS.md` | Project rules for the agent, including what to do when started by the runner |
 
Setup and troubleshooting for the runner are in [`runner/README.md`](runner/README.md).
 
### Documentation
 
- [`docs/architecture.md`](docs/architecture.md): architecture and workflow diagrams
- [`docs/specification-template.md`](docs/specification-template.md): the specification template
- [`docs/ai-specification-prompt.md`](docs/ai-specification-prompt.md): the prompts of the AI step in n8n
- [`report/rapport.md`](report/rapport.md): the project report (in Danish)
 
### Status
 
Basic A (manual start of the agent) and Basic B (the runner starts the agent) are implemented. Advanced (agent in a container, Neo4j memory, AI review) is not.
 
## Contribution Guidelines
 
- Follow the repository's `AGENTS.md` instructions and keep changes within the approved issue scope.
- Work on a branch per issue named `issue-N`, where `N` is the issue number. Do not work directly on `main` or push directly to it.
- **Started by the factory runner:** do not commit, push or open a pull request. The runner commits and pushes the branch, and n8n opens the pull request.
- **Working by hand:** make a descriptive commit on the issue branch, then open a Pull Request targeting `main` with a summary, test results and `Closes #N` in the description.
- Leave Pull Request approval and merging to a human reviewer. Contributors must not approve or merge their own work.
 
