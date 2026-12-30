package br.com.ebaprint.erp.health.application;

import br.com.ebaprint.erp.health.application.HealthService.HealthStatus;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.jdbc.core.JdbcTemplate;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class HealthServiceTest {

    @Test
    void returnsUpWhenSelectOneSucceeds() {
        JdbcTemplate jdbcTemplate = mock(JdbcTemplate.class);
        when(jdbcTemplate.queryForObject("SELECT 1", Integer.class)).thenReturn(1);

        assertEquals(HealthStatus.UP, new HealthService(jdbcTemplate).checkDatabase());
    }

    @Test
    void returnsDownWhenDatabaseAccessFails() {
        JdbcTemplate jdbcTemplate = mock(JdbcTemplate.class);
        when(jdbcTemplate.queryForObject("SELECT 1", Integer.class))
                .thenThrow(new DataAccessResourceFailureException("database unavailable"));

        assertEquals(HealthStatus.DOWN, new HealthService(jdbcTemplate).checkDatabase());
    }
}
