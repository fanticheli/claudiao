# Changelog

Todas as mudanças notáveis neste projeto são documentadas aqui.

O formato segue [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/),
e este projeto adere ao [Semantic Versioning](https://semver.org/lang/pt-BR/).

## [1.12.1] — 2026-12-07

### Documentação

- README reescrito como referência completa: visão geral com as quantidades, conceitos, módulos, referência de comandos, catálogo de agentes, skills, slash commands e hooks (com módulo, evento e tipo), configuração, estrutura do `~/.claude`, solução de problemas e desinstalação.
- Corrigidas afirmações do README anterior: o `CLAUDE.md` global é um link para o template, não uma cópia, e o `init` guarda o arquivo existente como backup em vez de perguntar; a lista de dependências verificadas pelo `doctor` agora bate com o código.

## [1.12.0] — 2026-12-06

### Adicionado

- `claudiao install` (sem argumentos) instala por módulos: `core`, `quality`, `security` (ativos por padrão), `jira-slack`, `db-wrapper` e `aws-docs`. Os ativos ficam em `modules` no `.claudiao.json`; `--modules` troca a seleção e `--dry-run` mostra o plano. O install é idempotente (segunda execução sem diff), só mexe em hooks `claudiao-*`, links do pacote e regras de `deny` que ele mesmo adicionou, e preserva o timeout que você ajustou num hook.
- `~/.claudiao/local.json` guarda os valores da máquina e da empresa (Jira, Slack, Vault, bancos, `repoRoots`); modelo em `templates/local.example.json`.
- Hook `eslint-fix` (PostToolUse `Edit|Write|MultiEdit`): `eslint --fix` só no arquivo editado; sai 0 se não for TS/JS ou não houver eslint local; exit 2 com as últimas 20 linhas se falhar.
- Hook `typecheck` (Stop): `tsc --noEmit --incremental` quando há arquivo TS alterado, com o `.tsbuildinfo` fora do repo; respeita `stop_hook_active` e sai 0 sem tsconfig ou tsc.
- Hook `gitleaks` (PreToolUse Bash): varre os arquivos staged antes de `git commit` e nega se achar segredo; sem gitleaks instalado, só avisa.
- Hooks `prompt-credential-guard` (barra prompt com connection string que traz senha) e `redact-secrets` (SessionEnd: mascara segredos no transcript).
- Hook `worktree-cleanup`: registra `git worktree add` da sessão e, no fim dela (inclusive quando a sessão termina com erro), remove os worktrees limpos e já publicados no remoto; os outros só são listados.
- `claudiao-db` (módulo `db-wrapper`): abre o Claude com credencial temporária do Vault, lendo bancos, roles e hosts de `~/.claudiao/local.json`.
- MCP Context7 no módulo `core` e MCP aws-docs no módulo `aws-docs`, ambos com versão fixada e instalados só se ainda não existirem.
- `claudiao doctor`: módulos ativos, dependências, divergência entre hooks instalados e o pacote, worktrees órfãos e tokens dos CLAUDE.md carregados.
- Módulo `security` ganha a camada de julgamento: agente `security-auditor` (somente leitura, por domínio ou por diff, maturidade 0–10 com o que fazer para subir de nível) e comando `/security` (`audit`, `domain`, `change`, `architecture`, `fix`). O `audit` roda 5 auditores em paralelo (`access`, `input`, `platform`, `resilience`, `data-ai`) e consolida um plano em 3 ondas. Laudos ficam em `~/.claudiao/security/<repo>/`, fora do repositório.
- Teste de aceite do módulo em `test/acceptance/security-module.md`, com a fixture `test/fixtures/security-vulnerable/` (uma falha plantada por domínio).

### Alterado

- `/bug`, `/bug-close`, `/eod`, `/plan` e a skill `fanti-flow-config` leem projeto, canais e aprovadores de `~/.claudiao/local.json` em vez de exigir edição da skill.
- `/plan` faz a quebra técnica sozinho; não depende mais do agente `implementation-planner`.
- `hooks install` mantém o timeout já configurado num hook do claudiao em vez de voltar para 5 s; o `review-gate` passa a nascer com 15 s.
- Skill `security-checklist` reescrita sobre OWASP Top 10:2025, ASVS 5.0 L2, OWASP LLM Top 10 e LGPD, com 3 modos (arquitetura, implementação, auditoria) e checklist completo em `references/checklist.md`. Passa a pertencer ao módulo `security`: desligar o módulo desliga a skill. Scanners sem envio de código para fora (`semgrep --metrics=off`, `gitleaks --redact`).
- `independent-reviewer` aplica o Modo 2 da `security-checklist` quando o diff toca auth, authz, queries, upload, webhooks, IaC ou LLM.
- `init` e `update` passam a respeitar os módulos ativos, como o `install`: não recriam o link de agente, comando ou skill de módulo desligado. **Ao atualizar:** sem `modules` no `.claudiao.json`, valem os padrões (`core`, `quality`, `security`) e `/bug`, `/bug-close`, `/eod`, `/plan` e `fanti-flow-config` deixam de ser linkados. Quem usa esse fluxo roda `claudiao install --modules core,quality,security,jira-slack`.

### Removido

- Agente `daily-reporter`: nenhum comando o invocava; `/bug`, `/bug-close`, `/eod` e `/plan` fazem o fluxo sozinhos.
- Agente `security-specialist`: substituído pelo `security-auditor`, que é somente leitura. Quem usava o antigo passa a usar `/security`.

## [1.11.1] — 2026-11-17

### Corrigido

- `claudiao-review-gate`: em sessão longa, a revisão do `independent-reviewer` nunca era registrada e o `gh pr create` continuava bloqueado. Ao lançar o revisor, o hook tirava retrato de todos os repos tocados na sessão e estourava o timeout de 5 s. Agora retrata só os repos citados no prompt do revisor e o da pasta atual. Quem já instalou precisa rodar `claudiao hooks install` de novo.

### Alterado

- Agente `independent-reviewer` e `claudiao-review-gate`: a revisão local antes do PR cobre só a qualidade da implementação; testes, typecheck e build ficam com a CI.

### Documentação

- README, guia de boas práticas e descrição do pacote no npm sem as menções à gestão de plugins, removida na v1.5.0. Contagem de agentes e skills corrigida no README e no guia.

## [1.11.0] — 2026-11-14

### Adicionado

- Hook `handoff` (`Stop`): em sessão longa (transcript acima de 300 KB) que editou arquivos do repositório atual, inclusive em worktrees dele, pede ao Claude uma vez por sessão o handoff em `memory/session-handoff.md` e mostra ao usuário o lembrete de rodar `/clear` e começar a próxima tarefa do zero. Sessão que só terminou dentro de um repositório sem editá-lo não dispara.
- Skill `/task`: antes de editar, o Claude responde objetivo, arquivos confirmados com busca, padrão existente a copiar, critério de pronto e o que fica fora do escopo. Com mais de 3 arquivos, propõe o plano e espera o ok.

## [1.10.0] — 2026-10-03

### Adicionado

- Hook `brevity` (`UserPromptSubmit`): a cada mensagem do usuário, lembra o Claude de abrir com a conclusão, fazer uma pergunta só, não oferecer menu de opções e não usar ID ou sigla sem explicar.

### Alterado

- `independent-reviewer` passa a tratar "mergeado/deployado/CI verde" sem saída que prove como achado `major`, e cobra simulação, contagem e plano de reversão em alteração de dado em massa.
- `pr-reviewer`, em novo review da mesma PR, compara o SHA com o review anterior e lista os commits novos antes de concluir.

## [1.9.1] — 2026-10-03

### Corrigido

- `claudiao doctor` deixa de reportar falso problema: aceita as regras em `~/.claude/rules/` no lugar do CLAUDE.md global, ignora a pasta `skills/synced` (gerenciada pelo Claude Code) e não avisa mais sobre `tools`, `allowed-tools` e `model` ausentes, que são opcionais (os defaults que ele mostrava também estavam errados).

## [1.9.0] — 2026-10-03

### Alterado

- `claudiao-review-gate`: depois de uma revisão, o gate conta só o que mudou desde ela. Correção pequena (abaixo do limite de linhas) não pede nova revisão; correção grande pede uma **revisão incremental** do diff desde a última revisão, em vez de revisar o PR inteiro de novo. Quem já instalou precisa rodar `claudiao hooks install` de novo.
- Agente `independent-reviewer` passa a rodar em Sonnet e ganha o modo de revisão incremental. O gate pede `model: "opus"` para PR acima de 400 linhas.

### Corrigido

- O pacote publicado deixa de levar o `BACKLOG.md` e testes compilados antigos de `dist/lib/__tests__/`: o build agora limpa o `dist/` antes de compilar.
- Contagens do README (agentes, skills e hooks) batiam com uma versão antiga. Um teste agora falha se o README divergir dos templates.
- `package.json` ganhou `repository`, `homepage` e `bugs`.

## [1.8.1] — 2026-09-16

### Adicionado

- **Lista de desativados em `~/.claude/.claudiao.json`**: `init` e `update` deixam de recriar o link de agente, skill ou command que o usuário removeu. `claudiao remove` registra a remoção automaticamente, `claudiao enable <agent|skill|command> <nome>` reverte e `claudiao enable list` mostra o que está desativado.

### Corrigido

- `claudiao-review-gate`: depois de uma revisão, o escopo do PR voltava a ser contado a partir da árvore revisada, então o gate passava a cobrar arquivos que já tinham sido mergeados na branch base. A base agora fica sempre no merge-base, e a revisão continua valendo enquanto nada revisável mudar depois dela. Quem já instalou precisa rodar `claudiao hooks install` de novo, porque hook é cópia, não symlink.

## [1.8.0] — 2026-09-15

### Adicionado

- **Skill `session-insights`**: minera o histórico de sessões (extração local, sem tokens), agrupa os erros recorrentes do Claude e propõe contramedidas, com aprovação obrigatória antes de implementar. Inclui `extract-episodes.py`, que mascara credenciais antes de truncar, e 14 testes.
- **5 hooks de enforcement** (`english-code`, `commit-message`, `credentials`, `no-attribution`, `review-gate`), com 453 testes em `templates/hooks/tests` rodando via `node --test` no `npm test` e no CI.
- **`claudiao rules install`** e `claudiao rules list`: instalam em `~/.claude/rules/` as regras globais que os hooks cobram. Regra editada localmente nunca é sobrescrita sem `--force`.
- **Agente `independent-reviewer`** bundled, usado pelo `review-gate`. Além de caçar bug, ele responde se o PR entrega o que foi pedido, se segue o padrão do projeto e se tem gambiarra, over engineering ou escopo inventado.
- `HookCategory.extraEvents`: uma categoria pode registrar o mesmo script em vários eventos. O `matcher` vale só nos eventos que o suportam.
- `HookCategory.extraFiles`: arquivos importados pelo hook (`lib/portuguese.mjs`, `lib/shell.mjs`) são copiados junto com o script.
- Eventos `SubagentStop` e `UserPromptSubmit` no tipo `HookEvent`.

### Alterado

- O `review-gate` passou a bloquear **na abertura do PR** (`gh pr create`, `glab mr create`, `hub pull-request`, `gh api .../pulls`, inclusive atrás de `bash -c`, `eval`, `timeout` e caminho absoluto), em vez de bloquear o fim de cada turno.
- A base de comparação do gate passou a ser o **merge-base com a branch base** (`origin/HEAD`, `main`, `master`), e não mais a árvore do início do turno: o que conta é o que vai no PR, mesmo feito em turnos ou sessões anteriores. Com isso saíram a heurística de reflog/checkout, o contador de rodadas e o rebaseline a cada mensagem.
- `claudiao hooks list` agrupa por categoria em vez de repetir o mesmo script uma vez por evento.
- `templates/hooks/tests` não é mais publicado no npm.

### Corrigido

- `claudiao-no-attribution` não instalava `claudiao-credentials.mjs`, do qual dependia: instalar só essa categoria gerava um hook que quebrava em toda chamada. A função compartilhada virou `lib/shell.mjs`, declarada em `extraFiles`, e um teste garante que todo `import` relativo de hook está declarado.
- `claudiao-no-attribution` deixava passar atribuição atrás de wrapper (`bash -c`, `sh -c`, parênteses, `nohup`, `timeout`, `command`, `xargs`).
- `claudiao-no-comments` desligava a detecção do arquivo inteiro quando havia uma crase solta dentro de string: o filtro passou a usar posição de linha, e o scanner reconhece aspas simples e duplas.
- `claudiao-no-comments` acusava comentário em texto dentro de string multilinha (docstring com título markdown, template literal com barras), e agora expõe suas funções sem executar o CLI ao ser importado.
- `claudiao-commit-message` bloqueava qualquer comando que apenas mencionasse `git commit` dentro de uma string (`sed`, `echo` de JSON). Passou a usar `lib/shell.mjs` e só considera segmento que começa com `git ... commit`.
- `claudiao-no-attribution` bloqueava documentação que citava um commit e os termos de atribuição na mesma linha. O regex do `git` também deixou de ter backtracking exponencial.
- Hosts de banco, usuários de Vault e dados pessoais saíram das fixtures e das mensagens dos hooks.
- `npm test` rodava também os testes compilados em `dist/`, desatualizados e falhando. Agora roda `vitest run src` mais os testes dos hooks.
- O CI não executava a suíte de testes: rodava só typecheck, build e `--help`.
- Teste instável em `install-plugin.deprecation.test.ts`: `vi.doMock` dependia da ordem de carga dos módulos e falhava em cerca de 1 de cada 5 execuções.

## [1.7.0] — 2026-07-23

Dois reforços de fluxo: um hook que bloqueia comentários em código e a desativação da atribuição do Claude Code em commits e PRs.

### Added

- **Hook `no-comments`** (bundled): novo `PreToolUse` em `Write|Edit` que **bloqueia** (`permissionDecision: deny`) qualquer edição que adicione comentários em código-fonte (`//`, `/* */`, `#`). Só olha linhas novas (respeita comentários preexistentes), ignora arquivos não-código, shebang e URLs. Instale com `claudiao hooks install --only no-comments`.
- **Comando `claudiao attribution`** (`off`/`on`/`status`): desativa o trailer `🤖 Generated with Claude Code` nos corpos de PR e o `Co-Authored-By: Claude` nos commits, escrevendo `attribution` + `includeCoAuthoredBy` em `~/.claude/settings.json` via merge atômico. `claudiao init` passa a desativar isso automaticamente e `claudiao doctor` reporta o estado.
- Regra de atribuição no `CLAUDE.md` global — cobre Jira, Slack e docs, que a config do Claude Code não alcança.
- Testes: integração do hook `no-comments` (11 casos) e unit da lib `attribution` (10 casos).

## [1.6.0] — 2026-06-11

Slash commands como terceiro tipo de artefato gerenciado + primeiro bundle de commands (fanti-flow).

### Added

- **Gestão de slash commands** (`~/.claude/commands/`): `claudiao init` ganha o passo `[4/4] Slash Commands`, `claudiao list commands`, `claudiao remove command <nome>`, relink no `claudiao update` (incluindo limpeza de órfãos) e diagnóstico no `claudiao doctor` (symlinks quebrados + validação de frontmatter). Mesma estratégia dos agents: symlink com cascata repo externo > bundled. Retrabalho da PR #8 sobre a base da v1.5.x. Não há commands bundled — a fonte típica é o diretório `commands/` do repo externo.
- `parseCommandFile`/`serializeCommand` em `lib/frontmatter.ts` e `validateCommandFrontmatter` em `lib/validate-frontmatter.ts` — `name` é derivado do filename (commands não exigem `name:` no frontmatter); `description` ausente é erro.
- 24 testes novos: round-trip de commands, cascata `getCommandsSource` (com `homedir` sandboxed), validação, e `removeCommand` (primeiro teste de comando com fluxo interativo mockado).

- **Bundle fanti-flow** (retrabalho da PR #7): primeiro conjunto de slash commands bundled — `/bug`, `/bug-close`, `/eod` e `/plan` (fluxo Jira+Slack com preview + approval obrigatório antes de qualquer escrita), agente orquestrador `daily-reporter` e skill de configuração `fanti-flow-config`. Requer MCPs Atlassian (`/v1/mcp`, Streamable HTTP) e Slack autenticados. Tudo que o fluxo cria leva a label `auto-fanti-flow` para rastreabilidade.

### Fixed

- **`parseAgentFile`/`parseSkillFile` quebravam com `tools`/`allowed-tools` em array YAML** (`TypeError: split is not a function`) — formato que o validador já aceitava desde a 1.3.2 e o Claude Code suporta. Parser agora normaliza CSV string ou array.

## [1.5.1] — 2026-06-11

Patch de segurança de dados: corrige três cenários em que o claudião podia destruir arquivos ou configurações do usuário em `~/.claude/`.

### Fixed

- **Perda de backup em `createSymlink`**: instalar por cima de um arquivo real quando já existia um `X.bak` (de uma instalação anterior, ou um arquivo legítimo do usuário) sobrescrevia o backup silenciosamente. Agora o backup novo cai no próximo slot livre (`X.bak.1`, `X.bak.2`, …) e o `.bak` existente nunca é tocado.
- **`settings.json` malformado era apagado em fluxos de escrita**: `readSettings()` retornava `{}` quando o JSON não parseava, e o write seguinte (hooks install/uninstall, statusline install/uninstall) persistia esse `{}` por cima do arquivo — destruindo hooks de outros plugins, `permissions`, `env`, etc. Fluxos de escrita agora usam `readSettingsForWrite()`, que aborta com `MalformedSettingsError` e mensagem clara; fluxos read-only (`list`, `doctor`) continuam lenientes.
- **Escrita não-atômica de `settings.json`**: `writeSettings()` agora escreve num arquivo temporário e faz `rename` atômico, eliminando o risco de `settings.json` truncado se o processo for interrompido no meio do write.

### Added

- 13 testes novos cobrindo os três cenários acima (`settings-write-safety.test.ts` + casos de colisão de `.bak` em `symlinks.test.ts`).

## [1.5.0] — 2026-04-19

Release com dois temas integrados: simplificação de escopo (remoção da gestão de plugins de terceiros) e nova feature de statusline.

### Added

- **Statusline de contexto** (`claudiao statusline install|uninstall|list`): novo script bundled (`templates/statusline/context-bar.mjs`) que renderiza barra no rodapé do Claude Code com diretório, branch do git, modelo em uso, percentual de contexto usado (verde <60%, amarelo 60-85%, vermelho >85%) e custo acumulado da sessão em USD. Lê `context_window.used_percentage` do schema do Claude Code 2.1.x, com fallback pra soma de `input + output + cache_creation + cache_read` sobre `context_window_size`.
- Biblioteca `src/lib/statusline.ts` com helpers para instalar/remover/inspecionar a `statusLine` em `~/.claude/settings.json`. Segue o mesmo padrão dos hooks: copia o script pra `~/.claude/statusline/context-bar.mjs` e grava só `statusLine` no `settings.json` (preserva demais campos).
- `claudiao init` passa a oferecer a statusline como opt-in (default `yes`) no fluxo interativo.
- `claudiao doctor` reporta o estado da statusline (instalada pelo claudião, foreign, ou ausente).
- 12 testes unitários em `src/lib/__tests__/statusline.test.ts` cobrindo detecção, cópia do script, merge em settings.json, e preservação de statusLine de outras origens no uninstall.

### Removed (BREAKING)

- **`claudiao install plugin <nome>`** — substituído por stub de deprecação que imprime mensagem e sai com exit code 1. Use `claude /plugin install <nome>` (nativo do Claude Code).
- **`claudiao list plugins`** — subcomando removido do parser. Use `claude /plugin list` (nativo do Claude Code).
- **`src/lib/plugins.ts`** — registry hardcoded de plugins (`superpowers`, `get-shit-done`, `claude-mem`) removido. Interface `PluginInfo` também removida de `src/types.ts`.
- **Prompt de plugins no `claudiao init`** — o init deixa de perguntar "quer instalar plugins da comunidade?".

### Migration

Se você usava `claudiao install plugin superpowers`, substitua por:

```bash
claude /plugin install superpowers
```

Usuários upgrade-ando da 1.3.x podem optar pela statusline via `claudiao statusline install`. Nenhuma outra feature foi afetada. Agents, skills, hooks e CLAUDE.md global continuam funcionando idênticos à v1.3.x.

### Rationale

- **Remoção de plugins**: Claude Code tem sistema próprio de plugins (`claude /plugin`) mantido pela Anthropic. Duplicar essa responsabilidade no claudião adicionava superfície de manutenção sem valor real — o registry hardcoded desatualizava a cada novo plugin da comunidade.
- **Statusline**: quem usa Opus 4.7 com 1M de contexto precisa saber quando a sessão tá se aproximando do limite. A statusLine do Claude Code é o ponto natural pra surfacear isso em tempo real. Ver `BACKLOG.md` → "Gestão de plugins de terceiros — removido em v1.5.0".

## [1.3.2] — 2026-04-19

### Fixed

- **Stop hook emitia JSON inválido**: `claudiao-pr-reminder.mjs` usava `hookSpecificOutput.hookEventName: "Stop"`, mas o schema do Claude Code só aceita `hookSpecificOutput` para `PreToolUse`/`UserPromptSubmit`/`PostToolUse`. Trocamos para `systemMessage` no top-level (campo válido para Stop hooks). Bug introduzido na v1.3.0.
- **Validador de frontmatter rejeitava `tools` em YAML array**: agents legítimos que usam o estilo `tools:\n  - Read\n  - Write` (suportado pelo Claude Code) eram flagados como `error` no `claudiao doctor`. O validador agora aceita CSV string *ou* array de strings. Só rejeita formatos que não são nenhum dos dois (ex: objeto aninhado).

## [1.3.1] — 2026-04-19

### Fixed

- Include `CHANGELOG.md` and `BACKLOG.md` in the published npm tarball (missing from v1.3.0 tarball).
- Exclude test files (`dist/**/__tests__/**`, `dist/**/*.test.*`) from the published package via a dedicated `tsconfig.build.json` used by `npm run build`.
- Complete DEBT-001 coverage: all catch blocks in `install-plugin.ts`, `doctor.ts`, `init.ts` and `update.ts` now carry an explicit `// expected:` comment or active treatment (log/surface).

## [1.3.0] — 2026-04-19

### Added

- **Stop hook (`pr` category)**: novo hook que roda no evento `Stop` do Claude Code, lembrando `/pr-template` e `/security-checklist` ao finalizar sessão com edits. Detecta sessões só-leitura via `tool_use_count`, `has_edits` ou parsing de `transcript_path` e passa em silêncio quando não há o que lembrar. Fecha o loop do fluxo identificado na validação de 18/04/2026 — complementa os hooks `PreToolUse` que cobriam apenas a fase de edição.
- `HookEvent` type em `src/lib/hooks.ts` inclui `Stop` além de `PreToolUse`/`PostToolUse`. `HookCategory.matcher` agora é `string | null` para permitir eventos sem matcher (como `Stop`).
- **Modo verbose** via flag global `--verbose` (`-v`) ou env var `CLAUDIAO_DEBUG=1`. `debug()` em `src/lib/format.ts` emite `[debug]` lines em stderr explicando resolução de paths, catches silenciados e decisões de symlink. Env var sempre vence sobre `--verbose=false` pra facilitar CI/scripts.
- Helper `dryRunnable(ctx, action, message)` em `src/lib/dry-run.ts`. Substitui os if/else duplicados de dry-run em `init`, `update` e `remove`.
- `output` namespace em `src/lib/format.ts` expondo `info/success/warn/error/debug/raw/table/json/banner/dim/heading/separator`. Respeita `setQuiet` e `setJsonMode` — permite implementar `--quiet`/`--json` no futuro sem retocar cada command.

### Changed

- `claudiao hooks list` e o diálogo de confirmação de `uninstall` exibem `(none)` para hooks sem matcher (antes mostravam string vazia).
- Output dos commands roteado integralmente por `src/lib/format.ts` (sem `console.log` direto em `init`, `update`, `remove`, `list`, `doctor`, `hooks`, `install-plugin`, `create`). Comportamento visível inalterado.
- Catch blocks silenciosos em `paths.ts`, `hooks.ts`, `symlinks.ts`, `init.ts`, `update.ts`, `list.ts`, `doctor.ts` e `install-plugin.ts` agora carregam comentário `// expected: <razão>` e (quando faz sentido) logam o erro via `debug()`.

### Docs

- Nova seção **"Troubleshooting"** no README mostrando como rodar com `--verbose`/`CLAUDIAO_DEBUG=1`.
- Nova seção **"Relação com outros plugins do Claude Code"** no README clarificando que `superpowers`/`get-shit-done` são plugins separados do Claude Code, instalados via `claude /plugin install` — não bundled no pacote claudiao.
- BACKLOG registra a decisão de adiar bundles opt-in (era FEAT-023) por falta de caso de uso concreto; será revisitado quando houver pelo menos 3 pedidos diferentes de usuários querendo empacotar conjuntos próprios de agents/skills.

## [1.2.1] — 2026-04-18

### Fixed

- **Regressão da 1.2.0**: `claudiao doctor` reportava todos os symlinks válidos como quebrados quando rodado de um CWD diferente do diretório do symlink. A checagem usava `existsSync(readlinkSync(path))`, que resolve paths relativos contra `process.cwd()`. Agora a validação está centralizada em `isSymlinkBroken` (`src/lib/symlinks.ts`) e resolve contra o diretório do symlink.
- `claudiao hooks install --only a,b` ignorava silenciosamente a primeira categoria. `mergeHooksIntoSettings` rodava a etapa de limpeza dentro do loop por categoria, então a segunda iteração apagava as entradas que a primeira tinha acabado de escrever.
- Hook de migration agora dispara em `Write|Edit` em vez de só `Write`, cobrindo edição de migrations SQL existentes. Instalações da 1.2.0 são auto-migradas silenciosamente no próximo `claudiao hooks install` (apenas entradas gerenciadas pelo claudião são alteradas).

### Added

- `claudiao hooks uninstall --only <categorias>` — paridade com o `install`. Remove apenas as categorias informadas, preservando as demais e hooks de outros plugins.
- Helper `parseOnlyFlag` em `src/lib/hooks.ts` compartilhado por install e uninstall (trim, lowercase, dedupe, validação de ids).
- Helper `migrateClaudiaoHookMatchers` em `src/lib/hooks.ts` que realinha matchers desatualizados de instalações antigas com o valor canônico das `HOOK_CATEGORIES` atuais.

## [1.2.0] — 2026-04-18

### Added

- `claudiao list agents` e `list skills` agora mostram coluna `[core|external|local]` que identifica onde o arquivo está (pacote bundled, repo externo configurado via `repoPath`, ou criado manualmente pelo usuário).
- Helper `getInstallSource` em `src/lib/symlinks.ts` resolve a origem de um symlink comparando o target com o `PACKAGE_ROOT`.

### Changed

- **Hooks bundled reescritos em Node.js** (`.mjs`). Os 4 reminders (`security`, `ui`, `migration`, `commit`) agora funcionam em Linux, macOS e Windows nativo sem depender de bash, grep ou sed. Resolve FEAT-028 do backlog. `claudiao hooks install` migra entradas `.sh` legadas do `~/.claude/settings.json` automaticamente e remove scripts `.sh` órfãos de `~/.claude/hooks/`.
- `claudiao update` agora atualiza o campo `version` no `.claudiao.json` a cada execução, refletindo o pacote instalado.
- `claudiao doctor`, `update`, `init` e `create` compartilham a mesma lógica de validação de frontmatter via `src/lib/validate-frontmatter.ts`.

### Fixed

- **BUG-001**: `.claudiao.json` agora grava a versão real do pacote lida de `package.json` em vez do fallback hardcoded `"1.0.0"`. `claudiao update` sincroniza o campo a cada execução.
- **BUG-002**: symlinks criados em `~/.claude/` agora usam paths relativos em vez de absolutos, sobrevivendo a mudanças de `nvm`/`volta`, renomeação do diretório de instalação ou migração entre máquinas. Em Windows (junctions), paths absolutos são mantidos por restrição do SO.
- **DEBT-004**: validação de frontmatter agora roda no `init`, `update` e `create` — agents/skills com frontmatter inválido são reportados com `✗` e pulados em vez de instalados silenciosamente. Warnings (description curta, sem gatilho explícito) continuam instalando mas aparecem no output.
- **DEBT-007**: hooks bundled agora têm testes de integração que fazem `spawnSync` dos scripts reais com payload JSON via stdin (15 testes cobrindo match positivo, match negativo, filenames com caracteres especiais e JSON malformado).

## [1.1.0] — 2026-04-17

### Added

- Sistema de hooks (`claudiao hooks install|uninstall|list`) que lembra de invocar skills em momentos-chave: editar endpoint (`/security-checklist`), componente (`/ui-review-checklist`), migration SQL (`/sql-templates`) e commit (conventional commit validation).
- Validação de frontmatter no `doctor` — detecta agents/skills com `name`/`description`/`tools`/`model` ausentes ou malformados, com severidade error/warn.
- Guia de integração com CLIs de cloud (AWS, Azure, GCP) para os agents `aws-specialist`, `azure-specialist` e `gcp-specialist`.

### Changed

- Template do `pr-reviewer` reforçado com checklist mais rigoroso.
- Templates de skills revisados para incluir gatilhos explícitos ("use when", "ative quando") nos frontmatters.
- CLAUDE.md global endurecido: regras universais de código mais explícitas, nível sênior como default.
- Vitest downgrade para v3.x — compatibilidade com Node 18 LTS.

## [1.0.0] — 2026-03-20

### Added

- Release inicial.
- CLI `claudiao` com comandos `init`, `update`, `doctor`, `list`, `create`, `remove`, `install`.
- 18 agents especializados (architect, aws/azure/gcp-specialist, database-specialist, dod-specialist, idea-refiner, implementation-planner, nodejs-specialist, pr-reviewer, product-owner, project-manager, prompt-engineer, python-specialist, react-specialist, security-specialist, test-specialist, uxui-specialist).
- 9 skills (architecture-decision, meet-dod, pm-templates, pr-template, product-templates, python-patterns, security-checklist, sql-templates, ui-review-checklist).
- CLAUDE.md global opinado (pt-BR, TypeScript strict, nível sênior).
- Wizard interativo de criação de agents e skills.
- Registry de 3 plugins da comunidade (superpowers, get-shit-done, claude-mem).
- Doctor com diagnóstico de instalação e symlinks.
- Suporte a repo externo de agents/skills via `.claudiao.json` → `repoPath`.

[Unreleased]: https://github.com/fanticheli/claudiao/compare/v1.2.1...HEAD
[1.2.1]: https://github.com/fanticheli/claudiao/compare/v1.2.0...v1.2.1
[1.2.0]: https://github.com/fanticheli/claudiao/compare/v1.1.0...v1.2.0
[1.1.0]: https://github.com/fanticheli/claudiao/compare/v1.0.0...v1.1.0
[1.0.0]: https://github.com/fanticheli/claudiao/releases/tag/v1.0.0
