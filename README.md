# Lions
Repositório geral para a disciplina Oficina de Gestão e Desenvolvimento de Sistemas Computacionais do 8º periodo

## Organização diretórios

### backend
API REST e regras de negócio desenvolvidas para a solução **OrtoEmpresta** (Banco Ortopédico do Lions Clube de Medianeira).

#### 🛠️ Tecnologias
- **Linguagem:** Java 21 (LTS)
- **Build:** Gradle 8.14 (Kotlin DSL) via Gradle Wrapper
- **Framework Principal:** Spring Boot 3.3.4
- **Segurança:** Spring Security 6 com autenticação Stateless via JWT (JJWT 0.12.6) e RBAC (Roles)
- **Persistência de Dados:** Spring Data JPA / Hibernate
- **Bancos de Dados:** H2 Database (desenvolvimento em memória) e PostgreSQL 16 (produção)
- **Migrations:** Flyway
- **Integrações Cloud:** Spring Cloud OpenFeign (consulta automática de endereço via ViaCEP)
- **Documentação de API:** Swagger / OpenAPI 3.0 (`springdoc-openapi-starter-webmvc-ui:2.6.0`)
- **Documentos & Jurídico:** OpenPDF (geração do Termo de Responsabilidade com hash SHA-256)
- **Rotinas Agendadas:** Spring `@Scheduled` (verificação diária dos prazos de 90 dias)

#### 🏛️ Arquitetura (Domain-Driven Design - DDD)
A aplicação segue os princípios de separação de responsabilidades do DDD com arquitetura em camadas:

- **`domain` (Núcleo de Negócio Puro):**
  - `entity/`: Entidades ricas (`Equipment`, `Requester`, `LoanOrder`, `Loan`, `LoanReturn`, `Maintenance`, `User`).
  - `enums/`: Tipos (`EquipmentType`, `EquipmentCondition`, `LoanStatus`, `OrderStatus`, `ReturnCondition`, etc.).
  - `repository/`: *Ports* (interfaces abstratas de persistência desacopladas de framework).
  - `exception/`: Exceções de negócio (`BusinessException`, `ResourceNotFoundException`, etc.).

- **`application` (Casos de Uso & Orquestração):**
  - `service/`: Serviços de aplicação (`EquipmentService`, `LoanOrderService`, `LoanService`, `PdfTermService`, `WhatsAppMessageHelper`).
  - `dto/`: Objetos de transferência de dados (`request/` e `response/`) com validações Bean Validation e mascaramento de dados sensíveis (LGPD).

- **`infrastructure` (Adaptadores & Detalhes Técnicos):**
  - `persistence/`: Entidades JPA, interfaces Spring Data e *Adapters* implementando as portas do domínio.
  - `security/`: Provedor e filtro JWT, UserDetailsService e SecurityFilterChain com endpoints públicos e protegidos.
  - `client/`: Cliente Feign para integração com a API pública do ViaCEP.
  - `config/`: Configuração do Swagger OpenAPI com suporte a Bearer Token.

#### ⚙️ Como Executar o Backend Localmente

