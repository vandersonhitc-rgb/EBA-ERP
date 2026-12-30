# EBA ERP

Sistema de gestão empresarial da EBA Print & Tech.

## Objetivo

Construir um ERP modular para organizar as atividades administrativas e comerciais da empresa, incluindo produtos, clientes, fornecedores, compras, vendas, estoque e financeiro.

## Tecnologias

### Frontend
- React 19
- TypeScript
- Vite
- React Router

### Backend
- Java 25
- Spring Boot 4.2
- Maven
- PostgreSQL 19
- Flyway

## Estrutura

- backend: API REST e persistência.
- frontend: interface do sistema.
- postman: recursos de testes da API.

## Execução

### Frontend

Na pasta frontend:

    npm ci
    npm run dev

### Backend

Na pasta backend:

    .\mvnw.cmd spring-boot:run

Consulte backend/README.md para configurar o ambiente.

## Situação atual

O projeto está em fase de fundação técnica.

- Estrutura inicial do frontend e backend criada.
- PostgreSQL configurado.
- Migration inicial criada.
- Testes iniciais do backend aprovados.
- Build e lint do frontend aprovados.
- Integração frontend/backend ainda pendente.
- Autenticação e autorização ainda pendentes.
- Persistência operacional no banco ainda pendente.

IMPORTANTE: os módulos operacionais do frontend ainda utilizam localStorage. O sistema não está pronto para operação empresarial real.

## Etapas de desenvolvimento

1. F0 - Decisões técnicas.
2. F1 - Fundação e entrega.
3. F2 - Identidade, empresas e autorização.
4. F3 - Produtos, serviços e clientes.
5. F4 - Estoque e compras.
6. F5 - Vendas e pagamentos.

## Segurança

- Não versionar arquivos .env com credenciais.
- Utilizar .env.example como modelo.
- Não expor endpoints sem autenticação e autorização.

## Projeto

EBA Print & Tech

Repositório:
https://github.com/vandersonhitc-rgb/EBA-ERP
