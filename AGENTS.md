# AGENTS.md – Film Watchlist Factory

## Project overview
This repository contains a small Film Watchlist web application.

The application uses:
- HTML
- CSS
- Vanilla JavaScript
- localStorage for data persistence
- No backend or database

## General rules
- Keep the implementation simple and suitable for a student project.
- Follow the existing project structure and coding style.
- Do not introduce frameworks, libraries, or dependencies unless explicitly requested.
- Do not implement functionality outside the approved GitHub Issue.
- Do not invent requirements.

## Git workflow
- Never implement tasks directly on the `main` branch.
- Create a separate branch for each task using the naming convention `issue-N`, where N is the GitHub Issue number.
- Do not merge Pull Requests.
- Do not push directly to `main`.
- Include `Closes #N` in the Pull Request description.

### Pull Request creation
- Use GitHub CLI (`gh`) to create Pull Requests.
- After committing and pushing the task branch, create the PR using `gh pr create`.
- Always target the `main` branch.
- Include a descriptive title and a summary of the implementation and tests.
- Include `Closes #N` in the PR description.
- Verify that the PR was created successfully using `gh pr view`.
- If PR creation fails, report the exact error and do not claim that the PR was created.
- Never merge the PR. Human review and merging must remain manual.

## Task execution
1. Read the relevant GitHub Issue and its approved specification.
2. Check the existing code before making changes.
3. If requirements are unclear or information is missing, ask the human for clarification before implementing.
4. Implement only the approved requirements.
5. Test the implementation and report any limitations.
6. Summarize all changed files and important implementation decisions.
7. Create a Pull Request for human review.

## Human approval
- The human is responsible for approving tasks and reviewing Pull Requests.
- Never approve or merge your own work.
- Never expand the scope of a task without human approval.

## Communication
- Explain important decisions clearly.
- Ask questions instead of making assumptions when requirements are ambiguous.
- Provide a short summary of tests performed and their results.