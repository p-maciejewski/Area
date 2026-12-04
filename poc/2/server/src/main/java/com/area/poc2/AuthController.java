package com.area.poc2;

import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.security.SecurityRequirements;
import jakarta.validation.Valid;
import java.security.SecureRandom;
import java.util.HexFormat;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/auth")
@SecurityRequirements
class AuthController {

    private static final SecureRandom RANDOM = new SecureRandom();
    private final BCryptPasswordEncoder encoder = new BCryptPasswordEncoder();
    private final UserRepository users;

    AuthController(UserRepository users) {
        this.users = users;
    }

    private static String newToken() {
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        return HexFormat.of().formatHex(bytes);
    }

    @PostMapping("/register")
    @ResponseStatus(HttpStatus.CREATED)
    @ApiResponses({
        @ApiResponse(responseCode = "201", description = "Account created",
                content = @Content(schema = @Schema(implementation = Dtos.RegisterResponse.class))),
        @ApiResponse(responseCode = "400", description = "Invalid input or username already taken",
                content = @Content(schema = @Schema(implementation = Dtos.ErrorResponse.class)))
    })
    Dtos.RegisterResponse register(@Valid @RequestBody Dtos.RegisterRequest body) {
        if (users.findByUsername(body.username()).isPresent()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Username already exists");
        }
        User user = new User();
        user.username = body.username();
        user.email = body.email() == null ? "" : body.email();
        user.passwordHash = encoder.encode(body.password());
        user.token = newToken();
        user = users.save(user);
        return new Dtos.RegisterResponse(user.id, user.username, user.token);
    }

    @PostMapping("/login")
    @ApiResponses({
        @ApiResponse(responseCode = "200", description = "Authenticated",
                content = @Content(schema = @Schema(implementation = Dtos.TokenResponse.class))),
        @ApiResponse(responseCode = "400", description = "Invalid input",
                content = @Content(schema = @Schema(implementation = Dtos.ErrorResponse.class))),
        @ApiResponse(responseCode = "401", description = "Invalid credentials",
                content = @Content(schema = @Schema(implementation = Dtos.ErrorResponse.class)))
    })
    Dtos.TokenResponse login(@Valid @RequestBody Dtos.LoginRequest body) {
        return users.findByUsername(body.username())
                .filter(user -> encoder.matches(body.password(), user.passwordHash))
                .map(user -> new Dtos.TokenResponse(user.token))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid credentials"));
    }
}
