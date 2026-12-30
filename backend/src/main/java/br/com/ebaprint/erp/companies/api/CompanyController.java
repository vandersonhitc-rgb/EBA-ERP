package br.com.ebaprint.erp.companies.api;

import br.com.ebaprint.erp.companies.api.dto.CompanyResponse;
import br.com.ebaprint.erp.companies.api.dto.CompanyStatus;
import br.com.ebaprint.erp.companies.api.dto.CreateCompanyRequest;
import br.com.ebaprint.erp.companies.api.dto.InviteMembershipRequest;
import br.com.ebaprint.erp.companies.api.dto.MembershipResponse;
import br.com.ebaprint.erp.companies.api.dto.MembershipStatus;
import br.com.ebaprint.erp.companies.api.dto.UpdateCompanyRequest;
import br.com.ebaprint.erp.companies.api.dto.UpdateMembershipStatusRequest;
import br.com.ebaprint.erp.companies.api.dto.UpdatePermissionsRequest;
import br.com.ebaprint.erp.companies.application.CompanyService;
import br.com.ebaprint.erp.companies.domain.CompanyMembership;
import br.com.ebaprint.erp.users.api.dto.UserResponse;
import jakarta.validation.Valid;
import java.net.URI;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@Profile("local")
@RestController
@RequestMapping("/api/companies")
public class CompanyController {

    private final CompanyService companyService;

    public CompanyController(CompanyService companyService) {
        this.companyService = companyService;
    }

    @PostMapping
    public ResponseEntity<CompanyResponse> create(@Valid @RequestBody CreateCompanyRequest request) {
        CompanyService.CompanyAccess access = companyService.create(request.legalName(), request.tradeName(), request.ownerUserId());
        CompanyResponse response = CompanyResponse.from(access.company());
        return ResponseEntity.created(URI.create("/api/companies/" + response.id())).body(response);
    }

    @GetMapping("/{companyId}")
    public CompanyResponse get(@PathVariable UUID companyId) {
        return CompanyResponse.from(companyService.get(companyId));
    }

    @GetMapping("/{companyId}/memberships")
    public java.util.List<MembershipDetailsResponse> memberships(@PathVariable UUID companyId) {
        return companyService.membershipsForCompany(companyId).stream()
                .map(access -> new MembershipDetailsResponse(
                        MembershipResponse.from(access.membership()),
                        UserResponse.from(access.user())))
                .toList();
    }

    @PutMapping("/{companyId}")
    public CompanyResponse update(@PathVariable UUID companyId, @Valid @RequestBody UpdateCompanyRequest request) {
        CompanyStatus status = request.status();
        return CompanyResponse.from(companyService.update(companyId, request.legalName(), request.tradeName(), status));
    }

    @PostMapping("/{companyId}/memberships")
    public ResponseEntity<MembershipResponse> invite(
            @PathVariable UUID companyId,
            @Valid @RequestBody InviteMembershipRequest request) {
        MembershipResponse response = MembershipResponse.from(companyService.invite(companyId, request.userId()));
        return ResponseEntity.created(URI.create("/api/companies/" + companyId + "/memberships/" + request.userId()))
                .body(response);
    }

    @PatchMapping("/{companyId}/memberships/{userId}")
    public MembershipResponse updateMembershipStatus(
            @PathVariable UUID companyId,
            @PathVariable UUID userId,
            @Valid @RequestBody UpdateMembershipStatusRequest request) {
        MembershipStatus status = request.status();
        CompanyMembership membership = companyService.updateMembershipStatus(companyId, userId, status);
        return MembershipResponse.from(membership);
    }

    @PutMapping("/{companyId}/memberships/{userId}/permissions")
    public MembershipResponse updatePermissions(
            @PathVariable UUID companyId,
            @PathVariable UUID userId,
            @Valid @RequestBody UpdatePermissionsRequest request) {
        return MembershipResponse.from(companyService.updatePermissions(companyId, userId, request.permissionCodes()));
    }

    public record MembershipDetailsResponse(MembershipResponse membership, UserResponse user) {
    }
}
