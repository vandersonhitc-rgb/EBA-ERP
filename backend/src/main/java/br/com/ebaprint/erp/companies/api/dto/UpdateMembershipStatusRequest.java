package br.com.ebaprint.erp.companies.api.dto;

import jakarta.validation.constraints.NotNull;

public record UpdateMembershipStatusRequest(@NotNull MembershipStatus status) {
}
