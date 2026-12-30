package br.com.ebaprint.erp.companies.api.dto;

import br.com.ebaprint.erp.companies.domain.Company;
import java.time.Instant;
import java.util.UUID;

public record CompanyResponse(UUID id, String legalName, String tradeName, String status, Instant createdAt, Instant updatedAt) {
    public static CompanyResponse from(Company company) {
        return new CompanyResponse(company.id(), company.legalName(), company.tradeName(), company.status(), company.createdAt(), company.updatedAt());
    }
}
