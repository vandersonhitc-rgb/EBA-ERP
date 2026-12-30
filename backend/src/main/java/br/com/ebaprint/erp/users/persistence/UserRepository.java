package br.com.ebaprint.erp.users.persistence;

import br.com.ebaprint.erp.users.domain.UserAccount;
import java.sql.Timestamp;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;

@Repository
public class UserRepository {

    private static final RowMapper<UserAccount> ROW_MAPPER = (result, rowNumber) -> new UserAccount(
            result.getObject("id", UUID.class), result.getString("display_name"), result.getString("email"),
            result.getTimestamp("created_at").toInstant(), result.getTimestamp("updated_at").toInstant());

    private final JdbcTemplate jdbcTemplate;

    public UserRepository(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    public UserAccount insert(UserAccount user) {
        jdbcTemplate.update("""
                INSERT INTO users (id, display_name, email, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?)
                """, user.id(), user.displayName(), user.email(),
                Timestamp.from(user.createdAt()), Timestamp.from(user.updatedAt()));
        return user;
    }

    public Optional<UserAccount> findById(UUID id) {
        return jdbcTemplate.query("SELECT * FROM users WHERE id = ?", ROW_MAPPER, id).stream().findFirst();
    }

    public boolean update(UserAccount user) {
        return jdbcTemplate.update("""
                UPDATE users SET display_name = ?, email = ?, updated_at = ? WHERE id = ?
                """, user.displayName(), user.email(), Timestamp.from(user.updatedAt()), user.id()) == 1;
    }
}
