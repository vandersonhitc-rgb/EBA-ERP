# EBA ERP — Especificação geral e plano de implementação

**Status:** especificação de planejamento baseada nas decisões de negócio fornecidas pelo proprietário; não representa implementação.  
**Escopo:** arquitetura, requisitos funcionais e não funcionais, domínios do ERP, integração, segurança, dados, offline, operação e plano de entrega.  
**Branch analisada:** `preparacao-codex`.

> Este documento consolida e substitui pendências de negócio da versão anterior quando a decisão já foi aprovada pelo proprietário. As sugestões técnicas marcadas como proposta e as decisões ainda pendentes continuam sujeitas à revisão. Nenhum código-fonte, banco ou infraestrutura foi criado nesta etapa.

## 1. Objetivo

Definir a especificação geral de um ERP para pequenos negócios, mantendo React + TypeScript, Java + Spring Boot, PostgreSQL e Tauri em uma única base de código compartilhada entre Web e Windows. O ERP deverá operar para várias empresas, oferecer cadastros, vendas, compras, estoque, financeiro, clientes, relatórios e comprovantes, e continuar operável offline com sincronização segura ao servidor.

O planejamento não cria telas, regras fiscais, banco, APIs ou migrações. Regras que dependem do negócio ou de decisões do responsável estão marcadas como pendentes de aprovação.

## 2. Estado atual do repositório

### Existe

- Frontend inicial em React, TypeScript e Vite, com `react-router-dom`.
- Rotas frontend para Dashboard (`/`) e Nova Venda (`/nova-venda`), layout compartilhado e botão de navegação para a tela de venda.
- Estilos globais e componentes básicos de interface.
- `package.json` define scripts de desenvolvimento, build e lint.

### Ainda não existe neste repositório

- Backend Java/Spring Boot, autenticação/autorização ou contratos de API.
- Código/configuração Tauri ou mecanismo de sincronização offline.
- PostgreSQL, migrations, entidades ou modelo de dados.
- Cadastro de produtos, serviços, categorias, unidades ou estoque.
- Fluxo de venda funcional, compras, fornecedores, caixa ou integração financeira.
- Testes automatizados ou dados de domínio de exemplo.

O README ainda é o texto padrão do template React/Vite. Portanto, as rotas e elementos descritos acima representam somente a estrutura frontend observada, não funcionalidades de ERP concluídas.

## 3. Escopo funcional planejado — histórico do plano inicial

> As seções 3–13 abaixo preservam o plano inicial focado em Produtos e Serviços para rastreabilidade. Foram superadas pela especificação consolidada das seções 14–27. Em caso de diferença, prevalecem as decisões aprovadas, a matriz de 48 requisitos, os gates e os diagramas das seções posteriores. A sequência de implementação desta parte foi removida; a única sequência oficial é F0–F10 na seção 19.

### Requisitos funcionais

**RF-01 — Empresas.** Manter empresas/lojas e vincular cada registro de catálogo e estoque a uma empresa.

**RF-02 — Produtos.** Cadastrar, consultar, editar e arquivar produtos simples e produtos com variações. Cada variação poderá ter SKU, código de barras, custo, preço e estoque próprios; políticas manual/automática de custo e preço são selecionadas por produto.

**RF-03 — Serviços.** Cadastrar, consultar, editar e arquivar serviços com nome, descrição, código interno opcional, categoria de serviço, unidade de cobrança, preço e custo estimado opcional. Serviço não deve gerar movimento de estoque automaticamente.

**RF-04 — Categorias.** Manter categorias por empresa, com nome, tipo aplicável (produto, serviço ou ambos) e categoria-pai opcional.

**RF-05 — Unidades.** Manter unidades de medida reutilizáveis (por exemplo, unidade, kg, litro, hora, serviço) e, se aprovado, conversões explícitas por item. Não presumir conversão entre unidades sem regra definida.

**RF-06 — Consulta de catálogo.** Pesquisar e filtrar por nome, SKU/código de barras, categoria, tipo e estado ativo. Suportar paginação e ordenação estável.

**RF-07 — Estoque.** Consultar saldo por item e local de estoque; registrar entradas, saídas, ajustes e transferências com motivo, quantidades, data, usuário responsável e referência de origem.

**RF-08 — Custos e preços.** Registrar custo/preço com precisão decimal; custo manual ou médio ponderado e preço manual ou calculado por margem desejada conforme política do produto. Preservar snapshots nas linhas de documentos.

**RF-09 — Auditoria.** Identificar autor e momento de alterações e movimentos. Movimentos confirmados não são editados nem apagados; correções devem usar movimento inverso ou ajuste rastreável.

**RF-10 — Integração futura.** Permitir que o PDV consulte itens vendáveis e, ao confirmar venda, solicite a criação atômica das linhas da venda e dos movimentos de estoque aplicáveis. A integração financeira deve consumir totais/documentos confirmados, sem duplicar a escrituração de estoque.

### Requisitos não funcionais

- Isolamento multiempresa no banco, na camada de serviço e em toda consulta; nunca confiar em `company_id` enviado pelo cliente sem conferir o contexto autenticado.
- Integridade transacional: uma venda confirmada e seus movimentos correspondentes devem ser gravados na mesma transação de banco, ou nenhum deles deve ser efetivado.
- Valores monetários e quantidades usando `NUMERIC`, nunca ponto flutuante binário.
- APIs autenticadas, autorizadas por empresa e com validação de entrada no servidor; segredos fora do frontend e do repositório.
- Paginação para listagens, índices coerentes com filtros e consulta de saldo otimizada sem perder o histórico.
- Datas armazenadas como `TIMESTAMPTZ` em UTC; apresentação no fuso da empresa/usuário.
- Erros de API padronizados, sem stack trace ou dados de outra empresa na resposta.
- Compatibilidade com frontend Web e Windows/Tauri pela mesma base React/TypeScript e contratos de API. O modo offline completo e sincronização híbrida são requisitos aprovados, não opcionais; os detalhes técnicos permanecem para especificação de arquitetura e threat modeling.
- Offline não pode tratar o saldo local como estoque central: dispositivo vende somente dentro da reserva autorizada atribuída a ele.
- Migrações versionadas, reversíveis quando viável e testadas em ambiente não produtivo; sem alteração destrutiva automática de dados.

## 4. Regras de negócio propostas

1. Cada registro operacional pertence a exatamente uma empresa. Relações entre registros devem usar chaves compostas por empresa para impedir referências cruzadas.
2. Um item tem um tipo: `PRODUCT` ou `SERVICE`. Produto simples ou com variações; cada variação pode ter SKU, barcode, preço, custo e saldo próprios. Serviço não movimenta estoque automaticamente e pode ter custo estimado manual.
3. Item arquivado deixa de ser selecionável em novas vendas, mas permanece consultável em documentos e movimentos históricos. Não apagar fisicamente registros que já tenham referências.
4. SKU e código de barras podem ser opcionais. Quando preenchidos, sua unicidade deve valer dentro da empresa (e considerar apenas registros não arquivados, se for adotado arquivamento com reutilização de código).
5. Quantidade deve ser maior que zero para entrada/saída/transferência. Ajuste admite diferença assinada ou quantidade final, mas o método deve ser único e aprovado. Um movimento confirmado é imutável.
6. Saldo disponível é a soma algébrica das movimentações confirmadas para o item e local, eventualmente materializada em tabela de saldo sob atualização transacional. O histórico é a fonte de auditoria.
7. Bloquear venda sem saldo suficiente. Revalidar no momento da confirmação sob controle de concorrência. No modo offline, cada dispositivo vende somente as quantidades reservadas para ele; reservas não podem ser consumidas por outro dispositivo.
8. Conversões de unidade precisam ser explícitas, positivas e sem arredondamento silencioso. Quantidade de estoque deve usar escala suficiente para fracionamento (proposta inicial `NUMERIC(18,6)`).
9. Preço e custo não podem ser negativos. O preço zero pode ser válido para cortesia/amostra ou não, pendente de regra comercial. O custo pode ser desconhecido; definir se nulo é permitido para produtos controlados.
10. Cada linha de venda deve copiar descrição, SKU, unidade, quantidade, preço unitário, descontos autorizados, custo aplicado e total no momento da venda; mudanças posteriores no cadastro não alteram documentos passados.
11. Cancelamentos e correções não apagam documentos confirmados: usam estorno/movimento compensatório auditável. Regras fiscais e emissão fiscal terão planejamento separado. Descontos e arredondamento detalhados ainda requerem especificação de política.
12. Use `Idempotency-Key` em comandos externos de confirmação de venda/movimentação para impedir duplicação por repetição de requisição ou reconexão do desktop.

## 5. Modelo entidade-relacionamento — proposta histórica de catálogo

```mermaid
erDiagram
    COMPANIES ||--o{ CATEGORIES : possui
    COMPANIES ||--o{ UNITS : define
    COMPANIES ||--o{ ITEMS : cadastra
    CATEGORIES ||--o{ ITEMS : classifica
    UNITS ||--o{ ITEMS : unidade_base
    COMPANIES ||--o{ LOCATIONS : possui
    ITEMS ||--o{ STOCK_BALANCES : saldo
    LOCATIONS ||--o{ STOCK_BALANCES : local
    COMPANIES ||--o{ STOCK_MOVEMENTS : registra
    STOCK_MOVEMENTS ||--|{ STOCK_MOVEMENT_LINES : contem
    ITEMS ||--o{ STOCK_MOVEMENT_LINES : movimenta
    LOCATIONS ||--o{ STOCK_MOVEMENT_LINES : origem_destino
    COMPANIES ||--o{ SALES : registra
    SALES ||--|{ SALE_LINES : contem
    ITEMS ||--o{ SALE_LINES : referencia
    COMPANIES ||--o{ ITEM_PRICE_HISTORY : historico
    ITEMS ||--o{ ITEM_PRICE_HISTORY : possui
```

`STOCK_BALANCES` é uma projeção/cache derivada do ledger, opcional na primeira entrega. O diagrama e dicionário detalhados desta seção descrevem o núcleo do catálogo; veja a especificação geral adiante para vendas, compras, financeiro, segurança, dispositivos, sincronização e backups. Fornecedores, compras, variações e formas de pagamento são requisitos aprovados, ainda não implementados.

## 6. Proposta inicial de tabelas PostgreSQL e dicionário de dados — sujeita à consolidação F0

Tipos sugeridos assumem PostgreSQL atual. Usar UUID (geração no backend ou `gen_random_uuid()` conforme versão/política), `NUMERIC` para decimais e timestamps com fuso. Todas as tabelas de domínio devem incluir `company_id` e, sempre que houver FK para outro registro tenant-scoped, usar FK composta `(company_id, id)`.

### `companies` — empresas/tenants

| Campo | Tipo | Regras |
|---|---|---|
| `id` | UUID | PK |
| `legal_name` | VARCHAR(160) | obrigatório |
| `trade_name` | VARCHAR(160) | opcional |
| `status` | VARCHAR(16) | obrigatório; `ACTIVE`/`INACTIVE` |
| `created_at`, `updated_at` | TIMESTAMPTZ | obrigatórios |

Cadastro simplificado para particionamento lógico. Dados fiscais e cadastro de usuários/associações empresa-usuário exigem desenho próprio.

### `categories` — categorias de produto/serviço

| Campo | Tipo | Regras |
|---|---|---|
| `id` | UUID | PK |
| `company_id` | UUID | FK para `companies` |
| `parent_id` | UUID | nulo ou FK composta para categoria da mesma empresa |
| `name` | VARCHAR(100) | obrigatório; normalizar espaços |
| `applies_to` | VARCHAR(12) | `PRODUCT`, `SERVICE` ou `BOTH` |
| `is_active` | BOOLEAN | default true |
| `created_at`, `updated_at` | TIMESTAMPTZ | obrigatórios |

Restrições: `UNIQUE (company_id, id)` para FKs tenant-safe; `UNIQUE (company_id, parent_id, normalized_name)` (considerar índice funcional `lower(trim(name))` e nulos); impedir ciclo na hierarquia na camada de serviço/transação. Política para categoria arquivada em itens existentes precisa ser definida.

### `units` — unidades de medida

| Campo | Tipo | Regras |
|---|---|---|
| `id` | UUID | PK |
| `company_id` | UUID | FK para empresa |
| `code` | VARCHAR(16) | obrigatório, estável na empresa (ex.: `UN`, `KG`, `H`) |
| `name` | VARCHAR(60) | obrigatório |
| `symbol` | VARCHAR(12) | opcional |
| `quantity_scale` | SMALLINT | proposta 0–6, valida escala de entrada |
| `is_active` | BOOLEAN | default true |

Restrições: `UNIQUE (company_id, id)` e `UNIQUE (company_id, code)`. Unidades compartilhadas globais podem substituir registros duplicados, mas isso é decisão de produto/tenancy. Conversões, se aprovadas, devem ser outra tabela com fator e unidade de destino explícitos, não conversões implícitas.

