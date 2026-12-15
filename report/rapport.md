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

Den overordnede arkitektur og de enkelte workflows er dokumenteret med Mermaid-diagrammer i projektets [arkitekturdokumentation](../docs/architecture.md).

### 2.2 Teknologivalg

**GitHub** fungerer som projektets centrale platform for opgavestyring og versionskontrol. GitHub Issues bruges til at repræsentere opgaver, mens labels anvendes til at holde styr på opgavernes tilstand. Branches og pull requests sikrer, at kodeændringer kan gennemgås, inden de flettes ind i hovedbranchen.

**n8n** anvendes til at automatisere processerne omkring opgaverne. Platformen forbinder GitHub med OpenAI og gør det muligt at automatisere specifikationsprocessen uden at skulle implementere al integrationslogik fra bunden.

**OpenAI** anvendes i Workflow 01 til at generere og revidere kravspecifikationer. Modellen `gpt-4.1-mini` er valgt til denne opgave, hvor den skal omsætte korte beskrivelser og menneskelig feedback til strukturerede specifikationer. Modellen er dermed afgrænset til kravarbejdet og står ikke for selve kodeimplementeringen. API-forbruget medfører en løbende omkostning, og der blev derfor tilføjet kredit til OpenAI-kontoen for at kunne afprøve workflowet. Det samlede forbrug er ikke blevet målt særskilt i projektet.

**Codex** anvendes som AI-kodningsagent og arbejder med projektets eksisterende repository for at implementere opgaver ud fra de godkendte specifikationer. Codex kan blandt andet ændre filer, arbejde på seperate branches og forberede ændringer til gennemgang via pull requests. Det er valgt til selve programmeringsarbejdet, mens OpenAI-modellen i n8n håndterer specifikationerne. En begrænsning er, at Codex skal startes manuelt, da integrationen med n8n ikke er implementeret i Basic A. Der opstod desuden enkelte problemer med Codex' adgang til GitHub CLI, hvilket i nogle tilfælde krævede manuel oprettelse af pull requests.

## 3. Specifikationsprocessen og AI-prompt

### 3.1 Specifikationsskabelon

En central del af Software Factory er en genanvendelig specifikationsskabelon, som er dokumenteret i [specification-template.md](../docs/specification-template.md). Formålet er at sikre, at opgaver bliver beskrevet ensartet og tilstrækkeligt detaljeret, inden de sendes videre til implementering.

Skabelonen består af syv sektioner: Objective, User Story, Functional Requirements, Acceptance Criteria, Technical Constraints, Assumptions og Open Questions. Sektionerne hjælper med at beskrive opgavens formål, konkrete funktioner, testbare krav og eventuelle tekniske begrænsninger.

Et vigtigt designvalg er, at AI'en skal stille spørgsmål frem for at gætte, hvis information mangler. Skabelonen kan desuden tilpasses forskellige opgavetyper, eksempelvis nye funktioner, fejlrettelser og dokumentation. Irrelevante sektioner kan udelades.

### 3.2 AI-promptens opbygning

Workflow 01 anvender to seperate OpenAI-kald med modellen `gpt-4.1-mini`.

Det første kald omdanner en ny GitHub Issue til en struktureret specifikation. Systemprompten definerer AI'ens rolle som kravanalytiker og fastlægger projektets teknologiske rammer: HTML, CSS, vanilla JavaScript og localStorage uden backend eller database. Den instruerer desuden modellen i ikke at opfinde krav, skrive kode eller godkende opgaver.

Det andet kald anvendes, når et menneske har givet feedback på en eksisterende specifikation. Her er et centralt designvalg, at den eksisterende specifikation betragtes som udgangspunktet. AI'en skal kun foretage ændringer, der følger af den konkrete feedback, og bevare alle øvrige krav. Hvis feedbacken er uklar, skal spørgsmålet fortsat stå under Open Questions.

Begge kald returnerer den samme faste struktur. Det gør specifikationerne lettere at gennemgå og giver en mere ensartet proces.

### 3.3 Feedback og menneskelig kontrol

Workflowet undersøger løbende kommentarer på GitHub Issues. Det finder den nyeste AI-genererede specifikation og identificerer efterfølgende kommentarer som mulig menneskelig feedback. Hvis der findes ny feedback, sendes både den eksisterende specifikation og kommentarerne til AI'en, som genererer en revideret version.

AI'en fungerer dermed som støtte til kravarbejdet, men har ikke beslutningskompetence. Det er fortsat mennesket, der skal vurdere specifikationen og ændre opgavens label til Approved, når den er klar.

**Eksempel på AI-genereret output**

Et konkret eksempel er Issue #7, hvor AI'en skulle udarbejde en specifikation for en genanvendelig specifikationsskabelon. Den første genererede specifikation indeholdt blandt andet følgende:

*Objective*

Develop a reusable software specification template that facilitates generating clear, structured, and consistent specifications for new tasks in the Software Factory.

