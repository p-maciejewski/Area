# Build stage: Maven compiles the jar, so Maven is not needed on the host
FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /app
COPY pom.xml .
RUN mvn -q dependency:go-offline
COPY src src
RUN mvn -q package -DskipTests

FROM eclipse-temurin:21-jre
WORKDIR /app
COPY --from=build /app/target/poc2-1.0.0.jar app.jar
EXPOSE 8000
CMD ["java", "-jar", "app.jar"]
