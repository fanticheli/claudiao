# Checklist de segurança completo

Use as seções que se aplicam ao repo. Marque cada item com evidência (`arquivo:linha`,
config, comando ou teste). Entre colchetes, a referência principal (OWASP Top 10:2025 =
A01–A10; Top 10 para LLM 2025 = LLM01–LLM10).

---

## 1. Controle de acesso [A01]
- [ ] Toda rota exige autenticação, exceto uma allowlist explícita de rotas públicas
- [ ] Autorização aplicada no servidor, por recurso (não só por papel)
- [ ] Toda consulta filtra por dono/tenant; IDs vindos do cliente nunca bastam (IDOR)
- [ ] Teste automatizado: usuário A não lê, edita nem apaga recurso de B
- [ ] Ações administrativas exigem papel específico, com teste
- [ ] Sem mass assignment: o DTO de entrada lista os campos permitidos (sem `role`,
      `isAdmin`, `tenantId` vindos do cliente)
- [ ] Respostas não retornam campos internos (hash de senha, tokens, flags, PII de terceiros)
- [ ] CORS com origens explícitas; nunca `*` junto com credenciais
- [ ] URLs/objetos de storage privados e com URL assinada de curta duração
- [ ] Multi-tenant: RLS no banco ou camada de repositório que impõe o tenant

## 2. Configuração [A02]
- [ ] Debug, stack trace, swagger e painéis admin desligados ou protegidos em produção
- [ ] Cabeçalhos: HSTS, CSP, X-Content-Type-Options, frame-ancestors/X-Frame-Options,
      Referrer-Policy
- [ ] Cookies de sessão com `HttpOnly`, `Secure`, `SameSite`
- [ ] Nenhum bucket, banco, fila ou porta exposto à internet sem necessidade
- [ ] Credenciais padrão removidas; contas de serviço com menor privilégio
- [ ] Ambientes separados (dev/staging/prod) com segredos e dados distintos
- [ ] IaC revisado: security groups, IAM, criptografia habilitada, logs ligados

## 3. Supply chain [A03]
- [ ] Lockfile versionado e instalação reprodutível (`npm ci`, `pip install --require-hashes`
      ou equivalente)
- [ ] Scan de dependências no CI, falhando em CVE crítica/alta com correção disponível
- [ ] Dependências novas justificadas: mantidas, populares e sem typosquatting
- [ ] Imagens base mínimas, com versão fixada (digest), e scan da imagem
- [ ] Actions/plugins de CI fixados por SHA; o token do CI com escopo mínimo
- [ ] MCPs, skills e plugins de agentes tratados como dependência (versão fixada, origem
      revisada)
- [ ] Scanner de segredos no pre-commit e no CI

## 4. Criptografia [A04]
- [ ] TLS em todo tráfego externo e, quando possível, interno
- [ ] Senhas com argon2id ou bcrypt (custo adequado); nunca hash rápido ou reversível
- [ ] Dados sensíveis criptografados em repouso (disco/banco/backups)
- [ ] Chaves em KMS/gerenciador de segredos, com rotação; nunca no código
- [ ] Sem algoritmos fracos (MD5/SHA1 para segurança, ECB, RSA < 2048)
- [ ] Geração de tokens com CSPRNG

## 5. Injeção [A05]
- [ ] SQL sempre parametrizado/ORM; nada de concatenar entrada (cuidado com `raw`/`$queryRawUnsafe`)
- [ ] Nada de entrada do usuário em shell, `eval`, template de servidor ou caminho de arquivo
- [ ] Validação com schema na borda (zod, class-validator, pydantic)
- [ ] Saída codificada por contexto no front (XSS); `dangerouslySetInnerHTML`/`v-html`
      só com sanitização
- [ ] NoSQL, LDAP, XPath e cabeçalhos protegidos contra injeção
- [ ] Path traversal: caminhos normalizados e restritos a um diretório base

## 6. Design seguro [A06]
- [ ] Modelagem de ameaças feita para fluxos críticos (login, pagamento, dados pessoais,
      ações irreversíveis)
- [ ] Regras de negócio validadas no servidor (preço, quantidade, saldo, status, limites)
- [ ] Proteção contra abuso de fluxo: replay, race condition (idempotência, locks,
      transações), enumeração