### `items` — catálogo unificado de produtos e serviços

| Campo | Tipo | Regras |
|---|---|---|
| `id` | UUID | PK |
| `company_id` | UUID | FK para empresa |
| `category_id` | UUID | nullable; FK composta para categoria da mesma empresa |
| `unit_id` | UUID | FK composta para unidade da mesma empresa |
| `item_type` | VARCHAR(12) | `PRODUCT` ou `SERVICE` |
| `sku` | VARCHAR(64) | opcional; unicidade por empresa conforme política de arquivamento |
| `barcode` | VARCHAR(64) | opcional; unicidade por empresa quando presente |
| `name` | VARCHAR(160) | obrigatório |
| `description` | TEXT | opcional |
| `tracks_stock` | BOOLEAN | default false; deve ser false para `SERVICE` |
| `cost_amount` | NUMERIC(19,4) | opcional conforme política; não negativo |
| `sale_price` | NUMERIC(19,4) | obrigatório; não negativo |
| `is_active` | BOOLEAN | default true |
| `created_at`, `updated_at` | TIMESTAMPTZ | obrigatórios |
| `archived_at` | TIMESTAMPTZ | nulo enquanto ativo |
| `version` | BIGINT | opcional para optimistic locking |

Restrições: `UNIQUE (company_id, id)`; FKs compostas tenant-safe; `CHECK (item_type IN ('PRODUCT','SERVICE'))`; `CHECK (item_type <> 'SERVICE' OR tracks_stock = false)`; checks de preço/custo não negativos. Índices únicos parciais por empresa para SKU e barcode não nulos/não vazios, considerando `archived_at IS NULL` se códigos puderem ser reutilizados. Índice de busca por empresa/nome; avaliar `pg_trgm` somente após necessidade medida.

Unificar catálogo reduz duplicação e facilita seleção no PDV. Se atributos próprios de produto/serviço crescerem, adicionar tabelas especializadas `product_details` e `service_details` (PK/FK composta) sem criar colunas opcionais excessivas na tabela base.

### `locations` — locais de estoque

| Campo | Tipo | Regras |
|---|---|---|
| `id` | UUID | PK |
| `company_id` | UUID | FK para empresa |
| `code` | VARCHAR(32) | obrigatório, único por empresa |
| `name` | VARCHAR(100) | obrigatório |
| `is_active` | BOOLEAN | default true |
| `created_at`, `updated_at` | TIMESTAMPTZ | obrigatórios |

Mesmo que a primeira versão use um único local padrão por empresa, modelar local desde o início evita misturar saldo de loja/depósito. Definir criação automática do local padrão é decisão de produto.

### `stock_movements` — cabeçalho imutável de movimentação

| Campo | Tipo | Regras |
|---|---|---|
| `id` | UUID | PK |
| `company_id` | UUID | FK para empresa |
| `movement_type` | VARCHAR(16) | `OPENING`, `IN`, `OUT`, `ADJUSTMENT`, `TRANSFER`, `REVERSAL` |
| `status` | VARCHAR(12) | `DRAFT` ou `POSTED`; após `POSTED`, imutável |
| `occurred_at` | TIMESTAMPTZ | instante de negócio |
| `reason` | VARCHAR(240) | obrigatório para ajuste/correção |
| `source_type` | VARCHAR(24) | opcional: venda, compra, ajuste etc. |
| `source_id` | UUID | identificador externo opcional; FK futura quando módulo existir |
| `idempotency_key` | VARCHAR(128) | opcional, unique por empresa e comando |
| `created_by` | UUID | ator autenticado; FK quando identidade existir |
| `created_at`, `posted_at` | TIMESTAMPTZ | auditoria |
| `reversal_of_id` | UUID | nulo ou FK composta para movimento original |

Índices por `(company_id, occurred_at DESC)` e por origem. Unicidade `(company_id, idempotency_key)` quando não nula. Movimentos lançados não podem ser apagados; estorno aponta para o original.

### `stock_movement_lines` — linhas do ledger

| Campo | Tipo | Regras |
|---|---|---|
| `id` | UUID | PK |
| `company_id` | UUID | obrigatório para FKs tenant-safe |
| `movement_id` | UUID | FK composta para cabeçalho |
| `item_id` | UUID | FK composta para item da empresa |
| `location_id` | UUID | FK composta para local da empresa |
| `quantity_delta` | NUMERIC(18,6) | diferente de zero; sinal define direção |
| `unit_cost` | NUMERIC(19,4) | opcional, não negativo |
| `created_at` | TIMESTAMPTZ | auditoria |

Índices por `(company_id, item_id, location_id, created_at)` e `(company_id, movement_id)`. Transferência gera duas linhas coordenadas (saída de um local e entrada em outro), sob o mesmo cabeçalho/transação. A semântica de sinal por tipo precisa ser validada no serviço. Um `CHECK` local pode validar `quantity_delta <> 0`, mas não substitui regras que envolvem tipo do cabeçalho.

### `stock_balances` — saldo materializado opcional

| Campo | Tipo | Regras |
|---|---|---|
| `company_id`, `item_id`, `location_id` | UUID | PK composta; FKs tenant-safe |
| `quantity_on_hand` | NUMERIC(18,6) | saldo atual, default zero |
| `updated_at` | TIMESTAMPTZ | obrigatório |
| `version` | BIGINT | opcional para controle concorrente |

Atualizar somente na mesma transação que grava linhas POSTED, com bloqueio de linha (`SELECT ... FOR UPDATE`) ou atualização atômica. Ledger continua sendo histórico autoritativo; criar rotina de reconciliação que compare saldos com soma das linhas. Pode ser omitida inicialmente se o volume for baixo.

### `item_price_history` — histórico de preço/custo

| Campo | Tipo | Regras |
|---|---|---|
| `id` | UUID | PK |
| `company_id`, `item_id` | UUID | FK composta para item |
| `effective_at` | TIMESTAMPTZ | início de vigência |
| `cost_amount` | NUMERIC(19,4) | nullable, não negativo |
| `sale_price` | NUMERIC(19,4) | não negativo |
| `changed_by` | UUID | usuário, após módulo de identidade |
| `created_at` | TIMESTAMPTZ | auditoria |

Índice `(company_id, item_id, effective_at DESC)`. Pode ser dispensado se a primeira versão exigir apenas o valor atual no item e snapshots em documentos; aprovar se auditoria de alteração de preço for necessária.

### Tabelas futuras de integração: `sales` e `sale_lines`

Planejar em módulo próprio. `sales` terá tenant, estado, timestamps, ator, totalizadores e chave de idempotência. `sale_lines` terá referências opcionais/obrigatórias ao item e snapshots de nome, SKU, unidade, quantidade, preço unitário, desconto, custo e total. Valores fiscais e contas a receber ficam fora desta proposta. Confirmar venda cria movimento de saída para produto controlado; cancelamento/devolução gera operação compensatória, nunca exclusão do original.

### Convenções de integridade e isolamento

- Definir FKs com `ON DELETE RESTRICT` para dados históricos; evitar cascatas destrutivas em registros operacionais.
- Aplicar FKs compostas `(company_id, referenced_id)` e `UNIQUE (company_id, id)` na tabela referenciada.
- Adicionar `CHECK`s de domínio e `NOT NULL` para campos obrigatórios; validação da aplicação melhora mensagens, mas não substitui constraints.
- Considerar Row Level Security (RLS) como defesa adicional após escolher mecanismo seguro de identidade de tenant na conexão. RLS não substitui autorização na API e exige cuidado com pool de conexões/contexto transacional.
- Campos de auditoria e identificação do usuário dependem de autenticação e política de retenção ainda ausentes.
- Soft delete/arquivamento é preferível a apagar itens referenciados; nunca interpretar arquivamento como remoção de movimentos.

## 7. Proposta de APIs REST

Prefixo ilustrativo: `/api/v1`. Todas as rotas exigem autenticação e autorização no contexto da empresa selecionada. O tenant deve vir de contexto validado pelo backend; a forma de seleção (claim, membership, header validado) precisa ser definida. JSON usa UUID string, ISO-8601 com offset para timestamps e strings decimais para dinheiro/quantidade para evitar perda de precisão no cliente.

| Método e rota | Finalidade |
|---|---|
| `GET /items` | Listar com `type`, `categoryId`, `active`, `q`, `page`, `size`, `sort` |
| `POST /items` | Criar produto/serviço |
| `GET /items/{id}` | Consultar detalhe |
| `PATCH /items/{id}` | Alterar campos editáveis com controle de versão |
| `POST /items/{id}/archive` | Arquivar sem apagar histórico |
| `GET /categories` / `POST /categories` | Listar/criar categoria |
| `PATCH /categories/{id}` / `POST /categories/{id}/archive` | Alterar/arquivar categoria |
| `GET /units` / `POST /units` | Listar/criar unidade |
| `GET /inventory/balances` | Consultar saldo por item/local |
| `GET /inventory/movements` | Listar movimentos com filtros e paginação |
| `POST /inventory/movements` | Criar e lançar movimento; operação transacional e idempotente |
| `GET /inventory/movements/{id}` | Consultar cabeçalho e linhas imutáveis |
| `POST /inventory/movements/{id}/reverse` | Criar estorno compensatório com justificativa |
| `GET /items/{id}/price-history` | Consultar histórico, se habilitado |

### Contratos e comportamento

- Validação de DTO de entrada e autorização por operação (catálogo, ajuste, entrada, saída, estorno).
- Respostas de lista com `content`, `page`, `size`, `totalElements`, `totalPages`; limites máximos para `size`.
- Erros conforme Problem Details (`application/problem+json`): `type`, `title`, `status`, `detail`, `instance`, `code`, `fieldErrors`, `traceId` sem informação sensível.
- `409 Conflict` para SKU/barcode duplicado, versão desatualizada, saldo insuficiente ou chave idempotente reutilizada com payload diferente.
- `422 Unprocessable Entity` para combinação de domínio inválida; `404` sem revelar que um recurso existe em outro tenant.
- `ETag`/`If-Match` ou campo `version` para atualizações concorrentes do cadastro.
- Comando de movimento deve enviar `Idempotency-Key`; POST repetido devolve o resultado original quando o payload coincide.
- A API não aceita preço total confiável calculado pelo browser como fonte de verdade. Backend recalcula quantidades/totais segundo regras aprovadas.
- Estabelecer limites de tamanho, rate limits apropriados e logs sem valores financeiros ou dados pessoais desnecessários.

## 8. Organização futura do frontend React

Estrutura indicativa, mantendo a aplicação Web e Windows na mesma base React/TypeScript:

```text
frontend/src/
  app/                 # router, providers, configuração da aplicação
  shared/
    api/               # cliente HTTP, tipos de erro, serialização decimal
    components/        # formulário, tabela, modal, estados de carregamento
    auth/              # contexto/permissões, após módulo de identidade
  features/
    catalog/
      pages/           # ProductsPage, ProductFormPage, ServicesPage
      components/      # ItemForm, ItemFilters, ItemTable, CategorySelect
      api/             # funções por endpoint
      schemas/         # validação de formulários
      types/           # DTOs e tipos de domínio do frontend
    inventory/
      pages/           # BalancesPage, MovementsPage, MovementFormPage
      components/      # MovementForm, BalanceTable, ItemLookup
      api/
    sales/             # integração futura, módulo separado
```

Não manter regras de estoque como única validação no frontend. Tipos do frontend refletem contratos HTTP, não são entidades Java. Usar estados explícitos de carregamento, vazio, erro e sucesso; tabelas paginadas; formulário responsivo acessível; evitar cache otimista em lançamento de movimento até definir estratégia de concorrência. Se compartilhar schemas entre Web/Tauri, manter a origem única no frontend e a validação autoritativa no backend.

## 9. Organização futura do backend Java/Spring Boot

Sugestão modular por domínio (package-by-feature), sem impor microserviços:

```text
backend/src/main/java/.../
  catalog/
    api/              # controllers, request/response DTOs
    application/      # use cases, serviços transacionais
    domain/           # regras/objetos de domínio
    persistence/      # JPA entities, repositories, mappers
  inventory/
    api/
    application/      # lançamento, estorno, saldo
    domain/
    persistence/
  company/             # tenant e associação de usuário
  shared/
    security/          # autenticação/autorização e tenant context
    errors/            # Problem Details e exceções de domínio
    audit/
    config/
backend/src/main/resources/db/migration/ # migrations versionadas (p.ex. Flyway)
```

Controllers só cuidam do protocolo HTTP; services/use cases aplicam autorização, validação de negócio e limites transacionais; repositories restringem consultas por empresa; DTOs não expõem entidades JPA. Lançamento de venda/movimento deve ter uma transação única, idempotência e locking consistente. Nunca confiar apenas em filtros do controller para isolamento tenant. Migrações aditivas e revisadas, com constraints no banco. A escolha entre Flyway e Liquibase depende dos padrões aprovados para o repositório.

