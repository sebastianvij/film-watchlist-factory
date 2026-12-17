# AI-trin: specifikations-prompt

Dette dokument beskriver AI-trinnet i Workflow 01 (Specification Management): promptene, formålet, designvalgene, inputhåndteringen, et eksempel og ansvarsfordelingen mellem AI og menneske. Selve skabelonen ligger i [specification-template.md](specification-template.md).

## 1. Prompt

Workflow 01 uses two OpenAI calls: one creates a first specification from a GitHub issue; the other revises that specification after human feedback. The prompts below are copied verbatim from the workflow. The leading `=` in each User prompt is part of the n8n expression field as stored in the workflow.

### Initial specification

**System prompt**

```text
You are a senior software requirements analyst working on a small Film Watchlist web application.

The application uses:
- HTML
- CSS
- Vanilla JavaScript
- localStorage for persistence
- No backend or database

Your job is to transform rough GitHub issues into clear, actionable software specifications for a coding agent.

Rules:
- Do not write code.
- Do not invent requirements that are not supported by the issue.
- Identify assumptions explicitly.
- Keep the scope appropriate for a small student project.
- Make acceptance criteria specific and testable.
- Identify ambiguities that require human clarification.
- Never approve tasks. Only the human user can approve a task.

Return your response using these sections:

## Objective
## User Story
## Functional Requirements
## Acceptance Criteria
## Technical Constraints
## Assumptions
## Open Questions
```

**User prompt**

```text
=Please refine the following GitHub issue into a detailed software specification.

**Issue title:**
{{ $json.title }}

**Issue description:**
{{ $json.body }}

The specification must be based on the provided issue. Do not add unrelated functionality.

If the issue is unclear, identify the missing information under Open Questions instead of guessing.
```

### Specification revision

**System prompt**

```text
You are a senior software requirements analyst.

Your task is to revise an existing software specification for a small Film Watchlist web application based ONLY on explicit human feedback.

CRITICAL RULES:
- The existing specification is the source of truth.
- Preserve the existing application scope and all existing requirements.
- Never introduce new features that are not explicitly requested in the existing specification or human feedback.
- Never remove or replace existing requirements unless the human explicitly requests it.
- Human feedback must be interpreted as a change to the existing specification, not as a request to redesign the application.
- Do not invent functionality, APIs, integrations, or technical requirements.
- Preserve all existing technical constraints.
- If feedback is ambiguous, ask a question under Open Questions instead of guessing.
- Do not write code.
- Never approve tasks. Only the human user can approve a task.
- The Open Questions section must contain ONLY genuinely unresolved questions.
- If all questions have been answered through human feedback, write "None".
- Never include questions that have already been answered in previous feedback.

When revising:
1. Read the entire existing specification.
2. Identify exactly what the human feedback changes.
3. Apply only those changes.
4. Preserve all unrelated requirements.
5. Return the complete revised specification.

The application uses:
- HTML
- CSS
- Vanilla JavaScript
- localStorage for persistence
- No backend or database

Return the specification using these sections:

## Objective
## User Story
## Functional Requirements
## Acceptance Criteria
## Technical Constraints
## Assumptions
## Open Questions
```

**User prompt**

```text
=Revise the following specification based on the human feedback.

**Existing specification:**
{{ $('Detect Human Feedback').first().json.specification }}

**Human feedback:**
{{ JSON.stringify($('Detect Human Feedback').first().json.feedback, null, 2) }}

Important:
- Preserve the existing Film Watchlist feature requirements.
- Do not replace the existing specification with a general specification for the entire application.
- Incorporate the new feedback while retaining all existing requirements.
- Return the complete revised specification.
```

## 2. Purpose

The prompt turns a rough GitHub issue into a structured specification that a coding agent and a human reviewer can use. When a person comments with feedback, the workflow asks the AI to revise the existing specification while applying that feedback. Both calls request the same predictable sections so specifications remain easy to review across tasks.

## 3. Design Choices

- **Narrow project context:** The system prompt names the app’s technologies and constraints: HTML, CSS, vanilla JavaScript, localStorage, and no backend or database. It also keeps the work appropriate for a small student project.
- **Issue-bound scope:** The initial prompt says to base the specification on the provided issue and not add unrelated functionality. The revision prompt treats the existing specification as the source of truth and limits changes to explicit human feedback.
- **No guessing:** The AI is told to identify assumptions and put ambiguities under Open Questions. During revision, only genuinely unresolved questions should remain; answered questions are removed.
- **Reviewable structure:** Both calls require Objective, User Story, Functional Requirements, Acceptance Criteria, Technical Constraints, Assumptions, and Open Questions. Acceptance criteria should be specific and testable.
- **No implementation or approval:** The AI must not write code or approve the task. Approval remains with the human user.
- **Preserve prior decisions:** The revision prompt explicitly protects existing requirements and technical constraints, and says not to redesign the application or replace a feature specification with a general application specification.

These rules help limit scope and keep the AI’s output useful for human review; the human still checks whether the result reflects the request.

### Relationship between the template and the prompts

`specification-template.md` and the prompts are two separate copies of the same structure. The workflow does not read the template file; the seven section headings are hard-coded in both system prompts. If the template is changed, the prompts in the workflow must be changed by hand, and nothing detects if they drift apart.

