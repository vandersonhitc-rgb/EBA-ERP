package br.com.ebaprint.erp.companies.domain;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record CompanyMembership(
        UUID companyId,
        UUID userId,
        String roleCode,
        String status,
        List<String> permissionCodes,
        Instant createdAt,
        Instant updatedAt) {
}