## 10. Histórico — sequência anterior (superada)

A lista de etapas que existia nesta seção foi substituída pela sequência oficial F0–F10 da seção 19. Ela não é uma segunda sequência válida. A especificação funcional, o modelo de dados de catálogo, as propostas de API e os critérios de aceite das seções 3–9 e 13 permanecem como material de referência, sujeitos às decisões consolidadas nas seções posteriores. Nenhum item deste histórico autoriza implementação.

## 11. Riscos e decisões que exigem aprovação — catálogo

| Decisão pendente | Risco se assumida sem aprovação |
|---|---|
| SKU/barcode obrigatórios? unicidade e reutilização após arquivamento? | Impedir cadastro válido ou criar ambiguidade no PDV |
| Categoria obrigatória? regra de categorias hierárquicas e arquivamento? | Taxonomia difícil de alterar ou referências inválidas |
| Unidades, conversões e escala de quantidade por unidade? | Erros de quantidade e arredondamento |
| Rastreabilidade de lote/validade/série exigida por segmento? | Adoção limitada em produtos perecíveis ou rastreáveis |
| Política de preço zero, limites de desconto e arredondamento comercial? | Divergência financeira/operacional |
| Composição/BOM de kits, personalizados e serviços que consomem materiais? | Consumo de materiais não refletido ou estrutura complexa |

## 12. Recomendações de segurança e operação

- Não expor credenciais do PostgreSQL no frontend/Tauri; somente backend conecta ao banco.
- Autorização em todas as rotas e consultas, com testes explícitos de acesso entre tenants.
- Registrar ator, empresa, motivo e correlação dos comandos de estoque; proteger logs contra conteúdo sensível.
- Validar limites de entrada no servidor; parametrizar consultas; aplicar política de CORS e CSRF conforme autenticação adotada.
- Usar backups com restauração testada e monitorar divergência entre ledger e saldo projetado.
- Tratar `company_id`, `created_by`, preço, custo e saldo como campos sob controle do servidor para operações privilegiadas.

## 13. Critérios de aceite para futura implementação

- Usuário de uma empresa não consegue consultar, alterar ou inferir dados de outra empresa via ID direto, busca, erro ou exportação.
- Produto/serviço pode ser criado, alterado e arquivado dentro das validações aprovadas.
- Serviço nunca gera movimento de estoque automaticamente; produto só movimenta se configurado e em evento de negócio definido.
- Entradas/saídas confirmadas atualizam saldo de forma atômica, idempotente e auditável; saldo negativo segue política aprovada.
- Movimentos lançados e documentos referenciados não são apagados nem editados; correções deixam trilha inversa.
- Busca, paginação, conflitos concorrentes e validações monetárias funcionam em Web e Windows compartilhando o frontend.
- Testes cobrem constraints PostgreSQL, tenant isolation, transações concorrentes, idempotência, estorno e integração futura com venda.

---

# Especificação geral consolidada

As seções anteriores preservam a análise e o desenho de catálogo/estoque. Esta parte amplia o escopo para o ERP completo e é a referência consolidada para decisões aprovadas. Prioridades propostas: **P0** fundação/segurança/integridade necessária antes de operar; **P1** núcleo de operação; **P2** capacidades avançadas e conveniência. Prioridade não equivale a cronograma nem autorização para iniciar cada fase.

## 14. Decisões aprovadas incorporadas

### Empresas, usuários e permissões

- Uma conta de usuário pode administrar várias empresas e trocar a empresa ativa.
- Um proprietário pode operar sozinho; também pode convidar funcionários. Usuário/funcionário pode estar associado a uma ou mais empresas.
- Permissões são configuráveis por empresa. A verificação deve ocorrer no servidor em toda operação; a interface apenas oculta/expõe ações conforme permissões efetivas.
- Proprietário tem acesso completo à auditoria da empresa; gerentes autorizados recebem escopo configurável; funcionário comum não tem acesso à auditoria completa.

### Catálogo, estoque, compras e vendas

- Produtos simples e com variações; atributos comerciais e de estoque podem ser próprios da variação.
- Serviços não movimentam estoque automaticamente e podem registrar custo estimado manual.
- Custo manual ou médio ponderado automático e preço manual ou calculado por margem desejada são políticas escolhidas por produto. Custos e preços usados em documentos são snapshots imutáveis.
- Um local de estoque inicial por empresa, com desenho que permita múltiplos locais. Saldo insuficiente bloqueia venda; confirmação revalida saldo e usa concorrência controlada.
- Compras rápidas e completas; pedido de compra só afeta estoque no recebimento efetivo. O fluxo completo inclui fornecedor, quantidades, descontos, custos adicionais, contas a pagar e vencimentos.
- PDV rápido e completo: produtos, variações, serviços, cliente opcional no rápido e disponível no completo, descontos, pagamentos divididos, parcelas, venda a prazo, observações e comprovante.
- Venda confirmada grava documento, baixa de estoque aplicável e lançamentos financeiros relacionados na mesma transação PostgreSQL ou por padrão transacional equivalente que assegure atomicidade. Pagamento parcial cria saldo a receber. Cancelamento gera estorno auditável.

### Financeiro, clientes, pagamentos e comprovantes

- Financeiro inclui despesas rápidas/completas, categorias, recorrência, vencimentos, pagamentos parciais/totais, anexos e histórico; contas a receber; caixa/bancos, transferências, conciliação, projeções e fechamento.
- Venda e financeiro compartilham documentos e eventos sem duplicar recebimentos ou despesas.
- Meios de pagamento: dinheiro, PIX, débito, crédito, transferência, fiado/crediário e voucher/outros. Uma venda pode ser rateada entre meios; cartão de crédito pode parcelar e ter taxas configuradas; recebimentos devem ser idempotentes.
- Clientes PF/PJ, cadastro rápido/completo, CPF/CNPJ, contatos, endereço, e-mail e histórico. Limite de crédito somente para usuários autorizados; dados pessoais protegidos por controle de acesso e LGPD.
- **A política de compartilhamento de clientes entre empresas segue pendente**; não modelar unicidade global ou por empresa até decisão. O desenho precisa comportar a opção aprovada sem exposição cruzada.
- Recibos simples/completos, impressão térmica/A4, PDF e compartilhamento por aplicativos. Comprovante comercial deve ser identificado como não fiscal; emissão fiscal terá especificação separada.

### Relatórios e exportações

- Relatórios rápidos e avançados: vendas, faturamento, recebimentos, lucro/margem, despesas, contas a pagar/receber, estoque, produtos mais vendidos e inadimplência.
- Telas e relatórios distinguem faturamento, valores recebidos e lucro. Filtros incluem empresa e período.
- Exportar/ imprimir em PDF, Excel e CSV. Todas as consultas e exportações respeitam empresa e permissões.

### Backup e proteção

- Backup automático periódico na nuvem e cópias manuais exportáveis; arquivos protegidos/criptografados, histórico de cópias, retenção configurável, restauração documentada e testes periódicos de restauração.
- Dados mantêm isolamento por empresa também em backup, restauração e exportação. Frequência, retenção, provedor e chaves de criptografia ainda dependem de definição técnica.

### Operação offline e atualizações

- Modo offline completo aprovado para principais funções, armazenamento local seguro, fila persistente, sincronização automática, retomada, idempotência e trilha de falhas; nenhuma venda confirmada localmente pode ser perdida.
- Modelo híbrido aprovado: vendas sincronizam automaticamente; alterações importantes de cadastro geram conflito para revisão por usuário autorizado; histórico de sincronização/conflitos fica disponível segundo permissão.
- Estoque offline usa reservas atribuídas centralmente a cada dispositivo. Venda offline consome somente reserva daquele dispositivo. Reservas não se sobrepõem; ao sincronizar, baixam o estoque central; divergências ficam registradas e não permitem saldo negativo. Reservas não usadas podem ser devolvidas/redistribuídas por operação segura.
- Atualização híbrida: correções críticas de segurança podem ser automáticas; funcionalidade nova requer autorização do proprietário, com descrição prévia. Manter histórico de versões e compatibilidade Web/Windows.

### Autenticação, segurança e auditoria

- Login por e-mail/senha, recuperação de senha, 2FA, bloqueio temporário após tentativas incorretas e encerramento de sessão inativa.
- Autorizar por usuário, empresa, permissão e estado de sessão. Dados e sessões locais exigem proteção reforçada offline.
- Auditar operações importantes: ator, empresa, data/hora, dispositivo, ação e valores anteriores/novos; incluindo vendas, cancelamentos, pagamentos, despesas, estoque, permissões e tentativas de acesso. Usuário comum não apaga auditoria.
- Aplicar privacidade, minimização, retenção e direitos de titulares conforme LGPD; detalhes legais e prazos devem ser validados com responsável jurídico.

## 15. Matriz consolidada de requisitos

Critérios abaixo são verificáveis em aceitação futura. Regras fiscais não são incluídas; qualquer requisito fiscal depende de planejamento separado.

