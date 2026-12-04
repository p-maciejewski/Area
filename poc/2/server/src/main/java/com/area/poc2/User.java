package com.area.poc2;

import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.index.Indexed;
import org.springframework.data.mongodb.core.mapping.Document;

@Document("users")
public class User {
    @Id
    public String id;
    @Indexed(unique = true)
    public String username;
    public String email;
    // BCrypt hash, never the password itself
    public String passwordHash;
    @Indexed(unique = true)
    public String token;
}
