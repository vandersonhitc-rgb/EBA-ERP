package br.com.ebaprint.erp.companies.application;

import br.com.ebaprint.erp.companies.api.dto.MembershipStatus;
import br.com.ebaprint.erp.companies.domain.Company;
import br.com.ebaprint.erp.companies.domain.CompanyMembership;
import br.com.ebaprint.erp.companies.persistence.CompanyMembershipRepository;
import br.com.ebaprint.erp.companies.persistence.CompanyRepository;
import br.com.ebaprint.erp.shared.api.ApiException;
import br.com.ebaprint.erp.users.domain.UserAccount;
import br.com.ebaprint.erp.users.persistence.UserRepository;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class CompanyServiceTest {

    private CompanyRepository companies;
    private CompanyMembershipRepository memberships;
    private UserRepository users;
    private CompanyService service;

    @BeforeEach
    void setUp() {
        companies = mock(CompanyRepository.class);
        memberships = mock(CompanyMembershipRepository.class);
        users = mock(UserRepository.class);
        service = new CompanyService(companies, memberships, users);
    }

    @Test
    void createsCompanyAndActiveOwnerMembershipTogether() {
        UUID ownerId = UUID.randomUUID();
        Instant now = Instant.parse("2026-12-01T00:00:00Z");
        when(users.findById(ownerId)).thenReturn(Optional.of(new UserAccount(ownerId, "Ana", "ana@example.com", now, now)));
        when(companies.insert(any(Company.class))).thenAnswer(invocation -> invocation.getArgument(0));
        when(memberships.insert(any(UUID.class), eq(ownerId), eq("OWNER"), eq("ACTIVE"), any(Timestamp.class)))
                .thenAnswer(invocation -> {
                    UUID companyId = invocation.getArgument(0);
                    Timestamp timestamp = invocation.getArgument(4);
                    return new CompanyMembership(companyId, ownerId, "OWNER", "ACTIVE", List.of(), timestamp.toInstant(), timestamp.toInstant());
                });

        CompanyService.CompanyAccess created = service.create("  EBA   Comércio  ", " EBA ", ownerId);

        assertEquals("EBA Comércio", created.company().legalName());
        assertEquals("EBA", created.company().tradeName());
        assertEquals("OWNER", created.membership().roleCode());
        assertEquals("ACTIVE", created.membership().status());
        assertEquals(created.company().id(), created.membership().companyId());
        verify(companies).insert(created.company());
        verify(memberships).insert(eq(created.company().id()), eq(ownerId), eq("OWNER"), eq("ACTIVE"), any(Timestamp.class));
    }

    @Test
    void doesNotCreateCompanyWhenOwnerDoesNotExist() {
        UUID ownerId = UUID.randomUUID();
        when(users.findById(ownerId)).thenReturn(Optional.empty());

        ApiException error = assertThrows(ApiException.class, () -> service.create("Empresa", null, ownerId));

        assertEquals(404, error.getStatus().value());
        verify(companies, never()).insert(any(Company.class));
        verify(memberships, never()).insert(any(UUID.class), any(UUID.class), any(), any(), any());
    }

    @Test
    void invitationsStartPendingAndUseMemberRole() {
        UUID companyId = UUID.randomUUID();
        UUID userId = UUID.randomUUID();
        Instant now = Instant.parse("2026-12-01T00:00:00Z");
        when(companies.findById(companyId)).thenReturn(Optional.of(new Company(companyId, "EBA", null, "ACTIVE", now, now)));
        when(users.findById(userId)).thenReturn(Optional.of(new UserAccount(userId, "Bia", "bia@example.com", now, now)));
        when(memberships.insert(eq(companyId), eq(userId), eq("MEMBER"), eq("INVITED"), any(Timestamp.class)))
                .thenAnswer(invocation -> {
                    Timestamp timestamp = invocation.getArgument(4);
                    return new CompanyMembership(companyId, userId, "MEMBER", "INVITED", List.of(), timestamp.toInstant(), timestamp.toInstant());
                });

        CompanyMembership invitation = service.invite(companyId, userId);

        assertEquals("MEMBER", invitation.roleCode());
        assertEquals("INVITED", invitation.status());
    }

    @Test
    void storesArbitraryPermissionCodesWithoutDefiningBusinessPermissions() {
        UUID companyId = UUID.randomUUID();
        UUID userId = UUID.randomUUID();
        Instant now = Instant.parse("2026-12-01T00:00:00Z");
        CompanyMembership member = new CompanyMembership(companyId, userId, "MEMBER", "ACTIVE", List.of(), now, now);
        CompanyMembership updated = new CompanyMembership(companyId, userId, "MEMBER", "ACTIVE", List.of("catalog.read", "sales.create"), now, now);
        when(memberships.findById(companyId, userId)).thenReturn(Optional.of(member), Optional.of(updated));

        CompanyMembership result = service.updatePermissions(companyId, userId, List.of("sales.create", "catalog.read"));

        assertEquals(List.of("catalog.read", "sales.create"), result.permissionCodes());
        verify(memberships).replacePermissionCodes(eq(companyId), eq(userId), eq(List.of("sales.create", "catalog.read")), any(Timestamp.class));
    }

    @Test
    void rejectsDuplicatePermissionCodesBeforeWriting() {
        UUID companyId = UUID.randomUUID();
        UUID userId = UUID.randomUUID();
        Instant now = Instant.now();
        when(memberships.findById(companyId, userId)).thenReturn(Optional.of(
                new CompanyMembership(companyId, userId, "MEMBER", "ACTIVE", List.of(), now, now)));

        ApiException error = assertThrows(ApiException.class,
                () -> service.updatePermissions(companyId, userId, List.of("sales.read", "sales.read")));

        assertEquals("DUPLICATE_PERMISSION_CODE", error.getCode());
        verify(memberships, never()).replacePermissionCodes(any(UUID.class), any(UUID.class), any(), any(Timestamp.class));
    }

    @Test
    void doesNotAllowChangingTheOwnerMembershipStatus() {
        UUID companyId = UUID.randomUUID();
        UUID ownerId = UUID.randomUUID();
        Instant now = Instant.now();
        when(memberships.findById(companyId, ownerId)).thenReturn(Optional.of(
                new CompanyMembership(companyId, ownerId, "OWNER", "ACTIVE", List.of(), now, now)));

        ApiException error = assertThrows(ApiException.class,
                () -> service.updateMembershipStatus(companyId, ownerId, MembershipStatus.REVOKED));

        assertEquals("OWNER_MEMBERSHIP_IMMUTABLE", error.getCode());
        verify(memberships, never()).updateStatus(any(UUID.class), any(UUID.class), any(), any(Timestamp.class));
    }
}