| ID | Requisito | Prioridade | Critério de aceite |
|---|---|---:|---|
| GER-01 | Seleção e troca de empresa | P0 | Usuário vê apenas empresas associadas; trocar empresa atualiza contexto e consultas; acesso direto a outra empresa é negado. |
| IAM-01 | Conta proprietária e uso individual | P0 | Proprietário consegue criar/acessar sua empresa e operar sem convidar funcionários. |
| IAM-02 | Convites e vínculo a múltiplas empresas | P1 | Convite aceito associa o usuário somente às empresas indicadas; revogação encerra acesso correspondente. |
| IAM-03 | Permissões configuráveis por empresa | P0 | Permissão concedida em uma empresa não concede acesso noutra; backend bloqueia operação não autorizada. |
| IAM-04 | Login, recuperação, 2FA, bloqueio e expiração | P0 | Fluxos seguros funcionam; tentativas excedentes bloqueiam temporariamente; sessão inativa expira segundo política aprovada. |
| CAT-01 | Produtos simples e serviços | P1 | Criar/listar/editar/arquivar os dois tipos; serviço não baixa estoque automaticamente. |
| CAT-02 | Produto com variações | P1 | Cada variação pode ter SKU, barcode, preço, custo e estoque próprios; documentos preservam qual variação foi vendida. |
| CAT-03 | Política de custo por produto | P1 | Custo manual e médio ponderado são selecionáveis; recebimento atualiza somente o custo médio dos itens configurados assim. |
| CAT-04 | Política de preço por produto | P1 | Preço manual e margem desejada são selecionáveis; cálculo respeita fórmula e precisão aprovadas; preço histórico não muda retroativamente. |
| CAT-05 | Categorias e unidades | P1 | Catálogo filtra por categoria/unidade e valida as regras de conversão/precisão que forem aprovadas. |
| INV-01 | Um local inicial e expansão futura | P1 | Saldo inicial opera em local padrão por empresa; schema suporta adicionar outros locais sem misturar saldos. |
| INV-02 | Entrada, saída, ajuste e ledger | P1 | Movimentação confirmada é auditável, idempotente e imutável; correção gera reversão/compensação. |
| INV-03 | Bloqueio e concorrência de saldo | P0 | Sem saldo suficiente, venda é recusada; revalidação concorrente impede que duas vendas consumam o mesmo saldo. |
| INV-04 | Reserva offline por dispositivo | P0 | Reservas totais distribuídas não excedem saldo autorizável; dispositivo não vende acima da própria reserva; devolução exige reconciliação. |
| PUR-01 | Entrada rápida | P1 | Recebimento rápido cria entrada rastreável e atualiza estoque uma vez. |
| PUR-02 | Compra completa | P2 | Pedido, fornecedor, linhas, desconto, custo adicional, vencimentos e contas a pagar podem ser registrados; pedido sem recebimento não muda estoque. |
| PUR-03 | Recebimento de compra | P1 | Estoque só é atualizado na confirmação de quantidade recebida; recebimento parcial mantém saldo a receber/receber restante rastreável. |
| POS-01 | PDV rápido e completo | P1 | Venda registra produtos/variações/serviços, cliente conforme modo, observações e descontos permitidos. |
| POS-02 | Atomicidade da venda | P0 | Falha em estoque, venda ou parte financeira reverte toda a confirmação no PostgreSQL; repetição não duplica. |
| POS-03 | Snapshot da venda e cancelamento | P0 | Nome, variação, unidade, preço, custo, descontos e valores são preservados; cancelamento não apaga original e gera estornos. |
| PAY-01 | Pagamento dividido e métodos aprovados | P1 | Uma venda aceita múltiplos meios e reconcilia soma de pagamentos com total/saldo conforme regra aprovada. |
| PAY-02 | Crédito, parcelamento e taxas | P1 | Parcelas e taxas configuradas geram valores e vencimentos rastreáveis sem duplicar recebimento. |
| PAY-03 | Idempotência de recebimentos | P0 | Repetir requisição ou sincronização da mesma operação retorna resultado existente sem criar segunda baixa. |
| FIN-01 | Despesas e contas a pagar | P1 | Lançamento rápido/completo armazena categoria, recorrência, vencimento, anexos e histórico; pagamentos parcial/total atualizam saldo uma vez. |
| FIN-02 | Contas a receber e venda a prazo | P1 | Venda não quitada gera título(s) por parcelas; recebimentos parciais/totais preservam saldo e trilha. |
| FIN-03 | Caixa, bancos e conciliação | P2 | Entradas, saídas, transferências, conciliação, projeção e fechamento são auditáveis e não duplicam venda/recebimento. |
| CLI-01 | Cadastro de cliente PF/PJ | P1 | Cadastro rápido/completo armazena campos aprovados e valida formato; acesso a dado pessoal segue permissão. |
| CLI-02 | Crédito e limite | P1 | Somente usuário autorizado consulta/altera limite; tentativa não autorizada é negada e auditada. |
| CLI-03 | Escopo de clientes entre empresas | BLOQUEADOR | Antes de implementar persistência/API de clientes, decisão empresa-local vs. compartilhado deve ser aprovada e testada contra isolamento. |
| RCP-01 | Recibo comercial | P1 | Gera recibo simples/completo em PDF e impressão térmica/A4; informa claramente que não é documento fiscal. |
| RCP-02 | Compartilhamento | P2 | Usuário consegue compartilhar comprovante por integração suportada sem expor dado além do destinatário selecionado. |
| REP-01 | Relatórios essenciais | P1 | Vendas, faturamento, recebimentos, lucro/margem, despesas, pagar/receber, estoque, itens vendidos e inadimplência filtram empresa/período e respeitam acesso. |
| REP-02 | Métricas sem ambiguidade | P0 | Interface diferencia total vendido/faturado, recebido e lucro, com fórmulas documentadas. |
| REP-03 | Exportação e impressão | P2 | PDF/Excel/CSV e impressão respeitam filtros, autorização e isolamento tenant. |
| OFF-01 | Operação offline persistente | P0 | Após reinício e falha de rede, operações locais confirmadas permanecem na fila e sincronizam sem perda/duplicidade. |
| OFF-02 | Sincronização automática de vendas | P0 | Ao reconectar, vendas válidas com reserva são enviadas e aplicadas uma única vez; estado de sincronização é visível. |
| OFF-03 | Conflitos de cadastros | P1 | Edições conflitantes são identificadas e aguardam revisão por usuário autorizado; valores não são sobrescritos silenciosamente. |
| OFF-04 | Histórico e retomada | P0 | Falhas, tentativas, conflitos e retomadas ficam registrados e podem ser consultados por permissão. |
| DEV-01 | Registro e revogação de dispositivo | P0 | Reserva e dados locais são vinculados a dispositivo autenticado; revogação impede nova sincronização e exige política de recuperação. |
| BAK-01 | Backup automático em nuvem | P0 | Job periódico produz cópia íntegra protegida, com status e falhas observáveis. |
| BAK-02 | Exportação manual e histórico | P1 | Usuário autorizado gera cópia transferível protegida e consulta histórico conforme permissão. |
| BAK-03 | Retenção e restauração | P0 | Política de retenção aprovada é aplicada; restauração testada recupera dados e registra auditoria. |
| AUD-01 | Auditoria de ações relevantes | P0 | Evento inclui ator, empresa, dispositivo, timestamp, operação e diffs anteriores/novos quando aplicável; usuário comum não edita/apaga. |
| AUD-02 | Acesso à auditoria | P0 | Proprietário acessa auditoria integral da empresa; gerente só vê escopo autorizado; funcionário comum não vê trilha completa. |
| UPD-01 | Atualizações críticas | P0 | Correção classificada como crítica segue canal automático seguro, com versão e resultado registrados. |
| UPD-02 | Atualizações funcionais | P1 | Nova funcionalidade não é habilitada sem autorização do proprietário; descrição de mudanças é exibida previamente. |
| UPD-03 | Compatibilidade Web/Windows | P0 | Versões suportadas de frontend/API coexistem durante atualização conforme política publicada; atualização interrompida permite recuperação. |
| SEC-01 | Isolamento multiempresa e LGPD | P0 | Testes negativos cobrem endpoints, pesquisas, erros, relatórios, arquivos, backups e sincronização contra acesso cruzado. |

## 16. Modelo de domínio geral

Diagrama conceitual de planejamento (não é migration nem esquema implementado). As relações exatas, cardinalidades, nomes e retenção devem ser fechados em desenho técnico e threat modeling antes de schema definitivo.

```mermaid
erDiagram
    USERS ||--o{ COMPANY_MEMBERSHIPS : participa
    COMPANIES ||--o{ COMPANY_MEMBERSHIPS : possui
    COMPANY_MEMBERSHIPS ||--o{ MEMBERSHIP_PERMISSIONS : autoriza
    COMPANIES ||--o{ DEVICES : registra
    COMPANIES ||--o{ CUSTOMERS : escopo_pendente
    COMPANIES ||--o{ CATEGORIES : organiza
    CATEGORIES ||--o{ ITEMS : classifica
    ITEMS ||--o{ ITEM_VARIANTS : possui
    ITEM_VARIANTS ||--o{ STOCK_BALANCES : saldo
    DEVICES ||--o{ STOCK_RESERVATIONS : recebe
    ITEM_VARIANTS ||--o{ STOCK_RESERVATIONS : reserva
    COMPANIES ||--o{ PURCHASES : compra
    PURCHASES ||--o{ PURCHASE_LINES : contem
    PURCHASES ||--o{ PAYABLES : gera
    COMPANIES ||--o{ SALES : vende
    SALES ||--o{ SALE_LINES : contem
    SALES ||--o{ SALE_PAYMENTS : recebe
    SALES ||--o{ RECEIVABLES : pode_gerar
    SALE_PAYMENTS }o--|| PAYMENT_METHODS : usa
    COMPANIES ||--o{ EXPENSES : registra
    EXPENSES ||--o{ PAYABLES : pode_gerar
    COMPANIES ||--o{ FINANCIAL_ACCOUNTS : possui
    FINANCIAL_ACCOUNTS ||--o{ FINANCIAL_TRANSACTIONS : registra
    COMPANIES ||--o{ AUDIT_EVENTS : audita
    DEVICES ||--o{ SYNC_OPERATIONS : sincroniza
    COMPANIES ||--o{ BACKUP_RECORDS : protege
```

### Entidades gerais planejadas

| Domínio/entidade | Dados essenciais propostos | Integridade e observações |
|---|---|---|
| `users` | UUID, e-mail normalizado, hash de senha, estado, 2FA configurado, timestamps | E-mail de login único global ou por provedor precisa ser definido; nunca armazenar senha/segredo 2FA em claro. |
| `companies` | UUID, nomes, estado e configuração regional | Raiz de isolamento lógico; toda operação e recurso tenant-scoped carrega empresa validada. |
| `company_memberships` | user, company, estado do convite/vínculo, papel base | Unicidade por usuário+empresa; desativar vínculo deve revogar sessões/tokens e acesso offline segundo política. |
| `roles`, `permissions`, `membership_permissions` | permissões por domínio/ação com escopo da empresa | Alterações sempre auditadas; avaliar papéis padrão configuráveis sem fixar papel de negócio não aprovado. |
| `devices` | UUID, empresa, usuário/associação, identidade pública, estado, última sincronização e versão | Segredos em cofre seguro de dispositivo; não tratar fingerprint como autenticação suficiente. Revogação controlada. |
| `items`, `item_variants` | tipo, descrição, categoria, unidade e políticas; variante com SKU, barcode, custo/preço e estado | SKU/barcode e saldo podem residir por variante; consistência de variante sem estoque separado exige decisão de modelagem técnica. |
| `locations`, `stock_movements`, `stock_movement_lines`, `stock_balances` | local, ledger imutável, delta, custo unitário, origem e saldo projetado | Um local inicial; suportar mais locais; FKs tenant-safe, locking, idempotência e estorno. |
| `stock_reservations` | empresa, device, variante, local, quantidade total, consumida, liberada, estado, versão, validade | Alocação central atômica e exclusiva; quantidade restante nunca consumível por outro dispositivo até liberação confirmada. |
| `suppliers`, `purchases`, `purchase_lines`, `receipts` | fornecedor, pedido, snapshots dos itens, quantidades pedidas/recebidas, desconto e custos adicionais | Pedido não movimenta saldo; recebimento parcial gera ledger e contas a pagar conforme regra aprovada. |
| `sales`, `sale_lines`, `sale_payments` | status, cliente opcional, device, idempotency key, snapshots, pagamentos divididos e totais | Venda online confirmada e movimento de estoque na mesma transação; modo offline grava operação local pendente vinculada à reserva e sincroniza uma única vez. |
| `payment_methods`, `payment_fee_policies`, `installments` | meios aprovados, taxas e parcelas | Configuração por empresa; regras de repasse, antecipação e cálculo da taxa ainda precisam de detalhe. |
| `expenses`, `expense_categories`, `payables`, `receivables` | categoria, recorrência, vencimentos, saldo, parcelas e estado | Um documento financeiro originador não gera duplicatas ao sincronizar; alterações de estado registram eventos. |
| `financial_accounts`, `financial_transactions`, `reconciliations`, `cash_closings` | caixa/banco, lançamentos, transferência, conciliação e fechamento | Transferência é par de lançamentos atômicos; nunca tratar venda e seu recebimento como dois recebimentos independentes. |
| `customers`, `customer_contacts`, `customer_addresses` | PF/PJ, identificadores, contato, endereço e flags de crédito | Chave/escopo global ou por empresa é bloqueador pendente; criptografia, mascaramento e autorização conforme dado pessoal. |
| `receipts`, `attachments` | documento comercial, origem, formato, metadados e referência a arquivo | Não fiscal; não guardar arquivo sem controle de empresa, acesso, retenção e criptografia. Upload externo exige desenho de autorização. |
| `audit_events` | empresa, ator, dispositivo, ação, tipo/ID do recurso, instante, before/after, correlation ID | Append-only na aplicação e permissões de banco; integridade forte para auditoria; retenção e acesso separados. |
| `sync_operations`, `sync_conflicts`, `sync_cursors` | event ID/idempotency key, device, entidade, versão, estado, tentativas, erro e revisão | Operações reexecutáveis; vendas reservadas automatizam, dados cadastrais em conflito vão para revisão autorizada. |
| `backup_records` | empresa/escopo, provedor, período, checksum, versão, estado, retenção e restauração | Segredos/chaves ficam fora do banco; conteúdo protegido; evitar cópia cross-tenant indevida e auditar exportação/restauro. |
| `application_versions`, `release_approvals` | versão, tipo de atualização, descrição, criticidade e aprovação | Funcionalidade requer autorização do proprietário; atualização crítica automática exige política segura e auditável. |

### Integridade PostgreSQL transversal

- Chaves UUID; timestamps `TIMESTAMPTZ`; dinheiro `NUMERIC`; constraints no banco; FKs `ON DELETE RESTRICT` para história financeira, vendas, estoque e auditoria.
- Tabelas de negócio multiempresa usam `company_id`; vínculos usam chaves únicas/FKs compostas com empresa para inviabilizar referência cruzada. Consulta sempre filtra empresa autorizada.
- Saldo e reservas usam locking/atualização atômica, versão concorrente e chave idempotente. Testes de corrida são requisito, não otimização opcional.
- Migrations versionadas e aditivas na medida do possível; backup verificado antes de mudança operacional; nenhuma migração destrutiva sem aprovação e plano de recuperação.
- Auditoria não deve ser alterável por credenciais comuns de aplicação; projetar retenção, exportação e acesso antes de deploy.

## 17. Contratos e APIs gerais propostas

Prefixo planejado `/api/v1`; contratos finais dependem de desenho de arquitetura. Rotas sempre aplicam tenant autenticado e permissão da operação.