1. **Pré-requisitos:**
   - Java 21 instalado (via [SDKMAN](https://sdkman.io/): `sdk install java 21.0.11-tem`)
   - Não é necessário instalar o Gradle: o projeto usa o Gradle Wrapper (`gradlew`)

2. **Entrar no diretório do backend:**
   ```bash
   cd backend
   ```

3. **Executar a aplicação (Perfil `dev` com banco H2 em memória):**
   ```bash
   ./gradlew bootRun
   ```
   No Windows: `gradlew.bat bootRun`

   Outros comandos úteis:
   ```bash
   ./gradlew build   # compila e roda os testes
   ./gradlew test    # roda apenas os testes
   ```

4. **Acessar a documentação interativa da API:**
   - **Swagger UI:** [http://localhost:8080/swagger-ui.html](http://localhost:8080/swagger-ui.html)
   - **OpenAPI JSON:** [http://localhost:8080/v3/api-docs](http://localhost:8080/v3/api-docs)
   - **Console H2 (Dev):** [http://localhost:8080/h2-console](http://localhost:8080/h2-console) (JDBC URL: `jdbc:h2:mem:lionsdb`, Usuário: `sa`, Senha em branco)


### rag

Serviço de respostas em Python 3.13. A API administrativa recebe documentos aprovados sem dados pessoais em TXT ou Markdown UTF-8, PDF e DOCX. Aceita um arquivo de até 5 MiB por envio, grava o original no PostgreSQL e retorna o estado `pendente`. Quando a ingestão está habilitada, o trabalhador prepara os trechos e grava os vetores do E5 no PostgreSQL. Com a busca habilitada, o FAISS indexa as versões preparadas e a API devolve os trechos originais com suas fontes, sem usar uma LLM.

Na pasta `rag`, configure `RAG_DATABASE_URL` com a URL do PostgreSQL do RAG e `RAG_ADMIN_TOKEN` com um token dedicado à administração. Para o uso local, guarde essas variáveis em um `.env` protegido. Aplique as migrações durante a instalação e ao atualizar o serviço.

```bash
cd rag
uv sync --locked
uv run --locked --env-file .env alembic upgrade head
uv run --locked --env-file .env uvicorn ragservice.main:app
```

Para conferir a revisão de um banco já provisionado, execute `uv run --locked --env-file .env alembic current --check-heads`. Para revisar o SQL sem conexão, use `uv run --locked alembic upgrade head --sql`.

A rota `/health/live` confirma que o processo está ativo. Nesta etapa, `/health/ready` retorna HTTP 503 enquanto as consultas fundamentadas estão em desenvolvimento. A documentação interativa está em `/docs` e a especificação OpenAPI em `/openapi.json`.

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

#### Execução com systemd

O exemplo usa `/opt/lions/rag`, um usuário e grupo dedicados `lions-rag` e um processo Uvicorn em `127.0.0.1:8000`. Prepare o checkout e o ambiente Python de modo que o usuário do serviço consiga lê-los e executá-los. Guarde as variáveis em `/etc/lions-rag/rag.env` com propriedade `root:root` e modo `0600`. Ajuste os caminhos da unidade se o checkout estiver em outro local.

```bash
cd /opt/lions/rag
uv sync --locked --no-dev
sudo install -m 0644 deploy/systemd/lions-rag.service /etc/systemd/system/lions-rag.service
sudo systemd-analyze verify /etc/systemd/system/lions-rag.service
sudo systemctl daemon-reload
```

Antes de iniciar o serviço com `sudo systemctl enable --now lions-rag`, aplique `alembic upgrade head` com o arquivo de ambiente da instalação. No piloto, execute `uv run --locked --no-dev --env-file .env alembic upgrade head` no checkout do RAG. A revisão `0002` adiciona os trechos e o estado da ingestão. A revisão `0003` adiciona as versões ativas e o estado do índice. A ingestão é desativada por padrão. Para habilitá-la no serviço do exemplo, prepare o E5 no cache do usuário `lions-rag`, a partir de `/opt/lions/rag`.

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

Um índice vazio retorna `200` com `{"matches":[]}`. A busca lista os melhores candidatos disponíveis mesmo para perguntas fora do conteúdo. Confira se o texto contém a informação pedida e use o `score` para interpretar a ordem dos resultados. A rota pode retornar `503` enquanto o índice é carregado ou reconstruído. O sucesso da busca é verificado pelo próprio `POST /api/v1/busca`.

#### Testes automatizados

Execute `uv run --locked pytest` na pasta `rag`. Para incluir os testes com PostgreSQL, configure `RAG_TEST_DATABASE_URL` com um banco de teste separado e uma conta com permissão de criar esquemas. Os testes criam e removem um esquema isolado. Habilite também `RAG_RUN_MODEL_TESTS=1` com o E5 previamente armazenado em cache para incluir a ingestão e a busca com o modelo real. O gabarito do guia está em [testSearchDocuments.py](rag/tests/testSearchDocuments.py).

### frontend
Projeto frontend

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
