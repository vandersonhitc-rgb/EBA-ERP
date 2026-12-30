package br.com.ebaprint.erp.companies.api.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.UUID;

public record CreateCompanyRequest(
        @NotBlank @Size(max = 160) String legalName,
        @Size(max = 160) String tradeName,
        @NotNull UUID ownerUserId) {
}
