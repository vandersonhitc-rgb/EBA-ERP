package br.com.ebaprint.erp.users.api;

import br.com.ebaprint.erp.companies.api.dto.CompanyAccessResponse;
import br.com.ebaprint.erp.companies.application.CompanyService;
import br.com.ebaprint.erp.users.api.dto.CreateUserRequest;
import br.com.ebaprint.erp.users.api.dto.UpdateUserRequest;
import br.com.ebaprint.erp.users.api.dto.UserResponse;
import br.com.ebaprint.erp.users.application.UserService;
import jakarta.validation.Valid;
import java.net.URI;
import java.util.List;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@Profile("local")
@RestController
@RequestMapping("/api/users")
public class UserController {

    private final UserService userService;
    private final CompanyService companyService;

    public UserController(UserService userService, CompanyService companyService) {
        this.userService = userService;
        this.companyService = companyService;
    }

    @PostMapping
    public ResponseEntity<UserResponse> create(@Valid @RequestBody CreateUserRequest request) {
        UserResponse response = UserResponse.from(userService.create(request.displayName(), request.email()));
        return ResponseEntity.created(URI.create("/api/users/" + response.id())).body(response);
    }

    @GetMapping("/{userId}")
    public UserResponse get(@PathVariable UUID userId) {
        return UserResponse.from(userService.get(userId));
    }

    @PutMapping("/{userId}")
    public UserResponse update(@PathVariable UUID userId, @Valid @RequestBody UpdateUserRequest request) {
        return UserResponse.from(userService.update(userId, request.displayName(), request.email()));
    }

    @GetMapping("/{userId}/companies")
    public List<CompanyAccessResponse> companies(@PathVariable UUID userId) {
        return companyService.companiesForUser(userId).stream()
                .map(access -> CompanyAccessResponse.from(access.company(), access.membership()))
                .toList();
    }
}
