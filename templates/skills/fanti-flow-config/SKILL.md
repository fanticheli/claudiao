---
name: fanti-flow-config
description: Config central do fluxo Jira+Slack (fanti-flow). Templates e padrões de comunicação; os valores do workspace (projetos, canais, aprovadores) ficam em ~/.claudiao/local.json.
---

# fanti-flow-config

Single source of truth pro fluxo de automação Jira+Slack via Claude Code. Os slash commands `/bug`, `/bug-close`, `/eod` e `/plan` leem essa skill antes de montar payloads.

> **Valores do workspace ficam fora do pacote.** Leia `~/.claudiao/local.json`, seção `jiraSlack`, antes de montar qualquer payload. Se o arquivo ou a seção não existir, pare e peça ao usuário para criá-lo a partir de `local.example.json` do claudiao (ou rode a descoberta inicial abaixo e proponha os valores para ele gravar).

## Onde está cada valor (`~/.claudiao/local.json` → `jiraSlack`)

| Campo | Conteúdo |
|---|---|
| `user.name`, `user.atlassianEmail`, `user.atlassianAccountId` | Identidade do usuário |
| `jira.site`, `jira.cloudId` | Site Jira Cloud e cloudId do MCP |
| `jira.label` | Label aplicada em tudo que o fluxo cria (padrão `auto-fanti-flow`) |
| `jira.projects[]` | `key`, `name`, `issueTypes`, `note` de cada projeto |
| `jira.repoProjects` | Mapa repo local → project key default |
| `jira.transitions.<KEY>[]` | `id`, `name`, `to` das transitions do projeto |
| `slack.workspace`, `slack.channelPolicy` | Workspace e política de canal (`ask` = sempre perguntar) |
| `slack.channels[]` | `name`, `id`, `use` dos canais conhecidos |
| `slack.approvers[]` | `name`, `slackId`, `scope` (quais PRs), `delivery` (`dm` ou `group:<id>`) |

> Outros projetos podem ter IDs de transition diferentes: sempre chame `getTransitionsForJiraIssue` antes de transicionar.

## Identificação de projeto (ordem)

Ao rodar qualquer command, o agente identifica o projeto Jira nesta ordem:

1. **`--project=KEY`** explícito na invocação do command
2. **CWD** — match do repo atual com `jiraSlack.jira.repoProjects`
3. **Branch** — se branch tem prefixo `LOV-123`, etc., usar o prefixo
4. **Último commit** — extrair issue key do `git log -1 --pretty=%s`
5. **Perguntar** via AskUserQuestion

## Canais Slack

Siga `jiraSlack.slack.channelPolicy`. Com `ask` (padrão), sempre pergunte o canal antes de postar e nunca assuma um default. Use `jiraSlack.slack.channels` como lista de opções e `slack_search_channels` para achar canais novos.

## Template: Bug card

Estilo padrão: **narrativa curta + impacto** (não-técnico, pra time misto). Edite se preferir steps-to-reproduce mais técnico.

```markdown
## Resumo
{{1-2 frases descrevendo o bug do ponto de vista do usuário/sistema}}

## Impacto
{{quem é afetado, com que frequência, severidade percebida — se há workaround, citar}}

## Detalhes técnicos
- **Onde**: {{módulo, rota, componente, query}}
- **Quando começou**: {{data/release/commit, se conhecido}}
- **Ambiente**: {{prod / staging / dev — versões relevantes}}

## Como reproduzir
{{passos curtos, só se relevante — pode ser "ainda investigando"}}

## Comportamento esperado vs atual
- Esperado: {{...}}
- Atual: {{...}}
```

Campos do issue Jira:
- **Issue Type**: o tipo de bug listado em `jiraSlack.jira.projects[].issueTypes` (Bug ou Problema, dependendo do idioma do workspace)
- **Priority**: derivar da severidade (Critical/High/Medium/Low) — confirmar via `getJiraIssueTypeMetaWithFields` se o campo existe no projeto
- **Labels**: `auto-fanti-flow`, mais qualquer que você especificar
- **Reporter/Assignee**: você (account_id descoberto via MCP)

