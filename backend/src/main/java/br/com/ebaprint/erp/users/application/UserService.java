package br.com.ebaprint.erp.users.application;

import br.com.ebaprint.erp.shared.api.ApiException;
import br.com.ebaprint.erp.users.domain.UserAccount;
import br.com.ebaprint.erp.users.persistence.UserRepository;
import java.time.Instant;
import java.util.Locale;
import java.util.UUID;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class UserService {

    private final UserRepository userRepository;

    public UserService(UserRepository userRepository) {
        this.userRepository = userRepository;
    }

    @Transactional
    public UserAccount create(String displayName, String email) {
        Instant now = Instant.now();
        UserAccount user = new UserAccount(UUID.randomUUID(), normalizeName(displayName), normalizeEmail(email), now, now);
        try {
            return userRepository.insert(user);
        } catch (DuplicateKeyException exception) {
            throw ApiException.conflict("Já existe um usuário com este e-mail.");
        }
    }

    @Transactional(readOnly = true)
    public UserAccount get(UUID id) {
        return userRepository.findById(id).orElseThrow(() -> ApiException.notFound("Usuário"));
    }

    @Transactional
    public UserAccount update(UUID id, String displayName, String email) {
        UserAccount existing = get(id);
        UserAccount updated = new UserAccount(existing.id(), normalizeName(displayName), normalizeEmail(email),
                existing.createdAt(), Instant.now());
        try {
            if (!userRepository.update(updated)) {
                throw ApiException.notFound("Usuário");
            }
            return updated;
        } catch (DuplicateKeyException exception) {
            throw ApiException.conflict("Já existe um usuário com este e-mail.");
        }
    }

    private String normalizeName(String displayName) {
        return displayName.trim().replaceAll("\\s+", " ");
    }

    private String normalizeEmail(String email) {
        return email.trim().toLowerCase(Locale.ROOT);
    }
}
