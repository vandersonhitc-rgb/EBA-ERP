# Backend do EBA ERP

API REST em Java 25, Spring Boot 4.2.0, Maven e PostgreSQL. A aplicação está organizada por responsabilidade em `health` (endpoint e consulta de saúde) e `shared/api` (formato e tratamento de erros). Nenhum módulo de negócio ou autenticação foi criado nesta etapa.

## Pré-requisitos no Windows

- JDK 25 instalado e `JAVA_HOME` apontando para ele.
- Apache Maven 3.6.3 ou superior instalado e disponível no `PATH`.
- PostgreSQL instalado e em execução, com um banco local vazio chamado `eba_erp` e um usuário de aplicação local. O projeto não cria o banco nem configura usuários.

Verifique as ferramentas em PowerShell:

```powershell
java -version
mvn -version
psql --version
```

## Configuração local

Na pasta `backend`, copie o exemplo e edite somente a cópia local:

```powershell
Copy-Item .env.example .env
notepad .env
```

Defina `DB_URL`, `DB_USERNAME` e `DB_PASSWORD` para o PostgreSQL local. `.env` é ignorado pelo Git. O Spring Boot importa esse arquivo somente no perfil `local`; ele não é usado no perfil `prod`. No perfil local, a API pode iniciar sem banco para permitir consultar `/api/health`; nesse caso, a conexão será reportada como indisponível. Flyway fica desativado por padrão local e pode ser habilitado com `FLYWAY_ENABLED=true` quando o PostgreSQL estiver configurado.

Para habilitar as rotas de empresas e usuários, configure `FLYWAY_ENABLED=true` no `backend/.env` antes de iniciar a aplicação, para criar as tabelas da migration V1 no banco indicado.

## Executar

```powershell
cd backend
mvn spring-boot:run
```

O perfil padrão é `local`. Para selecionar explicitamente outro perfil, configure a variável de ambiente antes de iniciar; o perfil `prod` usa somente variáveis fornecidas pelo ambiente e executa o Flyway no início:

```powershell
$env:SPRING_PROFILES_ACTIVE = "prod"
mvn spring-boot:run
```

Em produção, forneça as variáveis de ambiente por um gerenciador de segredos do ambiente de execução; não use nem distribua `.env` com credenciais.

## Endpoint de saúde

```powershell
Invoke-RestMethod http://localhost:8080/api/health
```

Resposta esperada com o banco acessível:

```json
{
  "status": "UP",
  "application": "UP",
  "database": "UP",
  "checkedAt": "2026-12-16T12:00:00Z"
}
```

Se a API estiver ativa mas o banco indisponível, o endpoint responde HTTP 503 e indica `database: DOWN`, sem expor detalhes de conexão ou credenciais. O timestamp é ilustrativo do formato.

## Testes e empacotamento

```powershell
mvn test
mvn verify
mvn spring-boot:run
```

O artefato executável é gerado em `target/eba-erp-backend-0.1.0-SNAPSHOT.jar` após `mvn package` ou `mvn verify`. As migrations Flyway ficam em `src/main/resources/db/migration`; a primeira cobre somente empresas, perfis de usuário, vínculos e permissões por empresa. Os demais schemas de negócio ainda não foram criados.

## Empresas e usuários (etapa inicial)

A migration `V1__create_companies_users_and_memberships.sql` cria empresas, perfis de usuário, vínculos e códigos de permissão por empresa. Os IDs são UUID; FKs restringem referências inexistentes, e não há exclusão física exposta pela API. A migration não insere registros.

Rotas disponíveis **somente no perfil `local`**:

- `GET /api/diagnostics/database-connection?userId={uuid}` consulta `SELECT id::text FROM public.users` pelo `JdbcTemplate` em transação somente leitura. Retorna somente os prefixos/sufixos de 8/4 caracteres, `exactMatch` (igualdade textual sem normalização, quando há exatamente uma linha), `sameLength`, `sameNormalizedValue` (comparação após `strip` e sem diferenciar caixa) e `sameUuidObject` (igualdade após parse como UUID). A rota existe apenas em `local` sem `prod`; o perfil local limita o listener a `127.0.0.1`.

- `POST /api/users`, `GET /api/users/{userId}` e `PUT /api/users/{userId}`.
- `GET /api/users/{userId}/companies` lista vínculos e permissões.
- `POST /api/companies` cria empresa e vínculo do proprietário na mesma transação; requer `ownerUserId` de um usuário existente.
- `GET /api/companies/{companyId}` e `PUT /api/companies/{companyId}`.
- `GET /api/companies/{companyId}/memberships` lista proprietário e membros.
- `POST /api/companies/{companyId}/memberships` cria vínculo de membro no estado `INVITED`; requer perfil de usuário existente. Não envia convite por e-mail.
- `PATCH /api/companies/{companyId}/memberships/{userId}` atualiza o estado do membro (`INVITED`, `ACTIVE` ou `REVOKED`).
- `PUT /api/companies/{companyId}/memberships/{userId}/permissions` substitui a lista de códigos de permissão daquele vínculo. A lista pode ser vazia.

Essas rotas locais não têm autenticação e escutam apenas em `127.0.0.1`. Elas não são registradas no perfil `prod`. Nenhuma senha ou credencial é recebida ou armazenada, e os códigos de permissão são apenas estrutura de dados: não há ainda autorização efetiva, envio de convites, login ou 2FA. Esses pontos dependem das decisões de segurança pendentes no planejamento e devem ser resolvidos antes de expor as rotas a usuários ou rede.
