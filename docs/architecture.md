# Software Factory Architecture

This page describes the Software Factory as implemented at Basic B level: four n8n workflows, a runner that starts the coding agent, and GitHub as the place where tasks, states, questions and results live. The diagrams separate scheduled automation from actions a person performs.

```mermaid
flowchart LR
    subgraph GitHub[GitHub]
        Issue[(Issue)]
        Ready[(Ready for approval)]
        Approved[(Approved)]
        Building[(Building)]
        Waiting[(Waiting for you)]
        Stuck[(Stuck)]
        Branch[(Branch issue-N)]
        PR[(Pull Request)]
        QA[(Your QA)]
        Done[(Done)]
    end

    subgraph n8n[n8n scheduled workflows]
        W1([Workflow 01<br/>Specification Management])
        W2([Workflow 02<br/>Start Task])
        W3([Workflow 03<br/>Track PRs])
        W4([Workflow 04<br/>Collect Results])
    end

    Runner([Runner<br/>HTTP service])
    Codex[Codex<br/>coding agent]

    Create[Create issue and apply Ideas]
    ReviewSpec[Review specification and apply Approved]
    Answer[Answer the agent's question]
    ReviewPR[Review, test and merge PR]

    Create --> Issue --> W1 --> Ready --> ReviewSpec --> Approved --> W2
    W2 -->|POST /task| Runner
    W2 --> Building
    Runner --> Codex --> Runner
    Runner -->|commit, test, push| Branch
    W4 -->|GET /results| Runner
    W4 --> PR
    W4 --> QA
    W4 --> Waiting
    W4 --> Stuck
    Waiting --> Answer --> W4
    W4 -->|answer seen| Approved
    Stuck -->|set Approved to retry| Approved
    PR --> ReviewPR
    ReviewPR -->|Merged PR| W3
    W3 --> Done

    classDef automated fill:#e8f1fb,stroke:#2563a6,color:#152b45,stroke-width:1.5px;
    classDef manual fill:#fff1d6,stroke:#a86500,color:#4b3000,stroke-width:1.5px;
    classDef github fill:#edf7ed,stroke:#34834a,color:#163d20,stroke-width:1.5px;
    classDef agent fill:#efe7fb,stroke:#6d49b0,color:#2d1b52,stroke-width:1.5px;
    class W1,W2,W3,W4,Runner automated;
    class Create,ReviewSpec,Answer,ReviewPR manual;
    class Issue,Ready,Approved,Building,Waiting,Stuck,Branch,PR,QA,Done github;
    class Codex agent;
    style GitHub fill:#f3f4f6,stroke:#6b7280,color:#374151;
    style n8n fill:#f3f4f6,stroke:#6b7280,color:#374151;
```

## Workflow 01: Specification Management

```mermaid
flowchart TB
    Schedule([Every 2 minutes])

    subgraph Initial[New Ideas]
        FindIdeas([Find issues labeled Ideas]) --> FilterIdeas([Filter Ideas]) --> MarkRefining([Set label to Refining]) --> Refining[(Refining)] --> InitialSpec([Generate initial specification<br/>OpenAI gpt-4.1-mini]) --> PublishSpec([Post specification comment]) --> MarkReady([Set label to Ready for approval]) --> Ready[(Ready for approval)]
    end

    subgraph Feedback[Specification feedback]
        FindReady([Find open issues labeled<br/>Ready for approval]) --> FetchComments([Fetch issue comments]) --> DetectFeedback([Detect comments newer<br/>than latest specification]) --> HasFeedback{New feedback?}
        HasFeedback -->|Yes| MarkRefiningAgain([Set label to Refining]) --> RefiningAgain[(Refining)] --> RevisedSpec([Revise specification<br/>OpenAI gpt-4.1-mini]) --> PublishRevised([Post revised specification]) --> MarkReadyAgain([Set label to Ready for approval]) --> ReadyAgain[(Ready for approval)]
        HasFeedback -->|No| NoChange[Skip revision]
    end

    HumanFeedback[Human adds feedback<br/>as an issue comment] --> FetchComments
    Schedule --> FindIdeas
    Schedule --> FindReady

    classDef automated fill:#e8f1fb,stroke:#2563a6,color:#152b45,stroke-width:1.5px;
    classDef manual fill:#fff1d6,stroke:#a86500,color:#4b3000,stroke-width:1.5px;
    classDef github fill:#edf7ed,stroke:#34834a,color:#163d20,stroke-width:1.5px;
    classDef supporting fill:#f3f4f6,stroke:#6b7280,color:#374151,stroke-width:1.5px;
    class Schedule,FindIdeas,FilterIdeas,MarkRefining,InitialSpec,PublishSpec,MarkReady,FindReady,FetchComments,DetectFeedback,HasFeedback,MarkRefiningAgain,RevisedSpec,PublishRevised,MarkReadyAgain automated;
    class NoChange supporting;
    class HumanFeedback manual;
    class Refining,Ready,RefiningAgain,ReadyAgain github;
    style Initial fill:#f3f4f6,stroke:#6b7280,color:#374151;
    style Feedback fill:#f3f4f6,stroke:#6b7280,color:#374151;
```

