# Software Factory Architecture

This page describes the Software Factory shown by the repository guidance and the three exported n8n workflows. The diagram separates scheduled automation from actions a person performs.

```mermaid
flowchart LR
    subgraph GitHub[GitHub]
        Issue[(Issue)]
        Ready[(Ready for approval)]
        Approved[(Approved)]
        Building[(Building)]
        Branch[(Issue branch)]
        PR[(Pull Request)]
        QA[(Your QA)]
        Done[(Done)]
    end

    subgraph n8n[n8n scheduled workflows]
        W1([Workflow 01<br/>Specification Management])
        W2([Workflow 02<br/>Start Task])
        W3([Workflow 03<br/>Track PRs])
    end

    Create[Create issue and apply Ideas]
    ReviewSpec[Review specification and apply Approved]
    Invoke[Manually invoke Codex]
    Codex[Codex coding session]
    ReviewPR[Review and merge PR]

    Create --> Issue --> W1 --> Ready --> ReviewSpec --> Approved --> W2 --> Building
    Building --> Invoke --> Codex --> Branch --> PR --> ReviewPR
    PR --> W3
    W3 --> QA
    ReviewPR -->|Merged PR| W3
    W3 --> Done

    classDef automated fill:#e8f1fb,stroke:#2563a6,color:#152b45,stroke-width:1.5px;
    classDef manual fill:#fff1d6,stroke:#a86500,color:#4b3000,stroke-width:1.5px;
    classDef github fill:#edf7ed,stroke:#34834a,color:#163d20,stroke-width:1.5px;
    classDef supporting fill:#f3f4f6,stroke:#6b7280,color:#374151,stroke-width:1.5px;
    class W1,W2,W3 automated;
    class Create,ReviewSpec,Invoke,Codex,ReviewPR manual;
    class Issue,Ready,Approved,Building,Branch,PR,QA,Done github;
    style GitHub fill:#f3f4f6,stroke:#6b7280,color:#374151;
    style n8n fill:#f3f4f6,stroke:#6b7280,color:#374151;
```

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

```mermaid
flowchart LR
    Schedule([Every 2 minutes]) --> FindApproved([Find issues labeled Approved]) --> SetBuilding([Set issue label to Building]) --> Building[(Building)]
    Building --> Invoke[Human manually invokes Codex]
    Invoke --> Codex[Codex coding session]
    Codex --> Branch[(Work on issue branch, commit and push)] --> PR[(Open pull request against main)]

    classDef automated fill:#e8f1fb,stroke:#2563a6,color:#152b45,stroke-width:1.5px;
    classDef manual fill:#fff1d6,stroke:#a86500,color:#4b3000,stroke-width:1.5px;
    classDef github fill:#edf7ed,stroke:#34834a,color:#163d20,stroke-width:1.5px;
    classDef supporting fill:#f3f4f6,stroke:#6b7280,color:#374151,stroke-width:1.5px;
    class Schedule,FindApproved,SetBuilding automated;
    class Invoke,Codex manual;
    class Building,Branch,PR github;
```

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
    classDef manual fill:#fff1d6,stroke:#a86500,color:#4b3000,stroke-width:1.5px;
    classDef github fill:#edf7ed,stroke:#34834a,color:#163d20,stroke-width:1.5px;
    classDef supporting fill:#f3f4f6,stroke:#6b7280,color:#374151,stroke-width:1.5px;
    class Schedule,GetPRs,OpenFilter,OpenRef,OpenLinked,SetQA,ClosedFilter,IsMerged,MergedRef,MergedLinked,SetDone automated;
    class QA,Done github;
```

**Legend:** Blue nodes are automated actions; amber nodes are manual human actions; green nodes are GitHub resources and artifacts; grey outlines mark supporting process boundaries.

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
