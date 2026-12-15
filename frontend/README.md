# Lions Conecta - Frontend

Frontend do sistema do banco ortopédico do Lions Clube de Medianeira, feito com React, TypeScript e Tailwind.

Todas as telas dos requisitos (RF01 a RF15) estão prontas e conversam com o backend pelos `services/`. Por padrão o sistema usa dados de exemplo que seguem as mesmas regras do backend (bloqueios, renovação, fila, manutenção), então não precisa do backend rodando.

Figma: <https://www.figma.com/design/PSJREjqnsyN5riXIEl8i58/Lions-Club?node-id=0-1>

## Como rodar

Precisa do Node 22 ou mais novo (<https://nodejs.org>).

```bash
cd frontend
npm install
npm run dev
```

Depois abra <http://localhost:5173>.

## Usuários de teste

A senha é `lions2026` para todos.

| Usuário | Perfil |
|---|---|
| `admin` | Administrador (vê tudo, inclusive Usuários) |
| `operador` | Operador |
| `consulta` | Só consulta |

A sessão expira depois de 30 minutos sem uso (RN57).

## Variáveis de ambiente

Para mudar algo só na sua máquina, crie o arquivo `frontend/.env.local` (ele não vai pro git). O `.env.example` mostra todas as opções.

| Variável | Padrão | Para quê |
|---|---|---|
| `VITE_USE_MOCKS` | `true` no `npm run dev`, `false` no build | `true` usa dados de exemplo, `false` usa a API real |
| `VITE_API_URL` | `/api/v1` | prefixo das chamadas à API |
| `VITE_BACKEND_URL` | `http://localhost:8080` | endereço do backend no `npm run dev` |
| `VITE_MOCK_TOKEN_TTL_SECONDS` | `1800` | validade do token de exemplo (use 120 ou mais) |
| `VITE_MOCK_DELAY_MS` | `400` | atraso das respostas de exemplo, em ms |

Para usar a API real, coloque `VITE_USE_MOCKS=false` no `.env.local` e reinicie o `npm run dev`.

## Testar com o backend real

O backend atual vem da `main` e já está dentro desta branch, na pasta `backend/`. Todos os endpoints aparecem no Swagger: <http://localhost:8080/swagger-ui.html>.

1. Em um terminal, suba o PostgreSQL e rode o backend (precisa do Docker e do Java 21):
   ```bash
   cd backend
   docker compose -f compose.dev.yaml up -d
   ./gradlew bootRun
   ```
   No Windows: `gradlew.bat bootRun`. Espere aparecer `Started ...Application`.
2. Em outro terminal, crie `frontend/.env.local` com `VITE_USE_MOCKS=false` e rode `npm run dev` na pasta `frontend`.
3. Entre com `marcio` / `Lions@123` (administrador inicial do backend).

Quando o backend mudar na `main`, alguém do front traz a atualização para a branch `frontend` (merge da `main`).

O backend em modo dev usa o PostgreSQL 17 do `compose.dev.yaml` (banco `lionsdb`, usuário e senha `lions`): os cadastros continuam lá depois que ele é desligado.

## Pastas

```
frontend/
├── public/          # ícones, logo, favicon
├── branding/        # logo original
└── src/
    ├── app/         # rotas e configuração geral
    ├── api/         # cliente HTTP e configuração da API
    ├── services/    # funções que buscam e enviam dados
    ├── mocks/       # dados de exemplo
    ├── types/       # tipos iguais aos do backend
    ├── features/    # uma pasta por tela (auth, dashboard, equipment, loans...)
    ├── components/  # componentes reutilizáveis (ui) e layout
    ├── hooks/       # hooks compartilhados
    ├── lib/         # utilitários (datas, CPF...)
    └── styles/      # Tailwind, cores e fonte
```

## Regras da equipe

1. As telas não importam nada de `src/mocks/`. Os dados vêm sempre pelos `services/`.
2. Para gravar dados (POST, PUT, DELETE), use `useAppMutation` em vez de `useMutation`. O login é a única exceção.
3. Os dados de exemplo ficam todos em `src/mocks/data/`. Não crie dados soltos dentro da sua tela.
4. Use os componentes de `@/components/ui` e as cores de `src/styles/index.css`.
5. Para mostrar datas e CPF, use `formatDate`, `formatDateTime` e `maskCpf` de `src/lib/format.ts`.

O `npm run lint` e o `npm test` avisam se alguma dessas regras for quebrada.

## Como criar uma tela

Use uma tela pronta como exemplo (ex.: `src/features/maintenance/`).

1. Confira se o tipo dos dados já existe em `src/types/api.ts` (os filtros das listagens ficam no fim do arquivo).
2. Crie os dados de exemplo em `src/mocks/data/` e adicione no `src/mocks/store.ts`. Regras compartilhadas (bloqueio, fila, renovação) ficam em `src/mocks/rules.ts`.
3. Crie o service em `src/services/`, usando `config.useMocks` para escolher entre os dados de exemplo e a API.
4. Leia os dados com `useQuery` e grave com `useRefreshingMutation` (é o `useAppMutation` que recarrega as telas depois de gravar).
5. Use os componentes de `@/components/ui` (`PageHeader`, `Table`, `Modal`, `ReasonDialog`, `Tabs`, `SelectField`…).
6. Registre a rota em `src/app/routes.tsx` (com `only(STAFF, ...)` ou `only(ADMIN, ...)` se o perfil Consulta não puder ver) e o item em `src/components/layout/navItems.ts`.
7. Rode `npm run check` antes de abrir o PR.

### Modo demonstração

- Os dados de exemplo ficam em memória: recarregar a página volta tudo ao início.
- O QR Code e o PDF do termo/relatórios são gerados no navegador só para demonstração; com a API real eles vêm do backend.
- A leitura do QR pela câmera usa o `BarcodeDetector` do navegador (Chrome, Edge e Android). Nos outros navegadores, digita-se o número de patrimônio.

## Comandos

| Comando | O que faz |
|---|---|
| `npm run dev` | roda o projeto |
| `npm run build` | gera a versão final em `dist/` |
| `npm test` | roda os testes |
| `npm run lint` | procura problemas no código |
| `npm run format` | formata o código |
| `npm run check` | formata, roda lint, testes e build (rodar antes do PR) |

## Branches

1. Crie sua branch a partir de `frontend`, no formato `feature/frontend/<nome>` (ex.: `feature/frontend/tela-fila-espera`).
2. Abra o PR para a branch `frontend`, não para a `main`.
3. A `frontend` vai para a `main` quando o grupo fechar uma entrega.

## Telas

| Rota | Tela | RF | Perfis |
|---|---|---|---|
| `/login` | Login | RF01 | todos |
| `/` | Painel (ocupação, atrasos, fila, custos, volume) | RF15, RF14 | todos |
| `/estoque` | Estoque, filtros e leitura de QR Code | RF03, RF04 | todos |
| `/estoque/novo` | Novo equipamento e etiqueta QR | RF03, RF04 | admin, operador |
| `/estoque/:patrimonio` | Detalhes, operações do item, histórico | RF03, RF04, RF05, RF07, RF08 | todos (Consulta só lê) |
| `/emprestimos` | Empréstimos, termo PDF, assinatura, renovação, devolução e solicitações | RF05, RF07, RF10 | admin, operador |
| `/manutencoes` | Manutenções, custos e preventivas | RF08 | admin, operador |
| `/relatorios` | Relatórios PDF e CSV | RF11 | todos |
| `/beneficiarios` | Beneficiários | RF02 | admin, operador |
| `/beneficiarios/:id` | Dados, consentimento LGPD e histórico | RF02, RF09 | admin, operador |
| `/fila` | Fila de espera e assistente de alocação | RF06, RF13 | admin, operador |
| `/notificacoes` | Contatos manuais, histórico e resumo diário | RF12 | admin, operador |
| `/usuarios` | Usuários e perfis | RF01 | admin |
| `/configuracoes` | Parâmetros, prazos por tipo e auditoria | RF10 | admin |
| `/conta` | Minha conta e troca de senha | RF01 | todos |
| `/ajuda` | Ajuda, primeiros passos e assistente de dúvidas | RF13, RF14 | todos |

## Deploy (Infra)

O `npm run build` gera a pasta `frontend/dist/`. No NGINX, as rotas do front precisam cair no `index.html`:

```nginx
location / {
    root /caminho/para/frontend/dist;
    try_files $uri $uri/ /index.html;
}
```

O `/api` deve chegar ao backend mantendo o prefixo (`/api/v1/...`). O build de produção usa a API real: o `.env.production` traz `VITE_USE_MOCKS=false` e entra na imagem Docker (exceção no `.dockerignore`). Mesmo sem ele, o build nunca liga os dados de exemplo sozinho.
