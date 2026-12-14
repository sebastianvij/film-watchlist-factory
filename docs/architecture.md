# Software Factory Architecture

This page describes the Software Factory shown by the repository guidance and the three exported n8n workflows. The diagram separates scheduled automation from actions a person performs.

```mermaid
flowchart LR
    subgraph GH[GitHub]
        Issue[(Issue)]
        SpecComment[Specification and feedback comments]
        PR[Pull Request]
        Branch[(Issue branch)]
    end

    HumanCreate[/Human creates an issue and applies Ideas/]
    HumanFeedback[/Human reviews specification and adds feedback/]
    HumanApprove[/Human approves specification by applying Approved/]
    HumanInvoke[/Human invokes Codex for the approved task/]
    HumanReview[/Human reviews and merges the PR/]
    Codex[Codex coding agent]

    subgraph N8N[n8n scheduled workflows]
        W1["01 · Specification Management<br/>Every 2 minutes"]
        W2["02 · Start Task<br/>Every 2 minutes"]
        W3["03 · Track PRs<br/>Every minute"]
    end

    OpenAI[OpenAI model<br/>gpt-4.1-mini]
    Refining[Issue label: Refining]
    Building[Issue label: Building]
    QA[Issue label: Your QA]
    Done[Issue label: Done]

    HumanCreate --> Issue
    Issue -->|Ideas label| W1
    W1 -->|New issue found; set label| Refining
    Refining -->|Generate initial specification| OpenAI
    OpenAI -->|Specification text| W1
    W1 -->|Post specification comment; set Ready for approval| SpecComment
    SpecComment --> HumanFeedback
    HumanFeedback -->|Feedback as an issue comment| Issue
    Issue -->|Ready for approval issues and comments| W1
    W1 -->|When new feedback is found; set label| Refining
    Refining -->|Generate revised specification| OpenAI
    W1 -->|After revised specification, set Ready for approval| Issue

    HumanApprove -->|Approved label| Issue
    Issue -->|Find issues labeled Approved| W2
    W2 -->|Change label| Building
    Building -->|Manual handoff after status is reviewed| HumanInvoke
    HumanInvoke --> Codex
    Codex -->|Work and commit changes| Branch
    Branch -->|Push branch and open PR| PR

    PR --> HumanReview
    HumanReview -->|Merge| PR
    PR -->|Scheduled scan of all PRs| W3
    W3 -->|Open PR body links issue with closes/fixes/resolves #N| QA
    W3 -->|Merged PR with matching issue reference| Done
    QA -.->|Linked issue| Issue
    Done -.->|Linked issue| Issue

    classDef automated fill:#e8f1fb,stroke:#2563a6,color:#152b45,stroke-width:1.5px;
    classDef manual fill:#fff1d6,stroke:#a86500,color:#4b3000,stroke-width:1.5px;
    classDef github fill:#edf7ed,stroke:#34834a,color:#163d20,stroke-width:1.5px;
    class W1,W2,W3,OpenAI,Refining,Building,QA,Done automated;
    class HumanCreate,HumanFeedback,HumanApprove,HumanInvoke,HumanReview,Codex manual;
    class Issue,SpecComment,PR,Branch github;
```

**Legend:** Blue nodes are automated workflow or model actions; amber nodes are human actions or the human-invoked coding agent; green nodes are GitHub artifacts and issue labels.

## Components and process

1. **Idea and specification — Workflow 01.** A scheduled run finds GitHub issues with the `Ideas` label, marks them `Refining`, sends each issue's title and body to the OpenAI `gpt-4.1-mini` node, posts the generated specification as an issue comment, then sets `Ready for approval`. The workflow also polls open issues with that label, reads their comments, and looks for comments newer than the latest specification. If it finds human feedback, it sends the existing specification and feedback to OpenAI, posts the revised specification, and sets the issue back to `Ready for approval`. With no new feedback, it skips revision. See [Workflow 01](../n8n/workflows/01-Specification-Management.json) and the [specification prompt notes](ai-specification-prompt.md).

2. **Human feedback and specification approval.** The person reviews the posted specification and, when needed, adds feedback as an issue comment. Workflow 01 can incorporate that feedback, but it does not approve the task. Approval is a separate manual decision represented by the human applying the `Approved` label to the issue.

3. **Start task — Workflow 02.** A scheduled run finds issues labeled `Approved` and changes their label to `Building`. The export contains no coding-agent node and does not create a branch. Once the approved task is ready, a person invokes Codex, following the repository's [agent and Git workflow instructions](../AGENTS.md). Codex works on an issue branch; changes are committed and pushed, and a pull request is opened against `main` as described in the [contribution guidance](../README.md). Codex is shown as a human-invoked agent, not as an n8n integration.

4. **PR tracking — Workflow 03.** A scheduled run fetches all pull requests. For an open PR, it looks in the PR body for `closes #N`, `fixes #N`, or `resolves #N` and labels the referenced issue `Your QA`. For a merged PR (a closed PR with a non-empty `merged_at`) with one of those references, it labels the issue `Done`. This workflow tracks PR state and updates issue labels; it does not perform review or merge. A human reviews and merges the PR.

## Automation and verification limits

- The exported workflows show scheduled GitHub and OpenAI node actions. Workflow 01 and 02 poll every two minutes; Workflow 03 polls every minute. They do not show Codex being called by n8n.
- The repository instructions describe Codex as a coding agent used for issue work and specify issue branches, commits, pushes, and PR creation. The exported workflows do not show how a person launches Codex, nor do they automate Git branch creation or PR creation. The diagram therefore treats that handoff as manual and does not imply a verified direct Codex-to-n8n connection.
- These JSON files document workflow configuration, not a live n8n instance. Whether the workflows are currently active, credentials are valid, or the configured external services are reachable cannot be verified from the repository exports alone.
- Workflow 03 only updates an issue when the PR body contains one of the supported closing references. PRs without that text produce no linked-issue update in the exported logic.

## Related documentation

- [Project overview and contribution guidance](../README.md)
- [Agent instructions](../AGENTS.md)
- [Reusable specification template](specification-template.md)
- [Workflow 01: Specification Management](../n8n/workflows/01-Specification-Management.json)
- [Workflow 02: Start Task](../n8n/workflows/02-Start-Task.json)
- [Workflow 03: Track PRs](../n8n/workflows/03-Track-PRs.json)
