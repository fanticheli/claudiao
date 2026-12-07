# claudião

[![npm version](https://img.shields.io/npm/v/claudiao.svg)](https://www.npmjs.com/package/claudiao)
[![CI](https://github.com/fanticheli/claudiao/actions/workflows/ci.yml/badge.svg)](https://github.com/fanticheli/claudiao/actions/workflows/ci.yml)
[![Node.js](https://img.shields.io/node/v/claudiao.svg)](https://nodejs.org)
[![License: MIT](https://img.shields.io/npm/l/claudiao.svg)](https://www.npmjs.com/package/claudiao)

CLI para instalar, versionar e manter a configuração global do [Claude Code](https://docs.anthropic.com/en/docs/claude-code): agentes, skills, slash commands, hooks, regras, statusline e `CLAUDE.md`.

O pacote traz 19 agentes, 12 skills, 5 slash commands e 19 hooks, organizados em módulos que você liga e desliga.

O claudião é uma ferramenta de setup. Você roda uma vez (e sempre que quiser atualizar), e o Claude Code passa a usar a configuração em todos os projetos. Nada fica rodando em segundo plano.

## Sumário

- [Visão geral](#visão-geral)
- [Requisitos](#requisitos)
- [Instalação](#instalação)
- [Primeiros passos](#primeiros-passos)
- [Conceitos](#conceitos)
- [Módulos](#módulos)
- [Referência de comandos](#referência-de-comandos)
- [Catálogo](#catálogo)
- [Configuração](#configuração)
- [Como o claudião altera o `~/.claude`](#como-o-claudião-altera-o-claude)
- [Solução de problemas](#solução-de-problemas)
- [Desinstalação](#desinstalação)
- [Desenvolvimento](#desenvolvimento)
- [Licença](#licença)

## Visão geral

| Componente | Quantidade | Função |
|---|---|---|
| Agentes | 19 | Subagentes especializados que o Claude Code aciona pelo contexto da conversa |
| Skills | 12 | Conhecimento e templates invocados como `/nome` (checklists, ADR, SQL, PR) |
| Slash commands | 5 | Fluxos prontos: Jira e Slack (`/bug`, `/bug-close`, `/eod`, `/plan`) e auditoria (`/security`) |
| Hooks | 19 | Scripts executados pelo Claude Code em eventos da sessão: lembram, validam ou bloqueiam ações |
| Regras globais | 1 | Padrões de código carregados em toda sessão (`~/.claude/rules`) |
| `CLAUDE.md` global | 1 | Instruções de comportamento válidas para todos os projetos |
| Statusline | 1 | Barra no rodapé com diretório, branch, modelo, uso de contexto e custo |
| Módulos | 6 | Agrupam os itens acima para instalar e desligar por tema |

Funciona com qualquer stack. Os agentes cobrem Node.js, Python, React, bancos de dados, AWS, Azure e GCP, além de revisão, testes, arquitetura e produto.

## Requisitos

- Node.js 18 ou superior
- [Claude Code](https://docs.anthropic.com/en/docs/claude-code) instalado (`npm install -g @anthropic-ai/claude-code`)
- Linux, macOS ou Windows. Os hooks são Node.js puro (`.mjs`) e não dependem de shell.

Dependências opcionais. As marcadas com ✓ são verificadas pelo `claudiao doctor`:

| Ferramenta | Usada por | doctor |
|---|---|---|
| `eslint`, `tsc` (no projeto) | módulo `quality` | ✓ |
| `gitleaks` | módulo `security` (sem ele, o hook só avisa) | ✓ |
| `jq`, `bwrap`, `socat` | sandbox do Claude Code | ✓ |
| `uvx` | módulo `aws-docs` | |
| `vault` | módulo `db-wrapper` | |

## Instalação

```bash
npm install -g claudiao
```

O histórico de mudanças está em [CHANGELOG.md](./CHANGELOG.md).

## Primeiros passos

```bash
claudiao init       # instala CLAUDE.md global, agentes, skills e slash commands
claudiao install    # instala os módulos ativos: hooks, itens dos módulos, regras de permissão, MCPs e binários
claudiao rules install  # instala as regras globais em ~/.claude/rules
claudiao doctor     # confere se está tudo no lugar
```

O `init` cria `~/.claude/CLAUDE.md` como link para o template do pacote; se já houver um arquivo seu, ele é guardado como backup (`CLAUDE.md.bak`) antes. O `init` também oferece a statusline e desativa a atribuição automática do Claude Code em commits e PRs.

Depois disso, abra o Claude Code em qualquer projeto com `claude`. Não há etapa de ativação.

> O `CLAUDE.md` global é opinado (pt-BR, nível sênior, TypeScript strict) e serve como ponto de partida. Como ele é um link, editar `~/.claude/CLAUDE.md` altera o arquivo de origem: no pacote instalado pelo npm, a edição se perde na próxima atualização. Para personalizar de forma duradoura, mantenha o `global-CLAUDE.md` num [repositório externo](#repositório-externo) ou troque o link por uma cópia sua.

## Conceitos

### Agentes

Arquivos `.md` em `~/.claude/agents/`. O Claude Code lê a descrição de cada um e decide quando delegar. Não existe comando para ativá-los; para forçar um agente, cite-o no pedido: *"use o architect para avaliar essa decisão"*.

```text
você: essa query está lenta, o que posso fazer?
      → database-specialist
você: preciso subir isso na AWS com Fargate
      → aws-specialist
```

### Skills

Diretórios com `SKILL.md` em `~/.claude/skills/`. São invocadas com `/nome` e aceitam contexto:

```text
/sql-templates
/meet-dod <resumo da reunião>
/python-patterns repository
```

### Slash commands

Arquivos `.md` avulsos em `~/.claude/commands/`. Diferem das skills por serem um único arquivo com um fluxo fechado. O claudião gerencia os dois da mesma forma.

### Hooks

Scripts que o Claude Code executa em eventos da sessão (`PreToolUse`, `PostToolUse`, `UserPromptSubmit`, `Stop`, `SubagentStop`, `SessionEnd`). Há três comportamentos:

- **Lembrete:** injeta contexto sem interromper (ex.: lembrar `/security-checklist` ao editar um endpoint).
- **Bloqueio:** nega a ação e explica o motivo para o Claude refazer (ex.: commit fora do padrão semântico).
- **Automação:** executa uma tarefa (ex.: `eslint --fix` no arquivo editado, mascarar segredos no fim da sessão).

### Regras globais

Arquivos em `~/.claude/rules/`, carregados em toda sessão. Descrevem os padrões que os hooks de bloqueio cobram, para que o Claude acerte de primeira em vez de esbarrar no bloqueio.

### `CLAUDE.md` global

Instruções em `~/.claude/CLAUDE.md` aplicadas a todos os projetos: idioma, nível de resposta, regras de código (TypeScript strict, validação de input, erros explícitos, sem segredos no código) e fluxo de git (conventional commits, nomes de branch, formato de PR).

## Módulos

Desde a v1.12.0, hooks, regras de permissão, MCPs e parte dos agentes, skills e commands são agrupados em módulos. Os módulos ativos ficam em `modules`, no `~/.claude/.claudiao.json`.

| Módulo | Padrão | Conteúdo |
|---|---|---|
| `core` | ativo | Hooks de padrão de código (`no-comments`, `english-code`, `commit-message`, `no-attribution`), `review-gate`, `brevity`, `handoff`, `worktree-cleanup`; agentes e skills que não pertencem a outro módulo; MCP Context7 com versão fixada |
| `quality` | ativo | `eslint --fix` no arquivo editado e `tsc --noEmit --incremental` no fim do turno. Sem eslint ou tsc no projeto, os hooks não fazem nada |
| `security` | ativo | Regras `permissions.deny` para `.env*`, `*.pem`, `*.key`, `~/.ssh`, `~/.aws`, `env` e `printenv`; gitleaks antes do commit; guarda de credencial no prompt e em comandos; redação de segredos no fim da sessão; agente `security-auditor`, comando `/security` e skill `security-checklist` |
| `jira-slack` | inativo | Commands `/bug`, `/bug-close`, `/eod`, `/plan` e a skill `fanti-flow-config` |
| `db-wrapper` | inativo | Binário `claudiao-db`, que abre o Claude Code com credencial temporária de banco obtida no Vault |
| `aws-docs` | inativo | MCP da documentação da AWS com versão fixada |

```bash
claudiao install --modules core,quality,security,jira-slack --dry-run   # mostra o plano
claudiao install --modules core,quality,security,jira-slack             # aplica e grava a escolha
```

O `install` é idempotente: rodar duas vezes não gera diferença. Ele só altera o que é dele (hooks `claudiao-*`, links para o pacote e as regras de deny que ele adicionou, registradas em `managed.deny`). Hooks de outras origens, arquivos locais com o mesmo nome de um command e timeouts ajustados à mão são preservados. Desligar um módulo remove todos os itens dele.

### Módulo `security`

O módulo combina controles determinísticos (hooks e regras de permissão) com análise feita pelo Claude:

- a skill `security-checklist` reúne o conhecimento: OWASP Top 10:2025, ASVS 5.0 L2, OWASP Top 10 para LLM e LGPD, em três modos (arquitetura, implementação e auditoria);
- o agente `security-auditor` executa a análise, somente leitura, com evidência `arquivo:linha` e maturidade de 0 a 10;
- o comando `/security` orquestra o fluxo.

| Uso | Quando usar |
|---|---|
| `/security audit` | Antes de release ou pentest. Roda 5 auditores em paralelo (`access`, `input`, `platform`, `resilience`, `data-ai`), gera painel de maturidade e plano em 3 ondas. Consome cerca de 5 vezes os tokens de uma análise única |
| `/security domain <nome>` | Aprofundar um domínio específico |
| `/security change [base]` | Revisar uma mudança sensível (auth, autorização, queries, upload, webhook, IaC, LLM) |
| `/security architecture <descrição>` | Escrever a seção de segurança de uma solução nova, com as 5 principais ameaças (STRIDE) |
| `/security fix` | Corrigir o laudo: teste que reproduz primeiro, correção mínima e reavaliação |

A nota de prontidão é a menor maturidade entre os domínios. Os laudos ficam fora do repositório, em `~/.claudiao/security/<repo>/`, porque descrevem vulnerabilidades. O teste de aceite está em `test/acceptance/security-module.md`, com uma falha plantada por domínio em `test/fixtures/security-vulnerable/`.

## Referência de comandos

Todos os comandos que alteram arquivos aceitam `--dry-run`. A opção global `-v, --verbose` mostra as decisões internas.

### Setup e manutenção

| Comando | Descrição |
|---|---|
| `claudiao init` | Setup interativo: `CLAUDE.md` global, agentes, skills, slash commands, statusline (opcional) e desativação da atribuição |
| `claudiao install [--modules <lista>]` | Instala os módulos ativos de forma idempotente; com `--modules`, troca a seleção e grava no `.claudiao.json` |
| `claudiao update [--force]` | Faz `git pull` no repositório externo (se houver) e recria os links. `--force` refaz todos, não só os novos |
| `claudiao doctor` | Diagnóstico somente leitura (ver abaixo) |

O `doctor` verifica a instalação do Claude Code, o diretório `~/.claude`, o `CLAUDE.md` global, links de agentes, skills e commands, a configuração do repositório externo, os módulos ativos, as dependências opcionais, a diferença entre os hooks instalados e os do pacote, worktrees órfãos nos `repoRoots` e os tokens estimados dos `CLAUDE.md` carregados a partir da pasta atual. Para cada problema, sugere o comando de correção.

### Agentes, skills e commands

| Comando | Descrição |
|---|---|
| `claudiao create agent [descrição]` | Wizard para criar um agente (nome, descrição, ferramentas, modelo, princípios, anti-patterns) |
| `claudiao create skill [descrição]` | Wizard para criar uma skill |
| `claudiao list agents\|skills\|commands` | Lista o que está instalado, com a origem: `core` (pacote), `external` (seu repositório) ou `local` (criado à mão) |
| `claudiao remove agent\|skill\|command <nome>` | Remove o link e marca como desativado, para que `init` e `update` não o recriem |
| `claudiao enable agent\|skill\|command <nome>` | Reativa um item removido |
| `claudiao enable list` | Lista os itens desativados |

Itens criados pelo wizard vão para o repositório externo, se configurado, ou para `~/.claude`, e ficam disponíveis na próxima mensagem do Claude Code.

### Hooks e regras

| Comando | Descrição |
|---|---|
| `claudiao hooks install [--only <categorias>]` | Instala hooks por categoria, com seleção interativa ou pela lista em `--only` |
| `claudiao hooks list` | Lista os hooks do claudião instalados |
| `claudiao hooks uninstall [--only <categorias>] [-y]` | Remove só os hooks do claudião e preserva os demais |
| `claudiao rules install [--force]` | Instala as regras globais; sem `--force`, não sobrescreve regra alterada localmente |
| `claudiao rules list` | Mostra as regras instaladas e as que divergem do pacote |

Para a maioria dos casos, prefira `claudiao install` com módulos. O `hooks install` serve para instalar hooks avulsos, como os lembretes que não pertencem a nenhum módulo.

### Statusline

| Comando | Descrição |
|---|---|
| `claudiao statusline install [--force]` | Instala a barra de contexto; pergunta antes de substituir uma statusline de outra origem |
| `claudiao statusline list` | Mostra a statusline ativa e se pertence ao claudião |
| `claudiao statusline uninstall [-y]` | Remove apenas se foi instalada pelo claudião |

```text
📁 meu-projeto │ feature/login │ Opus │ ██░░░░░░░░ 17% │ $1.46
```

O percentual de contexto muda de cor: verde abaixo de 60%, amarelo até 85% e vermelho acima. O script fica em `~/.claude/statusline/context-bar.mjs` e pode ser editado.

### Atribuição

| Comando | Descrição |
|---|---|
| `claudiao attribution off` | Remove o trailer `Generated with Claude Code` dos PRs e o `Co-Authored-By` dos commits |
| `claudiao attribution on` | Restaura o padrão do Claude Code |
| `claudiao attribution status` | Mostra o estado atual |

Cobre git e GitHub pelo `settings.json`. Para Jira, Slack e outros canais, o hook `no-attribution` e o `CLAUDE.md` global cuidam da regra.

## Catálogo

### Agentes (19)

| Área | Agente | Especialidade |
|---|---|---|
| Desenvolvimento | `react-specialist` | Componentes, hooks, performance, Server Components, Next.js |
| | `nodejs-specialist` | APIs com NestJS e Express, filas, autenticação, Prisma |
| | `python-specialist` | FastAPI, ETL, pipelines de dados, pandas, ML |
| | `database-specialist` | Queries, índices, migrations, modelagem, performance |
| | `uxui-specialist` | Design system, acessibilidade, CSS e Tailwind, responsividade |
| Cloud | `aws-specialist` | Arquitetura AWS, Terraform, ECS/Fargate, custos |
| | `azure-specialist` | App Service, AKS, Functions, Bicep |
| | `gcp-specialist` | Cloud Run, GKE, BigQuery, Terraform |
| Qualidade | `pr-reviewer` | Code review com severidade (bloqueante, importante, sugestão) |
| | `independent-reviewer` | Revisor cético, somente leitura, exigido pelo hook `review-gate` antes de abrir PR |
| | `test-specialist` | Estratégia de testes, TDD, cobertura, mocks |
| | `security-auditor` | Auditoria de segurança por domínio ou por diff (módulo `security`) |
| Planejamento | `architect` | Trade-offs, ADRs, diagramas, desenho de sistemas |
| | `implementation-planner` | Quebra de features em tarefas, dependências e riscos |
| | `idea-refiner` | Refinamento de ideias, MVP, viabilidade técnica |
| Produto e gestão | `project-manager` | Sprints, estimativas, riscos, roadmap |
| | `product-owner` | Priorização, user stories, métricas de produto |
| | `prompt-engineer` | Criação e otimização de prompts para LLMs |
| | `dod-specialist` | Definition of Done mensurável e progressiva |

### Skills (12)

| Skill | Finalidade |
|---|---|
| `/architecture-decision` | ADR com contexto, opções, trade-offs e decisão |
| `/fanti-flow-config` | Templates e padrões do fluxo Jira e Slack (módulo `jira-slack`) |
| `/meet-dod` | Converte o resumo de uma reunião em Definition of Done |
| `/pm-templates` | User story, sprint planning, retrospectiva |
| `/pr-template` | PR padronizado com checklist de revisão e labels |
| `/product-templates` | PRD, RICE, product brief, go-to-market |
| `/python-patterns` | Boilerplates: Repository Pattern, Settings, FastAPI, fixtures de pytest |
| `/security-checklist` | Segurança aplicada em três modos (módulo `security`) |
| `/session-insights` | Analisa o histórico de sessões, encontra erros recorrentes do Claude e propõe contramedidas |
| `/sql-templates` | Diagnóstico de performance, migrations sem downtime, índices (PostgreSQL) |
| `/task` | Define objetivo, arquivos, padrão de referência, critério de pronto e fora de escopo antes de editar |
| `/ui-review-checklist` | Mais de 30 itens de revisão de interface: hierarquia, acessibilidade, responsividade |

### Slash commands (5)

| Command | Módulo | Finalidade |
|---|---|---|
| `/bug` | `jira-slack` | Cria o card de bug no Jira, com prévia e aprovação, e opcionalmente avisa no Slack |
| `/bug-close` | `jira-slack` | Lê os commits da correção, comenta causa e solução no card e o move para concluído |
| `/eod` | `jira-slack` | Resumo de fim de dia: atualiza os cards do dia e posta o status no Slack |
| `/plan` | `jira-slack` | Quebra uma feature em épico e stories com critérios de aceite e dependências |
| `/security` | `security` | Orquestra auditoria, revisão de mudança, arquitetura e correção de segurança |

Nada é publicado no Jira ou no Slack sem prévia e aprovação explícita.

### Hooks (19)

| Hook | Módulo | Evento | Tipo | Comportamento |
|---|---|---|---|---|
| `no-comments` | `core` | `PreToolUse` | bloqueio | Nega edição que adiciona comentário em código-fonte. Comentários existentes e arquivos que não são código (`.md`, `.json`, `.yaml`) não são afetados |
| `english-code` | `core` | `PreToolUse` | bloqueio | Nega arquivo de código novo com nome ou identificadores em português |
| `commit-message` | `core` | `PreToolUse` | bloqueio | Nega commit fora de `type(scope): description`, em português ou com atribuição de IA |
| `no-attribution` | `core` | `PreToolUse` | bloqueio | Nega trailer de IA em commit, PR, issue, card ou mensagem, inclusive vindo de arquivo (`--body-file`, `-F`) ou atrás de wrappers (`bash -c`, `xargs`, `timeout`) |
| `review-gate` | `core` | `PreToolUse`, `SubagentStop`, `UserPromptSubmit` | bloqueio | Nega a abertura de PR (`gh pr create` e equivalentes) quando o diff contra a branch base passa de 60 linhas sem revisão do `independent-reviewer`. Ver detalhes abaixo |
| `brevity` | `core` | `UserPromptSubmit` | lembrete | Pede resposta com a conclusão primeiro, uma pergunta por vez e sem jargão sem explicação |
| `handoff` | `core` | `Stop` | lembrete | Em sessões longas (transcript acima de 300 KB), pede um resumo de passagem e sugere `/clear` |
| `worktree-cleanup` | `core` | `PostToolUse`, `SessionEnd` | automação | Registra os `git worktree add` da sessão e remove no fim os que estão limpos e publicados |
| `eslint-fix` | `quality` | `PostToolUse` | automação | Roda `eslint --fix` no arquivo TS/JS editado e devolve ao Claude o que sobrar |
| `typecheck` | `quality` | `Stop` | automação | Roda `tsc --noEmit --incremental` no fim do turno se algum arquivo TS mudou |
| `security` | `security` | `PreToolUse` | lembrete | Lembra `/security-checklist` ao editar controllers, rotas, handlers, `/api/` e `/auth/` |
| `credentials` | `security` | `PreToolUse`, `UserPromptSubmit` | bloqueio | Nega credencial inline em comando (`PGPASSWORD=`, `--password`, header `Authorization`, `user:senha@host`); se o segredo vier no prompt, orienta o Claude a não reutilizá-lo |
| `prompt-credential-guard` | `security` | `UserPromptSubmit` | bloqueio | Bloqueia prompt com connection string contendo usuário e senha |
| `gitleaks` | `security` | `PreToolUse` | bloqueio | Roda gitleaks nos arquivos staged antes de `git commit`; sem gitleaks instalado, apenas avisa |
| `redact-secrets` | `security` | `SessionEnd` | automação | Mascara segredos gravados nos transcripts e no histórico |
| `ui` | avulso | `PreToolUse` | lembrete | Lembra `/ui-review-checklist` ao editar componentes (`.tsx`, `.jsx`, `.vue`, `.svelte`) |
| `migration` | avulso | `PreToolUse` | lembrete | Lembra os padrões sem downtime de `/sql-templates` ao editar migrations |
| `commit` | avulso | `PreToolUse` | lembrete | Lembra o formato conventional commits. Dispensável se `commit-message` estiver ativo |
| `pr` | avulso | `Stop` | lembrete | Ao fim de sessão com edições, lembra `/pr-template` e `/security-checklist` |

Hooks avulsos não pertencem a nenhum módulo e são instalados com `claudiao hooks install --only <nome>`.

#### Review gate

O `review-gate` garante que PRs grandes passem por uma revisão independente antes de serem abertos:

- a base de comparação é o merge-base com a branch principal (`main`, `master`, `develop` ou `trunk`), e não o início da sessão, então conta tudo o que vai no PR;
- depois de uma revisão, só conta o que mudou desde ela. Correções pequenas passam direto; correções grandes pedem revisão incremental, não do PR inteiro;
- o revisor roda em Sonnet, e o gate pede Opus quando o diff passa de 400 linhas;
- o usuário libera o gate terminando a mensagem com `sem review`.

### Regras globais (1)

| Regra | Conteúdo |
|---|---|
| `code-standards.md` | Sem comentários no código, arquivos novos em inglês, commits semânticos em inglês sem atribuição e cuidados com credenciais. É o contrato que os hooks de bloqueio do `core` aplicam |

### Fluxo de trabalho típico

```text
1. /architecture-decision   registra a decisão técnica
2. conversa com o Claude     architect e implementation-planner quebram em tarefas
3. implementação             agentes de stack ajudam no código; hooks aplicam os padrões
4. /security-checklist       revisão de segurança antes de subir
5. /pr-template              PR formatado; o review-gate exige revisão se o diff for grande
```

### Guias

- [Integração com CLIs de cloud](./templates/CLOUD-CLI-GUIDE.md): autenticação (SSO, OAuth), permissões recomendadas, cenários de diagnóstico com AWS, GCP e Azure, MCPs e checklist de segurança.
- [Boas práticas de uso do Claude Code](./templates/CLAUDE-CODE-BEST-PRACTICES.md): fluxos de feature, bug, code review, onboarding e deploy; combinação de agentes, skills e hooks; níveis de raciocínio; quando usar subagentes.

## Configuração

### `~/.claude/.claudiao.json`

Estado e preferências do claudião, mantidos pelos comandos:

| Campo | Descrição |
|---|---|
| `repoPath` | Caminho de um repositório externo com seus agentes, skills e commands |
| `modules` | Módulos ativos (gravado por `install --modules`) |
| `disabled` | Itens desativados por `remove`, respeitados por `init` e `update` e reativados por `enable` |
| `managed.deny` | Regras de permissão adicionadas pelo módulo `security` |

### `~/.claudiao/local.json`

Valores da sua máquina ou empresa, que nunca fazem parte do pacote: `repoRoots` (onde o `doctor` procura worktrees órfãos), configuração de Jira e Slack (site, projetos, transições, canais, aprovadores) e de banco (endereço do Vault, roles, hosts). O modelo está em [`templates/local.example.json`](./templates/local.example.json).

### Repositório externo

Para compartilhar agentes, skills e commands em um time, mantenha um repositório Git com a mesma estrutura de `templates/` e aponte o `repoPath` para ele:

```json
{
  "repoPath": "/caminho/para/o/repositorio"
}
```

```text
repositorio/
├── agents/
│   └── meu-agente.md
├── skills/
│   └── minha-skill/
│       └── SKILL.md
└── commands/
    └── meu-command.md
```

Itens do repositório externo têm prioridade sobre os do pacote quando o nome coincide. `claudiao update` faz `git pull` e recria os links.

## Como o claudião altera o `~/.claude`

```text
~/.claude/
├── CLAUDE.md                  link para o template global
├── .claudiao.json             estado do claudião
├── settings.json              hooks, permissões e statusline (merge, nunca sobrescrita)
├── agents/*.md                links para o pacote ou o repositório externo
├── skills/<nome>/             links para o pacote ou o repositório externo
├── commands/*.md              links para o pacote ou o repositório externo
├── hooks/claudiao-*.mjs       cópias
├── rules/*.md                 cópias
└── statusline/context-bar.mjs cópia
```

- **`CLAUDE.md`, agentes, skills e commands são links simbólicos.** Editar o template reflete na hora, sem reinstalar.
- **Hooks, regras e statusline são cópias.** O Claude Code executa esses arquivos, e você pode querer divergir da versão do pacote. Após atualizar o claudião, rode `claudiao install` (ou `hooks install`) de novo; `rules install` não sobrescreve regra alterada sem `--force`.
- **`settings.json` é alterado por merge atômico.** Hooks, permissões e configurações de outras origens são preservados.
- **Arquivos criados por você** em `~/.claude/agents/` ou `~/.claude/skills/` aparecem como `local` e só são tocados se o nome coincidir com um template (o `init` guarda um backup antes de criar o link) ou se você rodar `claudiao remove`.

## Solução de problemas

Comece pelo diagnóstico:

```bash
claudiao doctor
```

Se um comando não fizer o esperado sem mostrar erro (por exemplo, `update` sem linkar nada novo), rode em modo verboso. Os logs vão para o stderr com o prefixo `[debug]`:

```bash
claudiao --verbose update
CLAUDIAO_DEBUG=1 claudiao list agents
```

`CLAUDIAO_DEBUG=1` tem o mesmo efeito de `--verbose` e prevalece sobre ele, o que é útil em CI.

| Sintoma | Causa provável | Correção |
|---|---|---|
| Agente ou skill não aparece no Claude Code | Link quebrado ou item desativado | `claudiao doctor`, depois `claudiao enable list` |
| Hook com comportamento de versão antiga | Hooks são cópias | `claudiao install` |
| Regra local não foi atualizada | Regra alterada localmente é preservada | `claudiao rules list`, depois `claudiao rules install --force` |
| Statusline não foi instalada | Já existia uma statusline de outra origem | `claudiao statusline install --force` |

## Desinstalação

Ainda não existe um comando `uninstall` geral. Remova os componentes nesta ordem:

```bash
claudiao hooks uninstall -y
claudiao statusline uninstall -y
rm -rf ~/.claude/agents ~/.claude/skills ~/.claude/commands
rm -f ~/.claude/CLAUDE.md ~/.claude/.claudiao.json
npm uninstall -g claudiao
```

Antes de apagar os diretórios, confira se não há agentes, skills ou commands seus (origem `local` em `claudiao list`).

## Desenvolvimento

```bash
npm install
npm run dev -- <comando>   # executa direto do TypeScript
npm run build              # compila para dist/
npm run typecheck
npm test                   # vitest (src), node:test (hooks) e unittest (skill session-insights)
```

O CI roda `npm test` no Node 18, 20 e 22. Convenções e decisões de arquitetura estão em [CLAUDE.md](./CLAUDE.md).

## Licença

MIT
