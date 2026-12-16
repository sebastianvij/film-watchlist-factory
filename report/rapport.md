# Film Watchlist – Software Factory med AI-agenter (Basic B)
 
## 1. Indledning
 
Projektet er en Software Factory, hvor en idé bliver til en specifikation, en kodeændring og en pull request (PR), som jeg gennemgår. Fabrikken er bygget til Basic B-niveau: n8n styrer opgaverne på GitHub, og en selvbygget runner starter kodningsagenten Codex. Caset er en Film Watchlist (HTML, CSS, vanilla JavaScript og `localStorage`, uden backend). Jeg byggede først Basic A (manuel start af agenten) og udvidede derefter til Basic B. Advanced (container, Neo4j m.m.) er ikke lavet. Repoet: <https://github.com/sebastianvij/film-watchlist-factory>
 
## 2. Arkitektur, kodningsagent og model
 
Hver opgave er en GitHub Issue, og dens label er dens tilstand. Kun jeg sætter `Approved`.
 
```mermaid
flowchart LR
  I[Ideas] --> R[Refining] --> RA[Ready for approval]
  RA -->|kommentar| R
  RA -->|"jeg godkender"| AP[Approved]
  AP -->|"n8n 02: POST /task"| B[Building]
  B --> RUN["Runner: branch issue-N, Codex, tests, push"]
  RUN -->|"n8n 04: GET /results"| QA[Your QA: PR]
  RUN -->|spørgsmål| W[Waiting for you]
  W -->|"jeg svarer"| AP
  RUN -->|"fejl / 30 min"| S[Stuck]
  S -->|"jeg sætter Approved"| AP
  QA -->|"jeg merger (n8n 03)"| D[Done]
```
 
