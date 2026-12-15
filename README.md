# Lions
Repositório geral para a disciplina Oficina de Gestão e Desenvolvimento de Sistemas Computacionais do 8º periodo

## Organização diretórios

### backend
API REST e regras de negócio desenvolvidas para a solução **OrtoEmpresta** (Banco Ortopédico do Lions Clube de Medianeira).

#### 🛠️ Tecnologias
- **Linguagem:** Java 21 (LTS)
- **Build:** Gradle 8.14 (Kotlin DSL) via Gradle Wrapper
- **Framework:** Spring Boot 3.3.4
- **Segurança:** Spring Security 6, JWT stateless (JJWT 0.12.6, sessão de 30 min) e perfis `ROLE_ADMIN`, `ROLE_OPERATOR` e `ROLE_VIEWER`
- **Persistência:** Spring Data JPA / Hibernate
- **Banco de dados:** PostgreSQL 17 em todos os perfis (desenvolvimento, testes e produção), porta padrão `5432`
- **Migrations:** Flyway (`V1__init_schema.sql`, `V2__frente_g_sessoes_sincronizacao.sql`)
- **Integrações:** ViaCEP (OpenFeign), e-mail (SMTP) e SMS/WhatsApp (Twilio), opcionais por configuração
- **Documentação de API:** Swagger / OpenAPI 3 (`springdoc-openapi-starter-webmvc-ui:2.6.0`)
- **Documentos:** OpenPDF (termo de responsabilidade com hash SHA-256 e relatórios) e ZXing (QR Code)
- **Rotinas agendadas:** Spring `@Scheduled` (atrasos, preventivas, reservas da fila, lembretes, resumo diário, sessões)

#### 🏛️ Arquitetura (DDD / hexagonal)
- **`domain`:** entidades com as regras de negócio, enums, *ports* de persistência e exceções.
- **`application`:** casos de uso por módulo (`auth`, `user`, `beneficiary`, `order`, `equipment`, `maintenance`,
  `loan`, `waitlist`, `notification`, `dashboard`, `report`, `help`, `assistant`, `sync`, `audit`, `parameter`),
  eventos entre módulos, DTOs e utilitários (CPF, senha forte, mascaramento LGPD).
- **`infrastructure`:** JPA e adapters, segurança JWT, envio de notificações, rotinas agendadas, QR Code, storage e ViaCEP.
- **`presentation`:** controllers REST em `/api/v1` e tratamento de erros no formato *Problem Details*.

Descrição completa (perfis, regras, variáveis de ambiente, rotinas e rotas):
[`docs/DESCRICAO_DO_PROJETO_E_BACKEND.md`](docs/DESCRICAO_DO_PROJETO_E_BACKEND.md). Contrato da API:
[`docs/specs/001-alinhamento-planilha/andamento.md`](docs/specs/001-alinhamento-planilha/andamento.md) (seção 6).

#### ⚙️ Como executar o backend localmente

