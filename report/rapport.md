# Film Watchlist – Software Factory med AI-agenter

## 1. Indledning

Formålet med projektet er at udvikle en simpel Software Factory, hvor kunstig intelligens og automatisering kan understøtte dele af softwareudviklingsprocessen. Projektet tager udgangspunkt i en Film Watchlist-applikation, hvor brugeren kan administrere en liste over film, der skal ses.

Software Factory-systemet er udviklet til at håndtere opgaver fra den første idé til en færdig pull request, som kan gennemgås af et menneske. Systemet kombinerer GitHub Issues, n8n-workflows, OpenAI og en AI-kodningsagent. Målet er at automatisere gentagne processer og samtidig bevare menneskelig kontrol over specifikationer, godkendelser og kodeændringer.

Projektet undersøger dermed både mulighederne og begrænsningerne ved at anvende AI-agenter i en struktureret softwareudviklingsproces.

## 2. Arkitektur og teknologivalg

### 2.1 Systemarkitektur

Software Factory-systemet er bygget op omkring GitHub og n8n. GitHub anvendes til opgavestyring, versionskontrol og pull requests, mens n8n automatiserer arbejdsgangene mellem de forskellige trin i processen.

Systemet består overordnet af tre n8n-workflows:

- **Workflow 01 – Specification Management:** Modtager nye idéer fra GitHub Issues og anvender OpenAI til at udarbejde og løbende forbedre en kravspecifikation. Menneskelig feedback kan bruges til at afklare krav, inden opgaven godkendes.
- **Workflow 02 – Start Task:** Registrerer, når en opgave får mærkatet `Approved`, og ændrer dens status til `Building`.
- **Workflow 03 – Track PRs:** Overvåger pull requests og opdaterer den tilhørende GitHub Issue. En åben pull request giver status `Your QA`, mens en flettet pull request giver status `Done`.

Processen begynder med, at en idé oprettes som en GitHub Issue. Herefter udarbejder AI'en et forslag til en specifikation. Et menneske kan kommentere på specifikationen, hvorefter AI'en kan revidere den. Når specifikationen er tilfredsstillende, godkender et menneske opgaven ved at ændre dens mærkat til `Approved`.

Når opgaven er markeret som `Building`, overtager en AI-kodningsagent implementeringen af opgaven. Denne del af processen er ikke direkte integreret med n8n: Codex skal startes manuelt af udvikleren i udviklingsmiljøet. Codex arbejder på en seperat Git-branch og opretter en pull request mod `main`, som efterfølgende skal gennemgås og godkendes at et menneske.

Den overordnede arkitektur og de enkelte workflows er dokumenteret med Mermaid-diagrammer i projektets [arkitekturdokumentation](docs/architecture.md).

### 2.2 Teknologivalg

**GitHub** fungerer som projektets centrale platform for opgavestyring og versionskontrol. GitHub Issues bruges til at repræsentere opgaver, mens labels anvendes til at holde styr på opgavernes tilstand. Branches og pull requests sikrer, at kodeændringer kan gennemgås, inden de flettes ind i hovedbranchen.

**n8n** anvendes til at automatisere processerne omkring opgaverne. Platformen gør det muligt at forbinde GitHub med AI-funktionalitet og definere arbejdsgange uden at skulle implementere al integrationslogik fra bunden.

**OpenAI** anvendes i Workflow 01 til at generere og revidere kravspecifikationer. Modellen, der anvendes i workflowet, er `gpt-4.1-mini`. Den modtager opgavebeskrivelsen og eventuel menneskelig feedback og returnerer en struktureret specifikation.

**Codex** anvendes som AI-kodningsagent. Den arbejder med projektets eksisterende kode og den godkendte specifikation for at implementere ændringer. Codex er valgt til at understøtte selve programmeringsarbejdet, men startes manuelt og er derfor ikke en automatisk del af n8n-workflows.
