package br.com.ebaprint.erp.companies.api.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import jakarta.validation.constraints.NotBlank;
import java.util.List;

public record UpdatePermissionsRequest(
        @NotNull @Size(max = 100) List<@NotNull @NotBlank @Pattern(regexp = "[a-z][a-z0-9._-]{1,99}") String> permissionCodes) {
}