## Workflow 02: Start Task

```mermaid
flowchart LR
    Schedule([Every 2 minutes]) --> FindApproved([Find issues labeled Approved]) --> Mine([Keep only issues<br/>created by the owner]) --> Comments([Fetch issue comments]) --> Payload([Build task payload:<br/>latest specification<br/>and later discussion]) --> Send([POST /task to the runner]) --> Accepted{Accepted?}
    Accepted -->|Yes, 202| SetBuilding([Set label to Building]) --> Building[(Building)]
    Accepted -->|Busy or unreachable| Stay[Issue stays Approved,<br/>tried again next run]

    classDef automated fill:#e8f1fb,stroke:#2563a6,color:#152b45,stroke-width:1.5px;
    classDef github fill:#edf7ed,stroke:#34834a,color:#163d20,stroke-width:1.5px;
    classDef supporting fill:#f3f4f6,stroke:#6b7280,color:#374151,stroke-width:1.5px;
    class Schedule,FindApproved,Mine,Comments,Payload,Send,Accepted,SetBuilding automated;
    class Building github;
    class Stay supporting;
```

## The runner

The runner is a small Node.js HTTP service (`runner/runner.js`). It does only what n8n cannot do. It answers n8n at once and works in the background, and it handles one task at a time.

```mermaid
flowchart TB
    Task([POST /task]) --> Prepare[Fetch main and create<br/>branch issue-N in its own clone]
    Prepare --> Agent[Start Codex with the specification<br/>and earlier answers as prompt]
    Agent --> Outcome{Outcome}
    Outcome -->|Over 30 minutes| ReportStuck[Report stuck]
    Outcome -->|No RESULT block or error| ReportStuck
    Outcome -->|RESULT: STUCK| ReportStuck
    Outcome -->|RESULT: QUESTION| ReportQuestion[Report question]
    Outcome -->|RESULT: DONE| Commit[Commit the changes]
    Commit --> Changes{Any change<br/>compared with main?}
    Changes -->|No| ReportStuck
    Changes -->|Yes| Tests{Tests pass when<br/>the runner runs them?}
    Tests -->|No| ReportStuck
    Tests -->|Yes| Flags[Flag changes to .github<br/>or existing tests]
    Flags --> Push[Push branch issue-N]
    Push --> ReportDone[Report done]
    Results([GET /results]) -.-> ReportDone
    Ack([POST /results/N/ack]) -.->|removes the result| ReportDone

    classDef runner fill:#e8f1fb,stroke:#2563a6,color:#152b45,stroke-width:1.5px;
    classDef agent fill:#efe7fb,stroke:#6d49b0,color:#2d1b52,stroke-width:1.5px;
    classDef check fill:#fff1d6,stroke:#a86500,color:#4b3000,stroke-width:1.5px;
    class Task,Prepare,Commit,Flags,Push,ReportStuck,ReportQuestion,ReportDone,Results,Ack runner;
    class Agent agent;
    class Outcome,Changes,Tests check;
```