*Functional Requirements*
- The template must provide predefined sections covering essential aspects of a software specification.
- It must explicitly advise to identify ambiguities or missing information under Open Questions rather than making assumptions or guesses.
- It must highlight that approval is always required by a human user.

*Open Questions*
- Should the template include examples or sample content within each section?
- Is there a preferred tone or style?
- Is a single universal template sufficient for different task types?

Efterfølgende besvarede jeg spørgsmålene gennem en GitHub-kommentar. AI'en reviderede derefter specifikationen og fjernede de afklarede spørgsmål. Dette illustrerer, hvordan AI-generering og menneskelig feedback kombineres, inden en opgave er klar til godkendelse.



De fulde prompts og et eksempel på AI'ens output findes i [ai-specification-prompt.md](../docs/ai-specification-prompt.md).

## 4. Implementering af Software Factory

Projektet er implementeret på Basic A-niveau og består af tre n8n-workflows, som tilsammen automatiserer specifikationsprocessen og opgavernes statusstyring. Selve kodeimplementeringen udføres af Codex, som startes manuelt af udvikleren efter godkendelse af en opgave. Den automatiske igangsættelse af kodningsagenten via en runner, som hører til Basic B, er ikke implementeret i projektet.

Workflow 01 håndterer oprettelse og revision af specifikationer. Workflowet kører periodisk og undersøger GitHub efter nye idéer. Når en ny Issue registreres, ændres dens label til `Refining`, hvorefter OpenAI genererer en specifikation, som publiceres som en kommentar. Opgaven får derefter status `Ready for approval`. Workflowet håndterer også efterfølgende menneskelig feedback og kan generere en revideret specifikation.

Workflow 02 undersøger periodisk efter opgaver med label `Approved`. Når en godkendt opgave findes, ændres dens status til `Building`. Workflowet starter ikke selv Codex eller opretter en branch. Disse handlinger udføres manuelt.

Workflow 03 overvåger pull requests. Når en pull request oprettes, forsøger workflowet at finde den tilhørende Issue ud fra en reference i pull request-beskrivelsen. Den tilhørende Issue får label `Your QA`. Når pull requesten merges, ændres status til `Done`.

Kodningsarbejdet udføres med Codex på en seperat branch. Efter implementeringen oprettes en pull request, som mennesket gennemgår og eventuelt får rettet, inden den flettes til `main`.

## 5. Evaluering og resultater

### 5.1 Afprøvning af Software Factory

Software Factory er blevet afprøvet gennem seks konkrete GitHub Issues, som er behandlet via den udviklede proces. Opgaverne omfattede både udvikling af applikationen og forbedringer af selve Software Factory-systemet.

Et centralt eksempel er Issue #3, hvor der blev udviklet en grundlæggende Film Watchlist. Opgaven omfattede mulighed for at tilføje og fjerne film, markere film som set og gemme listen i `localStorage`. Codex implementerede funktionaliteten på en separat branch, og ændringerne blev afleveret gennem PR #4, som blev flettet ind i `main`.

De øvrige opgaver blev brugt til at forbedre og dokumentere fabrikken:

- Issue #5 → PR #6: Projektdokumentation.
- Issue #7 → PR #8: Genanvendelig specifikationsskabelon.
- Issue #9 → PR #10: Dokumentation af AI-prompts.
- Issue #11 → PR #12: Arkitekturdokumentation og diagrammer.
- Issue #13 → PR #14: Forbedring af arkitekturdiagrammernes overskuelighed.

Disse opgaver demonstrerede, at fabrikken kunne anvendes til både udviklingsopgaver og dokumentationsarbejde.

### 5.2 Hvad fungerede godt?

En væsentlig styrke ved løsningen er den strukturerede proces fra idé til pull request. GitHub Issues og labels giver et tydeligt overblik over opgavernes status, mens n8n reducerer behovet for manuelt at opdatere status mellem de forskellige trin.

AI-genereringen af specifikationer gør det hurtigere at omsætte en kort idé til konkrete krav og acceptkriterier. Muligheden for at give feedback og få specifikationen revideret er særlig nyttig, fordi kravene kan afklares, inden implementeringen begynder.

En anden styrke er kombinationen af automatisering og menneskelig kontrol. AI'en kan hjælpe med at formulere krav og skrive kode, mens mennesket stadig bestemmer, hvornår en specifikation er klar, og om en pull request skal flettes.

### 5.3 Begrænsninger og fejl

Afprøvningen viste også, at en gennemført workflow-proces ikke nødvendigvis garanterer et korrekt resultat.

Et tidligt eksempel var Issue #1, som handlede om at tilføje en vurderingsfunktion til filmene. Opgaven blev behandlet gennem fabrikken, og PR #2 blev flettet, men den faktiske implementering opfyldte ikke featurekravet. Pull requesten tilføjede kun en enkelt linje i en ny fil og implementerede ikke vurderingsfunktionen.

