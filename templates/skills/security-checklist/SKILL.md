---
name: security-checklist
description: Segurança aplicada em qualquer repo e stack, com base em OWASP Top 10:2025, ASVS 5.0 L2, OWASP Top 10 para LLM e LGPD. Use quando o pedido for auditoria de segurança, preparação para pentest, review de segurança, ou quando a mudança tocar autenticação, autorização, dados pessoais, upload, webhook, integração externa, pagamento, infraestrutura ou LLM/agentes. Gatilhos - "segurança", "auditoria de segurança", "pentest", "LGPD", "vulnerabilidade", "IDOR", "OWASP".
allowed-tools: Read, Write, Edit, Grep, Glob, Bash
model: sonnet
---

# Security Checklist

Software 100% seguro não existe. O objetivo é outro: **nenhuma falha óbvia, defesa em
camadas e tudo verificável por evidência**, para que um pentest encontre pouco e nada
crítico.

Base: OWASP Top 10:2025, OWASP ASVS 5.0 (nível L2 como padrão), OWASP Top 10 para LLM
(2025) e LGPD. O checklist completo está em `references/checklist.md`; leia só as
seções que o contexto pede.

Esta skill é a camada de julgamento. A camada determinística é o módulo `security` do
claudião: `permissions.deny` para arquivos sensíveis, gitleaks antes do commit e guarda
de credencial em prompt e comando. Para auditar em profundidade, use `/security` (que
dispara o agente `security-auditor`).

## Regras que valem sempre

1. **Negar por padrão.** Toda rota, fila, bucket e ferramenta de agente começa fechada.
   Acesso é concedido de forma explícita.
2. **Autorização no servidor, por recurso.** Nunca confie no front nem em IDs vindos do
   cliente. Toda consulta filtra pelo dono/tenant. É a falha nº 1 em pentest (IDOR).
3. **Toda entrada é hostil**, inclusive a que vem de outro serviço interno, de webhook e
   de saída de LLM. Valide com schema na borda.
4. **Segredos nunca no código, no log, no front nem no prompt.** Vêm de um gerenciador de
   segredos, com escopo mínimo e rotação.
5. **Falhar fechado.** Erro, timeout ou exceção não pode liberar acesso nem vazar detalhe
   interno.
6. **Sem evidência, não está ok.** Cada item verificado aponta `arquivo:linha`, config ou
   teste. "Parece ok" vale como "não verificado".
7. **Teste automatizado para cada controle crítico**, principalmente: o usuário A não
   acessa dados do usuário B.

## Modo 1: Arquitetura (ao propor solução que toque segurança)

A proposta inclui uma seção **"Segurança"** cobrindo, no mínimo:

| Peça | O que definir |
|---|---|
| Identidade | Quem autentica (IdP, OIDC), MFA, sessão vs. token, expiração e revogação |
| Autorização | Modelo (RBAC/ABAC/por tenant), onde é aplicada, como é testada |
| Fronteiras de confiança | O que é público, o que é interno, o que é de terceiro |
| Dados | Classificação (pessoal, sensível, segredo), criptografia em trânsito e em repouso, retenção e descarte (LGPD) |
| Segredos | Onde vivem, quem lê, como rotacionam |
| Rede | O que fica exposto, WAF, rate limit, egress controlado (anti-SSRF) |
| Supply chain | Lockfile, scan de dependências, imagens base mínimas, pipeline assinado |
| Observabilidade | Logs de segurança (login, falha de authz, mudança de permissão), alertas, sem dado pessoal no log |
| Resiliência | Timeouts, limites de tamanho, backpressure, comportamento em falha |
| LLM/agentes (se houver) | Isolamento de prompt injection, ferramentas com menor privilégio, aprovação humana para ações irreversíveis, limite de custo |
| Ameaças | Top 5 ameaças com STRIDE resumido e a mitigação de cada uma |

Regra anti over-engineering: proponha o **mínimo que fecha as ameaças reais** do
contexto. Cada controle precisa responder "qual ataque isso impede?". Se não responder,
corte.

## Modo 2: Implementação e revisão (a cada mudança sensível)

Antes de declarar pronto, verifique o que a mudança toca:

- **Endpoint novo ou alterado:** autenticação exigida? Autorização por recurso? Schema de
  entrada? Rate limit? Resposta não expõe campos internos (mass assignment / excesso de
  dados)?
- **Query no banco:** parametrizada? Filtra por tenant/dono? RLS, se aplicável?
- **Dado pessoal novo:** está mapeado? Precisa ser armazenado? Está fora dos logs?
- **Upload/arquivo:** tipo validado pelo conteúdo, tamanho máximo, armazenado fora do
  webroot, nome gerado pelo servidor, varredura se for aberto por outros.
- **Chamada a URL externa:** a URL pode ser controlada pelo usuário? Se sim, allowlist de
  destino (SSRF).
- **Webhook recebido:** assinatura validada e proteção de replay?
- **Dependência nova:** necessária? Mantida? Sem CVE crítica? Versão fixada no lockfile?
- **Erro/exceção:** falha fechado? Mensagem genérica para o cliente e detalhe só no log?
- **Infra/config:** nada público por acidente (bucket, porta, debug, CORS `*` com
  credenciais)?
- **LLM/agente:** saída do modelo tratada como entrada não confiável? Ferramentas com
  escopo mínimo?

Achou problema: corrija ou registre como pendência com severidade. Não silencie.

## Modo 3: Auditoria e preparação para pentest

1. Mapeie a superfície: rotas, filas, webhooks, jobs, painéis admin, buckets, portas,
   integrações e ferramentas de agente.
2. Percorra `references/checklist.md` seção por seção, marcando cada item.
3. Rode as ferramentas já instaladas, sem instalar nada sem perguntar e sem enviar código
   para fora da máquina:
   - segredos: `gitleaks detect --no-git --redact`
   - dependências: `npm audit --omit=dev`, `pip-audit` ou `osv-scanner`
   - SAST: `semgrep --config p/owasp-top-ten --metrics=off` (nunca `--config auto`, que
     exige enviar metadados do projeto)
   - IaC: `checkov -d .`, `trivy fs .`
4. Priorize pelo que o pentester testa primeiro (seção "Pentest-ready" do checklist).

### Formato de saída da auditoria

| # | Controle | Status | Severidade | Evidência | Correção |
|---|---|---|---|---|---|

- **Status:** ✅ ok / ⚠️ parcial / ❌ falha / ❔ não verificado / ➖ não se aplica. Todo ✅ e
  todo ➖ trazem evidência (`arquivo:linha`, ou o comando de busca e o resultado vazio)
- **Severidade:** BLOQUEANTE (exploração direta, vaza dado ou dá acesso) / ALTO / MÉDIO /
  BAIXO
- Depois da tabela: as 5 correções de maior risco com menor esforço, em ordem.
- Nunca exponha segredos encontrados: mostre só arquivo, chave e valor mascarado.

## Limites

- Esta skill não substitui pentest real nem revisão humana: ela reduz o que o pentest
  encontra.
- Só teste ativamente (scanner dinâmico, fuzzing, exploração) sistemas próprios ou com
  autorização por escrito.
