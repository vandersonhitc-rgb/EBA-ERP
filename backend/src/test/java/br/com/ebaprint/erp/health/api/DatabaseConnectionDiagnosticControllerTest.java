package br.com.ebaprint.erp.health.api;

import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.context.annotation.Profile;
import org.springframework.core.annotation.AnnotatedElementUtils;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import static org.springframework.test.web.servlet.setup.MockMvcBuilders.standaloneSetup;

class DatabaseConnectionDiagnosticControllerTest {

    private static final UUID USER_ID = UUID.fromString("d08fa2bf-faae-4c51-82a5-165c6ffbeea3");

    @Test
    void returnsOnlyRequestAndDatabaseFragmentsForAnExactMatch() throws Exception {
        assertComparison(List.of(USER_ID.toString()), "d08fa2bf", "eea3", "d08fa2bf", "eea3",
                true, true, true, true);
    }

    @Test
    void returnsDifferentFragmentsWhenDatabaseIdDoesNotMatch() throws Exception {
        assertComparison(List.of("6eafd03e-8d81-4ad7-8b66-614d4a6fa779"),
                "d08fa2bf", "eea3", "6eafd03e", "a779", false, true, false, false);
    }

    @Test
    void detectsDifferentMiddleCharactersDespiteMatchingPrefixAndSuffix() throws Exception {
        assertComparison(List.of("d08fa2bf-faae-4c51-82a5-165c6ffb0ea3"),
                "d08fa2bf", "eea3", "d08fa2bf", "0ea3", false, true, false, false);
    }

    @Test
    void detectsWhitespaceWhileUuidAndNormalizedValuesStillMatch() throws Exception {
        assertComparison(List.of(" " + USER_ID + " "),
                "d08fa2bf", "eea3", "d08fa2bf", "eea3", false, false, true, true);
    }

    @Test
    void returnsEmptyDatabaseFragmentsAndFalseWhenTableIsEmpty() throws Exception {
        assertComparison(List.of(), "d08fa2bf", "eea3", "", "", false, false, false, false);
    }

    @Test
    void returnsFalseWhenMoreThanOneDatabaseIdIsReturned() throws Exception {
        assertComparison(List.of(USER_ID.toString(), "6eafd03e-8d81-4ad7-8b66-614d4a6fa779"),
                "d08fa2bf", "eea3", "", "", false, false, false, false);
    }

    @Test
    void diagnosticControllerIsOnlyRegisteredForLocalProfile() {
        Profile profile = AnnotatedElementUtils.findMergedAnnotation(
                DatabaseConnectionDiagnosticController.class, Profile.class);
        assertArrayEquals(new String[]{"local & !prod"}, profile.value());
    }

    private void assertComparison(
            List<String> ids,
            String requestPrefix,
            String requestSuffix,
            String databasePrefix,
            String databaseSuffix,
            boolean exactMatch,
            boolean sameLength,
            boolean sameNormalizedValue,
            boolean sameUuidObject) throws Exception {
        StubJdbcTemplate jdbcTemplate = new StubJdbcTemplate(ids);
        MockMvc mockMvc = standaloneSetup(new DatabaseConnectionDiagnosticController(jdbcTemplate)).build();

        mockMvc.perform(get("/api/diagnostics/database-connection").param("userId", USER_ID.toString()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.requestPrefix").value(requestPrefix))
                .andExpect(jsonPath("$.requestSuffix").value(requestSuffix))
                .andExpect(jsonPath("$.databasePrefix").value(databasePrefix))
                .andExpect(jsonPath("$.databaseSuffix").value(databaseSuffix))
                .andExpect(jsonPath("$.exactMatch").value(exactMatch))
                .andExpect(jsonPath("$.sameLength").value(sameLength))
                .andExpect(jsonPath("$.sameNormalizedValue").value(sameNormalizedValue))
                .andExpect(jsonPath("$.sameUuidObject").value(sameUuidObject))
                .andExpect(jsonPath("$.totalRows").doesNotExist())
                .andExpect(jsonPath("$.matchingRows").doesNotExist())
                .andExpect(jsonPath("$.distinctIdsCount").doesNotExist())
                .andExpect(jsonPath("$.id").doesNotExist())
                .andExpect(jsonPath("$.userId").doesNotExist());

        assertEquals(DatabaseConnectionDiagnosticController.USER_IDS_SQL, jdbcTemplate.executedSql);
        assertEquals(1, jdbcTemplate.queryCount);
    }

    static class StubJdbcTemplate extends JdbcTemplate {
        private final List<String> ids;
        private String executedSql;
        private int queryCount;

        StubJdbcTemplate(List<String> ids) {
            this.ids = ids;
        }

        @Override
        public <T> List<T> queryForList(String sql, Class<T> elementType) {
            executedSql = sql;
            queryCount++;
            return ids.stream().map(elementType::cast).toList();
        }
    }
}
