package br.com.ebaprint.erp.users.domain;

import java.time.Instant;
import java.util.UUID;

public record UserAccount(UUID id, String displayName, String email, Instant createdAt, Instant updatedAt) {
}