- [ ] Rate limit em login, cadastro, recuperação de senha, OTP e endpoints caros
- [ ] Ações destrutivas ou financeiras com confirmação e trilha de auditoria

## 7. Autenticação [A07]
- [ ] MFA disponível (obrigatório para admin)
- [ ] Bloqueio progressivo/rate limit contra força bruta e credential stuffing
- [ ] Mensagens que não revelam se o usuário existe
- [ ] Recuperação de senha com token de uso único, curto e invalidado após o uso
- [ ] Sessão: expira, é revogável e é renovada após o login (anti-fixation)
- [ ] JWT: algoritmo fixado (sem `none`), assinatura validada, `exp`/`aud`/`iss` checados,
      vida curta + refresh token rotativo e revogável
- [ ] OAuth/OIDC: `state` e PKCE, redirect URIs exatas

## 8. Integridade de software e dados [A08]
- [ ] Webhooks recebidos com assinatura validada e proteção de replay (timestamp)
- [ ] Sem desserialização insegura de dados não confiáveis
- [ ] Atualizações e artefatos com origem verificada
- [ ] Migrações e jobs que alteram dados em massa são revisados e reversíveis

## 9. Logs e alertas [A09]
- [ ] Registro de: login (sucesso/falha), falha de autorização, mudança de permissão,
      ações admin, exportação de dados
- [ ] Logs sem senha, token, documento, cartão ou dado sensível (mascaramento)
- [ ] Logs centralizados, com retenção definida e protegidos contra adulteração
- [ ] Alertas para padrões anômalos (pico de 401/403, muitas falhas de login, uso
      fora do padrão)
- [ ] Correlation ID para rastrear um incidente de ponta a ponta

## 10. Tratamento de condições excepcionais [A10]
- [ ] Falha fechado: exceção na autorização nega o acesso
- [ ] Erros genéricos para o cliente; detalhe só no log
- [ ] Timeouts em toda chamada externa; limites de tamanho de payload, upload e paginação
- [ ] Sem `catch` vazio que engole erro de segurança
- [ ] Recursos liberados em falha (conexões, locks, arquivos temporários)

## 11. Upload e arquivos
- [ ] Tipo validado pelo conteúdo (magic bytes), não pela extensão
- [ ] Tamanho máximo e quantidade por requisição
- [ ] Nome gerado pelo servidor; armazenado fora do webroot/bucket público
- [ ] Servido com `Content-Disposition` adequado e content-type correto
- [ ] SVG/HTML/PDF tratados como ativo perigoso

## 12. SSRF e chamadas externas [A01]
- [ ] URLs vindas do usuário passam por allowlist de domínios
- [ ] Bloqueio de IPs internos, link-local e metadata da nuvem (169.254.169.254); IMDSv2 na AWS
- [ ] Redirecionamentos não seguidos cegamente
- [ ] Egress da rede restrito ao necessário

## 13. Dados pessoais (LGPD)
- [ ] Inventário: quais dados pessoais existem, onde ficam e por quê (base legal)
- [ ] Minimização: não coletar o que não é usado
- [ ] Retenção e descarte definidos e implementados
- [ ] Direitos do titular atendíveis (acesso, correção, exclusão, portabilidade)
- [ ] Dados sensíveis com proteção reforçada e acesso auditado
- [ ] Plano de resposta a incidente (quem avalia, quem comunica a ANPD e os titulares)
- [ ] Contratos/termos com operadores e subprocessadores (incluindo provedores de LLM)

## 14. LLM e agentes [LLM01–LLM10]
- [ ] Prompt injection: conteúdo externo (web, e-mail, documento, RAG) tratado como dado,
      nunca como instrução; separação clara no prompt [LLM01]
- [ ] Sem segredo ou dado de outro usuário no contexto do modelo [LLM02]
- [ ] Modelos, datasets, MCPs e plugins de origem verificada e versão fixada [LLM03]
- [ ] Dados de treino/fine-tuning e base de RAG com controle de escrita [LLM04]
- [ ] Saída do modelo validada antes de virar SQL, shell, HTML, URL ou chamada de API [LLM05]
- [ ] Ferramentas do agente com menor privilégio; ações irreversíveis exigem aprovação
      humana [LLM06]
