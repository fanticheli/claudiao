---
description: Segurança com a skill security-checklist - auditar por domínio em paralelo, revisar mudança, desenhar arquitetura ou corrigir achados
argument-hint: "audit | domain <nome> | change [base] | architecture <descrição> | fix"
allowed-tools: Read, Write, Edit, Grep, Glob, Bash, Agent
---

Modo pedido: $ARGUMENTS

Siga conforme o primeiro argumento (se vier vazio, use `change`).

Os laudos ficam fora do repo, em `~/.claudiao/security/<repo>/`, onde `<repo>` é o nome
da pasta raiz do git (`basename "$(git rev-parse --show-toplevel)"`). Laudo descreve
vulnerabilidades: nunca o salve dentro do repositório.

## audit
1. Dispare EM PARALELO 5 execuções do subagent `security-auditor`, uma por domínio:
   `domain=access`, `domain=input`, `domain=platform`, `domain=resilience`,
   `domain=data-ai`. Se o repo não tiver LLM nem dado pessoal, ainda rode `data-ai`:
   confirmar o N/A também é evidência.
2. Consolide os 5 laudos:
   - remova achados duplicados entre domínios (mantenha a maior severidade);
   - **Painel de maturidade:** tabela | Domínio | Maturidade | Nível | Pior risco |;
   - nota geral de prontidão para pentest = menor maturidade entre os domínios
     (a corrente quebra no elo mais fraco), com uma linha explicando;
   - **Plano de melhoria em 3 ondas:**
     - Onda 1 (agora): todo BLOQUEANTE e ALTO;
     - Onda 2 (próximas semanas): o que sobe cada domínio para a faixa 7–8;
     - Onda 3 (evolução): automação no CI, monitoramento e o que leva a 9–10.
     Cada item com domínio, esforço (P/M/G) e o teste que prova a correção.
3. Salve o consolidado em `~/.claudiao/security/<repo>/report-<AAAA-MM-DD>.md`.
4. Se houver laudo anterior na pasta, mostre a evolução por domínio
   (maturidade anterior → atual).
5. Pergunte se quero seguir para `fix`.

Custo: a auditoria completa gasta cerca de 5x os tokens de uma execução única. Use antes
de release e pentest; no dia a dia, `change` e `domain` bastam.

## domain <nome>
Uma execução do `security-auditor` com `domain=<nome>` (access, input, platform,
resilience ou data-ai). Mostre o laudo e o "Para subir de nível".

## change [base]
Uma execução do `security-auditor` com `diff=<base>` (padrão: a branch principal). Sem
achado ALTO ou BLOQUEANTE, responda em até 5 linhas. Com achado, mostre só esses, com a
correção.

## architecture <descrição>
Use a skill `security-checklist` no Modo 1 para a solução descrita: as 11 peças, o top 5
de ameaças (STRIDE) com mitigação e, para cada controle, o ataque que ele impede. Corte o
que não impede nenhum ataque real deste contexto. Não escreva código.

## fix
Use o laudo mais recente em `~/.claudiao/security/<repo>/`, seguindo a Onda 1 e depois a
Onda 2. Para cada achado:
1. escreva primeiro o teste que reproduz a falha e mostre que ele falha;
2. aplique a correção mínima;
3. rode o teste e a suíte relacionada;
4. pare a cada achado BLOQUEANTE ou ALTO para eu revisar o diff.
Nunca mude regra de negócio, contrato de API ou schema de banco sem me perguntar.
Ao terminar a onda, rode `/security domain <nome>` nos domínios afetados e mostre a
maturidade nova.
