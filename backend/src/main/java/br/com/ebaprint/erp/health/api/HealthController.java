package br.com.ebaprint.erp.health.api;

import br.com.ebaprint.erp.health.application.HealthService;
import br.com.ebaprint.erp.health.application.HealthService.HealthStatus;
import java.time.Instant;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/health")
public class HealthController {

    private final HealthService healthService;

    public HealthController(HealthService healthService) {
        this.healthService = healthService;
    }

    @GetMapping
    public ResponseEntity<HealthResponse> check() {
        HealthStatus database = healthService.checkDatabase();
        HealthStatus overall = database == HealthStatus.UP ? HealthStatus.UP : HealthStatus.DOWN;
        HealthResponse response = new HealthResponse(overall, HealthStatus.UP, database, Instant.now());
        HttpStatus status = overall == HealthStatus.UP ? HttpStatus.OK : HttpStatus.SERVICE_UNAVAILABLE;
        return ResponseEntity.status(status).body(response);
    }

    public record HealthResponse(
            HealthStatus status,
            HealthStatus application,
            HealthStatus database,
            Instant checkedAt) {
    }
}
