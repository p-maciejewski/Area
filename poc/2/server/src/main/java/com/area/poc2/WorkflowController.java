package com.area.poc2;

import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.media.ArraySchema;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/workflows")
@SecurityRequirement(name = "bearerAuth")
class WorkflowController {

    private final UserRepository users;
    private final WorkflowRepository workflows;

    WorkflowController(UserRepository users, WorkflowRepository workflows) {
        this.users = users;
        this.workflows = workflows;
    }

    // Read "Authorization: Bearer <token>" and find the matching user
    private User authenticate(String header) {
        if (header == null || !header.startsWith("Bearer ")) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentication credentials were not provided");
        }
        return users.findByToken(header.substring("Bearer ".length()))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid token"));
    }

    @GetMapping
    @ApiResponses({
        @ApiResponse(responseCode = "200", description = "Workflows of the authenticated user",
                content = @Content(array = @ArraySchema(schema = @Schema(implementation = Dtos.WorkflowResponse.class)))),
        @ApiResponse(responseCode = "401", description = "Missing or invalid token",
                content = @Content(schema = @Schema(implementation = Dtos.ErrorResponse.class)))
    })
    List<Dtos.WorkflowResponse> list(@Parameter(hidden = true) @RequestHeader(value = "Authorization", required = false) String authorization) {
        User user = authenticate(authorization);
        return workflows.findByOwnerIdOrderByCreatedAtAsc(user.id).stream().map(Dtos.WorkflowResponse::of).toList();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @ApiResponses({
        @ApiResponse(responseCode = "201", description = "Workflow created",
                content = @Content(schema = @Schema(implementation = Dtos.WorkflowResponse.class))),
        @ApiResponse(responseCode = "400", description = "Invalid workflow",
                content = @Content(schema = @Schema(implementation = Dtos.ErrorResponse.class))),
        @ApiResponse(responseCode = "401", description = "Missing or invalid token",
                content = @Content(schema = @Schema(implementation = Dtos.ErrorResponse.class)))
    })
    Dtos.WorkflowResponse create(
            @Parameter(hidden = true) @RequestHeader(value = "Authorization", required = false) String authorization,
            @Valid @RequestBody Dtos.CreateWorkflowRequest body) {
        User user = authenticate(authorization);
        Workflow workflow = new Workflow();
        workflow.ownerId = user.id;
        workflow.name = body.name();
        return Dtos.WorkflowResponse.of(workflows.save(workflow));
    }

    @PatchMapping("/{id}/enabled")
    @ApiResponses({
        @ApiResponse(responseCode = "200", description = "Updated",
                content = @Content(schema = @Schema(implementation = Dtos.WorkflowEnabledResponse.class))),
        @ApiResponse(responseCode = "400", description = "Invalid input",
                content = @Content(schema = @Schema(implementation = Dtos.ErrorResponse.class))),
        @ApiResponse(responseCode = "401", description = "Missing or invalid token",
                content = @Content(schema = @Schema(implementation = Dtos.ErrorResponse.class))),
        @ApiResponse(responseCode = "404", description = "Workflow not found or owned by another user",
                content = @Content(schema = @Schema(implementation = Dtos.ErrorResponse.class)))
    })
    Dtos.WorkflowEnabledResponse setEnabled(
            @Parameter(hidden = true) @RequestHeader(value = "Authorization", required = false) String authorization,
            @PathVariable String id,
            @Valid @RequestBody Dtos.WorkflowEnabledRequest body) {
        User user = authenticate(authorization);
        // Owner filter in the query: another user's workflow is reported as not found
        Workflow workflow = workflows.findByIdAndOwnerId(id, user.id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Not found"));
        workflow.enabled = body.enabled();
        workflows.save(workflow);
        return new Dtos.WorkflowEnabledResponse(workflow.id, workflow.enabled);
    }
}
