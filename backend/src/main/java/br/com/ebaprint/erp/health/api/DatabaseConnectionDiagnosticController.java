package br.com.ebaprint.erp.health.api;

import java.util.UUID;
import java.util.Locale;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@Profile("local & !prod")
@RestController
@RequestMapping("/api/diagnostics/database-connection")
public class DatabaseConnectionDiagnosticController {

    static final String USER_IDS_SQL = "SELECT id::text FROM public.users ORDER BY id::text";

    private final JdbcTemplate jdbcTemplate;

    public DatabaseConnectionDiagnosticController(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    @GetMapping
    @Transactional(readOnly = true)
    public IdComparison diagnose(@RequestParam UUID userId) {
        var rowIds = jdbcTemplate.queryForList(USER_IDS_SQL, String.class);
        String requestedId = userId.toString();
        String databaseId = rowIds.size() == 1 && rowIds.get(0) != null ? rowIds.get(0) : "";
        String normalizedDatabaseId = databaseId.strip();
        boolean sameLength = requestedId.length() == databaseId.length();
        boolean sameNormalizedValue = requestedId.toLowerCase(Locale.ROOT)
                .equals(normalizedDatabaseId.toLowerCase(Locale.ROOT));
        boolean sameUuidObject = parsesToSameUuid(requestedId, normalizedDatabaseId);
        return new IdComparison(
                requestedId.substring(0, 8),
                requestedId.substring(requestedId.length() - 4),
                prefix(normalizedDatabaseId),
                suffix(normalizedDatabaseId),
                rowIds.size() == 1 && requestedId.equals(databaseId),
                sameLength,
                sameNormalizedValue,
                sameUuidObject);
    }

    private boolean parsesToSameUuid(String requestedId, String databaseId) {
        try {
            return UUID.fromString(requestedId).equals(UUID.fromString(databaseId));
        } catch (IllegalArgumentException exception) {
            return false;
        }
    }

    private String prefix(String value) {
        return value.length() >= 8 ? value.substring(0, 8) : value;
    }

    private String suffix(String value) {
        return value.length() >= 4 ? value.substring(value.length() - 4) : value;
    }

    public record IdComparison(
            String requestPrefix,
            String requestSuffix,
            String databasePrefix,
            String databaseSuffix,
            boolean exactMatch,
            boolean sameLength,
            boolean sameNormalizedValue,
            boolean sameUuidObject) {
    }
}
