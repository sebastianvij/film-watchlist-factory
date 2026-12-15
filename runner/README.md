# Runner (Basic B)

Runneren er en lille HTTP-tjeneste, som n8n kalder. Den gør kun det, n8n ikke kan:

1. checker repoet ud på en branch `issue-N`
2. starter kodningsagenten (Codex CLI) med specifikationen som prompt
3. stopper agenten efter 30 minutter
4. tjekker selv agentens arbejde: er der en ændring, og består testene, når *runneren* kører dem?
5. pusher branchen (kun runneren pusher, aldrig agenten)
6. melder tilbage til n8n: `done`, `question` eller `stuck`

Ingen afhængigheder: kun Node.js 18+ og git.

## Flow

```
Approved --(n8n workflow 02: POST /task)--> Building
                                              |  runneren kloner, laver branch issue-N, starter Codex
                                              v
              n8n workflow 04 henter hvert minut: GET /results
   done     -> n8n opretter PR (med "Closes #N"), label Your QA
   question -> n8n kommenterer spørgsmålet, label Waiting for you
               du svarer i en kommentar -> n8n sætter label Approved -> agenten starter igen med dit svar
   stuck    -> n8n kommenterer årsagen, label Stuck (sæt Approved for at prøve igen, eller luk issuet)
Your QA --(du merger; workflow 03)--> Done
```

## Opsætning

1. **Krav:** Node.js 18+, git, og Codex CLI logget ind. Git skal kunne pushe til GitHub uden at spørge (det virker, hvis du allerede kan `git push` fra terminalen).
2. **Konfiguration:** kopiér `.env.example` til `.env` og sæt `RUNNER_TOKEN` til en lang tilfældig streng.
3. **Tjek Codex-flagene:** kør `codex exec --help`. Runneren bruger `exec --sandbox workspace-write --output-last-message {outfile} -`. Hedder flagene noget andet i din version, så ret `AGENT_ARGS` i `.env`. Vil du vælge model, så tilføj `-m <modelnavn>` eller sæt den i `~/.codex/config.toml`.
4. **Start runneren** fra repoets rod:
   ```
   node runner/runner.js
   ```
   Lad vinduet stå åbent. Tjek i en anden terminal: `curl http://localhost:8765/health` skal give `{"ok":true}`.
5. **n8n:**
   - Opret et credential af typen *Header Auth*: Name `X-Runner-Token`, Value = dit `RUNNER_TOKEN`. Kald det fx `Runner token`.
   - **Deaktivér det gamle workflow `02 - Start Task`.** Ellers sætter det `Building` uden at starte runneren.
   - Importér `workflows/02-Start-Task.json` og `workflows/04-Collect-Results.json`.
   - Vælg credentialet `Runner token` i HTTP-noderne `Send Task to Runner`, `Get Results from Runner` og de tre `Acknowledge …`. GitHub-noderne bruger dit eksisterende `GitHub account`.
   - Aktivér de to workflows. Workflow 01 og 03 er uændrede.
   - Kører n8n i Docker, så ret `http://localhost:8765` til `http://host.docker.internal:8765` i alle HTTP-noder og sæt `RUNNER_HOST=0.0.0.0` i `.env`.
6. **Labels:** `Waiting for you` og `Stuck` oprettes af GitHub første gang, de bruges. Giver det fejl, så opret dem manuelt i repoet.

## Test

Uden Codex (falsk agent, lokalt origin-repo): `node runner/test/selftest.js`. Skal slutte med `ALL OK`.

Med Codex: opret et lille issue, kør det gennem `Ideas` → `Ready for approval` → `Approved`, og se runnerens vindue og `runner/logs/`. Prøv også de to afvigelser: en opgave med et uklart krav (giver `question`) og en opgave, hvor du stopper Codex undervejs (giver `stuck` ved timeout, eller sæt `AGENT_TIMEOUT_SECONDS=60` for at teste det).

## Sikkerhedsvalg

| Valg | Hvorfor |
|---|---|
| Runneren lytter kun på `127.0.0.1` og kræver `X-Runner-Token` | Ingen andre end n8n skal kunne starte en agent |
| Én opgave ad gangen (`409 busy`) | Så to agenter ikke arbejder samtidig |
| n8n sender kun issues, som du selv har oprettet | Specifikationer fra andre skal ikke blive til kode |
| Runneren arbejder i sin egen klon `runner/work/repo` | Din egen arbejdsmappe røres aldrig |
| Codex kører med `--sandbox workspace-write` | Agenten kan kun skrive i den klon |
| Kun runneren pusher | Agenten får aldrig push-adgang til `main` |
| Stop efter 30 minutter | Som opgavebeskrivelsen kræver |
| Runneren tjekker selv: ændring i koden? Tests? | Man skal ikke stole på, at agenten har ret i, at den er færdig (jf. Issue #1) |
| Ændringer i `.github/` eller eksisterende tests markeres med `Flagged for review` i PR'en | Agenten kan have ladet tests bestå ved at ændre testene |
| Tokenet ligger i et n8n-credential og i `.env`, aldrig i workflow-filerne | Repoet er offentligt |

Begrænsninger: runneren bruger din egen git-adgang til at pushe. Der er ingen branch protection på `main` (aktivér den i GitHub, hvis du vil have teknisk beskyttelse). Er der ikke et rigtigt `npm test`-script, kører runneren ingen tests, og PR'en siger det tydeligt.

## Fejlfinding

| Symptom | Mulig årsag |
|---|---|
| Issue står i `Approved` og bliver ved | Runneren kører ikke, er optaget (`409`), eller tokenet i n8n passer ikke (`401`) |
| `stuck`: "agent could not be started" | `AGENT_CMD` findes ikke i PATH. Prøv `codex --version` i samme terminal |
| `stuck`: "without a RESULT block" | Agenten sluttede uden `RESULT: DONE/QUESTION/STUCK`. Se loggen i `runner/logs/` |
| `stuck`: "no change in the code" | Agenten sagde færdig uden at ændre noget |
| Push fejler | Git kan ikke logge ind på GitHub fra runnerens terminal |
| PR oprettes ikke | Tjek GitHub-credentialets rettigheder (skal kunne oprette pull requests) |
| Runneren genstartede midt i en opgave | Opgaven meldes som `stuck`. Sæt den til `Approved` igen |
