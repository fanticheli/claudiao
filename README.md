# claudião

CLI que instala e gerencia agentes, skills, hooks e CLAUDE.md global para o [Claude Code](https://docs.anthropic.com/en/docs/claude-code).

> Seu Claude Code no próximo nível. **19 agentes + 12 skills + 19 hooks + statusline de contexto + CLAUDE.md global + wizard de criação + doctor** — tudo em um comando.

## Pra quem é isso?

Pra devs que já usam o [Claude Code](https://docs.anthropic.com/en/docs/claude-code) e querem turbinar com agentes especializados, skills prontas e configuração global — sem montar tudo na mão.

Funciona com **qualquer stack**. Os agentes cobrem Node.js, Python, React, AWS, Azure, GCP, bancos de dados e mais.

> **Importante:** O CLAUDE.md global vem com um template **opinado** (pt-BR, TypeScript strict, nível sênior) como ponto de partida. Ele foi feito pra ser customizado — depois do `init`, edite `~/.claude/CLAUDE.md` pra refletir sua stack, idioma e estilo. Se você usa Go, Java, ou qualquer outra linguagem, basta ajustar.

## O que é isso?

O [Claude Code](https://docs.anthropic.com/en/docs/claude-code) é uma CLI da Anthropic que usa IA pra codar junto com você. O claudião é uma **ferramenta de setup** que configura o Claude Code com agentes, skills e regras globais. Você roda o claudião uma vez (ou quando quiser atualizar), e depois usa o Claude Code normalmente — o claudião não precisa ficar rodando.

### O que vem incluso

| O que | Quantidade | Descrição |
|-------|-----------|-----------|
| **Agentes** | 20 | Subagents que o Claude Code invoca automaticamente pelo contexto (ex: perguntou sobre AWS? o `aws-specialist` entra em ação) |
| **Skills** | 12 | Slash commands com templates e checklists prontos (ex: `/security-checklist` antes de deploy) |
| **CLAUDE.md global** | 1 | Regras universais de código, git workflow e referência a todos os agentes/skills — muda o comportamento do Claude Code em **todos** os seus projetos |
| **Statusline de contexto** | 1 | Barra no rodapé do Claude Code mostrando dir, branch, modelo, % de contexto usado e custo acumulado da sessão |
| **Wizard de criação** | — | Crie seus próprios agentes e skills com um wizard interativo |
| **Doctor** | — | Diagnóstico automático de problemas de instalação |

Tudo instalado via symlinks — edite os templates e as mudanças refletem instantaneamente no Claude Code, sem reinstalar. Funciona solo ou em time (com [repo compartilhado](#repo-externo-avançado)).

## Pré-requisitos

- Node.js >= 18
- [Claude Code](https://docs.anthropic.com/en/docs/claude-code) (`npm install -g @anthropic-ai/claude-code`)

## Instalação

```bash
npm install -g claudiao
```

> Mudanças por versão em [CHANGELOG.md](./CHANGELOG.md).

## Setup rápido

```bash
claudiao init
```

Isso instala tudo interativamente:

1. **CLAUDE.md global** — regras universais em `~/.claude/CLAUDE.md`
2. **19 agentes** — symlinks em `~/.claude/agents/`
3. **12 skills** — symlinks em `~/.claude/skills/`

Depois, abra o Claude Code em qualquer projeto (`claude`) e os agentes já estão ativos. Não precisa fazer mais nada.

## Como funciona

```
claudiao init
     |
     v
~/.claude/
  ├── CLAUDE.md              → Regras globais (conventional commits, TypeScript strict, etc.)
  ├── agents/
  │   ├── aws-specialist.md  → symlink pro template bundled
  │   ├── react-specialist.md
  │   └── ... (19 agentes)
  └── skills/
      ├── security-checklist/ → symlink pro template bundled
      ├── pr-template/
      └── ... (12 skills)
```

**Symlinks** permitem live reload — se você editar um template (ou rodar `claudiao update`), a mudança reflete no Claude Code sem reinstalar.

## Usando agentes

Agentes são ativados **automaticamente** pelo Claude Code conforme o contexto da sua pergunta. Você não precisa fazer nada além de conversar normalmente:

```
você: "essa query tá lenta, o que posso fazer?"
       → Claude Code invoca o database-specialist automaticamente

você: "preciso subir isso na AWS com Fargate"
       → aws-specialist entra em ação

você: "faz um code review desse PR"
       → pr-reviewer analisa com severidade (blocker/importante/sugestão)
```

Não existe comando pra "ativar" um agente — o Claude Code lê os arquivos `.md` em `~/.claude/agents/` e decide qual usar baseado na sua mensagem. Quanto mais específico você for, melhor a escolha do agente.

**Dica:** você pode forçar um agente mencionando ele no prompt: *"use o architect pra avaliar essa decisão"*.

## Usando skills

Skills são **slash commands** que você digita dentro do Claude Code. Diferente dos agentes, você invoca manualmente:

```
você: /security-checklist
       → Claude Code gera um checklist OWASP completo pro seu projeto

você: /pr-template
       → Gera um PR formatado com título, descrição, checklist e labels

você: /architecture-decision
       → Template de ADR pronto pra você preencher

você: /sql-templates
       → Templates SQL pra diagnóstico de performance, migrations zero-downtime
```

Skills podem receber contexto adicional:

```
você: /meet-dod [cola o resumo da reunião aqui]
       → Transforma em Definition of Done estruturada

você: /python-patterns repository
       → Gera boilerplate do Repository Pattern pronto pra usar
```

## Usando o CLAUDE.md global

O CLAUDE.md global é o **maior diferencial** do claudião. Ele configura o comportamento do Claude Code em **todos** os seus projetos de uma vez, sem precisar copiar regras projeto a projeto.

O `claudiao init` instala um `~/.claude/CLAUDE.md` que define:

- **Idioma**: respostas em português brasileiro
- **Nível**: sênior — sem explicar o básico
- **Regras de código**: TypeScript strict, validação de inputs, logs estruturados, sem secrets hardcoded
- **Git workflow**: conventional commits em inglês, branch naming, PR format
- **Referência**: lista de todos os agentes e skills disponíveis

Na prática, isso significa que ao abrir `claude` em qualquer projeto, ele já sabe:
- Usar conventional commits (`feat(auth): add OAuth2 login`)
- Responder em pt-BR
- Seguir TypeScript strict mode
- Validar inputs públicos com Zod/class-validator
- Nunca engolir exceção silenciosamente

> **Importante:** O template vem opinado (pt-BR, nível sênior, TypeScript strict) como **ponto de partida**. Você **deve** customizá-lo depois do `init` pra refletir sua stack, idioma e estilo. Usa Python? Troque os exemplos de TypeScript. Prefere inglês? Mude a diretiva de idioma. Basta editar `~/.claude/CLAUDE.md`.

Se você já tem um `~/.claude/CLAUDE.md` próprio, o `claudiao init` pergunta antes de sobrescrever.

## Comandos

### Configuração

```bash
claudiao init              # Setup completo interativo
claudiao install           # Instala os módulos do .claudiao.json, idempotente (ver abaixo)
claudiao update            # Atualiza templates e recria symlinks (ver detalhes abaixo)
claudiao doctor            # Diagnostica problemas de instalação
```

**`claudiao install`** (v1.12.0+) instala por módulos. Os ativos ficam em `modules` no `~/.claude/.claudiao.json`; mude com `claudiao install --modules core,quality,security,jira-slack` e confira antes com `--dry-run`.

| Módulo | Padrão | O que instala |
|---|---|---|
| `core` | ativo | hooks de padrão de código, review gate, brevidade, handoff, limpeza de worktree; agentes e skills sem módulo próprio; MCP Context7 (escopo user, versão fixada) |
| `quality` | ativo | `eslint --fix` no arquivo editado (PostToolUse) e `tsc --noEmit --incremental` no fim do turno (Stop); os dois saem 0 sem eslint/tsc local |
| `security` | ativo | `permissions.deny` para `.env*`, `*.pem`, `*.key`, `~/.ssh`, `~/.aws`, `env`/`printenv`; gitleaks antes de `git commit` (só avisa se não estiver instalado); guarda de credencial no prompt e em comando; redação de segredos no fim da sessão; agente `security-auditor`, comando `/security` e skill `security-checklist` |
| `jira-slack` | inativo | `/bug`, `/bug-close`, `/eod`, `/plan` e a skill `fanti-flow-config`, lendo projeto, canais e aprovadores de `~/.claudiao/local.json` |
| `db-wrapper` | inativo | `claudiao-db [banco] [ro\|edit]`: abre o Claude com credencial temporária do Vault, bancos e hosts lidos de `~/.claudiao/local.json` |
| `aws-docs` | inativo | MCP da documentação da AWS com versão fixada |

O install só mexe no que é dele: hooks `claudiao-*`, links que apontam para o pacote e as regras de `deny` que ele mesmo adicionou (registradas em `managed.deny`). Hook de outra origem, arquivo local com o mesmo nome de um comando e timeout ajustado à mão ficam como estão. Rodar duas vezes não gera diff.

Valores da sua máquina ou empresa (chave de projeto Jira, canais do Slack, endereço do Vault, roles e hosts de banco, `repoRoots` para o doctor achar worktrees órfãos) ficam em `~/.claudiao/local.json`, fora do pacote. Modelo: `templates/local.example.json`.

**`claudiao update`** faz duas coisas:
1. Se você usa [repo externo](#repo-externo-avançado), roda `git pull` pra puxar as versões mais recentes dos seus agentes/skills/commands
2. Recria os symlinks em `~/.claude/agents/`, `~/.claude/skills/` e `~/.claude/commands/`, garantindo que apontem pros templates atualizados (bundled ou do repo externo)

Útil depois de atualizar o claudião via `npm update -g claudiao` (novos agentes/skills bundled) ou quando o time atualizou o repo compartilhado.

**`claudiao doctor`** verifica: Claude Code instalado, diretório `~/.claude/` existe, CLAUDE.md global OK, integridade dos symlinks de agentes, skills e slash commands, e config do repo externo. Desde a v1.12.0 também mostra os módulos ativos, as dependências (eslint, tsc, gitleaks, jq, bubblewrap, socat), a diferença entre os hooks instalados e os do pacote, os worktrees órfãos dos `repoRoots` e os tokens estimados dos CLAUDE.md carregados a partir da pasta atual. Só leitura. Se algo estiver quebrado, sugere o comando pra corrigir.

### Criar

```bash
# Wizard interativo — pergunta nome, descrição, tools, model, princípios, anti-patterns
claudiao create agent
claudiao create agent "Especialista em Go com foco em microservices e gRPC"

# Cria uma skill (slash command) com template/checklist
claudiao create skill
claudiao create skill "Checklist de deploy para produção"
```

O wizard gera o arquivo `.md` com frontmatter YAML diretamente em `~/.claude/agents/` (ou `~/.claude/skills/{name}/SKILL.md`) e cria o symlink automaticamente. Se você usa [repo externo](#repo-externo-avançado), o arquivo é criado no repo e o symlink aponta pra lá. O agente/skill fica disponível na próxima vez que você abrir o Claude Code (ou na próxima mensagem, se já estiver aberto).

### Listar

```bash
claudiao list agents       # Lista agentes instalados por categoria, com [core|external|local]
claudiao list skills       # Lista skills, com coluna de origem
claudiao list commands     # Lista slash commands (~/.claude/commands/), com coluna de origem
```

A coluna de origem (`core` / `external` / `local`) aparece a partir da v1.2.0 e ajuda a debugar quando um agent/skill vem do pacote bundled, do seu [repo externo](#repo-externo-avançado) ou foi criado manualmente.

### Remover e reativar

```bash
claudiao remove agent go-specialist       # remove o link e marca como desativado
claudiao remove skill deploy-checklist
claudiao remove command bug

claudiao enable list                      # mostra o que está desativado
claudiao enable agent go-specialist       # reativa e volta a linkar
```

O que você remove fica registrado em `~/.claude/.claudiao.json`, e `init`/`update` param de recriar o link. Foi feito para quem enxuga a lista de agentes e não quer vê-los voltar a cada atualização.

### Slash commands (v1.6.0+)

Slash commands são arquivos `.md` standalone em `~/.claude/commands/` — diferentes de skills (que vivem em diretório com `SKILL.md`). O claudião gerencia ambos da mesma forma: symlinks com cascata `repo externo > bundled`. O pacote traz 4 commands do fluxo Jira + Slack (`/bug`, `/bug-close`, `/eod`, `/plan`) e o `/security` do módulo `security`; você pode adicionar os seus no diretório `commands/` do seu [repo externo](#repo-externo-avançado). O `init`, `update`, `doctor` e `list`/`remove` cobrem commands automaticamente.

### Módulo security: auditoria com `/security`

O módulo `security` (ativo por padrão) tem duas camadas:

- **Determinística (hooks):** `permissions.deny` para arquivos sensíveis, gitleaks antes do commit, guarda de credencial no prompt e em comando, redação de segredos no fim da sessão.
- **Julgamento:** a skill `security-checklist` (o conhecimento: regras, 3 modos e checklist com OWASP Top 10:2025, ASVS 5.0 L2, OWASP LLM Top 10 e LGPD), o agente `security-auditor` (o executor, somente leitura) e o comando `/security` (o orquestrador).

| Uso | Quando |
|---|---|
| `/security audit` | Antes de release ou pentest: 5 auditores em paralelo, um por domínio (`access`, `input`, `platform`, `resilience`, `data-ai`), painel de maturidade e plano em 3 ondas. Gasta cerca de 5x os tokens de uma execução única |
| `/security domain <nome>` | Atacar um ponto fraco |
| `/security change [base]` | PR sensível (auth, authz, queries, upload, webhook, IaC, LLM) |
| `/security architecture <descrição>` | Seção de segurança de uma solução nova, com top 5 ameaças (STRIDE) |
| `/security fix` | Corrigir o laudo: teste que reproduz primeiro, correção mínima, reavaliação |

Nota geral de prontidão = menor maturidade entre os domínios. Os laudos ficam fora do repo, em `~/.claudiao/security/<repo>/`, porque descrevem vulnerabilidades. O `independent-reviewer` aplica o Modo 2 da skill quando o diff toca área sensível. Desligar o módulo (`claudiao install --modules core,quality`) remove hooks, regras de deny, agente, comando e skill juntos.

Teste de aceite: `test/acceptance/security-module.md`, com a fixture `test/fixtures/security-vulnerable/` (uma falha plantada por domínio).

### Hooks (lembretes de skill)

Hooks são injetados pelo Claude Code em momentos-chave. A maioria são lembretes não-bloqueantes; um deles (`no-comments`) bloqueia de fato. Existem três tipos:

- **Hooks `PreToolUse` (lembrete)** lembram **durante a edição**: editar endpoint lembra de `/security-checklist`, editar migration lembra de `/sql-templates`, etc.
- **Hook `PreToolUse` (bloqueante)** — `no-comments` **nega** o `Write`/`Edit` quando a mudança adiciona comentários em código-fonte, forçando a reescrever sem eles. Respeita comentários preexistentes e ignora arquivos não-código (`.md`, `.json`, `.yaml`).
- **Hook `Stop`** (v1.3.0+) lembra **no fim da sessão**, fechando o loop: chama `/pr-template` e `/security-checklist` antes de abrir o PR, evitando esquecer de rodar as skills de fechamento.

A partir da v1.2.0 os scripts são Node.js (`.mjs`) e funcionam em Linux, macOS e Windows nativo sem dependências externas.

```bash
claudiao hooks install                         # seleção interativa dos 19 hooks bundled
claudiao rules install                         # instala as regras globais em ~/.claude/rules
claudiao rules list                            # mostra quais regras estão instaladas
claudiao hooks install --only security,pr      # instala apenas os categorias informadas
claudiao hooks list                            # mostra hooks ativos
claudiao hooks uninstall                       # remove apenas os hooks do claudião, preserva outros
claudiao hooks uninstall --only pr             # remove apenas uma categoria
```

Os hooks editam `~/.claude/settings.json` fazendo merge (não overwrite) — hooks que você já tinha ficam intactos. Scripts ficam em `~/.claude/hooks/claudiao-*.mjs` e podem ser editados pra customizar as mensagens.

### Statusline de contexto (v1.5.0+)

Barra no rodapé do Claude Code com informação em tempo real da sessão: diretório, branch do git, modelo em uso, porcentagem de contexto consumida (verde <60%, amarelo 60-85%, vermelho >85%) e custo acumulado em USD.

```
📁 claudiao │ feat/v1.5.0-statusline │ Opus 4.7 (1M context) │ ██░░░░░░░░ 17% │ $11.46
```

Por que: quem usa Opus com 1M de contexto precisa saber quando a conversa tá chegando no limite — o claudião calcula baseado no campo `context_window.used_percentage` que o Claude Code envia.

```bash
claudiao statusline install           # instala (pergunta se já houver statusLine de outra origem)
claudiao statusline install --force   # substitui sem perguntar
claudiao statusline list              # mostra o que está configurado
claudiao statusline uninstall         # remove só se foi o claudião que instalou
```

O script vive em `~/.claude/statusline/context-bar.mjs` (cópia do template bundled, igual aos hooks). Pode ser editado pra customizar o formato. `claudiao statusline uninstall` preserva statusLines de outras origens — só remove se detectar que o path pertence ao claudião.

### Atribuição do Claude Code (v1.7.0+)

Remove o trailer `🤖 Generated with Claude Code` + link de sessão nos corpos de PR e o `Co-Authored-By: Claude` nos commits. `claudiao init` já desativa isso automaticamente; os comandos abaixo permitem controlar depois:

```bash
claudiao attribution off      # desativa (attribution.commit="", attribution.pr="", includeCoAuthoredBy=false)
claudiao attribution on       # reativa o padrão do Claude Code (remove as chaves)
claudiao attribution status   # mostra o estado atual
```

Escreve em `~/.claude/settings.json` via merge atômico (preserva o resto da config). Cobre **git e GitHub**; para Jira, Slack e docs — que a config do Claude Code não alcança — a regra correspondente vive no `CLAUDE.md` global instalado pelo `init`.

| Hook | Evento | Matcher | Quando lembra |
|------|--------|---------|---------------|
| `security` | `PreToolUse` | `Write\|Edit` em paths com `controller`, `route`, `handler`, `/api/`, `/auth/` | `/security-checklist` antes de declarar endpoint pronto |
| `ui` | `PreToolUse` | `Write\|Edit` em `.tsx/.jsx/.vue/.svelte` ou `components/pages/views` | `/ui-review-checklist` antes de abrir PR |
| `no-comments` | `PreToolUse` (bloqueia) | `Write\|Edit` em código (`.ts/.js/.py/.go/.rs/...`) | **Nega** a edição se adicionar comentários no código |
| `migration` | `PreToolUse` | `Write\|Edit` em `migrations/`, `*.sql`, `alembic/versions`, `prisma/migrations` | Patterns zero-downtime de `/sql-templates` |
| `commit` | `PreToolUse` | `Bash` com `git commit -m "..."` | Lembrete (não bloqueia) do formato conventional commits. Se você instalar o `commit-message`, que bloqueia, não precisa deste |
| `brevity` | `UserPromptSubmit` | (sem matcher) | Lembrete curto a cada mensagem: conclusão em 1-2 frases, uma pergunta só, sem menu de opções nem ID sem explicação |
| `pr` | `Stop` | (sem matcher) | `/pr-template` + `/security-checklist` no fim de sessão com edits — fecha o loop do fluxo |
| `handoff` | `Stop` | (sem matcher) | Em sessão longa (transcript acima de 300 KB), pede ao Claude o handoff em `memory/session-handoff.md` uma vez por sessão e avisa você para rodar `/clear` |
| `english-code` | `PreToolUse` (bloqueia) | `Write\|Edit` criando arquivo novo de código | **Nega** arquivo novo com nome ou identificadores em português (edição de arquivo existente passa) |
| `commit-message` | `PreToolUse` (bloqueia) | `Bash` com `git` + `commit` | **Nega** mensagem fora de `type(scope): description`, escrita em português ou com atribuição de IA |
| `credentials` | `PreToolUse` (bloqueia) + `UserPromptSubmit` | `Bash` | **Nega** credencial inline (`PGPASSWORD=`, `--password`, header `Authorization`, `user:senha@host`, `-u user:senha`); quando o segredo vem no prompt, avisa o Claude para não reusar |
| `no-attribution` | `PreToolUse` (bloqueia) | `Bash` e MCPs de Atlassian/Slack/Gmail | **Nega** trailer de IA em commit, PR, issue, card ou mensagem — inclusive quando o texto vem de arquivo (`--body-file`, `-F`, `< arquivo`, `$(cat ...)`) ou atrás de wrapper (`bash -c`, `xargs`, `timeout`) |
| `review-gate` | `PreToolUse` (bloqueia) + `SubagentStop` + `UserPromptSubmit` | `Edit\|Write\|MultiEdit\|NotebookEdit\|Bash\|Agent\|Task` | Bloqueia `gh pr create`, `glab mr create` e equivalentes enquanto o diff contra a branch base tiver mais de 60 linhas sem revisão do agente `independent-reviewer`. Depois de uma revisão, conta só o que mudou desde ela: correção pequena passa direto, correção grande pede uma revisão incremental do diff, não do PR inteiro. O usuário libera terminando a mensagem com `sem review` |

**Por que o Stop hook existe:** a validação de 18/04/2026 mostrou que os hooks `PreToolUse` cobrem bem a fase de edição, mas o fechamento (rodar `/pr-template` e `/security-checklist` completo antes do PR) continuava sendo esquecido. O hook `pr` detecta sessões que tiveram edits (via `tool_use_count`, `has_edits` ou parsing do `transcript_path`) e injeta o lembrete; sessões só-leitura passam em silêncio.

## Agentes incluídos (19)

| Categoria | Agente | O que faz |
|-----------|--------|-----------|
| **Desenvolvimento** | `react-specialist` | Componentes, hooks, performance, Server Components, Next.js |
| | `nodejs-specialist` | APIs NestJS, filas, autenticação, Prisma |
| | `python-specialist` | FastAPI, ETL, data pipelines, pandas, ML |
| | `database-specialist` | Queries, indexes, migrations, modelagem, performance |
| | `uxui-specialist` | Design system, acessibilidade, CSS/Tailwind, responsividade |
| **Cloud & Infra** | `aws-specialist` | Arquitetura AWS, Terraform, ECS/Fargate, custos |
| | `azure-specialist` | App Service, AKS, Functions, Bicep |
| | `gcp-specialist` | Cloud Run, GKE, BigQuery, Terraform GCP |
| **Qualidade** | `pr-reviewer` | Code review com severidade (blocker/importante/sugestão) |
| **Qualidade** | `independent-reviewer` | Revisor cético somente leitura usado pelo hook `review-gate`: lê o diff da branch com o mesmo critério do AI Code Review da PR e aponta pedido não entregue, gambiarra, over engineering e escopo a mais. Não roda testes (ficam com a CI). Roda em Sonnet; o gate pede Opus para PR acima de 400 linhas |
| | `test-specialist` | Estratégia de testes, TDD, cobertura, mocks |
| | `security-auditor` | Auditor de segurança somente leitura (módulo `security`): por domínio ou por diff, com evidência `arquivo:linha` e maturidade 0–10. Disparado pelo `/security` |
| **Planejamento** | `architect` | Trade-offs, ADRs, diagramas, design de sistemas |
| | `implementation-planner` | Quebra features em tasks com dependências e riscos |
| | `idea-refiner` | Brainstorming socrático, MVP, viabilidade técnica |
| **Gestão** | `project-manager` | Sprints, estimativas, riscos, roadmaps |
| | `product-owner` | Priorização, user stories, métricas de produto |
| | `prompt-engineer` | Criar e otimizar prompts para LLMs |
| | `dod-specialist` | Definition of Done mensurável e progressiva |

## Skills incluídas (12)

| Comando | O que faz |
|---------|-----------|
| `/architecture-decision` | Template de ADR com contexto, opções, trade-offs e decisão |
| `/fanti-flow-config` | Config central do fluxo Jira + Slack: project keys, canais e templates (edite com os dados do seu workspace) |
| `/meet-dod` | Transforma resumo de reunião (Meet/Zoom) em Definition of Done estruturada |
| `/pm-templates` | Templates de User Story, Sprint Planning, Retrospectiva e ADR |
| `/pr-template` | Template padronizado de PR com checklist de review e labels |
| `/product-templates` | PRD, RICE scoring, product brief e go-to-market |
| `/python-patterns` | Boilerplates Python: Repository Pattern, Settings, FastAPI, pytest |
| `/security-checklist` | Segurança por padrão (módulo `security`): OWASP Top 10:2025, ASVS 5.0 L2, OWASP LLM Top 10 e LGPD em 3 modos (arquitetura, implementação e auditoria), com checklist completo em `references/` |
| `/session-insights` | Minera o histórico de sessões, acha os erros que o Claude repete com você e propõe contramedidas |
| `/sql-templates` | Templates SQL para diagnóstico de performance, migrations zero-downtime e indexes |
| `/task` | Abre uma tarefa de código com objetivo, arquivos, padrão a copiar, critério de pronto e fora do escopo antes de editar |
| `/ui-review-checklist` | 30+ items de revisão de UI: hierarquia visual, acessibilidade, responsividade |

## O que o claudião gerencia em `~/.claude/`

O claudião gerencia o que ele mesmo instalou: symlinks pros templates do pacote ou do repo externo configurado em `.claudiao.json`, os hooks `claudiao-*.mjs`, as regras e o CLAUDE.md global. A coluna `source` em `claudiao list agents/skills` (`[core|external|local]`) mostra a origem de cada item.

Arquivos que você criou direto em `~/.claude/agents/`, `~/.claude/skills/` ou similar aparecem como `local`. O claudião só mexe neles em dois casos: quando o nome coincide com um template (o `init` guarda o seu arquivo como backup antes de criar o symlink) ou quando você roda `claudiao remove` nele.

## Repo externo (avançado)

Se você mantém seus agentes/skills num repo Git separado, configure em `~/.claude/.claudiao.json`:

```json
{
  "repoPath": "/caminho/para/seu/repo"
}
```

O repo deve seguir a mesma estrutura do diretório `templates/`:

```
seu-repo/
  ├── agents/
  │   ├── meu-agente.md
  │   └── outro-agente.md
  └── skills/
      └── minha-skill/
          └── SKILL.md
```

O claudião prioriza o repo externo sobre os templates bundled. `claudiao update` roda `git pull` + relink automaticamente. Isso é útil pra times que compartilham agentes/skills via Git.

## Troubleshooting

Se algum comando parece falhar sem dar detalhes (ex: `claudiao update` não linka nada novo, `claudiao init` pula um agente silenciosamente), rode com o flag `--verbose` pra ver decisões internas:

```bash
claudiao --verbose update          # decisões de path, symlinks, git pull
claudiao -v doctor                 # checagens detalhadas
CLAUDIAO_DEBUG=1 claudiao list     # via env var (útil em CI)
```

Saída em modo verbose (stderr, prefixo `[debug]`):

```
[debug] verbose mode ON (flag: --verbose)
[debug] getExternalRepoPath: ignored unreadable /home/user/.claude/.claudiao.json (Unexpected end of JSON input)
[debug] git pull error: fatal: not a git repository
```

O env var `CLAUDIAO_DEBUG=1` tem o mesmo efeito e sempre vence sobre `--verbose=false`, útil pra forçar logs em scripts CI sem mexer na invocação.

Se o problema não aparece no verbose, rode `claudiao doctor` — ele valida instalação, symlinks quebrados e frontmatter de agents/skills.

## Fluxo completo: do zero ao uso

```bash
# 1. Instala a CLI
npm install -g claudiao

# 2. Setup (agentes + skills + CLAUDE.md global)
claudiao init

# 3. Abre o Claude Code em qualquer projeto
cd meu-projeto
claude

# 4. Usa normalmente — agentes ativam pelo contexto
você: "essa API tá retornando 500 intermitente"
       → nodejs-specialist investiga

# 5. Usa skills quando precisar de templates
você: /pr-template
       → PR formatado pronto

# 6. Cria agente personalizado pro seu domínio
claudiao create agent "Especialista em GraphQL com Apollo Server"

# 7. Mantém atualizado
claudiao update

# 8. Algo quebrou?
claudiao doctor
```

## Cloud Specialists + CLI direto

O toolkit inclui um **[guia completo de integração com CLIs de cloud](./templates/CLOUD-CLI-GUIDE.md)** — o caso de uso mais poderoso dos agents. Com a CLI da AWS, GCP ou Azure autenticada, o Claude Code investiga erros, valida arquitetura, analisa logs e custos, tudo via conversa natural:

```
você: "o ECS task tá reiniciando, investiga"
       → aws-specialist roda describe-tasks, tail de logs, métricas de memória
       → diagnóstico: "OOM kill — container com 480MB de 512MB de limit"
       → sugestão: "aumente memoryReservation pra 1024"
```

O guia cobre: setup de autenticação (SSO, OAuth), permissões recomendadas, 10+ cenários reais com exemplos, MCP servers, e checklist de segurança.

## Guia de best practices

O projeto inclui um **[guia completo de best practices](./templates/CLAUDE-CODE-BEST-PRACTICES.md)** com:

- Workflows reais (feature nova, bug fix, code review, onboarding, deploy)
- Como combinar agentes + skills + hooks num fluxo completo
- Níveis de raciocínio (think, megathink, ultrathink)
- Subagents: quando usar e quando não usar
- Dicas práticas (sessões paralelas, `/clear` entre tarefas, atalhos)

Exemplo — workflow de feature nova:

```
1. /architecture-decision     → documenta a decisão técnica
2. Conversa com o Claude      → architect + implementation-planner quebram em tasks
3. Implementa                 → react-specialist / nodejs-specialist ajudam no código
4. /security-checklist        → verifica antes de subir
5. /pr-template               → PR formatado e pronto pra review
```

## Desinstalar

> O claudião ainda não tem um comando `uninstall`. Por enquanto, a remoção é manual:

```bash
# Remove todos os symlinks e o CLAUDE.md global
rm -rf ~/.claude/agents/ ~/.claude/skills/ ~/.claude/CLAUDE.md

# Remove a config do claudião
rm -f ~/.claude/.claudiao.json

# Remove a CLI
npm uninstall -g claudiao
```

## Licença

MIT