| Del | Rolle |
|---|---|
| GitHub | Opgaver (issues), tilstande (labels), spørgsmål og svar (kommentarer), resultater (PR'er) |
| n8n (Docker) | Orkestrator: 01 specifikationer, 02 start opgave, 03 følg PR'er, 04 hent resultater fra runneren |
| Runner (Node.js) | HTTP-tjeneste, der kloner repoet, starter agenten, tjekker resultatet og pusher |
| Codex | Kodningsagent |
 
**AI-step i n8n:** OpenAI `gpt-4.1-mini` skriver og reviderer specifikationer. Modellen er billig og hurtig, og opgaven kræver ikke en stor model. Den skriver kun krav, aldrig kode.
 
**Kodningsagent og model:** Codex CLI 0.177.4 med modellen `gpt-6-luna` via OpenAI's API (reasoning effort `high`), afregnet pr. token. Jeg har indbetalt 5 USD til hver af de to API-brugere. Målt forbrug: OpenAI-dashboardet viser, at n8n's specifikationer (`gpt-4.1-mini`) i alt har brugt 45.017 tokens i december. Codex har sin egen API-bruger, som jeg ikke har et samlet dashboardtal for. Codex' egne logs viser 22.083 tokens for Issue #18 og 26.264 for Issue #20, altså mindst 48.347 for to opgaver, og min lille prøvekørsel brugte 13.407. Tallene er ikke helt sammenlignelige, fordi dashboardet og Codex tæller forskelligt. Omkostningen har ikke været en begrænsning, men en agent, der fejler og kører igen, koster nye tokens, og `high` gør hver kørsel dyrere. Begrænsninger: Codex spurgte aldrig, selv ved uklare krav (afsnit 5), og den kan ikke committe i sin sandbox (afsnit 4).

## 3. Specifikationsskabelon og AI-step
 
**Skabelon** ([specification-template.md](https://github.com/sebastianvij/film-watchlist-factory/blob/main/docs/specification-template.md)): Objective, User Story, Functional Requirements, Acceptance Criteria, Technical Constraints, Assumptions og Open Questions. Den sikrer, at Codex altid får samme type information, og at acceptkriterier kan testes. Open Questions er et bevidst valg: AI'en skal stille spørgsmål frem for at gætte.
 
**Prompts** ([ai-specification-prompt.md](https://github.com/sebastianvij/film-watchlist-factory/blob/main/docs/ai-specification-prompt.md)): Workflow 01 bruger to OpenAI-kald med samme faste outputstruktur.
 
- *Initial specifikation:* Rollen er kravanalytiker. Reglerne er blandt andet "Do not write code", "Do not invent requirements that are not supported by the issue" og "Never approve tasks". Uklarheder skal stå under Open Questions.
- *Revision:* Den eksisterende specifikation er "the source of truth". Modellen må kun ændre det, min feedback kræver, og Open Questions må kun indeholde ubesvarede spørgsmål.
 
**Eksempel på output** (Issue #20, idé: "Man skal kunne sortere listen."): AI-steppet skrev en specifikation med fem krav og disse åbne spørgsmål: "Which sorting criteria should be supported?", "Should sorting be toggleable between ascending and descending order?", "Should the selected sort option be saved to localStorage?" og to til om UI-element og om kun visning eller også data skal sorteres.
 
**Feedback:** n8n og jeg poster som samme GitHub-bruger, så specifikationer genkendes på deres overskrifter, og kommentarer efter den nyeste specifikation tæller som feedback.
 
## 4. Implementering
 
**Runneren** (`runner/runner.js`, ca. 560 linjer, ingen afhængigheder) har tre kald, som n8n bruger: `POST /task` starter en opgave og svarer straks (202), `GET /results` returnerer færdige opgaver, og `POST /results/N/ack` kvitterer. Den arbejder i sin egen klon uden for min arbejdsmappe. For hver opgave:
 
1. Hent `main`, og lav branchen `issue-N`.
2. Start `codex exec --sandbox workspace-write` med specifikationen, mine tidligere svar og reglerne som prompt. Agenten skal slutte med `RESULT: DONE`, `QUESTION` eller `STUCK`.
3. Stop agenten efter 30 minutter.
4. Tjek selv: har agenten ændret noget? Består `node --test app/*.test.js`, når runneren kører dem? Er `.github/` eller eksisterende tests ændret (så får PR'en en advarsel)?
5. Commit og push branchen. Kun runneren pusher.
6. Meld `done`, `question` eller `stuck` tilbage.
 
**n8n-workflows:** 02 sender godkendte issues, som jeg selv har oprettet, til runneren og sætter `Building`, hvis runneren siger ja (er den optaget, bliver issuet i `Approved`). 04 henter resultater hvert minut. `done` giver en PR med runnerens egen testlinje og `Closes #N`, og label `Your QA`. `question` giver en kommentar og `Waiting for you`, og når jeg har svaret, går issuet tilbage til `Approved`. `stuck` giver en kommentar med årsagen og `Stuck`. 03 sætter `Done`, når PR'en er merged. En selftest (`runner/test/selftest.js`, 26 tjek med en falsk agent) dækker runnerens logik.
 
## 5. Evaluering
 
| Issue → PR | Opgave | Resultat |
|---|---|---|
| #1 → #2 | Vurderingsfunktion (Basic A) | **Fejlet:** flettet, men PR'en tilføjede én linje i en ny fil. Ingen implementering og ingen tests |
| #3 → #4 | Grundlæggende Film Watchlist (Basic A) | Lykkedes |
| #5-#13 → #6-#14 | Dokumentation af fabrikken (Basic A) | Lykkedes (5 opgaver) |
| #15 → #17 | Stjernevurdering 1-5 (Basic B) | Lykkedes efter to kørsler. Første kørsel blev `Stuck` pga. en fejl i min prompt |
| #18 → #19 | Filter alle/set/ikke set (Basic B) | Lykkedes efter to kørsler. Første kørsel frøs runnerens testkørsel. Anden: 152 s, 6 tests bestået af runneren |
| #20 → #21 | Sortér listen (Basic B) | Lykkedes første gang, 8 tests bestået af runneren. Codex spurgte ikke trods fem åbne spørgsmål |
 
**Hvad fungerede:** Kæden fra idé til flettet PR kører uden manuel start af agenten. Den fik rigtige implementeringer med tests i alle tre Basic B-opgaver, mens Issue #1 under Basic A ikke fik nogen. Runnerens tjek betyder, at PR'en nu viser, hvad der faktisk blev kørt, og ikke kun agentens påstand. Havde Issue #1 kørt i Basic B, ville PR'en have sagt "No automated tests were run", og jeg ville have set fejlen før merge.
 
**Hvor det stoppede, og hvor jeg greb ind:** Alle fejl var i opsætningen omkring agenten, ikke i agentens kode:
 
| Problem | Årsag | Rettelse |
|---|---|---|
| n8n kunne ikke nå runneren | n8n kører i Docker: `127.0.0.1` er containeren selv | `host.docker.internal`, og runneren lytter på `0.0.0.0` |
| #15 `Stuck` | Prompten bad agenten committe, men `.git` er skrivebeskyttet i sandboxen | Runneren committer; prompten forbyder git-skrivning |
| Agenten ignorerede prompten | `AGENTS.md` beskrev Basic A-flowet (`gh pr create`) | Ny sektion i `AGENTS.md` for runner-kørsler |
| PR kunne ikke oprettes (403) | GitHub-tokenet manglede skriveret til pull requests | Rettigheden tilføjet |
| Resultater blev behandlet igen og igen | Kvitteringen i n8n fejlede, så resultatet blev liggende | Udtrykket rettet; manuel kvittering |
| #18: runneren frøs | `node --test` uden argumenter kørte også runnerens egne testfiler | `node --test app/*.test.js` |
 
**Metrik:** I tre Basic B-opgaver kørte én rent igennem første gang, og to blev `Stuck` af ovenstående grunde. Agentens egne spørgsmål: 0. `Waiting for you`-flowet er kun testet mod den falske agent i selftesten og n8n-delen med mock-data, ikke med Codex og rigtige issues. Spurgte Codex, ville flowet virke, men jeg har ikke set det ske. Issue #20 viser årsagen: intet i fabrikken forhindrer, at en specifikation med ubesvarede Open Questions bliver godkendt, og Codex valgte den mindste tolkning (Title A-Z) i stedet for at spørge, selvom prompten siger "ask instead of guessing".
 
**Kendte svagheder i workflowene:** Feedback-detektionen i workflow 01 er kun testet med ét issue ad gangen. Der er ingen fejlhåndtering, hvis OpenAI-kaldet fejler. Enhver kommentar efter specifikationen tæller som feedback. Workflow 03 sætter kun `Done` for flettede PR'er.
 
## 6. Sikkerhed og tilladelser
 
| Hvad | Valg |
|---|---|
| Godkendelse | Kun jeg sætter `Approved`. Promptene forbyder AI'en at godkende. n8n sender kun issues, jeg selv har oprettet |
| Merge | Kun jeg merger. **Ingen branch protection på `main`:** beskyttelsen er workflowmæssig (agenten arbejder på `issue-N` og afleverer via PR), ikke teknisk |
| Agentens rettigheder | `--sandbox workspace-write`: agenten skriver kun i runnerens klon. Den kører som separat Windows-bruger, og git nægter den adgang til repoet (omgået midlertidigt i en enkelt kommando). Godkendelse er `on-request`, men `codex exec` afviser alle anmodninger, så agenten kan ikke få flere rettigheder |
| Git | `.git` er skrivebeskyttet for agenten. Kun runneren committer og pusher, med min git-adgang |
| Runner | Token i headeren `X-Runner-Token`, kun én opgave ad gangen, 30 minutters grænse. **Svaghed:** den lytter på `0.0.0.0` for at Docker kan nå den, så kun tokenet beskytter den på lokalnettet |
| GitHub-token | Personligt GitHub-token med læse- og skriveret til issues og pull requests (PR-retten manglede i starten) |
| Tjek efter agenten | Der skal være ændringer, og testene skal bestå. Ændringer i `.github/` eller eksisterende tests giver advarsel i PR'en |
| Ikke undersøgt | Hvad agenten kan læse uden for sin arbejdsmappe, og om den har netadgang |
 
Dette er Basic B uden Advanced: agenten kører ikke i en container på et lukket netværk.
 
## 7. Refleksion og fremtidigt arbejde
 
Det vigtigste, jeg har lært, er, at en fabrik ikke er værd mere end sine kontrolpunkter. I Basic A flyttede fabrikken Issue #1 til `Done`, uden at nogen kunne se, at funktionen manglede. I Basic B er kontrollen flyttet fra mig til runneren, men de fleste fejl lå ikke i AI'en. De lå i samspillet mellem værktøjerne: netværk, rettigheder, to modstridende instruktionsfiler og en testkommando, der fandt for meget. Det var først ved at køre rigtige opgaver, at de blev synlige.
 
Næste skridt, i prioriteret rækkefølge:
1. Lad workflow 02 tjekke, at Open Questions er "None", før opgaven sendes, eller lad runneren bede agenten spørge, når spørgsmål står åbne.
2. Branch protection eller et ruleset på `main`, så beskyttelsen er teknisk.
3. Acceptkriterierne som tjekliste i PR'en, så jeg tjekker dem ét for ét før merge (Issue #1).
4. Rettelse af feedback-detektionen pr. issue, fejlhåndtering og `Done` for afviste PR'er.
5. Advanced: agenten i en container på et lukket netværk, og kun runneren med GitHub-adgang.
 