1. **Pré-requisitos:** Java 21 (ex.: [SDKMAN](https://sdkman.io/) `sdk install java 21.0.11-tem`) e Docker com
   Docker Compose v2. Não é preciso instalar o Gradle: o projeto usa o wrapper (`gradlew`).

2. **Desenvolvimento (perfil `dev`, PostgreSQL 17 em contêiner):**
   ```bash
   cd backend
   docker compose -f compose.dev.yaml up -d   # PostgreSQL 17 em 127.0.0.1:5432 (bancos lionsdb e lionstest)
   ./gradlew bootRun
   ```
   No Windows: `gradlew.bat bootRun`. Outros comandos: `./gradlew test` (testes) e `./gradlew build`.

3. **Acessos:**
   - **Swagger UI:** [http://localhost:8080/swagger-ui.html](http://localhost:8080/swagger-ui.html)
   - **OpenAPI JSON:** [http://localhost:8080/v3/api-docs](http://localhost:8080/v3/api-docs)
   - **Banco (dev):** `jdbc:postgresql://localhost:5432/lionsdb`, usuário `lions`, senha `lions`
   - **Administrador inicial:** `marcio` / `Lions@123` (configurável por `LIONS_ADMIN_USERNAME` e `LIONS_ADMIN_PASSWORD`)

4. **Produção (PostgreSQL 17 + Flyway):** o banco roda em outro contêiner na mesma VM
   ([`infra/database`](infra/database/README.md)) e o backend usa `jdbc:postgresql://postgres:5432/lionsdb`.
   Perfil `prod` (`SPRING_PROFILES_ACTIVE=prod`) com `SPRING_DATASOURCE_URL`,
   `SPRING_DATASOURCE_USERNAME`, `SPRING_DATASOURCE_PASSWORD`, `LIONS_JWT_SECRET` e `TZ=America/Sao_Paulo`.
   Detalhes em [`backend/README.md`](backend/README.md).


### rag

Serviço de respostas em Python 3.13. A API administrativa recebe documentos aprovados sem dados pessoais em TXT ou Markdown UTF-8, PDF e DOCX. Aceita um arquivo de até 5 MiB por envio, grava o original no PostgreSQL e retorna o estado `pendente`. Quando a ingestão está habilitada, o trabalhador prepara os trechos e grava os vetores do E5 no PostgreSQL. Com a busca habilitada, o FAISS indexa as versões preparadas e a API devolve os trechos originais com suas fontes, sem usar uma LLM. Com a geração habilitada, um modelo do OpenRouter responde em português usando somente esses trechos e indica as fontes.

Na pasta `rag`, configure `RAG_DATABASE_URL` com a URL do PostgreSQL do RAG e `RAG_ADMIN_TOKEN` com um token dedicado à administração. Para o uso local, guarde essas variáveis em um `.env` protegido. Aplique as migrações durante a instalação e ao atualizar o serviço.

```bash
cd rag
uv sync --locked
uv run --locked --env-file .env alembic upgrade head
uv run --locked --env-file .env uvicorn ragservice.main:app
```

Para conferir a revisão de um banco já provisionado, execute `uv run --locked --env-file .env alembic current --check-heads`. Para revisar o SQL sem conexão, use `uv run --locked alembic upgrade head --sql`.

A rota `/health/live` confirma que o processo está ativo. `/health/ready` retorna HTTP 200 quando a geração está configurada e o índice da busca está carregado, e HTTP 503 nos demais casos. Ele não consulta o OpenRouter. A documentação interativa está em `/docs` e a especificação OpenAPI em `/openapi.json`.

#### Teste de upload pelo terminal

No próprio servidor, use um arquivo aprovado de teste. O `POST` responde HTTP 202 e inclui `Location` com a rota de consulta. Cada envio aceito gera um novo documento. O `GET` passa para `status: processando` quando o trabalhador reserva o trabalho e inclui `processingStage: aguardando_indexacao` após gravar os trechos e os vetores. Com a busca habilitada, o indexador marca o trabalho como `pronto` após publicar a geração no FAISS.

```bash
ragUrl=http://127.0.0.1:8000/api/v1/admin/documentos
read -rsp 'Token administrativo do RAG: ' ragAdminToken
printf '\n'

printf 'Authorization: Bearer %s\n' "$ragAdminToken" |
  curl --fail-with-body --silent --show-error --include --header @- \
    --form-string 'title=Orientações de teste' --form 'file=@orientacoes.txt' "$ragUrl"

# Substitua pelo documentId retornado.
ragDocumentId=1
printf 'Authorization: Bearer %s\n' "$ragAdminToken" |
  curl --fail-with-body --silent --show-error --header @- "$ragUrl/$ragDocumentId"
unset ragAdminToken
```

#### Atualização, exclusão e listagem de documentos

O `PUT` na rota de um documento envia uma nova versão em `multipart/form-data`, com `file` e, se quiser, um novo `title`. Os limites e formatos são os mesmos do envio. A resposta é HTTP 202 com os IDs da nova versão. A versão anterior continua na busca até a nova ficar `pronto`. Nesse período, o `GET` mostra o estado da nova versão em `versionNumber` e `status`, e a versão em uso em `activeVersionNumber`. Se a nova versão falhar, a anterior continua ativa. Quando a nova entra no índice, a anterior é apagada do banco. Um novo `PUT` antes da publicação descarta a versão que ainda não entrou na busca.

O `DELETE` retorna HTTP 204 e tira o documento da busca e das respostas imediatamente. Quando ele sai do índice, o original, os trechos e os vetores são apagados, e fica só um registro com o ID, o título e as datas. Depois da exclusão, o `GET` e o `PUT` retornam 404, e repetir o `DELETE` retorna 204. Com a busca desativada, o documento já não aparece, e a remoção do conteúdo publicado acontece quando ela for ativada.

O `GET` em `/api/v1/admin/documentos` lista os documentos não excluídos em ordem de ID, com o mesmo resumo da consulta individual. Use `limit`, de 1 a 100 (padrão 50), e `afterId` com o `nextAfterId` da página anterior. O campo `nextAfterId` só aparece quando a página veio cheia.

```bash
ragUrl=http://127.0.0.1:8000/api/v1/admin/documentos
ragDocumentId=1
read -rsp 'Token administrativo do RAG: ' ragAdminToken
printf '\n'

printf 'Authorization: Bearer %s\n' "$ragAdminToken" |
  curl --fail-with-body --silent --show-error --include --header @- --request PUT \
    --form 'file=@orientacoes-revisadas.txt' "$ragUrl/$ragDocumentId"

printf 'Authorization: Bearer %s\n' "$ragAdminToken" |
  curl --fail-with-body --silent --show-error --header @- "$ragUrl?limit=20"

printf 'Authorization: Bearer %s\n' "$ragAdminToken" |
  curl --fail-with-body --silent --show-error --include --header @- --request DELETE "$ragUrl/$ragDocumentId"
unset ragAdminToken
```

#### Execução com systemd

O exemplo usa `/opt/lions/rag`, um usuário e grupo dedicados `lions-rag` e um processo Uvicorn em `127.0.0.1:8000`. Prepare o checkout e o ambiente Python de modo que o usuário do serviço consiga lê-los e executá-los. Guarde as variáveis em `/etc/lions-rag/rag.env` com propriedade `root:root` e modo `0600`. Ajuste os caminhos da unidade se o checkout estiver em outro local.

```bash
cd /opt/lions/rag
uv sync --locked --no-dev
sudo install -m 0644 deploy/systemd/lions-rag.service /etc/systemd/system/lions-rag.service
sudo systemd-analyze verify /etc/systemd/system/lions-rag.service
sudo systemctl daemon-reload
```

Antes de iniciar o serviço com `sudo systemctl enable --now lions-rag`, aplique `alembic upgrade head` com o arquivo de ambiente da instalação. No piloto, execute `uv run --locked --no-dev --env-file .env alembic upgrade head` no checkout do RAG. A revisão `0002` adiciona os trechos e o estado da ingestão. A revisão `0003` adiciona as versões ativas e o estado do índice. A revisão `0004` adiciona a exclusão de documentos. A ingestão é desativada por padrão. Para habilitá-la no serviço do exemplo, prepare o E5 no cache do usuário `lions-rag`, a partir de `/opt/lions/rag`.

```bash
sudo install -d -m 0700 -o lions-rag -g lions-rag /var/cache/lions-rag/e5
sudo -u lions-rag env RAG_EMBEDDING_CACHE_DIR=/var/cache/lions-rag/e5 \
  /opt/lions/rag/.venv/bin/python -m ragservice.infrastructure.embedding.prepareModel
```

Use a mesma configuração de modelo e revisão no preparo e no serviço. Acrescente ao arquivo de ambiente da unidade.

```dotenv
RAG_INGESTION_ENABLED=true
RAG_EMBEDDING_CACHE_DIR=/var/cache/lions-rag/e5
```

Execute `sudo systemctl restart lions-rag` e envie um documento de teste. O campo `processingStage` indica `aguardando_indexacao` quando os trechos estão preparados. O estado muda para `pronto` após a publicação do índice. Uma interrupção abrupta durante a ingestão permite nova reserva em até 60 segundos após a última renovação, mais o intervalo de consulta à fila. Para diagnosticar falhas, use `sudo journalctl -u lions-rag -n 50 --no-pager`.

#### Busca de trechos

A busca é desativada por padrão. Após atualizar as dependências com `uv sync --locked --no-dev` e aplicar a revisão `0003`, configure o serviço com `RAG_SEARCH_ENABLED=true`, `RAG_FAISS_INDEX_DIR` como um caminho absoluto gravável pelo usuário do serviço e `RAG_QUERY_TOKEN` com um token exclusivo para consultas. O token administrativo continua dedicado ao envio e à consulta de status. O PostgreSQL guarda os vetores e permite reconstruir o índice se o arquivo local sumir ou estiver corrompido. Execute o serviço com um processo Uvicorn.

No piloto, o serviço usa o usuário `lions`, o checkout `/home/lions/Lions/rag`, o `.env` desse checkout e a porta `8001`. Preserve o arquivo de sobrescrita da unidade. Como `lions`, crie o diretório do índice com `install -d -m 0700 "$HOME/.local/share/lions-rag/faiss"` e configure `RAG_FAISS_INDEX_DIR=/home/lions/.local/share/lions-rag/faiss`. Depois de configurar as variáveis e reiniciar a unidade, consulte o ID já enviado até aparecer `pronto`. As versões preparadas nas revisões anteriores entram no índice automaticamente.

Com o [guia fictício da Unidade Horizonte](rag/tests/fixtures/unidade-horizonte.txt) pronto no piloto, teste a busca pelo terminal do servidor.

```bash
read -rsp 'Token de busca do RAG: ' ragQueryToken
printf '\n'
printf 'Authorization: Bearer %s\n' "$ragQueryToken" |
  curl --fail-with-body --silent --show-error --header @- \
    --json '{"question":"Qual é o prazo inicial e quando começa a contagem?","topK":1}' \
    http://127.0.0.1:8001/api/v1/busca
printf '\n'
unset ragQueryToken
```

O primeiro resultado deve conter `17 dias corridos` e `dia seguinte à retirada`. Cada item de `matches` traz o texto, o `score` de similaridade e `source` com `documentId`, `versionId`, `title`, `pageNumber` e `chunkIndex`. `pageNumber` é `null` para TXT. `topK` é opcional, com padrão 5 e faixa de 1 a 20. A pergunta deve ter conteúdo, até 4096 caracteres e caber no limite de 512 tokens do E5.

Ao mudar `RAG_EMBEDDING_MODEL_NAME`, `RAG_EMBEDDING_MODEL_REVISION`, `RAG_CHUNK_MAX_TOKENS` ou `RAG_CHUNK_OVERLAP_TOKENS`, prepare o modelo novo no cache, se for o caso, e reinicie o serviço. Na inicialização, os documentos preparados com a configuração anterior saem da busca e voltam ao estado `pendente`. O trabalhador os prepara de novo, e cada um volta a `pronto` quando entra no índice. O journal registra `trabalhos_reenfileirados` com a quantidade. Enquanto isso, a busca continua disponível com os documentos já refeitos, e as respostas sobre os demais indicam evidência insuficiente. Com a ingestão desativada, os documentos da configuração anterior ficam fora da busca até que ela seja ativada.

Um índice vazio retorna `200` com `{"matches":[]}`. A busca lista os melhores candidatos disponíveis mesmo para perguntas fora do conteúdo. Confira se o texto contém a informação pedida e use o `score` para interpretar a ordem dos resultados. A rota pode retornar `503` enquanto o índice é carregado ou reconstruído. O sucesso da busca é verificado pelo próprio `POST /api/v1/busca`.

#### Respostas fundamentadas

A geração é desativada por padrão e depende da busca. Configure `RAG_GENERATION_ENABLED=true`, `RAG_OPENROUTER_API_KEY` com a chave do OpenRouter e `RAG_GENERATION_MODEL` com o identificador de um modelo listado em [openrouter.ai/models](https://openrouter.ai/models), como os terminados em `:free`. Para trocar de modelo, altere `RAG_GENERATION_MODEL` e reinicie o serviço.

| Variável | Padrão | Uso |
| --- | --- | --- |
| `RAG_GENERATION_STRUCTURED_OUTPUT` | `true` | Exige do OpenRouter um provedor que aceite todos os parâmetros enviados: `structured_outputs`, `max_tokens` e `temperature`, conforme `supported_parameters` na lista de modelos. Use `false` para modelos sem algum desses recursos; o serviço continua pedindo e validando o JSON pelas instruções. |
| `RAG_GENERATION_DATA_COLLECTION` | `deny` | Evita provedores que guardam ou usam as requisições. Alguns modelos gratuitos só ficam disponíveis com `allow`; as perguntas dos usuários também são enviadas ao provedor. |
| `RAG_GENERATION_TIMEOUT_SECONDS` | `30` | Tempo máximo de espera pelo provedor, até 300 segundos. |
| `RAG_GENERATION_MAX_OUTPUT_TOKENS` | `1024` | Limite de tokens da resposta. Modelos com raciocínio podem precisar de um valor maior. |
| `RAG_GENERATION_TEMPERATURE` | `0.2` | Variação do texto gerado, de 0 a 2. |
| `RAG_ANSWER_CONTEXT_CHUNKS` | `5` | Quantidade de trechos recuperados e enviados ao modelo, de 1 a 20. |
| `RAG_ANSWER_MIN_SCORE` | `0` | Similaridade mínima de um trecho para ir ao modelo. Sem trechos acima do valor, a resposta é de evidência insuficiente sem chamar o modelo. Calibre com perguntas reais antes de aumentar. |

```bash
read -rsp 'Token de busca do RAG: ' ragQueryToken
printf '\n'
printf 'Authorization: Bearer %s\n' "$ragQueryToken" |
  curl --fail-with-body --silent --show-error --header @- \
    --json '{"question":"Qual é o prazo inicial e quando começa a contagem?"}' \
    http://127.0.0.1:8001/api/v1/respostas
printf '\n'
unset ragQueryToken
```

`POST /api/v1/respostas` usa o mesmo `RAG_QUERY_TOKEN` da busca e recebe somente `question`. A resposta traz `status`, `answer` e `sources`. Com `status` igual a `fundamentada`, `sources` lista as fontes citadas, no mesmo formato da busca. Com `evidencia_insuficiente`, `answer` traz uma mensagem fixa e `sources` vem vazio. Esse resultado aparece quando o modelo não encontra a informação nos trechos ou cita um trecho que não recebeu.

Falhas do provedor nunca aparecem como resposta. A rota retorna `429` quando o limite de uso do OpenRouter é atingido, `504` quando o tempo se esgota e `503` quando a geração está desativada ou o provedor falha. O journal registra o código e o tipo do erro informados pelo OpenRouter, sem a pergunta, os trechos ou a chave.

#### Testes automatizados

Execute `uv run --locked pytest` na pasta `rag`. Para incluir os testes com PostgreSQL, configure `RAG_TEST_DATABASE_URL` com um banco de teste separado e uma conta com permissão de criar esquemas. Os testes criam e removem um esquema isolado. Habilite também `RAG_RUN_MODEL_TESTS=1` com o E5 previamente armazenado em cache para incluir a ingestão e a busca com o modelo real. O gabarito do guia está em [testSearchDocuments.py](rag/tests/testSearchDocuments.py). A avaliação da geração em [testAnswerEvaluation.py](rag/tests/testAnswerEvaluation.py) usa o E5 e o modelo configurado no OpenRouter, sem PostgreSQL. Ela roda com `RAG_RUN_MODEL_TESTS=1`, `RAG_RUN_GENERATION_TESTS=1`, `RAG_OPENROUTER_API_KEY` e `RAG_GENERATION_MODEL`, faz dez chamadas cobradas e confere as respostas do guia, as perguntas sem resposta e uma instrução maliciosa dentro de um trecho.

### frontend
Interface web do **OrtoEmpresta** (Banco Ortopédico do Lions Clube de Medianeira), baseada no protótipo do Figma.

#### 🛠️ Tecnologias
- **Linguagem:** TypeScript
- **Framework:** React 19 + Vite 8
- **Estilo:** Tailwind CSS 4
- **Rotas:** React Router 7, com rotas protegidas por perfil (Administrador, Operador, Consulta)
- **Dados da API:** TanStack Query 5
- **Formulários e validação:** React Hook Form + Zod
- **PWA:** vite-plugin-pwa (pode ser instalado no celular)

#### 🏛️ Arquitetura
Organizado por funcionalidade (pastas dentro de `frontend/src/`): cada tela tem a sua pasta, o que reduz conflito entre a equipe.

- **`features/`:** uma pasta por tela (`auth`, `dashboard`, `equipment`, `loans`, `reports`, `beneficiaries`, `waitlist`, `users`, `help`).
- **`services/`:** única porta de entrada dos dados. Cada service chama a API real ou os dados de exemplo.
- **`api/`:** cliente HTTP, com token JWT e tratamento de erros no padrão do backend (ProblemDetail).
- **`mocks/`:** dados de exemplo, para o front funcionar enquanto os endpoints não ficam prontos.
- **`types/`:** tipos iguais aos DTOs do backend.
- **`components/`:** componentes reutilizáveis (`ui/`) e layout (menu lateral, barra superior).

A troca entre dados de exemplo e API real é feita pela variável `VITE_USE_MOCKS`, sem mudar as telas.

#### ⚙️ Como Executar o Frontend Localmente

1. **Pré-requisitos:** Node.js 22 ou mais novo ([nodejs.org](https://nodejs.org))

2. **Entrar no diretório e instalar as dependências:**
   ```bash
   cd frontend
   npm install
   ```

3. **Executar (com dados de exemplo, sem precisar do backend):**
   ```bash
   npm run dev
   ```
   Acesse [http://localhost:5173](http://localhost:5173) e entre com `admin` / `lions2026`.

   Outros comandos úteis:
   ```bash
   npm test         # roda os testes
   npm run build    # gera a versão final em dist/
   npm run check    # formata, roda lint, testes e build (rodar antes do PR)
   ```

4. **Usar a API real:** crie `frontend/.env.local` com `VITE_USE_MOCKS=false`. O Vite repassa `/api` para o backend em `http://localhost:8080`.

Mais detalhes (usuários de teste, regras da equipe e divisão das telas) em [`frontend/README.md`](frontend/README.md).

### infra - Definições de infraestrutura e manifestos de configuração
MER: https://lucid.app/lucidchart/4c0faa0a-7257-4d49-aa22-3be76df1b543/edit?viewport_loc=-1354%2C-371%2C1895%2C1003%2C0_0&invitationId=inv_9a4e1d8e-d762-467f-bb5f-3b2ee6f9e779

### DOCS

#### Documentação de negócios:
  - **Rquisitos:** https://docs.google.com/spreadsheets/d/1XApMBVegQe_ZXXPou89hw5Tg45RCIoCAEIXQ-1YhBBc/edit?gid=213998024#gid=213998024
  - **Regras de Negócios:** https://docs.google.com/spreadsheets/d/1XApMBVegQe_ZXXPou89hw5Tg45RCIoCAEIXQ-1YhBBc/edit?gid=726238991#gid=726238991
  - **Requisitos dicididos para trabalhar no momento:** https://docs.google.com/spreadsheets/d/1XApMBVegQe_ZXXPou89hw5Tg45RCIoCAEIXQ-1YhBBc/edit?gid=206774340#gid=206774340
  - **Matrix rastreabilidade:** https://docs.google.com/spreadsheets/d/1XApMBVegQe_ZXXPou89hw5Tg45RCIoCAEIXQ-1YhBBc/edit?gid=998261716#gid=998261716
  - **Casos de uso:** https://docs.google.com/spreadsheets/d/1XApMBVegQe_ZXXPou89hw5Tg45RCIoCAEIXQ-1YhBBc/edit?gid=425242948#gid=425242948
  - **Protótipo front-end:** https://www.figma.com/design/PSJREjqnsyN5riXIEl8i58/Lions-Club?node-id=0-1&t=wMMIEU6MvO0QLVJz-1

### Banco de dados
  - **MER:** https://lucid.app/lucidchart/4c0faa0a-7257-4d49-aa22-3be76df1b543/edit?viewport_loc=-1354%2C-371%2C1895%2C1003%2C0_0&invitationId=inv_9a4e1d8e-d762-467f-bb5f-3b2ee6f9e779
