CREATE TABLE companies (
    id UUID PRIMARY KEY,
    legal_name VARCHAR(160) NOT NULL,
    trade_name VARCHAR(160),
    status VARCHAR(16) NOT NULL DEFAULT 'ACTIVE',
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL,
    CONSTRAINT ck_companies_legal_name_not_blank CHECK (length(btrim(legal_name)) > 0),
    CONSTRAINT ck_companies_status CHECK (status IN ('ACTIVE', 'INACTIVE'))
);

CREATE INDEX ix_companies_status ON companies (status);

CREATE TABLE users (
    id UUID PRIMARY KEY,
    display_name VARCHAR(120) NOT NULL,
    email VARCHAR(254) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL,
    CONSTRAINT ck_users_display_name_not_blank CHECK (length(btrim(display_name)) > 0),
    CONSTRAINT ck_users_email_normalized CHECK (email = lower(btrim(email)))
);

CREATE UNIQUE INDEX uq_users_email_normalized ON users (lower(btrim(email)));

CREATE TABLE company_memberships (
    company_id UUID NOT NULL,
    user_id UUID NOT NULL,
    role_code VARCHAR(24) NOT NULL,
    status VARCHAR(16) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL,
    CONSTRAINT pk_company_memberships PRIMARY KEY (company_id, user_id),
    CONSTRAINT fk_company_memberships_company FOREIGN KEY (company_id)
        REFERENCES companies (id) ON DELETE RESTRICT,
    CONSTRAINT fk_company_memberships_user FOREIGN KEY (user_id)
        REFERENCES users (id) ON DELETE RESTRICT,
    CONSTRAINT ck_company_memberships_role CHECK (role_code IN ('OWNER', 'MEMBER')),
    CONSTRAINT ck_company_memberships_status CHECK (status IN ('INVITED', 'ACTIVE', 'REVOKED')),
    CONSTRAINT ck_company_memberships_owner_active CHECK (role_code <> 'OWNER' OR status = 'ACTIVE')
);

CREATE INDEX ix_company_memberships_user_status ON company_memberships (user_id, status);
CREATE UNIQUE INDEX uq_company_memberships_one_owner
    ON company_memberships (company_id)
    WHERE role_code = 'OWNER';

CREATE TABLE company_membership_permissions (
    company_id UUID NOT NULL,
    user_id UUID NOT NULL,
    permission_code VARCHAR(100) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    CONSTRAINT pk_company_membership_permissions PRIMARY KEY (company_id, user_id, permission_code),
    CONSTRAINT fk_company_membership_permissions_membership FOREIGN KEY (company_id, user_id)
        REFERENCES company_memberships (company_id, user_id) ON DELETE RESTRICT,
    CONSTRAINT ck_company_membership_permissions_code_format
        CHECK (permission_code ~ '^[a-z][a-z0-9._-]{1,99}$')
);

CREATE INDEX ix_company_membership_permissions_user
    ON company_membership_permissions (user_id, company_id);