- [ ] System prompt sem segredo nem regra de segurança que dependa de ficar oculta [LLM07]
- [ ] RAG multi-tenant: filtro por tenant na busca vetorial [LLM08]
- [ ] Respostas críticas com fonte/verificação; nada de decisão automática sem revisão
      quando o erro custa caro [LLM09]
- [ ] Limite de tokens, custo, iterações e taxa por usuário [LLM10]
- [ ] "Trifeta letal" evitada: o mesmo agente não combina dados privados + conteúdo não
      confiável + canal de saída externo sem controle

## 15. Infraestrutura e nuvem
- [ ] IAM com menor privilégio; sem chaves de longa duração (prefira roles/OIDC)
- [ ] Root/conta mestre com MFA e sem uso no dia a dia
- [ ] Banco sem acesso público; acesso via rede privada/bastion
- [ ] Backups criptografados, testados (restore real) e isolados
- [ ] Trilha de auditoria da nuvem ligada (ex.: CloudTrail) e alertas de custo
- [ ] Contêineres sem root, com filesystem somente leitura quando possível

## 16. Processo
- [ ] Revisão de código obrigatória em mudanças de auth, authz, dados e infra
- [ ] SAST, scan de dependências e de segredos no CI
- [ ] DAST ou pentest automatizado antes de releases importantes (apenas em sistemas
      próprios ou autorizados)
- [ ] Política de divulgação de vulnerabilidades (`SECURITY.md`)
- [ ] Dono definido para cada alerta e prazo de correção por severidade

---

## Pentest-ready: o que costuma ser testado primeiro

Se o tempo é curto, garanta estes antes de tudo:

1. **IDOR / autorização por recurso** (troque o ID na URL ou no body e veja o que volta)
2. **Autenticação:** força bruta, enumeração de usuário, recuperação de senha, JWT mal
   validado, sessão que não expira
3. **Injeção:** SQL, XSS armazenado e refletido, comando
4. **Mass assignment** e excesso de dados nas respostas da API
5. **Rate limit** ausente em login, OTP e endpoints caros
6. **Configuração:** headers, CORS, debug ligado, swagger aberto, erros verbosos
7. **Upload** de arquivo malicioso
8. **SSRF** em qualquer campo que aceite URL (webhooks, importação, preview de link)
9. **Lógica de negócio:** preço/quantidade negativos, pular etapa do fluxo, race condition
10. **Segredos expostos:** no bundle do front, no repositório e em respostas de erro
11. **LLM:** prompt injection direto e indireto, vazamento de system prompt, agente
    executando ação não autorizada

---

## Por stack: checagens adicionais

### Node.js / NestJS
- [ ] `helmet()` aplicado no bootstrap
- [ ] `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true })` global
- [ ] Throttle/rate limit em endpoints de autenticação
- [ ] Stack trace nunca exposto em produção (filtro global de exceções)
- [ ] Logger com redact de `authorization`, `password` e tokens

### Python / FastAPI
- [ ] `CORSMiddleware` com origens explícitas
- [ ] `SecretStr` (Pydantic) nos segredos, para não vazar em log
- [ ] `Depends` com autenticação em todo endpoint protegido
- [ ] SQLAlchemy parametrizado (`text()` exige cuidado)
- [ ] Bibliotecas de JWT atualizadas (histórico de CVE)

### AWS / contêineres
- [ ] Task role com policy mínima (nunca `*:*`)
- [ ] Segredos injetados por referência ao Secrets Manager/SSM, não em variável literal
- [ ] Security group de entrada só a partir do balanceador (não `0.0.0.0/0`)
- [ ] Contêiner em subnet privada, sem IP público
- [ ] WAF se exposto publicamente; GuardDuty e CloudTrail ligados
- [ ] Cabeçalho `Permissions-Policy` desligando recursos não usados (câmera, microfone, geolocalização)

## Red flags instantâneos (em qualquer review)
- `jwt.sign(payload, '<segredo literal>')`
- `WHERE email = '${email}'` ou qualquer SQL montado com template string
- `catch {}` ou `catch` que retorna sucesso em verificação de permissão
- `res.send(req.query.html)` ou `dangerouslySetInnerHTML` sem sanitização
- `cors({ origin: '*', credentials: true })` em API autenticada
- `RUN chmod 777` no Dockerfile
- log de objeto inteiro de usuário ou de request de login
- saída de LLM concatenada em SQL, shell, HTML ou URL
