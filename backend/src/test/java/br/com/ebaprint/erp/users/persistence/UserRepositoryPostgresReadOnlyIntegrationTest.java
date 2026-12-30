package br.com.ebaprint.erp.users.persistence;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.transaction.annotation.Transactional;
import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE)
@ActiveProfiles("local")
@TestPropertySource(properties = "spring.flyway.enabled=false")
class UserRepositoryPostgresReadOnlyIntegrationTest {

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private UserRepository userRepository;

    @Test
    @EnabledIfEnvironmentVariable(named = "DB_URL", matches = "jdbc:postgresql:.*")
    @Transactional
    void comparesStringUuidAndRepositoryLookupsUsingIsolatedPostgresFixtures() {
        jdbcTemplate.execute("""
                CREATE TEMPORARY TABLE users (
                    id UUID PRIMARY KEY,
                    display_name VARCHAR(120) NOT NULL,
                    email VARCHAR(254) NOT NULL,
                    created_at TIMESTAMPTZ NOT NULL,
                    updated_at TIMESTAMPTZ NOT NULL
                ) ON COMMIT DROP
                """);

        Instant now = Instant.now();
        List<UUID> fixtureIds = List.of(UUID.randomUUID(), UUID.randomUUID());
        for (int index = 0; index < fixtureIds.size(); index++) {
            UUID id = fixtureIds.get(index);
            jdbcTemplate.update("""
                    INSERT INTO users (id, display_name, email, created_at, updated_at)
                    VALUES (?, ?, ?, ?, ?)
                    """, id, "Integration fixture " + index, "fixture-" + index + "@example.invalid",
                    Timestamp.from(now), Timestamp.from(now));
        }

        List<Boolean> results = fixtureIds.stream().map(id -> {
            List<UUID> stringBindIds = jdbcTemplate.query(
                    "SELECT id FROM users WHERE id = CAST(? AS uuid)",
                    (result, rowNumber) -> result.getObject("id", UUID.class),
                    id.toString());
            List<UUID> uuidBindIds = jdbcTemplate.query(
                    "SELECT id FROM users WHERE id = ?",
                    (result, rowNumber) -> result.getObject("id", UUID.class), id);
            var repositoryUser = userRepository.findById(id);

            boolean sameIdReturnedByAllPaths = stringBindIds.size() == 1
                    && uuidBindIds.size() == 1
                    && id.equals(stringBindIds.get(0))
                    && id.equals(uuidBindIds.get(0))
                    && repositoryUser.map(user -> id.equals(user.id())).orElse(false);
            return sameIdReturnedByAllPaths;
        }).toList();

        assertAll(
                () -> assertEquals(2, results.size()),
                () -> assertTrue(results.stream().allMatch(Boolean::booleanValue),
                        "Todos os caminhos devem encontrar cada fixture e devolver o mesmo UUID"));
    }
}