Dette viste, at det ikke er tilstrækkeligt, at en AI-agent kan oprette en pull request, eller at en Issue automatisk bliver markeret som færdig. Resultatet skal stadig kontrolleres mod den oprindelige specifikation og dens acceptkriterier.

En anden begrænsning er, at Codex ikke startes automatisk af n8n. Overgangen fra `Building` til selve kodningsarbejdet kræver derfor en manuel handling. Det gør løsningen mindre automatiseret, men betyder samtidig, at udvikleren har mulighed for at kontrollere opgaven, inden kodningsagenten går i gang.

Under udviklingen opstod der enkelte gange problemer med Codex' adgang til GitHub CLI (`gh`). Codex kunne godt implementere ændringerne, committe dem og pushe en branch til GitHub, men kunne ikke altid oprette selve pull requesten. I disse tilfælde måtte jeg manuelt oprette PR'en via PowerShell med GitHub CLI.

Det betød, at processen fra implementering til pull request ikke var fuldt automatiseret. Det var dog muligt at fortsætte arbejdet uden at ændre selve arkitekturen eller workflowene. Erfaringen viser, at integrationen mellem udviklingsværktøjer kan være en praktisk begrænsning, selvom den overordnede proces fungerer.

### 5.4 Samlet vurdering

Projektet demonstrerer, at det er muligt at automatisere flere dele af softwareudviklingsprocessen ved at kombinere GitHub, n8n og AI. Særligt specifikationsprocessen og den automatiske statusstyring fungerer som en brugbar prototype.

Afprøvningen viser dog også, at AI-genereret arbejde ikke kan betragtes som korrekt alene, fordi det følger den forventede proces. Menneskelig kontrol af både krav og kode er derfor fortsat nødvendig.

## 6. Sikkerhed og menneskelig kontrol

Et centralt princip i Software Factory er, at AI'en ikke har fuld kontrol over udviklingsprocessen. Menneskelig godkendelse er nødvendig ved de vigtigste beslutningspunkter for at mindske risikoen for fejlagtige krav eller kodeændringer.

Kontrollen er fordelt på følgende måder:

- **Specifikationsgodkendelse:** AI'en kan generere og revidere specifikationer, men det er et menneske, der gennemgår indholdet og ændrer Issue-label til `Approved`, når opgaven er klar til implementering.
- **Kodeimplementering:** Codex arbejder på en separat branch og ikke direkte på `main`. Det gør det muligt at gennemgå ændringerne uden at påvirke den færdige kodebase.
- **Pull request:** Ændringer afleveres gennem en pull request, som skal gennemgås af et menneske. Eventuelle fejl kan rettes, inden ændringerne flettes.
- **Færdiggørelse:** Det er mennesket, der beslutter, om en pull request skal flettes til `main`. AI'en foretager ikke selv den endelige godkendelse eller sammenfletning.

Denne opdeling betyder, at AI'en fungerer som et hjælpemiddel i udviklingsprocessen frem for at træffe alle beslutninger selv. Automatiseringen håndterer gentagne opgaver og statusændringer, mens mennesket bevarer kontrollen over krav, implementering og færdiggørelse.

Løsningen reducerer dermed risikoen for, at fejlbehæftede specifikationer eller kodeændringer automatisk bliver en del af projektets hovedgren. Den menneskelige gennemgang er dog ikke en garanti for, at alle fejl opdages, og det er derfor fortsat vigtigt at kontrollere implementeringen grundigt.

## 7. Konklusion og fremtidige forbedringer

Projektet har resulteret i en fungerende prototype på en AI-understøttet Software Factory, der kombinerer GitHub, n8n, OpenAI og Codex. Løsningen automatiserer dele af processen fra idé til pull request, herunder generering og revision af specifikationer samt styring af opgavernes status.

Arbejdet har vist, at AI kan hjælpe med både kravspecificering, dokumentation og kodeimplementering. Samtidig har afprøvningen vist, at AI-genererede resultater ikke altid er korrekte eller opfylder de ønskede krav. Menneskelig feedback, godkendelse og gennemgang af kode er derfor fortsat nødvendigt.

Projektet er udviklet med fokus på Basic A. Codex startes manuelt, og overgangen fra en godkendt opgave til selve kodeimplementeringen er derfor endnu ikke automatiseret. En naturlig videreudvikling vil være at implementere en runner, så n8n kan starte kodningsagenten automatisk som beskrevet i Basic B.

Andre mulige forbedringer er automatisk test og validering af kodeændringer, mere stabil integration med Codex og GitHub CLI samt yderligere kontrol af, om implementeringen opfylder specifikationens acceptkriterier.

Samlet set viser projektet, hvordan automatisering og AI kan understøtte en struktureret softwareudviklingsproces. Det viser også, at menneskelig kontrol fortsat spiller en vigtig rolle for at sikre kvaliteten af det endelige resultat.