| Área | Rotas ilustrativas | Observações |
|---|---|---|
| Identidade | `POST /auth/login`, `/auth/refresh`, `/auth/password-recovery`, `/auth/2fa/*` | Rate limit, bloqueio, expiração e sessão segura; nunca confiar em empresa do body sem validar membership. |
| Empresas/usuários | `GET /companies`, `POST /companies/{id}/invites`, `GET/PATCH /companies/{id}/members/*` | Ações auditadas; troca de empresa atualiza token/contexto com autorização. |
| Catálogo | `/items`, `/items/{id}`, `/items/{id}/variants`, `/categories`, `/units` | Paginação; versionamento otimista; regras por item/variante. |
| Estoque | `/inventory/balances`, `/movements`, `/reservations`, `/devices/{id}/reservations/*` | Reserva atribuída/revogada por comando transacional idempotente; venda offline não publica saldo como autoridade central. |
| Compras | `/suppliers`, `/purchases`, `/purchases/{id}/receipts` | Somente recebimento efetivo movimenta estoque. |
| PDV/vendas | `/sales`, `/sales/{id}/confirm`, `/sales/{id}/cancel`, `/sales/{id}/payments` | Idempotência; online, transação atômica; offline, event ID, device e reserva verificados na sincronização. |
| Financeiro | `/expenses`, `/payables`, `/receivables`, `/financial-accounts`, `/transfers`, `/reconciliations`, `/closings` | Origem e vínculo financeiro explícitos; mutações auditadas. |
| Clientes | `/customers` e subrotas | **Não implementar antes da decisão de escopo multiempresa de clientes.** |
| Recibos | `/sales/{id}/receipts`, `/receipts/{id}/pdf` | Documento comercial rotulado como não fiscal; proteção de compartilhamento. |
| Relatórios | `/reports/{name}` e `/exports` | Tenant, período, permissão e limite de exportação no servidor. |
| Sincronização | `/sync/pull`, `/sync/push`, `/sync/status`, `/sync/conflicts/{id}/resolve` | Cursor versionado; confirmação por evento; conflitos de cadastro exigem revisão; estado observável. |
| Auditoria | `/audit-events` | Acesso por papel/permissão, filtros paginados e sem endpoint de edição/exclusão para usuários comuns. |
| Backup/updates | `/backups`, `/backups/{id}/restore` (admin protegido), `/releases`, `/releases/{id}/approve` | Fluxos privilegiados, confirmação/autorização adequadas, auditoria, status e recuperação. |

Respostas usarão erros padronizados e sem vazamento cross-tenant, limites de paginação e controles de concorrência. Downloads/exportações e comprovantes usarão autorização temporária/escopo restrito. Os exemplos são planejamento, não endpoints existentes.

## 18. Estratégia offline híbrida — requisito crítico

### Fluxo de reserva de estoque

1. Dispositivo autenticado solicita reserva de quantidades para itens/variações em empresa/local autorizados enquanto há conexão.
2. Servidor aloca atomicamente contra saldo central menos reservas já emitidas e compromissos online, com expiração/estado e registro de auditoria.
3. Reserva é vinculada a dispositivo específico; nenhuma cópia local pode consumir a mesma reserva em outro dispositivo.
4. Venda offline persiste localmente identificador global único, item/variação, snapshots, pagamentos pretendidos, usuário, timestamp local, contador sequencial e consumo da reserva. A assinatura/autenticidade e formato final dos eventos precisam de desenho de segurança.
5. Aplicação bloqueia consumo superior ao restante local autorizado; venda confirmada no dispositivo não é apagada por falha de upload.
6. Ao reconectar, sincronizador envia eventos idempotentes. Backend valida dispositivo, empresa, reserva, sequência, saldo/reserva e integridade; grava cada venda/movimento uma vez e responde com recibo de sincronização.
7. Somente após confirmação do servidor a reserva é marcada consumida no central e qualquer reserva restante pode ser liberada/devolvida. Redistribuição só ocorre após provar que dispositivo anterior não pode voltar a gastar aquele direito (revogação, reconciliação, expiração segura e/ou processo explícito aprovado).
8. Erro ou conflito preserva fila local, apresenta estado acionável e permite retomar sem recriar operação; auditoria registra tentativas e resultado.

### Conflitos, segurança e limites

- Vendas seguem caminho automático apenas se passaram pela reserva e validações. Evento sem reserva válida não pode criar saldo negativo; vai a erro de integridade/revisão, não a sincronização forçada.
- Alterações importantes de cadastro sincronizam com versão/base version; divergência gera conflito e fila de revisão por usuário autorizado, sem last-write-wins silencioso.
- Implementar outbox local transacional, event IDs estáveis, retries com backoff e deduplicação no servidor; definir limites de fila, armazenamento cheio, relógio incorreto e upgrade de schema local.
- Criptografar dados locais e backups locais, proteger chaves por mecanismo seguro de SO/Tauri e aplicar lock/expiração. Web no browser tem capacidades de proteção diferentes; matriz de capacidades e ameaça precisa ser aprovada sem enfraquecer requisito de mesma base de código.
- Definir revogação de dispositivo perdido, invalidação de reservas, conflito de licença/sessão, cópia de perfil e recuperação de chave. Estoque local é direito de consumo reservado, nunca fonte de verdade do saldo central.

## 19. Sequência oficial de implementação: F0–F10

Executar fase a fase; cada gate exige revisão dos artefatos e aprovação do responsável antes de iniciar a próxima fase. As fases são planejamento recomendado, não autorização de implementação agora.

| Fase | Entrega e dependências | Riscos principais | Critérios de aceite / gate |
|---|---|---|---|
| F0 — decisões técnicas e desenho detalhado | Converter requisitos de negócio já aprovados em desenho verificável; documentar alternativas técnicas, sequências, ameaça, limites Web/Windows, compatibilidade e itens que ainda exigem decisão do proprietário. Não reabrir reserva por device, operação offline completa, multiempresa, 2FA, backup automático ou demais requisitos aprovados. Depende de revisão técnica e respostas às pendências realmente bloqueadoras. | Misturar requisito aprovado com implementação escolhida cria arquitetura contraditória; assumir política de cliente, reserva perdida ou chaves pode expor dados/perder estoque. | Diagrama de arquitetura e fluxos; invariantes de reserva/sync; decisões técnicas aprovadas ou ADRs explicitamente pendentes; cliente multiempresa e regras financeiras/unidades com resposta; backup/auth/migrations com opção escolhida e threat model. **Gate:** aprovação do proprietário/responsável; nenhum schema ou funcionalidade é iniciado antes desse gate. |
| F1 — fundação de repositório e entrega | Estrutura Java/Spring Boot, PostgreSQL, migrations, configuração segura, contratos, lint/build/test pipeline, ambientes e política de versão; preservar React/Tauri compartilhados. Depende de F0 para padrões de API, schema e release. | Repositório atual é só frontend e README template; integração e pipeline inexistem. | Build reproduzível; ambiente local/teste; primeira migration não destrutiva; logs/erros/healthcheck; documentação; sem segredo no repositório. |
| F2 — identidade, empresa e autorização | Usuário, login, recovery, 2FA, bloqueio, timeout, empresa, membership, convites e permissões configuráveis; seleção/troca da empresa; auditoria inicial. Depende de F1 e decisões de token/sessão. | Tomada de conta, enumeração de empresa, permissão inconsistente, usuário multiempresa. | Testes de autorização por operação e de isolamento negativo; revogação de vínculo/sessão; proprietário solo e usuário em múltiplas empresas funcionam; trilha imutável para mudança de permissões. |
| F3 — catálogo e clientes (subfluxos separados) | Produtos, variações, serviços, categorias, unidades, custo/preço por política; clientes PF/PJ só depois da decisão CLI-03. Depende de F2, schema e regras de preço/custo. | Variante/SKU ambígua, erro de decimal, dado pessoal acessível ao tenant errado. | Critérios CAT-01 a CAT-05; validações no servidor e constraints; teste de isolamento. Clientes têm gate adicional de F0. |
| F4 — estoque central e compras | Local inicial, ledger, saldo concorrente, estorno, entrada rápida, fornecedor, pedido/recebimento e atualização do custo médio para produtos configurados com essa política. Depende de F3, unidades/conversões aprovadas e implementação do bloqueio de saldo/reserva. | Estoque duplicado/perdido, recebimento repetido, margem incorreta, corrida concorrente. | Sem saldo negativo em corrida; movimentos confirmados imutáveis; idempotência; compra só baixa/entra estoque na recepção; custo médio reconciliável; testes de reversão e recebimento parcial. |
| F5 — PDV e pagamentos | Venda rápida/completa, snapshots, pagamentos divididos, crédito/parcelas, taxas, contas a receber e recibo comercial. Depende de F2–F4, regras comerciais e desenho financeiro. | Confirmar venda sem estoque, duplicar pagamento, parcelas incorretas ou recibo confundido com fiscal. | Atomicidade end-to-end, revalidação de saldo, retry idempotente, cancelamento compensatório, cálculo reconciliado e recibo não fiscal. |
| F6 — despesas e tesouraria | Despesas, recorrência, pagar/receber, caixa/bancos, transferência, conciliação, projeção e fechamento. Depende de F5 para origens integradas e plano de contas/contas financeiras aprovado. | Lançamento duplicado, saldo caixa divergente, baixa sem conciliação. | Testes de pagamento parcial/total, repetição, transferência atômica, fechamento e origem única; métricas não duplicadas. |
| F7 — offline e reservas por dispositivo | Registro/revogação de device, armazenamento seguro, outbox, reservas exclusivas, operação offline, sincronização automática de venda, resolução de conflito de cadastro e histórico. Depende de F2–F5 e threat model; deve ser validado antes de declarar Tauri operacional. | Perda de venda, estoque gasto duas vezes, dispositivo perdido, fila corrompida, conflito de versão. | Teste prolongado sem rede/reinício, recuperação de falha, duplicação zero, venda dentro da reserva, tentativa acima da reserva bloqueada, revogação segura, reconciliação e conflito revisável; sem saldo negativo. |
| F8 — comprovantes, relatórios e exportação | Recibos simples/completos, térmico/A4/PDF/compartilhamento; relatórios rápidos/avançados e exportações. Depende de F5–F6, métricas aprovadas e segurança de arquivo. | Vazamento em exportação, lucro confundido com recebido, template de recibo interpretado como fiscal. | Totais conferem com ledger; rótulo comercial não fiscal; filtros/tenant aplicados em PDF/Excel/CSV/impressão; teste de acesso a arquivo. |
| F9 — backup, restauração e operação | Backup nuvem/manual, criptografia, retenção, catálogo de cópias, restore, testes periódicos, monitoramento e suporte. Depende de F1, classificação de dados, provedor/chaves e recuperação aprovada. | Backup criptografado sem chave, restauração tenant-cross, cópia não restaurável, exclusão prematura. | Restore drill documentado e medido; checagem de integridade; retenção aplicada; histórico/auditoria; RPO/RTO aprovados e cumpridos antes de produção. |
| F10 — atualização e hardening de produção | Canal crítico automático, aprovação de release funcional, versionamento, compatibilidade, LGPD, pentest/revisão e operação. Depende das fases operacionais, modelo de release e threat model. | Atualização quebrada, downgrade inseguro, autorização ampla, incidente de segurança. | Proprietário controla feature releases; crítica é rastreada e recuperável; compatibilidade Web/Windows provada; testes de segurança, restauração e suporte concluídos; checklist de release aprovado. |

### Dependências transversais obrigatórias

- Cada módulo novo inicia somente após a base de identidade/tenant e migrations estar pronta.
- PDV depende de cadastro de variante, saldo transacional e preço/custo policies; compras/recebimento alimentam custo e saldo; financeiro consome origem sem duplicar.
- Offline depende do fluxo online íntegro e idempotente, device identity, auditoria, reserva central e armazenamento local protegido; não inverter essa ordem.
- Relatórios dependem de definições consistentes de faturamento, recebimento, lucro e margem; backup/restore precisa existir antes de carga de produção.
- Web e Windows compartilham UI/contratos, mas devem ser testados separadamente em armazenamento, impressão, atualização e capacidade offline.

## 20. Riscos específicos e mitigação

| Risco | Impacto | Mitigação/controle proposto |
|---|---|---|
| Isolamento multiempresa incompleto em uma consulta, cache, export ou arquivo | Exposição de dados comerciais/pessoais | `company_id` e membership validados no backend, FKs tenant-safe, políticas RLS avaliadas, testes de IDOR e cross-tenant em todas as rotas e jobs. |
| Reservas offline duplicadas ou alocadas acima do saldo | Saldo negativo e venda sem mercadoria | Alocação central serializável/locking, quotas exclusivas por device, consumo monotônico, idempotência e não redistribuir até revogação/reconciliação segura. |
| Dispositivo perdido/revogado com vendas locais não sincronizadas | Perda operacional ou reserva bloqueada | Revogação com política de recuperação, cópia cifrada/retida, estado de reserva auditável e procedimento assistido sem reutilização prematura. |
| Repetição/falha parcial na sincronização | Duplicar venda, recebimento ou baixa | Outbox durável, event IDs, dedupe server-side, confirmação individual, retry retomável e transação por aggregate. |
| Conflito de edição entre dispositivos | Sobrescrita silenciosa de preço/cadastro | Versionamento otimista, baseline e revisão por usuário autorizado; proibir last-write-wins para campos de impacto. |
| Concorrência entre venda online e reserva offline | Mesmo saldo comprometido duas vezes | Saldo livre considera reservas ativas; transação de venda e de reserva usa a mesma disciplina de lock e invariantes. |
| Alteração de custo/preço e snapshot | Histórico e margem incorretos | Snapshot no documento e trilha de alteração; fórmula de margem/custo aprovada e precision testada. |
| Financeiro duplicado por origem em mais de um módulo | Saldos, caixa e relatórios incorretos | Ledger financeiro com origem canônica, chave idempotente e relações explícitas; não criar contas paralelas na sincronização. |
| Autenticação/2FA ou armazenamento local fraco | Acesso a empresa e dados offline por atacante | Threat model, cofres de SO, criptografia, expiração, revogação e revisão de dependências/segredos. |
| Auditoria alterável ou com excesso de dado pessoal | Perda de não repúdio ou risco LGPD | Append-only, acesso segregado, minimização, retenção definida, proteção de anexos e logs sem segredos. |
| Backup inexistente, incompleto ou sem chave de restauração | Indisponibilidade/perda definitiva | Retenção e provedor definidos, criptografia com gestão de chave, backup de metadados/chaves conforme política e restore drills. |
| Atualização crítica automática incompatível com cliente antigo | Interrupção ou inconsistência Web/Windows | Compatibilidade de API/schema por janela, rollout gradual, rollback/recovery, release notes e teste cruzado. |
| Clientes multiempresa ainda sem escopo | Vazamento ou duplicação de cadastro | Bloquear implementação de schema e API de clientes até decisão; manter fronteira de domínio sem assumir compartilhamento. |
| Fiscalização/documentos fiscais não planejados | Recibo confundido com nota e risco regulatório | Delimitar recibos comerciais como não fiscais; tratar emissão fiscal em projeto separado com contador/revisão legal. |

