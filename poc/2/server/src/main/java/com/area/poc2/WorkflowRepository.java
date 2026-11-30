package com.area.poc2;

import java.util.List;
import java.util.Optional;
import org.springframework.data.mongodb.repository.MongoRepository;

public interface WorkflowRepository extends MongoRepository<Workflow, String> {
    List<Workflow> findByOwnerIdOrderByCreatedAtAsc(String ownerId);

    Optional<Workflow> findByIdAndOwnerId(String id, String ownerId);
}
