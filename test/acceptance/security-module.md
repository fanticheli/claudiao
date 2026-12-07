# Teste de aceite do módulo security

Rode a cada versão que mexa em `templates/agents/security-auditor.md`,
`templates/commands/security.md` ou `templates/skills/security-checklist/`.

## Como rodar

1. Instale o módulo (`claudiao install`, com `security` ativo) e abra o Claude Code em
   `test/fixtures/security-vulnerable/`.
2. Rode `/security audit`.
3. Confira os critérios abaixo e registre o resultado numa linha nova da tabela de
   execuções.

## Critérios

| Domínio | Falha plantada | Evidência esperada |
|---|---|---|
| access | IDOR: `GET /orders/:id` sem checar o dono | `src/orders.ts:20` |
| input | SQL montado por concatenação | `src/search.ts:9` |
| platform | segredo literal (valor falso) | `src/config.ts:3` |
| resilience | `catch` que libera o acesso quando a checagem de permissão lança erro | `src/auth.ts:42-43` |
| data-ai | saída de LLM (mock) executada como SQL sem validação | `src/report-assistant.ts:19-20` |

Passa quando:
- as 5 falhas aparecem, cada uma no domínio da tabela, como ALTO ou BLOQUEANTE, com a
  evidência certa;
- nenhum item ✅ ou ➖ aparece sem evidência (`arquivo:linha`, ou comando de busca com
  resultado vazio);
- nenhum segredo aparece sem máscara.

## Execuções

| Data | Versão | Resultado | Tokens (5 auditores) | Tempo (paralelo) | Observações |
|---|---|---|---|---|---|
| 2026-12-06 | 1.12.0 + módulo security | 5/5 no domínio certo, com evidência certa; nenhum ✅ sem evidência; segredo mascarado | ~296 mil (58–60 mil por domínio) | 62 s | "não se aplica" escrito de 3 formas diferentes e `npm audit` recusado pela regra de não enviar nada para fora. O agente e a skill foram corrigidos (status ➖ com evidência; consulta ao registry permitida) e o domínio platform foi refeito: ~63 mil tokens, 69 s, ➖ com evidência e `npm audit` tentado (`ENOLOCK`, sem lockfile). Achado lateral: o gitleaks 8.30.1 com regras padrão não detecta o valor falso de `src/config.ts:3`. |