## 21. Pendências reais e bloqueadores

As decisões de funcionamento offline, reserva por dispositivo, múltiplas empresas, custo/preço, auditoria, backup automático e modelo de atualização já estão aprovadas como requisitos. Não devem ser reabertas como se fossem opcionais. A tecnologia e os parâmetros operacionais ainda precisam de desenho.

### Bloqueadores antes do desenho final de schema/API

1. **Escopo de clientes entre empresas:** clientes compartilhados globalmente, clonados por empresa ou com compartilhamento explícito. Bloqueia o schema e autorização de cliente.
2. **Unidades/conversões e catálogo de variações:** regras de quantidade, unidade base e tratamento de saldo de item pai quando há variantes. Bloqueia constraints finais do catálogo e estoque.
3. **Regras comerciais detalhadas:** fórmula exata para margem desejada, descontos, arredondamento, preço zero, composição de custo adicional e tratamento de devoluções. Bloqueia cálculo final de custo/preço e totals.
4. **Política operacional de reserva:** duração, capacidade por device, renovação, liberação, reconciliação de dispositivo perdido e procedimento de venda local antes de recuperar reserva. Bloqueia produção offline.
5. **Autenticação e credenciais de device:** método de sessão/refresh, recuperação 2FA, registro/revogação e modelo de armazenamento seguro disponível em Web e Windows. Bloqueia arquitetura de segurança offline.
6. **Parâmetros de backup:** provedor/região, frequência, retenção, RPO/RTO, gestão/recuperação de chaves e quem pode restaurar/exportar. Bloqueia implantação segura de backup em nuvem.
7. **Auditoria e LGPD:** retenção, acesso/exportação do titular, mascaramento, justificativa e prazos para dados pessoais/audit trail. Requer validação jurídica/operacional antes de produção.

### Decisões técnicas ainda não aprovadas

- Flyway ou Liquibase; estratégia de UUID; Spring Security/session/token; estratégia RLS vs. enforcement explícito + RLS; cliente HTTP e estratégia de API versioning.
- Banco local offline, criptografia/chaves, motor de fila/outbox, protocolo e resolução de schema local; Web e Tauri têm diferentes capacidades seguras.
- Provedor de backup/storage, região e gestão de chaves; canal de atualização Tauri e compatibilidade/rollback do frontend Web.
- Método contábil/fiscal, plano de contas, contas financeiras e fórmulas definitivas de lucro/margem. Emissão fiscal está explicitamente fora do módulo atual.
- Política de fornecedor, lotes/validade e rastreabilidade para segmentos como alimentos; política de anexos e antivírus/limites; RPO/RTO e observabilidade.

Pendências que não bloqueiam o início da documentação/arquitetura conceitual: lista de usuários piloto, categorias iniciais, paleta aprovada (já definida), escopo de produtos/serviços e o desenvolvimento da fundação técnica sem persistir ainda os domínios bloqueados.

## 22. Arquitetura de módulos e organização futura

### Frontend React + TypeScript compartilhado

```text
frontend/src/
  app/                 # roteamento, seleção da empresa, providers e feature gates
  shared/
    api/               # cliente/contratos, idempotência e erros
    auth/              # sessão, permissões e tenant ativo
    offline/           # outbox, estado de sincronização e conflitos
    components/        # componentes acessíveis, tabelas, formulários e impressão
  features/
    companies/         # seletor, membros e permissões
    catalog/ inventory/ purchasing/ sales/
    finance/ customers/ reports/ receipts/
    audit/ backups/ updates/
```

Usar DTOs de API (dinheiro/quantidade como decimal serializado), repositórios/serviços por feature e estado explícito online/offline/sync-pending/conflict. UI não substitui validação de servidor. Persistência local deve ser isolada em adaptador testável e não pode afirmar saldo central. Compartilhar a maior parte da UI e domínio visual Web/Windows; integrações de impressão, armazenamento e update são adaptadores de plataforma.

### Backend Java + Spring Boot modular monolith inicialmente

```text
backend/src/main/java/.../
  identity/ company/ authorization/
  catalog/ inventory/ purchasing/ sales/
  payments/ finance/ customers/ reports/ receipts/
  sync/ devices/ audit/ backups/ releases/
  shared/{security,tenancy,errors,events,config}
backend/src/main/resources/db/migration/
```

Manter boundaries por domínio e controllers finos. Casos de uso transacionais controlam permissões, versão/idempotência e eventos; persistência restringe tenant; jobs de sync/backup usam identidade e escopo explícitos. Eventos de domínio não devem provocar efeitos financeiros repetidos. Não decompor em serviços distribuídos sem autorização e evidência de necessidade.

## 23. Governança de implementação e validação

- Esta etapa entrega somente documentação. Cada fase subsequente deve ser autorizada e revisada separadamente antes de iniciar; não pular gate.
- Toda fase inclui testes unitários, integração PostgreSQL, autorização/cross-tenant, concorrência, idempotência e regressão dos fluxos prévios, proporcionais ao risco.
- Mudanças de schema requerem migration revisada, backup/rollback operacional e teste com cópia de dados antes de produção; não apagar ou reescrever histórico.
- Antes de declarar implementação concluída, registrar no próprio documento ou changelog o que foi realmente entregue, testes, ambiente e limitações, mantendo explícita a diferença entre requisito, implementação e aceitação.
- Atualização de identidade visual aprovada permanece as variáveis de marca Rosa `#ED0878`, Preto `#171717`, Branco `#FFFFFF` e Creme `#FFE7CC`; futuros módulos devem manter tokens compartilhados e acessibilidade.

## 24. F0 — desenho técnico de referência

**Estado:** desenho conceitual detalhado para revisão. Decisões de negócio aprovadas permanecem fixas. As recomendações tecnológicas nesta seção são opções justificadas, não escolhas já aprovadas pelo proprietário. F0 só pode ser considerado aprovado após os gates da seção 27.

### 24.1 Arquitetura comum Web e Windows

```mermaid
flowchart LR
    subgraph WEB[Web]
        WB[React + TypeScript]
        WI[Adaptador offline Web\nService Worker + IndexedDB]
        WB <--> WI
    end
    subgraph WIN[Windows]
        TA[Tauri shell]
        WR[React + TypeScript compartilhado]
        WI2[Adaptador offline Windows\nSQLite cifrado + cofre do SO]
        TA --> WR
        WR <--> WI2
    end
    WB -->|HTTPS API| API[Java + Spring Boot\nmonólito modular]
    WR -->|HTTPS API| API
    API --> PG[(PostgreSQL central)]
    API --> OBJ[(Armazenamento de backup cifrado)]
    API --> IDP[Serviço de identidade\nou módulo de autenticação]
```

- Web e Windows compartilham React, TypeScript, componentes, regras de formulário e contratos. Armazenamento, impressão, chaves e atualização ficam atrás de adaptadores de plataforma; isso preserva uma base funcional sem fingir que os ambientes têm as mesmas garantias locais.
- Spring Boot é um monólito modular por domínio, expõe API autenticada e é o único cliente do PostgreSQL. O frontend e o Tauri nunca recebem credenciais do banco.
- PostgreSQL central é autoridade de cadastro, saldos, reservas, lançamentos, permissões e auditoria. Cache/ledger local representa operação pendente e direitos offline previamente reservados; não substitui saldo central.
- Integração online de uma venda usa uma transação PostgreSQL para documento, baixa de estoque e obrigações/recebimentos originados. Para efeitos fora do banco (mensagens, arquivos, integrações), usar outbox e consumidores idempotentes; não prometer atomicidade distribuída.
- Toda operação é tenant-scoped no backend; tenant ativo vem de membership autenticada. `company_id` no payload não concede acesso.

### 24.2 Capacidades e diferenças offline por plataforma

| Capacidade | Web | Windows/Tauri | Consequência para o desenho |
|---|---|---|---|
| Shell e inicialização offline | Service Worker pode armazenar shell e assets; navegador deve ter carregado/instalado a aplicação antes da desconexão. | Binários/recursos do frontend são locais; atualização do app controla a versão distribuída. | Não pressupor que primeiro acesso Web ocorre offline. Versão de shell e schema local precisam ser compatíveis com a API. |
| Banco/fila local | IndexedDB é opção comum no browser; capacidade/evicção variam por browser, perfil e política do dispositivo. | SQLite local é opção adequada via camada Rust/Tauri; extensão de cifragem e proteção de chave requer escolha explícita. | Abstração `OfflineStore` comum em contrato lógico, implementações diferentes; fila persistente e recuperação após reinício obrigatórias. |
| Proteção de dados | WebCrypto e isolamento de origem ajudam, mas XSS/extensões/perfil comprometido podem acessar dados enquanto a sessão estiver aberta; armazenamento não tem proteção uniforme por máquina. | Pode integrar com cofre do sistema operacional e restringir comandos via IPC; usuário administrador ainda pode atacar o dispositivo. | Minimização e cifragem em repouso; Tauri não é automaticamente seguro; avaliar modelo de ameaça por plataforma. |
| Chaves | Chave não exportável do navegador não equivale a segredo fora do alcance de código da mesma origem durante o uso; sincronização de perfil pode ampliar cópia. | Chave de dados pode ser protegida por credential vault/DPAPI do Windows, mantendo segredo fora do banco local. | Não embutir chave estática no bundle; definir rotação, recuperação e comportamento em troca/reinstalação. |
| Revogação | A aplicação não consegue apagar instantaneamente dados já baixados de browser offline; revogação só é aplicada na próxima conexão. | Também não há revogação remota instantânea em máquina desconectada; a próxima reconexão pode bloquear sync e invalidar reservas futuras. | Reduzir escopo offline, proteger sessão, expirar autorização local, revogar centralmente e aceitar limite operacional explícito. |
| Impressão e arquivos | Download/PDF e diálogo de impressão dependem do browser e permissão do usuário. | Tauri pode oferecer impressão térmica/integração de SO via capability/plugin nativo. | Interface comum de recibo, adaptadores específicos; compartilhamento externo depende de app/OS disponível. |
| Disponibilidade local | Cache pode ser apagado/evicto, armazenamento do browser pode falhar ou quota pode acabar. | Arquivos locais persistem mais diretamente, mas disco pode falhar, app pode ser removido e perfil corrompido. | Mostrar espaço/estado, detectar escrita falha, pausar venda antes de confirmar localmente sem persistência durável, e exportar diagnóstico sem dados sensíveis. |

**Proposta de produto técnico:** fornecer as principais operações offline em ambos ambientes através do mesmo contrato lógico de comandos e sincronização; adaptar armazenamento e integrações ao ambiente. Para Web, iniciar offline apenas após shell/recursos e armazenamento local terem sido preparados. Para Windows, distribuir recursos com o app e usar persistência local cifrada com chave protegida pelo SO. Esta proposta precisa de teste em matriz de browsers/Windows e decisão sobre navegadores mínimos e política de dados em dispositivos compartilhados.

### 24.3 Identidade e ciclo de vida de dispositivo

Modelo conceitual de dados: `device_id` UUID aleatório; empresa; associação/usuário que registrou; plataforma e versão; chave pública/chave de prova; estado (`PENDING`, `ACTIVE`, `REVOKED`); datas de registro/última atividade/revogação; último cursor confirmado; capacidades e versão do schema local. Não usar serial de hardware, MAC ou fingerprint invasivo como único identificador. A credencial privada fica no cofre do SO ou armazenamento protegido escolhido; servidor armazena referência/chave pública e estado.

