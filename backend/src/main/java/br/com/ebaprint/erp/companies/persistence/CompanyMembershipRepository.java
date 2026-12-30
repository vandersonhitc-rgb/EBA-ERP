package br.com.ebaprint.erp.companies.persistence;

import br.com.ebaprint.erp.companies.domain.CompanyMembership;
import java.sql.Timestamp;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
public class CompanyMembershipRepository {

    private final JdbcTemplate jdbcTemplate;

    public CompanyMembershipRepository(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    public CompanyMembership insert(UUID companyId, UUID userId, String role, String status, Timestamp now) {
        jdbcTemplate.update("""
                INSERT INTO company_memberships (company_id, user_id, role_code, status, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?)
                """, companyId, userId, role, status, now, now);
        return new CompanyMembership(companyId, userId, role, status, List.of(), now.toInstant(), now.toInstant());
    }

    public Optional<CompanyMembership> findById(UUID companyId, UUID userId) {
        List<CompanyMembership> memberships = jdbcTemplate.query("""
                SELECT company_id, user_id, role_code, status, created_at, updated_at
                FROM company_memberships WHERE company_id = ? AND user_id = ?
                """, (result, rowNumber) -> new CompanyMembership(
                result.getObject("company_id", UUID.class), result.getObject("user_id", UUID.class),
                result.getString("role_code"), result.getString("status"),
                List.of(),
                result.getTimestamp("created_at").toInstant(), result.getTimestamp("updated_at").toInstant()),
                companyId, userId);
        return memberships.stream().findFirst().map(this::withPermissions);
    }

    public List<CompanyMembership> findByUserId(UUID userId) {
        return jdbcTemplate.query("""
                SELECT company_id, user_id, role_code, status, created_at, updated_at
                FROM company_memberships WHERE user_id = ? ORDER BY created_at, company_id
                """, (result, rowNumber) -> {
            UUID companyId = result.getObject("company_id", UUID.class);
            UUID membershipUserId = result.getObject("user_id", UUID.class);
            return new CompanyMembership(companyId, membershipUserId, result.getString("role_code"),
                    result.getString("status"), List.of(),
                    result.getTimestamp("created_at").toInstant(), result.getTimestamp("updated_at").toInstant());
        }, userId).stream().map(this::withPermissions).toList();
    }

    public List<CompanyMembership> findByCompanyId(UUID companyId) {
        return jdbcTemplate.query("""
                SELECT company_id, user_id, role_code, status, created_at, updated_at
                FROM company_memberships WHERE company_id = ? ORDER BY created_at, user_id
                """, (result, rowNumber) -> {
            UUID memberCompanyId = result.getObject("company_id", UUID.class);
            UUID userId = result.getObject("user_id", UUID.class);
            return new CompanyMembership(memberCompanyId, userId, result.getString("role_code"),
                    result.getString("status"), List.of(),
                    result.getTimestamp("created_at").toInstant(), result.getTimestamp("updated_at").toInstant());
        }, companyId).stream().map(this::withPermissions).toList();
    }

    public boolean updateStatus(UUID companyId, UUID userId, String status, Timestamp updatedAt) {
        return jdbcTemplate.update("""
                UPDATE company_memberships SET status = ?, updated_at = ?
                WHERE company_id = ? AND user_id = ? AND role_code = 'MEMBER'
                """, status, updatedAt, companyId, userId) == 1;
    }

    public void replacePermissionCodes(UUID companyId, UUID userId, List<String> codes, Timestamp now) {
        jdbcTemplate.update("DELETE FROM company_membership_permissions WHERE company_id = ? AND user_id = ?", companyId, userId);
        if (codes.isEmpty()) {
            return;
        }
        jdbcTemplate.batchUpdate("""
                INSERT INTO company_membership_permissions (company_id, user_id, permission_code, created_at)
                VALUES (?, ?, ?, ?)
                """, codes, codes.size(), (statement, code) -> {
            statement.setObject(1, companyId);
            statement.setObject(2, userId);
            statement.setString(3, code);
            statement.setTimestamp(4, now);
        });
    }

    private List<String> findPermissionCodes(UUID companyId, UUID userId) {
        return jdbcTemplate.queryForList("""
                SELECT permission_code FROM company_membership_permissions
                WHERE company_id = ? AND user_id = ? ORDER BY permission_code
                """, String.class, companyId, userId);
    }

    private CompanyMembership withPermissions(CompanyMembership membership) {
        return new CompanyMembership(membership.companyId(), membership.userId(), membership.roleCode(), membership.status(),
                findPermissionCodes(membership.companyId(), membership.userId()), membership.createdAt(), membership.updatedAt());
    }
}
