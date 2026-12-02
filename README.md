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
