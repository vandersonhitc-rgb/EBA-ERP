package br.com.ebaprint.erp.companies.api.dto;

import br.com.ebaprint.erp.companies.domain.CompanyMembership;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record MembershipResponse(
        UUID companyId,
        UUID userId,
        String roleCode,
        String status,
        List<String> permissionCodes,
        Instant createdAt,
        Instant updatedAt) {
    public static MembershipResponse from(CompanyMembership membership) {
        return new MembershipResponse(membership.companyId(), membership.userId(), membership.roleCode(), membership.status(),
                membership.permissionCodes(), membership.createdAt(), membership.updatedAt());
    }
}
