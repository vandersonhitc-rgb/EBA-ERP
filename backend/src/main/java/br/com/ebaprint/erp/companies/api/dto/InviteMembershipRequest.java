package br.com.ebaprint.erp.companies.api.dto;

import jakarta.validation.constraints.NotNull;
import java.util.UUID;

public record InviteMembershipRequest(@NotNull UUID userId) {
}