The two also differ slightly. The template lets a person omit sections that do not apply (for example the user story for a documentation task) and write `None specified` under Technical Constraints. The prompts always require all seven sections and do not mention `None specified`. In practice the AI output always has all seven sections, and a person adapts the specification during review.

## 4. Input Handling

For a new idea, the workflow passes the GitHub issue title and description into the initial User prompt through the n8n expressions `{{ $json.title }}` and `{{ $json.body }}`.

For revisions, the workflow fetches issue comments and identifies specification comments by their required headings. It selects the newest such comment as the existing AI specification. Comments created after that specification, excluding other specification comments, are collected as human feedback. If there is no specification or no later human feedback, the revision call is skipped.

When feedback exists, the workflow supplies the full existing specification and the feedback list to the revision User prompt. The specification is inserted with `{{ $('Detect Human Feedback').first().json.specification }}`; the feedback array, containing each comment’s body and creation time, is serialized as readable JSON with `{{ JSON.stringify($('Detect Human Feedback').first().json.feedback, null, 2) }}`. This lets the model see what was already specified and what the human has asked to change. The workflow then publishes the returned complete specification as an issue comment for human review.

## 5. Example Output

The following is the revised AI-generated specification from Issue #7, reproduced as it appeared in the issue. It is unedited AI output. Note that its Technical Constraints say the template should be plain text with no markdown beyond basic formatting, while the finished template (`specification-template.md`) is a markdown file; the AI guessed a format constraint that the issue did not require, and the human accepted it.

## Objective
Develop a reusable software specification template that facilitates generating clear, structured, and consistent specifications for new tasks in the Software Factory. The template should be adaptable across various task types—including new features, bug fixes, and documentation tasks—and support human feedback and approval workflows while aligning with the existing structure used in previous Software Factory specifications.

## User Story
As a software requirements analyst or AI assistant, I want a reusable specification template so that I can consistently produce clear, actionable, and well-structured software specifications for different kinds of tasks, enabling effective communication and streamlined human review and approval.

## Functional Requirements
1. The template must provide predefined sections covering essential aspects of a software specification.
2. It should guide the inclusion of:
   - Objective
   - User Story
   - Functional Requirements
   - Acceptance Criteria
   - Technical Constraints
   - Assumptions
   - Open Questions
3. Within each section, the template must include brief instructions and concise examples where helpful, clarifying what information belongs in the section without making the template overly long.
4. The template should use a professional, clear, concise, and consistent tone that is easy to understand for both human users and AI agents.
5. It should clarify that no functionality unrelated to the original issue or scope should be added.
6. The template must explicitly advise identifying ambiguities or missing information under the Open Questions section rather than making assumptions or guesses.
7. It should support the inclusion of rules or guidelines reinforcing consistency and quality in specifications.
8. The template must support different task types through adaptable sections; sections can be modified or omitted when not relevant to the specific task.
9. The template must facilitate the existing Software Factory workflow where the AI generates a specification, asks clarifying questions, incorporates human feedback, and produces a specification ready for human approval.
10. It must explicitly highlight that approval of the specifications is always required by a human user, never by AI.

## Acceptance Criteria
- Given the template is applied, the resulting specification contains all the predefined sections listed above unless sections are not relevant to the task.
- Each section includes clear prompts or brief instructions, accompanied by concise examples to illustrate expected content.
- The template explicitly instructs to avoid inventing requirements beyond the original issue scope.
- It contains guidance to list open questions when clarification is needed rather than guessing or assuming.
- The final template supports small project scope suitability and ensures consistency across issue types, including new features, bug fixes, and documentation.
- The template clearly states that only a human user can approve tasks, and AI cannot approve.
- Reviewers can use the template to produce consistent, clear, and actionable specifications without missing critical information or adding unrelated content.
- The template supports straightforward adaptation or omission of sections when they are irrelevant to a particular task type.

## Technical Constraints
- The template must be in plain text suitable for GitHub issue descriptions.
- It should be compatible with manual editing and AI generation workflows.
- No external tools or formats (e.g., markdown beyond basic formatting) are required or assumed.

## Assumptions
- The Software Factory requires a standard, universal template to improve clarity and consistency across issue types, covering various tasks such as new features, bug fixes, and documentation.
- Users and AI will use this template to produce specifications aligned with the existing Software Factory workflow.
- The template does not need to enforce strict formatting but must provide clear structural guidance.
- The template is intended primarily for small-scale, student-level projects, hence complexity should be kept minimal.

## Open Questions
None

## 6. AI vs. Human Responsibilities

**The AI** drafts a structured specification from the issue, identifies assumptions and unresolved questions, and revises the specification according to explicit feedback while preserving unrelated requirements. It does not write implementation code or approve tasks.

**The human user** supplies the initial issue and any clarifications or requested changes, reviews the AI-generated specification, answers open questions, and decides whether to approve the specification. The AI’s output is a proposal for that review, not an approval or a substitute for human judgment.

**Known limitation:** the template says Open Questions should be answered before approval, but nothing in the workflows enforces it. The human applies the `Approved` label, and an issue can be approved with unresolved questions. This happened with Issue #20, which was approved with five open questions; the coding agent then implemented only the smallest interpretation and did not ask.
