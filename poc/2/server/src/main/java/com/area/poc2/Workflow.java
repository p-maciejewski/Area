package com.area.poc2;

import java.time.Instant;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.index.Indexed;
import org.springframework.data.mongodb.core.mapping.Document;

@Document("workflows")
public class Workflow {
    @Id
    public String id;
    // Reference to the owner: MongoDB does not enforce it, the application does
    @Indexed
    public String ownerId;
    public String name;
    public boolean enabled = true;
    public Instant createdAt = Instant.now();
}