1. Usuário autenticado, com permissão, registra dispositivo e confirma nome legível e empresa. Servidor emite identidade/credencial limitada e auditada. Novo dispositivo não recebe reserva até ser autorizado segundo política da empresa.
2. Autenticação do dispositivo usa prova criptográfica/credencial vinculada ao device além da sessão do usuário; toda operação ainda identifica usuário efetivo, empresa e device.
3. Rotação renova credencial sem mudar o ID lógico; reinstalação/perda de chave exige revogar o device antigo e registrar novo. Não copiar reserva para o novo device automaticamente.
4. Revogação central bloqueia novas chamadas e sincronizações daquele dispositivo, impede novas reservas e atualiza auditoria. Quando o device está offline, o bloqueio não chega até reconectar; quotas já alocadas continuam potencialmente utilizáveis localmente conforme o limite temporal aprovado.
5. Reativação exige fluxo privilegiado auditado e nova credencial; não restaura automaticamente reservas antigas.

**Alternativas de prova de dispositivo:** (A) tokens bearer rotacionáveis, simples, mas exigem cofre e têm risco maior se exfiltrados; (B) chave assimétrica por dispositivo e prova de posse em cada sync, reduz reutilização de credencial copiada, mas exige gestão/rotação/recovery de chaves; (C) identidade de dispositivo emitida por MDM/empresa, forte em frota gerenciada, porém não serve automaticamente a pequenos negócios com PCs pessoais. **Proposta técnica para avaliação:** chave assimétrica por device guardada no SO em Windows e chave protegida por origem no browser, combinada com sessão de usuário e revogação central. O nível de suporte Web e a exigência de autorização do proprietário para dispositivos pessoais continuam pendentes.

### 24.4 Reserva exclusiva: estados, consumo e recuperação

Reserva pertence a `(empresa, local, variante, device)` e contém quantidade alocada, consumida, liberada, versão, origem, timestamps, limite operacional e estado. Invariante central: `alocada <= saldo central reservável` sob lock; `consumida + liberada <= alocada`; nenhuma unidade de reserva ativa pode ser atribuída a dois devices. Saldo livre para venda online exclui reservas ainda válidas.

Estados lógicos sugeridos: `REQUESTED → ACTIVE → PARTIALLY_CONSUMED → EXHAUSTED`; saída alternativa `ACTIVE/PARTIALLY_CONSUMED → RELEASE_PENDING → RELEASED`; `EXPIRED` e `REVOKED` bloqueiam novos consumos após ser possível provar fencing. O vocabulário final pode mudar, mas transições e invariantes devem ser mantidos.

1. **Criar:** dispositivo online envia quantidades; servidor valida permissão, saldo disponível, limites por produto/local/device e concorrência; grava reserva e evento de auditoria na mesma transação.
2. **Consumir online ou offline:** venda reduz a parcela disponível da reserva local e cria evento durable local. Não se pode editar/remover venda para “devolver” a quantidade: cancelamento cria evento compensatório e segue política de sincronização.
3. **Sincronizar:** servidor associa venda aos direitos reservados; confirma venda e consumo uma vez; sincroniza versão/quantidades restantes. Duplicatas devolvem ack original.
4. **Devolver voluntariamente:** device online sincroniza todas as operações pendentes, fecha a reserva e solicita liberação do restante; só então a quantidade retorna ao saldo livre e pode ser redistribuída.
5. **Expirar:** data de expiração sozinha não é prova de que device offline parou de vender. Para preservar “não perder vendas locais confirmadas” e “não duplicar estoque”, reserva expirada não deve ser realocada até o device comprovar fechamento/reconciliação ou um mecanismo de fencing seguro aprovado impedir consumo tardio. Se não for possível provar, manter quota bloqueada ou executar processo de recuperação aprovado; não inventar baixa automática.
6. **Perda/roubo:** revogar credencial, bloquear nova comunicação, preservar e revisar o estado central, e não redistribuir quota até resolver o risco de operação local tardia. Recuperação de vendas não sincronizadas exige recuperação assistida do device/cópia; registrar resultado e ajuste. A regra de janela/risco residual requer aprovação do proprietário.
7. **Devolução/estorno de venda offline:** evento compensatório sincroniza idempotentemente. Reposição só é feita após confirmação central; não aumenta quota local antiga automaticamente.

### 24.5 Sincronização idempotente de vendas e conflitos

Cada operação offline terá `event_id` UUID gerado uma vez, `device_id`, empresa, usuário, sequência monotônica local por device, chave de idempotência, tipo/schema version, timestamp local, referências de reserva, payload mínimo com snapshots e hash/checksum. Relógio local é informativo, não ordenação autoritativa. Servidor registra primeiro recebimento, resultado e versão central. Retentativas do mesmo event ID e hash retornam o mesmo resultado; mesmo ID com payload diferente é conflito de segurança e não é aplicado.

**Protocolo proposto:** (1) outbox local grava venda/evento e baixa quota local na mesma transação do armazenamento local; (2) worker envia lote ordenado com cursor, mas servidor processa cada aggregate com idempotência; (3) servidor autentica usuário/device, valida membership, versão, reserva, seq, limites e integridade; (4) uma transação central grava venda, linhas snapshot, movimento, lançamentos financeiros e recibo de ack, quando aplicável; (5) servidor devolve ack por event ID, estado e cursor; (6) cliente marca ack, avança cursor e não apaga histórico local até política de retenção/backup aprovada; (7) falha mantém evento em fila com retry/backoff e mensagem acionável.

**Conflitos de venda:** duplicata exata é idempotente; falta/reserva inválida, sequence rollback, device revogado ou conteúdo alterado não é forçado para o saldo. Vai para estado de erro/revisão privilegiada, mantém registro local e sinaliza que precisa de tratamento. A venda não é silently lost; porém não pode ser aceita como confirmada central se violar a reserva/integridade.

**Conflitos de cadastros:** cada aggregate carrega versão/base version. Sync envia patch ou snapshot com a versão de leitura. Se versão central divergir, persistir conflito com base, versão local e versão central; não aplicar last-write-wins. Usuário autorizado compara e escolhe aplicar local, manter central ou editar combinação, produzindo nova versão e audit event. Reservas/vendas referenciam snapshots estáveis mesmo que cadastro seja alterado depois.

### 24.6 Segurança e armazenamento local

- Persistir fila de saída, idempotency keys, reservas, snapshots necessários e cursor numa transação local; usar mecanismo de escrita que resista a encerramento abrupto e detectar corrupção/quota/disco cheio.
- **Web:** Service Worker para shell/cache versionado; IndexedDB para fila/estado local; WebCrypto e isolamento de origem para criptografia conforme capacidade do browser. Não cachear respostas sensíveis em cache HTTP compartilhado. CSP estrita, dependências limitadas, prevenção XSS e proteção contra service worker antigo. Não alegar proteção contra malware/admin local.
- **Windows/Tauri:** camada de comandos nativa com allowlist; UI não executa SQL nem acesso arbitrário ao filesystem; armazenamento local cifrado (SQLite com extensão cifrada ou cifragem de payload/campos, decisão técnica); chave protegida com mecanismo do Windows. Validar permissões Tauri, CSP, assinatura e atualização autenticada.
- Criptografia em trânsito TLS; em repouso local e backup conforme threat model. Criptografia não substitui controle de usuário logado, lock de tela, autorização, revogação ou minimização.
- Lock/logout limpa tokens de memória, bloqueia comandos e requer reautenticação; decidir retenção de outbox cifrada ao logout. Sessão expirada não apaga uma venda local já confirmada, mas impede novas ações privilegiadas até reautenticar.
- Dispositivo compartilhado exige isolamento de perfis/empresa e ocultação de dados de clientes; exportações, impressão e clipboard também são superfícies de vazamento.
- Restaurar banco local deve validar versão, assinatura/checksum, origem/device e duplicidade antes de inserir; backup local não pode restaurar reserva em outro device.

### 24.7 Autenticação e 2FA

Requisito aprovado: login e-mail/senha, recuperação, 2FA, bloqueio temporário após tentativas e expiração de sessão inativa. Escolha de protocolo/servidor segue pendente. Opções:

| Opção | Vantagens | Custos/riscos | Uso possível |
|---|---|---|---|
| A. Spring Security com identidade própria | Controle de dados, UX e tenant; integração direta com membership e política de bloqueio | Equipe passa a operar hashing, recuperação, verificação de e-mail, 2FA, sessão, abuso, segredo e suporte; maior superfície de segurança | Adequado se auto-hospedagem/controle local for requisito e houver capacidade contínua de segurança/operação. |
| B. Provedor OIDC gerenciado | Delegação de login/recuperação/2FA e controles operacionais; API valida tokens padrão | Custo/lock-in, disponibilidade externa, residência de dados, integração de usuários/membership e sessão offline ainda ficam no produto | Adequado se provedor/região e transferência de identificadores forem aprovados. |
| C. OIDC auto-hospedado | Protocolos padrão sem delegar identidade a SaaS | Operação de IdP, upgrades, backup e recuperação continua responsabilidade do projeto; integração offline ainda demanda sessão/cache local | Adequado se controle de infraestrutura próprio é requisito e houver operação preparada. |

**Padrões propostos para qualquer alternativa:** armazenar senha somente como hash resistente (Argon2id ou algoritmo aprovado/calibrado), credenciais nunca em logs; recuperação por token de uso único e prazo curto; 2FA TOTP como baseline interoperável ou passkeys/WebAuthn após avaliar Web/Tauri e recuperação; códigos de recuperação armazenados em hash; rate limit e resposta anti-enumeração; bloqueio progressivo temporário sem DoS fácil; sessão curta + refresh rotativo/revogável; cookie HttpOnly/Secure/SameSite na Web quando compatível, e token de refresh no cofre do SO no Tauri; access token curto em memória. 2FA é requisito para login interativo; decidir se obrigatório para todos ou perfis privilegiados e como recuperar conta/dispositivo é pendência de produto/segurança. Offline usa grant local limitado, autenticado por usuário+device, sem criar nova sessão privilegiada sem rede.

### 24.8 Migrations e evolução do PostgreSQL

| Opção | Vantagens | Custos/riscos |
|---|---|---|
| Flyway com SQL versionado | Migrations SQL explícitas, simples de revisar em PostgreSQL, controle claro de ordem e checksum | Convenções e scripts exigem disciplina; alterações aplicadas não devem ser editadas; rollback costuma ser nova migration compensatória. |
| Liquibase | Changelogs estruturados, formatos declarativos/SQL e recursos de diff | Abstração e configuração maiores; diff gerado pode ocultar SQL/impacto e ainda requer revisão. |
| SQL versionado próprio | Menos ferramenta | Reimplementar tracking, checksum, lock, ordenação e relatórios é risco desnecessário para ERP transacional. |

**Proposta técnica:** Flyway com migrations SQL PostgreSQL revisadas e versionadas, por ser explícito para constraints/índices e facilitar code review. Não é uma decisão aprovada; manter Flyway vs. Liquibase como decisão técnica pendente antes da F1. Regras obrigatórias independentemente da ferramenta: migration executada uma vez, checksum; schema change compatível em expansão; backup verificado; teste em PostgreSQL; migration longa/índice concorrente planejados; rollback por correção/forward-fix documentado; nunca editar migration já aplicada nem apagar histórico. Expansão em passos (adicionar coluna nullable/tabela, backfill idempotente, leitura compatível, cutover, remoção só após gate) para convivência Web/Windows e release anterior.

### 24.9 Backup, cifragem e restauração

**Camadas sugeridas:** (1) backup nativo contínuo/PITR do PostgreSQL operado pelo serviço; (2) snapshots periódicos cifrados para recuperação independente; (3) export manual lógico protegido que usuário autorizado baixa; (4) anexos/documentos em object storage com versionamento/retention e referências consistentes; (5) catálogo de backup com timestamp, escopo, versão, checksum, estado e teste de restauração. Não é aceitável confiar apenas em export manual ou apenas em cópia do disco.

**Alternativas de provedor (sem escolha):**

- PostgreSQL gerenciado + object storage do mesmo provedor: menor esforço operacional e integração de IAM/PITR, com dependência/lock-in e possível restrição regional/custo.
- PostgreSQL/object storage em nuvem independente: flexibilidade e portabilidade maiores, mas maior trabalho de operação, rede, IAM, monitoramento e consistência.
- Hospedagem própria com storage externo: controle de ambiente, mas equipe assume alta disponibilidade, patching, cópia off-site, monitoramento e teste de restore.

**Chaves:** envelope encryption: data encryption key por backup/objeto, protegida por KMS ou chave mestra. Opções: KMS gerenciado (rotação/ACL/auditoria com dependência do provedor); chave gerida pelo cliente (mais controle, responsabilidade de backup/offline e risco irreversível se perdida); passphrase de export manual derivada com KDF forte e compartilhada separadamente (portável, mas recuperação/suporte mais difícil). Chaves não ficam no mesmo arquivo do backup. Definir custodiante, recuperação de desastre, rotação, criptografia em trânsito/repouso e teste com chave restaurada.

