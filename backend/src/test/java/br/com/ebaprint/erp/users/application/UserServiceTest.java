package br.com.ebaprint.erp.users.application;

import br.com.ebaprint.erp.shared.api.ApiException;
import br.com.ebaprint.erp.users.domain.UserAccount;
import br.com.ebaprint.erp.users.persistence.UserRepository;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DuplicateKeyException;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class UserServiceTest {

    @Test
    void normalizesNameAndEmailBeforeSaving() {
        UserRepository repository = mock(UserRepository.class);
        UserService service = new UserService(repository);
        when(repository.insert(any(UserAccount.class))).thenAnswer(invocation -> invocation.getArgument(0));

        UserAccount saved = service.create("  Maria   Silva ", " Maria.Silva@Example.com ");

        assertEquals("Maria Silva", saved.displayName());
        assertEquals("maria.silva@example.com", saved.email());
        verify(repository).insert(saved);
    }

    @Test
    void reportsEmailConflictFromDatabaseConstraint() {
        UserRepository repository = mock(UserRepository.class);
        when(repository.insert(any(UserAccount.class))).thenThrow(new DuplicateKeyException("duplicate"));

        ApiException error = assertThrows(ApiException.class,
                () -> new UserService(repository).create("Maria Silva", "maria@example.com"));

        assertEquals(409, error.getStatus().value());
        assertEquals("RESOURCE_CONFLICT", error.getCode());
    }

    @Test
    void updatesExistingProfileWithoutChangingIdentifierOrCreationTime() {
        UserRepository repository = mock(UserRepository.class);
        UserService service = new UserService(repository);
        UUID id = UUID.randomUUID();
        Instant createdAt = Instant.parse("2026-01-01T00:00:00Z");
        UserAccount existing = new UserAccount(id, "Maria Silva", "maria@example.com", createdAt, createdAt);
        when(repository.findById(id)).thenReturn(Optional.of(existing));
        when(repository.update(any(UserAccount.class))).thenReturn(true);

        UserAccount updated = service.update(id, "Maria Souza", "maria.souza@example.com");

        assertEquals(id, updated.id());
        assertEquals(createdAt, updated.createdAt());
        assertEquals("Maria Souza", updated.displayName());
        assertEquals("maria.souza@example.com", updated.email());
        verify(repository).update(updated);
    }
}