## Workflow 03: Track PRs

```mermaid
flowchart LR
    Schedule([Every minute]) --> GetPRs([Fetch all pull requests])
    GetPRs --> OpenFilter([Filter open PRs])
    OpenFilter --> OpenRef([Extract closes, fixes or resolves #N]) --> OpenLinked{Issue reference found?}
    OpenLinked -->|Yes| SetQA([Set linked issue label to Your QA]) --> QA[(Your QA)]

    GetPRs --> ClosedFilter([Filter closed PRs])
    ClosedFilter --> IsMerged{merged_at is present?}
    IsMerged -->|Yes| MergedRef([Extract closes, fixes or resolves #N]) --> MergedLinked{Issue reference found?}
    MergedLinked -->|Yes| SetDone([Set linked issue label to Done]) --> Done[(Done)]

    classDef automated fill:#e8f1fb,stroke:#2563a6,color:#152b45,stroke-width:1.5px;
    classDef github fill:#edf7ed,stroke:#34834a,color:#163d20,stroke-width:1.5px;
    class Schedule,GetPRs,OpenFilter,OpenRef,OpenLinked,SetQA,ClosedFilter,IsMerged,MergedRef,MergedLinked,SetDone automated;
    class QA,Done github;
```

## Workflow 04: Collect Results

```mermaid
flowchart TB
    Schedule([Every minute])
    Schedule --> GetResults([GET /results from the runner]) --> Prepare([Prepare texts per result]) --> Status{Status}

    Status -->|done| CreatePR([Create pull request<br/>with the runner's test result<br/>and Closes #N]) --> PROk{Created or<br/>already exists?}
    PROk -->|Yes| SetQA([Set label Your QA]) --> AckDone([POST /results/N/ack])

    Status -->|question| PostQ([Post the agent's question]) --> SetWaiting([Set label Waiting for you]) --> AckQ([POST /results/N/ack])

    Status -->|stuck| PostReason([Post the reason]) --> SetStuck([Set label Stuck]) --> AckS([POST /results/N/ack])

    Schedule --> FindWaiting([Find issues labeled<br/>Waiting for you]) --> FetchC([Fetch comments]) --> Answered{Human comment after<br/>the latest question?}
    Answered -->|Yes| SetApproved([Set label Approved]) --> Approved[(Approved,<br/>agent starts again)]

    classDef automated fill:#e8f1fb,stroke:#2563a6,color:#152b45,stroke-width:1.5px;
    classDef github fill:#edf7ed,stroke:#34834a,color:#163d20,stroke-width:1.5px;
    class Schedule,GetResults,Prepare,Status,CreatePR,PROk,SetQA,AckDone,PostQ,SetWaiting,AckQ,PostReason,SetStuck,AckS,FindWaiting,FetchC,Answered,SetApproved automated;
    class Approved github;
```

**Legend:** Blue nodes are automated actions; amber nodes are manual human actions or checks; purple nodes are the coding agent; green nodes are GitHub resources and artifacts; grey outlines mark supporting process boundaries.

## Components and process

1. **Idea and specification, Workflow 01.** A scheduled run finds GitHub issues with the `Ideas` label, marks them `Refining`, sends each issue's title and body to the OpenAI `gpt-4.1-mini` node, posts the generated specification as an issue comment, then sets `Ready for approval`. The workflow also polls open issues with that label, reads their comments, and looks for comments newer than the latest specification. If it finds human feedback, it sends the existing specification and feedback to OpenAI, posts the revised specification, and sets the issue back to `Ready for approval`. See [Workflow 01](../n8n/workflows/01-Specification-Management.json) and the [specification prompt notes](ai-specification-prompt.md).

2. **Approval.** The person reviews the specification and, when needed, comments. Approval is a separate manual decision: only the human applies the `Approved` label. Nothing in the workflows checks that Open Questions in the specification are answered before approval.