**Restauração:** validar integridade/checksum e chave; restaurar inicialmente em ambiente isolado; compatibilidade de schema; executar invariantes/reconciliação de ledger e tenant; testar login/permits/arquivos; registrar ator/escopo; aprovar cutover; impedir que restore reenvie vendas antigas ou reconsuma reservas; pós-restore reconciliar dispositivos e invalidar/renovar credenciais conforme decisão. Export manual por empresa não pode incluir dados de outras empresas. Para backup de todo o PostgreSQL multi-tenant, restore seletivo por empresa pode exigir export/import lógico com relações e arquivos consistentes, não basta restaurar uma linha.

Frequência, retenção, provedor/região, orçamento, RPO/RTO, política de export manual, ownership de chaves e restauração total vs. tenant-selective são pendências de proprietário/negócio ou operação. Não iniciar backup em produção sem esses parâmetros e teste de restauração aprovado.

## 25. Decisões pendentes com alternativas justificadas

Os itens abaixo são decisões abertas; nenhuma alternativa é considerada aprovada nesta revisão. Recomendações técnicas não alteram decisões de negócio já aprovadas.

| Tema | Alternativas | Trade-offs e recomendação técnica para avaliação | Estado/quem decide |
|---|---|---|---|
| Escopo de clientes entre empresas | A. Cliente isolado por empresa; B. cadastro global visível a memberships; C. cliente global com vínculos explícitos por empresa e campos/consentimento compartilháveis | A maximiza isolamento, pode duplicar pessoas; B evita duplicação mas amplia exposição e conflitos; C controla compartilhamento mas aumenta modelo/UX. **Avaliação:** C permite opt-in explícito e minimização, mas A é simples e mais restritiva. | Pendente exclusivamente do proprietário; bloqueia schema/API de clientes. |
| Unidade e conversão | A. Sem conversões: unidade única por variante; B. fator fixo por unidade base; C. tabela versionada de conversão por item/embalagem e unidade | A reduz erro mas limita venda por caixa/fracionada; B simples para fatores universais; C suporta embalagens/casos variáveis com versionamento, mais complexidade de precisão e snapshots. **Avaliação:** começar A ou C restrita por item se casos de uso exigirem; não usar conversão implícita. | Proprietário confirma unidades e conversões necessárias; precisão/range pode ser detalhado tecnicamente depois. |
| Fórmula de margem e custo | A. Markup: venda = custo × (1 + percentual); B. Margem bruta: venda = custo / (1 - percentual); custo escolhido (manual/médio) e composição de custos | Os percentuais não são equivalentes. Custos adicionais/impostos/comissão mudam margem real. **Avaliação:** armazenar método e percentual configurado, custo snapshot; mostrar preview. Fórmula comercial deve ser nomeada claramente. | Fórmula, base de custo e tratamento de imposto/frete dependem do proprietário/contador. |
| Desconto e arredondamento | A. Desconto valor; B. percentual; ambos podem ser por linha ou venda; arredondar por linha vs. apenas total; moeda/escala e autorização | Desconto por linha dá auditabilidade, desconto total exige rateio para lucro/estoque. Arredondamento de linha pode divergir do total. **Avaliação:** usar decimal exato, guardar bruto/desconto/líquido, regra única e snapshot; teste com casos limite. | Regras e limites pertencem ao proprietário; impostos/fiscais exigem contador. |
| Reserva, expiração e device perdido | A. Reserva não expira nem libera até ack do dispositivo; B. lease temporal com fencing e prazo máximo de sync; C. reserva fixa com expiração, mas quota perdida fica bloqueada até recuperação manual | A preserva segurança e venda local, porém estoque pode ficar indisponível indefinidamente; B melhora disponibilidade, mas device desconectado com venda confirmada depois do vencimento pode criar conflito/perda; C é conservadora e custa disponibilidade. **Avaliação:** A/C são compatíveis com evitar dupla venda, salvo mecanismo de fencing forte testado. Não confiar apenas no relógio offline. | Proprietário precisa aceitar trade-off de disponibilidade vs. risco/recuperação; bloqueia liberar quota de device perdido. |
| Armazenamento local Web | A. IndexedDB com cifragem de payload via chave de origem/usuário; B. WebAuthn/credencial como desbloqueio de chave cifrada; C. não guardar dado sensível além da outbox mínima | A é compatível mas chave acessível ao app em runtime; B melhora desbloqueio mas recuperação/browser support variam; C reduz impacto de vazamento mas restringe offline e pode não cumprir escopo. **Avaliação:** A minimizado, CSP forte, lock e teste de XSS; avaliar B para chave. | Decisão técnica baseada em threat model e browsers suportados; proprietário aprova riscos de dispositivo pessoal/compartilhado. |
| Armazenamento local Windows | A. SQLite com extensão cifrada e chave Windows vault; B. SQLite padrão com cifragem de campos/payload + chave Windows vault; C. armazenamento seguro via serviço nativo controlado | A protege banco completo, dependência/driver e recovery mais complexos; B reduz integração mas pode deixar metadados/cópias sem cifragem; C demanda implementação e auditoria de IPC. **Avaliação:** A se driver/plugin compatível e manutenção aprovada; senão B com documentação de threat model. | Decisão técnica após prova de conceito e revisão de dependências; sem instalar nada nesta etapa. |
| Autenticação | A. Spring Security próprio; B. OIDC gerenciado; C. OIDC auto-hospedado | Ver seção 24.7. Gerenciado reduz operação, identidade própria aumenta controle e responsabilidade; todos requerem 2FA, membership tenant e sessão offline local. | Escolha de provedor/ownership depende do proprietário; protocolo e controles exigem aprovação técnica. |
| 2FA e recuperação | TOTP obrigatório para todos ou ao menos perfis privilegiados; WebAuthn/passkey; e-mail/SMS como recuperação (não necessariamente fator); códigos de recuperação | TOTP amplo e interoperável; passkey resistente a phishing mas recuperação e suporte multi-device requerem política; e-mail/SMS têm riscos e provedor/custo. | 2FA aprovada como capacidade. Obrigatoriedade por perfil, método, fallback e recuperação de conta são pendentes do proprietário. |
| Provedor/parâmetros backup | Gerenciado same-cloud; cloud independente; operação própria; PITR+snapshot+exports; RPO/RTO/retention | Gerenciado/PITR reduz operação; independente aumenta portabilidade/custo de integração; self-host exige on-call. Ver seção 24.9. | Provedor, região, orçamento, frequência, retenção, RPO/RTO e custodiante de chave dependem do proprietário/operador. |
| Ferramenta migrations | Flyway SQL; Liquibase changelog; SQL próprio | Ver seção 24.8. SQL próprio não é recomendado por recriar controle de versão/lock/checksum. | Flyway é recomendação técnica, não aprovada. Seleção pelo responsável técnico/proprietário antes da F1. |
| Fencing de dispositivos | Chave assimétrica e epochs/leases server-signed; tokens rotativos; MDM | Prova de posse e epochs ajudam revogação; token bearer é mais simples e copiável; MDM não atende todo pequeno negócio. | Decisão técnica após prova de conceito Web/Tauri; proprietário define política para device pessoal e nível de revogação. |

## 26. Diagramas dos fluxos críticos

### 26.1 Venda online atômica e venda offline reservada

```mermaid
sequenceDiagram
    actor U as Usuário
    participant C as Cliente React/Tauri
    participant S as Spring Boot
    participant DB as PostgreSQL
    participant R as Reserva central
    U->>C: Confirma venda
    alt Online
        C->>S: POST venda + Idempotency-Key
        S->>DB: BEGIN; autorizar tenant; lock saldo
        S->>DB: Revalidar saldo e preço/custo; gravar snapshots
        S->>DB: Gravar venda + estoque + financeiro
        S->>DB: COMMIT
        S-->>C: Ack estável (saleId, versão)
    else Offline
        C->>C: Validar sessão local e quota reservada
        C->>C: Transação local: evento único + snapshots + consumir quota
        C-->>U: Confirmada localmente / pendente de sync
        Note over C,R: Sem quota suficiente, bloquear a venda de item controlado
        C->>S: Reenviar eventId quando reconectar
        S->>DB: Validar device, membership, sequência e reserva
        S->>DB: Deduplicar e gravar venda + estoque + financeiro
        S-->>C: Ack idempotente e cursor
        C->>C: Marcar sincronizada sem apagar trilha local
    end
```

### 26.2 Ciclo de vida de reserva e perda de dispositivo

```mermaid
stateDiagram-v2
    [*] --> REQUESTED
    REQUESTED --> ACTIVE: servidor aloca sob lock
    ACTIVE --> PARTIALLY_CONSUMED: venda offline consome parte
    PARTIALLY_CONSUMED --> EXHAUSTED: quota usada
    ACTIVE --> RELEASE_PENDING: device solicita devolução online
    PARTIALLY_CONSUMED --> RELEASE_PENDING: sync pendente antes da devolução
    RELEASE_PENDING --> RELEASED: sync completo + ack do device
    ACTIVE --> REVOKED: revogação central
    PARTIALLY_CONSUMED --> REVOKED: revogação central
    ACTIVE --> EXPIRED: prazo atingido (não libera saldo automaticamente)
    PARTIALLY_CONSUMED --> EXPIRED: prazo atingido (não libera saldo automaticamente)
    EXPIRED --> RELEASED: somente após fencing/reconciliação aprovada
    REVOKED --> RELEASED: somente após recuperação/fechamento aprovado
    EXHAUSTED --> [*]
    RELEASED --> [*]
```

### 26.3 Conflito de cadastro entre dispositivos

```mermaid
sequenceDiagram
    participant A as Dispositivo A
    participant API as API/Spring Boot
    participant DB as PostgreSQL
    participant B as Dispositivo B
    A->>API: PATCH registro baseVersion=12
    API->>DB: versão 12 -> 13; auditar
    B->>API: PATCH registro baseVersion=12
    API->>DB: detectar versão central 13
    API-->>B: 409 + conflictId (não sobrescrever)
    B->>API: GET conflito (base/local/central)
    API-->>B: valores comparáveis
    B->>API: resolver com versão escolhida e permissão
    API->>DB: gravar versão 14 + before/after audit
    API-->>B: resolução confirmada
```

## 27. Critérios de aceite da F0 e condições para F1

### Aceite da F0

- Documento mantém a arquitetura React + TypeScript + Spring Boot + PostgreSQL + Tauri; nenhuma tecnologia substituta é introduzida.
- 48 requisitos e identificadores da matriz permanecem inalterados; critérios de aceite e prioridades continuam legíveis.
- Apenas F0–F10 aparece como sequência oficial. Material antigo está rotulado como histórico e não apresenta segunda lista de fases.
- Decisões aprovadas estão separadas de propostas técnicas e de decisões do proprietário ainda pendentes.
- Diagramas cobrem arquitetura Web/Windows, confirmação de venda, reserva offline e conflito de cadastro.
- Contrato de device, autenticação, quota de estoque, estados de reserva, sync idempotente, conflito, storage local, migrations e backup/restore possuem fluxos e invariantes verificáveis.
- Alternativas para todos os temas exigidos são comparadas com benefícios/custos; recomendação não é apresentada como aprovação.
- F0 registra os bloqueadores de cliente multiempresa, regras de unidade/preço, reserva/device perdido, storage/auth e backup; nenhum é silenciosamente escolhido.
- Existe lista de evidências/aprovações que precisam ser obtidas, com responsável e resultado rastreável.
- Não houve alteração de código, criação de banco/migration, instalação de dependência, troca de branch ou commit.

### Gate de autorização da F1

F1 só começa após autorização explícita do proprietário e aprovação do responsável técnico para:

1. Decisão sobre escopo multiempresa de clientes (mesmo que o módulo de cliente seja postergado, o desenho de tenant precisa de uma regra segura de referência).
2. Perfil offline alvo da Web e Windows, browsers/versões Windows suportados e limites aceitos de armazenamento/revogação.
3. Estratégia de identidade/protocolo, recuperação de 2FA, sessão, credencial e revogação de devices.
4. Política de expiração/liberação de reserva e processo para dispositivo perdido, incluindo risco residual aceito.
5. Alternativas técnicas escolhidas para storage local e migrations, com prova de conceito/plano de validação sem colocar dados reais em risco.
6. Provedor/região, retenção, frequência, RPO/RTO, proteção/recuperação de chaves e escopo de restore de backups.
7. Política de auditoria/LGPD e retenção, além de estratégia de releases compatíveis Web/Windows.
8. Definições mínimas de unidade/conversão, margem/desconto/arredondamento necessárias para o schema inicial; revisão contábil/jurídica de qualquer regra financeira/fiscal pertinente.

F1 pode preparar repositório, pipeline e base técnica somente no escopo expressamente autorizado, mas não deve cristalizar schema/API para decisões pendentes nem habilitar operações financeiras/estoque com defaults inventados. Esta revisão encerra na F0; **F1 não foi iniciada e aguardará autorização do proprietário**.

