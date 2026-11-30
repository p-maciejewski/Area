package com.area.poc2;

import com.fasterxml.jackson.annotation.JsonProperty;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.media.Schema.RequiredMode;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** Request and response bodies of the shared contract. */
public final class Dtos {

    private Dtos() {
    }

    public record RegisterRequest(
            @NotBlank @Size(max = 150) String username,
            @Email String email,
            @NotBlank @Size(min = 8) String password) {
    }

    public record LoginRequest(@NotBlank String username, @NotBlank String password) {
    }

    public record CreateWorkflowRequest(@NotBlank @Size(max = 255) String name) {
    }

    public record WorkflowEnabledRequest(@NotNull Boolean enabled) {
    }

    public record ErrorResponse(@Schema(requiredMode = RequiredMode.REQUIRED) String detail) {
    }

    public record TokenResponse(@Schema(requiredMode = RequiredMode.REQUIRED) String token) {
    }

    public record RegisterResponse(
            @Schema(requiredMode = RequiredMode.REQUIRED) String id,
            @Schema(requiredMode = RequiredMode.REQUIRED) String username,
            @Schema(requiredMode = RequiredMode.REQUIRED) String token) {
    }

    public record WorkflowResponse(
            @Schema(requiredMode = RequiredMode.REQUIRED) String id,
            @Schema(requiredMode = RequiredMode.REQUIRED) String name,
            @Schema(requiredMode = RequiredMode.REQUIRED) boolean enabled,
            @Schema(requiredMode = RequiredMode.REQUIRED, format = "date-time")
            @JsonProperty("created_at") String createdAt) {

        public static WorkflowResponse of(Workflow workflow) {
            return new WorkflowResponse(workflow.id, workflow.name, workflow.enabled, workflow.createdAt.toString());
        }
    }

    public record WorkflowEnabledResponse(
            @Schema(requiredMode = RequiredMode.REQUIRED) String id,
            @Schema(requiredMode = RequiredMode.REQUIRED) boolean enabled) {
    }
}
