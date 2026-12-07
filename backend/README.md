# 🦁 OrtoEmpresta — Backend (Spring Boot 3 + Java 21 + Gradle)

Módulo backend do **OrtoEmpresta** (Banco Ortopédico do Lions Clube de Medianeira — Equipe 6).

> 📘 Arquitetura, perfis, regras, rotinas agendadas e variáveis de ambiente:
> [**docs/DESCRICAO_DO_PROJETO_E_BACKEND.md**](../docs/DESCRICAO_DO_PROJETO_E_BACKEND.md).
> Contrato completo da API: [`docs/specs/001-alinhamento-planilha/andamento.md`, seção 6](../docs/specs/001-alinhamento-planilha/andamento.md).

## ⚡ Como rodar

Pré-requisitos: **JDK 21** e **Docker** (Compose v2). O Gradle vem pelo wrapper (`./gradlew`; no Windows, `gradlew.bat`).

```bash
cd backend
docker compose -f compose.dev.yaml up -d   # PostgreSQL 17 em 127.0.0.1:5432 (bancos lionsdb e lionstest)
./gradlew bootRun     # perfil dev, banco lionsdb
./gradlew test        # suíte de testes, banco lionstest
./gradlew build       # compila, testa e gera o jar
```

Todos os perfis usam **PostgreSQL 17** com o schema do Flyway (`db/migration`) e `ddl-auto: validate`.
Os testes limpam o banco `lionstest` e reaplicam as migrations a cada contexto Spring; por segurança, só limpam
bancos cujo nome termina em `test`. Para usar outro servidor nos testes: `LIONS_TEST_DATASOURCE_URL`,
`LIONS_TEST_DATASOURCE_USERNAME` e `LIONS_TEST_DATASOURCE_PASSWORD`.

- **Swagger UI:** http://localhost:8080/swagger-ui.html
- **Banco (dev):** `jdbc:postgresql://localhost:5432/lionsdb`, usuário `lions`, senha `lions`
- **Administrador inicial:** `marcio` / `Lions@123` (configurável por `LIONS_ADMIN_USERNAME` / `LIONS_ADMIN_PASSWORD`)
- **Perfis de acesso:** `ROLE_ADMIN`, `ROLE_OPERATOR`, `ROLE_VIEWER`

## 🐘 Produção (PostgreSQL 17 + Flyway)

```bash
./gradlew bootJar
TZ=America/Sao_Paulo SPRING_PROFILES_ACTIVE=prod \
SPRING_DATASOURCE_URL=jdbc:postgresql://<host>:5432/<banco> \
SPRING_DATASOURCE_USERNAME=<usuario> SPRING_DATASOURCE_PASSWORD=<senha> \
LIONS_JWT_SECRET=<base64 de 256 bits ou mais> LIONS_ADMIN_PASSWORD=<senha forte> \
java -jar build/libs/ortoempresta-backend-0.0.1-SNAPSHOT.jar
```

O Flyway aplica `src/main/resources/db/migration` e o Hibernate só valida o schema (`ddl-auto: validate`).
Para publicar no Docker Hub e fazer deploy via SSH pelo workflow manual, consulte
[`infra/backend/README.md`](../infra/backend/README.md).
O PostgreSQL 17 roda em outro contêiner na mesma VM, na porta padrão `5432` (host `postgres` na rede
`lions-internal`), preparado pelo workflow **Database CI/CD**, descrito em
[`infra/database/README.md`](../infra/database/README.md).