3. **Start task, Workflow 02.** A scheduled run finds issues labeled `Approved` that were created by the repository owner, fetches their comments, and builds a task: the latest specification plus the discussion after it (including the agent's earlier questions and the person's answers). It sends the task to the runner with `POST /task`. Only if the runner accepts it (status 202) does the issue get the label `Building`. If the runner is busy or unreachable, the issue stays `Approved` and the next run tries again. See [Workflow 02](../n8n/workflows/02-Start-Task.json).

4. **The runner.** For each task the runner creates the branch `issue-N` in its own clone, starts Codex (`codex exec --sandbox workspace-write`) with the specification as prompt, and stops it after 30 minutes. The agent must end with `RESULT: DONE`, `QUESTION` or `STUCK`. When the agent says done, the runner does not take its word for it: it commits the changes, checks that there is a change compared with `main`, runs the tests itself (`node --test app/*.test.js`), flags changes to `.github/` or existing tests, and only then pushes the branch. Only the runner pushes; the agent cannot write to `.git`. Setup and troubleshooting are in [runner/README.md](../runner/README.md).

5. **Collect results, Workflow 04.** Every minute n8n fetches finished tasks from the runner. A `done` result becomes a pull request whose description contains the agent's summary, the runner's own test result and `Closes #N`, and the issue gets `Your QA`. A `question` is posted as a comment and the issue gets `Waiting for you`; when a human comment appears after the question, the issue goes back to `Approved` and the agent starts again with the answer. A `stuck` result is posted with its reason and the issue gets `Stuck`; setting `Approved` retries it. After each result n8n acknowledges it, so the runner removes it. See [Workflow 04](../n8n/workflows/04-Collect-Results.json).

6. **PR tracking, Workflow 03.** A scheduled run fetches all pull requests. For an open PR with `closes #N`, `fixes #N` or `resolves #N` in the body, it labels the referenced issue `Your QA`. For a merged PR (a closed PR with a non-empty `merged_at`) it labels the issue `Done`. A human reviews, tests and merges the PR. See [Workflow 03](../n8n/workflows/03-Track-PRs.json).

## Automation and verification limits

- **What is verified:** the runner is tested with a fake agent and a local repository (`runner/test/selftest.js`), and the `done` path has run end to end with Codex on real issues. The `question` and `stuck` paths are tested against the fake agent and with mock data for the n8n code nodes, but a real question from Codex has not happened yet. In the evaluation Codex never asked, even when the specification had open questions.
- **No technical protection of `main`.** No branch protection rule or ruleset is set. The protection is workflow-based: the agent works on `issue-N` and delivers through a pull request, and only a human merges.
- **The runner listens on all network interfaces** (`0.0.0.0`) so that n8n in Docker can reach it. A shared token in the header `X-Runner-Token` is the only protection.
- **The agent is not isolated in a container.** It runs in Codex's `workspace-write` sandbox as a separate Windows user. What it can read outside its working folder and whether it has network access have not been tested.
- **Polling:** Workflows 01 and 02 run every two minutes; Workflows 03 and 04 run every minute. GitHub cannot call n8n on a local machine.
- **Workflow 03** only updates an issue when the PR body contains one of the supported closing references, and it only sets `Done` for merged PRs, not for closed and rejected ones.
- **Workflow 01** detects feedback across the comments of all issues in `Ready for approval` together, so it is only tested with one such issue at a time.
- These JSON files document workflow configuration, not a live n8n instance. Whether the workflows are active and the credentials are valid cannot be verified from the repository exports alone.

## Related documentation

- [Project overview and contribution guidance](../README.md)
- [Agent instructions](../AGENTS.md)
- [Runner setup and troubleshooting](../runner/README.md)
- [Reusable specification template](specification-template.md)
- [AI specification prompts](ai-specification-prompt.md)
- [Workflow 01: Specification Management](../n8n/workflows/01-Specification-Management.json)
- [Workflow 02: Start Task](../n8n/workflows/02-Start-Task.json)
- [Workflow 03: Track PRs](../n8n/workflows/03-Track-PRs.json)
- [Workflow 04: Collect Results](../n8n/workflows/04-Collect-Results.json)
