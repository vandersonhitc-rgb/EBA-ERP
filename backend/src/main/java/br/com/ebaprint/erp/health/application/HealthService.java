package br.com.ebaprint.erp.health.application;

import org.springframework.dao.DataAccessException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

@Service
public class HealthService {

    private final JdbcTemplate jdbcTemplate;

    public HealthService(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    public HealthStatus checkDatabase() {
        try {
            Integer result = jdbcTemplate.queryForObject("SELECT 1", Integer.class);
            return Integer.valueOf(1).equals(result) ? HealthStatus.UP : HealthStatus.DOWN;
        } catch (DataAccessException exception) {
            return HealthStatus.DOWN;
        }
    }

    public enum HealthStatus {
        UP,
        DOWN
    }
}