## Template: Bug close (comentário + transition)

Comentário a adicionar antes de mover pra Done:

```markdown
## Resolução
{{1-2 frases do que foi feito}}

## Causa raiz
{{o que estava errado e por quê}}

## Solução
{{abordagem aplicada, com link pros commits/PRs}}

## Arquivos afetados
{{lista curta, agrupada por módulo}}

## Como validar
{{passos pro QA/PM testar a correção}}

## Commits
- {{hash}} {{subject}}
```

Transition: descobrir o ID equivalente a "Done" / "Concluído" / "Resolved" via MCP (varia por workflow).

## Template: EOD (atualização de cards + msg Slack)

**Comentário por card** (formato curto, em português):
```markdown
**Progresso ({{data}})**
{{1-2 frases do que avançou hoje}}

- Commits: {{hashes}}
- Próximo passo: {{...}}
- Blockers: {{nenhum | descrição}}
```

**Msg Slack** (consolidada, 1 mensagem só):
```markdown
:wave: *EOD {{data}}*

*Em andamento*
• {{KEY-1}} {{título}} — {{linha resumindo o progresso}}
• {{KEY-2}} {{título}} — {{...}}

*Concluído hoje*
• {{KEY-3}} {{título}}

*Blockers*
• {{nenhum | descrição com tag de quem precisa ajudar}}
```

## Template: Plan (épico + stories)

**Épico**:
```markdown
## Objetivo
{{o que se quer alcançar e por quê — em termos de valor}}

## Escopo
- Incluído: {{...}}
- Fora de escopo: {{...}}

## Métricas de sucesso
{{como saberemos que deu certo}}

## Premissas e riscos
{{...}}
```

**Cada story**:
```markdown
## Contexto
{{1 parágrafo do problema}}

## Solução proposta
{{abordagem técnica}}

## Critérios de aceite
- [ ] {{AC 1}}
- [ ] {{AC 2}}

## Notas técnicas
{{decisões, trade-offs, refs}}

## Dependências
{{outras stories que precisam vir antes}}

## Estimativa
{{horas ou story points}}
```

## Padrões universais

- **Sempre preview + approval** antes de qualquer write no Jira ou Slack
- **Conventional commits em inglês** — quando referenciar commits, usar o subject original
- **Idioma dos cards e mensagens**: ajuste pro idioma do seu time. Default = português.
- **Labels obrigatórios**: `auto-fanti-flow` em tudo que esses commands criarem (rastreabilidade)
- **Idempotência**: não criar card duplicado. Antes de criar, buscar por título similar via `searchJiraIssuesUsingJql`.

## Pré-requisitos

- **MCP Atlassian** configurado e autenticado:
  ```bash
  claude mcp add --transport http atlassian https://mcp.atlassian.com/v1/mcp --scope user
  ```
  Depois autorizar via `/mcp` no Claude Code (OAuth no browser).
  > O endpoint legado `/v1/sse` (SSE) será descontinuado em 30/jun/2026 — sempre use `/v1/mcp` (Streamable HTTP).
- **MCP Slack** configurado (claude.ai Slack ou equivalente)

## Fluxo de descoberta inicial (rodar uma vez)

Rode quando `~/.claudiao/local.json` ainda não tiver a seção `jiraSlack`:

1. `mcp__atlassian__getAccessibleAtlassianResources` → pegar `cloudId`
2. `mcp__atlassian__atlassianUserInfo` → email e account_id
3. `mcp__atlassian__getVisibleJiraProjects` → listar todos os projetos acessíveis
4. Para cada projeto-alvo: `getJiraProjectIssueTypesMetadata` → confirmar nomes (Bug, Story, Epic, Task, Problema, etc.)
5. `getTransitionsForJiraIssue` num issue exemplo → mapear o transition de fechamento
6. `slack_search_channels` → cachear lista de canais relevantes

Após a descoberta, proponha os valores ao usuário e peça para ele gravá-los em `~/.claudiao/local.json` (o arquivo é local e não vai para o pacote).
