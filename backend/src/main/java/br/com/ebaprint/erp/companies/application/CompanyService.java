package br.com.ebaprint.erp.companies.application;

import br.com.ebaprint.erp.companies.api.dto.CompanyStatus;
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
import java.util.Locale;
import java.util.UUID;
import java.util.regex.Pattern;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class CompanyService {

    private static final Pattern PERMISSION_CODE = Pattern.compile("[a-z][a-z0-9._-]{1,99}");

    private final CompanyRepository companyRepository;
    private final CompanyMembershipRepository membershipRepository;
    private final UserRepository userRepository;

    public CompanyService(CompanyRepository companyRepository,
                          CompanyMembershipRepository membershipRepository,
                          UserRepository userRepository) {
        this.companyRepository = companyRepository;
        this.membershipRepository = membershipRepository;
        this.userRepository = userRepository;
    }

    @Transactional
    public CompanyAccess create(String legalName, String tradeName, UUID ownerUserId) {
        UserAccount owner = userRepository.findById(ownerUserId)
                .orElseThrow(() -> ApiException.notFound("Usuário proprietário"));
        Instant now = Instant.now();
        Company company = new Company(UUID.randomUUID(), clean(legalName), cleanOptional(tradeName), "ACTIVE", now, now);
        companyRepository.insert(company);
        CompanyMembership membership = membershipRepository.insert(company.id(), owner.id(), "OWNER", "ACTIVE", Timestamp.from(now));
        return new CompanyAccess(company, new CompanyMembership(membership.companyId(), membership.userId(), membership.roleCode(), membership.status(),
                membership.permissionCodes(), membership.createdAt(), membership.updatedAt()));
    }

    @Transactional(readOnly = true)
    public Company get(UUID companyId) {
        return companyRepository.findById(companyId).orElseThrow(() -> ApiException.notFound("Empresa"));
    }

    @Transactional
    public Company update(UUID companyId, String legalName, String tradeName, CompanyStatus status) {
        Company existing = get(companyId);
        Company updated = new Company(existing.id(), clean(legalName), cleanOptional(tradeName), status.name(),
                existing.createdAt(), Instant.now());
        if (!companyRepository.update(updated)) {
            throw ApiException.notFound("Empresa");
        }
        return updated;
    }

    @Transactional(readOnly = true)
    public List<CompanyAccess> companiesForUser(UUID userId) {
        if (userRepository.findById(userId).isEmpty()) {
            throw ApiException.notFound("Usuário");
        }
        return membershipRepository.findByUserId(userId).stream()
                .map(membership -> new CompanyAccess(get(membership.companyId()), membership))
                .toList();
    }

    @Transactional(readOnly = true)
    public List<MembershipAccess> membershipsForCompany(UUID companyId) {
        Company company = get(companyId);
        return membershipRepository.findByCompanyId(companyId).stream()
                .map(membership -> new MembershipAccess(company, membership,
                        userRepository.findById(membership.userId()).orElseThrow(() -> ApiException.notFound("Usuário associado"))))
                .toList();
    }

    @Transactional
    public CompanyMembership invite(UUID companyId, UUID userId) {
        get(companyId);
        userRepository.findById(userId).orElseThrow(() -> ApiException.notFound("Usuário convidado"));
        try {
            Timestamp now = Timestamp.from(Instant.now());
            return membershipRepository.insert(companyId, userId, "MEMBER", "INVITED", now);
        } catch (DuplicateKeyException exception) {
            throw ApiException.conflict("Este usuário já possui um vínculo com a empresa.");
        }
    }

    @Transactional
    public CompanyMembership updateMembershipStatus(UUID companyId, UUID userId, MembershipStatus status) {
        CompanyMembership membership = findMembership(companyId, userId);
        if ("OWNER".equals(membership.roleCode())) {
            throw ApiException.badRequest("OWNER_MEMBERSHIP_IMMUTABLE", "O vínculo do proprietário não pode ser alterado por este endpoint.");
        }
        if (!membershipRepository.updateStatus(companyId, userId, status.name(), Timestamp.from(Instant.now()))) {
            throw ApiException.notFound("Vínculo de usuário");
        }
        return findMembership(companyId, userId);
    }

    @Transactional
    public CompanyMembership updatePermissions(UUID companyId, UUID userId, List<String> permissionCodes) {
        CompanyMembership membership = findMembership(companyId, userId);
        if ("OWNER".equals(membership.roleCode())) {
            throw ApiException.badRequest("OWNER_PERMISSIONS_FIXED", "O proprietário possui acesso administrativo completo e não recebe permissões avulsas.");
        }
        List<String> normalizedCodes = permissionCodes.stream()
                .map(code -> code.trim().toLowerCase(Locale.ROOT))
                .toList();
        if (normalizedCodes.stream().anyMatch(code -> !PERMISSION_CODE.matcher(code).matches())) {
            throw ApiException.badRequest("INVALID_PERMISSION_CODE", "Os códigos de permissão devem usar letras minúsculas, números, ponto, hífen ou sublinhado.");
        }
        if (normalizedCodes.stream().distinct().count() != normalizedCodes.size()) {
            throw ApiException.badRequest("DUPLICATE_PERMISSION_CODE", "A lista contém códigos de permissão duplicados.");
        }
        membershipRepository.replacePermissionCodes(companyId, userId, normalizedCodes, Timestamp.from(Instant.now()));
        return findMembership(companyId, userId);
    }

    private CompanyMembership findMembership(UUID companyId, UUID userId) {
        return membershipRepository.findById(companyId, userId)
                .orElseThrow(() -> ApiException.notFound("Vínculo de usuário"));
    }

    private String clean(String value) {
        return value.trim().replaceAll("\\s+", " ");
    }

    private String cleanOptional(String value) {
        return value == null || value.isBlank() ? null : clean(value);
    }

    public record CompanyAccess(Company company, CompanyMembership membership) {
    }

    public record MembershipAccess(Company company, CompanyMembership membership, UserAccount user) {
    }
}
