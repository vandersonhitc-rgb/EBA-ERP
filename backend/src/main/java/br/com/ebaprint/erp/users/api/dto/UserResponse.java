package br.com.ebaprint.erp.users.api.dto;

import br.com.ebaprint.erp.users.domain.UserAccount;
import java.time.Instant;
import java.util.UUID;

public record UserResponse(UUID id, String displayName, String email, Instant createdAt, Instant updatedAt) {
    public static UserResponse from(UserAccount user) {
        return new UserResponse(user.id(), user.displayName(), user.email(), user.createdAt(), user.updatedAt());
    }
}
