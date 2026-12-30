package br.com.ebaprint.erp.companies.domain;

import java.time.Instant;
import java.util.UUID;

public record Company(UUID id, String legalName, String tradeName, String status, Instant createdAt, Instant updatedAt) {
}
