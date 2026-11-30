package com.area.poc2;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.dataformat.yaml.YAMLMapper;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Iterator;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.testcontainers.containers.MongoDBContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

/** Runs against a real MongoDB started by Testcontainers (Docker required). */
@SpringBootTest
@AutoConfigureMockMvc
@Testcontainers
class ApiTests {

    @Container
    @ServiceConnection
    static MongoDBContainer mongo = new MongoDBContainer("mongo:7");

    @Autowired
    MockMvc mvc;

    final ObjectMapper json = new ObjectMapper();

    private JsonNode send(org.springframework.test.web.servlet.RequestBuilder request, int expectedStatus) throws Exception {
        String body = mvc.perform(request).andExpect(status().is(expectedStatus)).andReturn().getResponse().getContentAsString();
        return body.isEmpty() ? null : json.readTree(body);
    }

    private String register(String username) throws Exception {
        JsonNode body = send(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                .content("{\"username\":\"" + username + "\",\"password\":\"LongEnough123!\"}"), 201);
        return body.get("token").asText();
    }

    @Test
    void registerLoginAndErrors() throws Exception {
        register("alice");
        send(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                .content("{\"username\":\"alice\",\"password\":\"LongEnough123!\"}"), 400);
        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                .content("{\"username\":\"alice\",\"password\":\"wrong-password\"}"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.detail").isString());
        send(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                .content("{\"username\":\"alice\",\"password\":\"LongEnough123!\"}"), 200);
        mvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                .content("{\"username\":\"bob\",\"password\":\"short\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value(org.hamcrest.Matchers.containsString("password")));
    }

    @Test
    void workflowsLifecycle() throws Exception {
        String token = register("carol");
        send(get("/api/workflows"), 401);

        JsonNode created = send(post("/api/workflows").header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON).content("{\"name\":\"Notify on new issue\"}"), 201);
        assertThat(created.get("enabled").asBoolean()).isTrue();
        assertThat(created.has("created_at")).isTrue();
        String id = created.get("id").asText();

        JsonNode listed = send(get("/api/workflows").header("Authorization", "Bearer " + token), 200);
        assertThat(listed.size()).isEqualTo(1);

        JsonNode updated = send(patch("/api/workflows/" + id + "/enabled").header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON).content("{\"enabled\":false}"), 200);
        assertThat(updated.get("enabled").asBoolean()).isFalse();

        String other = register("dave");
        send(patch("/api/workflows/" + id + "/enabled").header("Authorization", "Bearer " + other)
                .contentType(MediaType.APPLICATION_JSON).content("{\"enabled\":true}"), 404);
    }

    // The OpenAPI description served by Spring must match the shared contract
    @Test
    void openApiMatchesSharedContract() throws Exception {
        JsonNode generated = json.readTree(mvc.perform(get("/api/schema")).andReturn().getResponse().getContentAsString());
        JsonNode contract = new YAMLMapper().readTree(Files.readString(Path.of("../../shared/openapi.yaml")));
        assertThat(operations(generated)).isEqualTo(operations(contract));
    }

    // Follow $ref and array items until a plain object schema is reached
    private static JsonNode resolve(JsonNode schema, JsonNode spec) {
        while (true) {
            if (schema.has("$ref")) {
                String ref = schema.get("$ref").asText();
                schema = spec.path("components").path("schemas").path(ref.substring(ref.lastIndexOf('/') + 1));
            } else if ("array".equals(schema.path("type").asText())) {
                schema = schema.get("items");
            } else {
                return schema;
            }
        }
    }

    // Map "METHOD path" to {status code: required properties of the JSON body}
    private static Map<String, Map<String, List<String>>> operations(JsonNode spec) {
        Map<String, Map<String, List<String>>> result = new TreeMap<>();
        Set<String> methods = Set.of("get", "post", "put", "patch", "delete");
        for (Iterator<Map.Entry<String, JsonNode>> paths = spec.get("paths").fields(); paths.hasNext(); ) {
            Map.Entry<String, JsonNode> path = paths.next();
            for (Iterator<Map.Entry<String, JsonNode>> ops = path.getValue().fields(); ops.hasNext(); ) {
                Map.Entry<String, JsonNode> op = ops.next();
                if (!methods.contains(op.getKey())) {
                    continue;
                }
                Map<String, List<String>> responses = new TreeMap<>();
                for (Iterator<Map.Entry<String, JsonNode>> codes = op.getValue().get("responses").fields(); codes.hasNext(); ) {
                    Map.Entry<String, JsonNode> code = codes.next();
                    JsonNode content = code.getValue().path("content");
                    JsonNode schema = content.has("application/json") ? content.get("application/json").get("schema")
                            : content.has("*/*") ? content.get("*/*").get("schema") : null;
                    List<String> required = new ArrayList<>();
                    if (schema != null) {
                        resolve(schema, spec).path("required").forEach(name -> required.add(name.asText()));
                    }
                    required.sort(null);
                    responses.put(code.getKey(), required);
                }
                result.put(op.getKey().toUpperCase() + " " + path.getKey(), responses);
            }
        }
        return result;
    }
}
