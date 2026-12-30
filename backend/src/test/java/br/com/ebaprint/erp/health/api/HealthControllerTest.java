package br.com.ebaprint.erp.health.api;

import br.com.ebaprint.erp.health.application.HealthService;
import br.com.ebaprint.erp.health.application.HealthService.HealthStatus;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.MockMvc;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import static org.springframework.test.web.servlet.setup.MockMvcBuilders.standaloneSetup;

class HealthControllerTest {

    private HealthService healthService;
    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        healthService = mock(HealthService.class);
        mockMvc = standaloneSetup(new HealthController(healthService)).build();
    }

    @Test
    void reportsApplicationAndDatabaseAsUpWhenDatabaseResponds() throws Exception {
        when(healthService.checkDatabase()).thenReturn(HealthStatus.UP);

        mockMvc.perform(get("/api/health"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("UP"))
                .andExpect(jsonPath("$.application").value("UP"))
                .andExpect(jsonPath("$.database").value("UP"))
                .andExpect(jsonPath("$.checkedAt").isNotEmpty());
    }

    @Test
    void reportsServiceUnavailableWhenDatabaseDoesNotRespond() throws Exception {
        when(healthService.checkDatabase()).thenReturn(HealthStatus.DOWN);

        mockMvc.perform(get("/api/health"))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.status").value("DOWN"))
                .andExpect(jsonPath("$.application").value("UP"))
                .andExpect(jsonPath("$.database").value("DOWN"));
    }
}
