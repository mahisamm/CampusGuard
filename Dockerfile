# CampusGuard — single deployable image.
#
# The application ships as ONE service: Spring Boot serves the API and the built
# React app from the same origin. That is a deliberate architectural choice, not
# a packaging convenience — a split deployment forced cross-site cookies and a
# permissive CORS policy, which is what broke authentication in production and
# pushed the session token into localStorage where any injected script could
# read it. Same origin removes the whole class of problem.

# ---------------------------------------------------------------------------
# Stage 1 — build the frontend
# ---------------------------------------------------------------------------
FROM node:22-alpine AS web

RUN corepack enable

WORKDIR /build

# Manifests first: this layer is cached until dependencies actually change,
# so an ordinary source edit does not re-download the world.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
COPY artifacts/lost-and-found/package.json ./artifacts/lost-and-found/

RUN pnpm install --frozen-lockfile

COPY artifacts/lost-and-found ./artifacts/lost-and-found

# Emits into the backend's static resources, which stage 2 then packages.
RUN pnpm --filter @campusguard/web run build

# ---------------------------------------------------------------------------
# Stage 2 — build the backend (with the frontend inside it)
# ---------------------------------------------------------------------------
FROM maven:3.9.9-eclipse-temurin-21 AS api

WORKDIR /build

# Same caching logic: resolve dependencies before the sources arrive.
COPY backend-java/pom.xml ./
RUN mvn -B dependency:go-offline

COPY backend-java/src ./src
COPY --from=web /build/backend-java/src/main/resources/static ./src/main/resources/static

# Tests run in CI against a real database; repeating them here would only slow
# every image build down.
RUN mvn -B -DskipTests package

# ---------------------------------------------------------------------------
# Stage 3 — runtime
# ---------------------------------------------------------------------------
FROM eclipse-temurin:21-jre-alpine

# curl is needed by the healthcheck below and by nothing else.
RUN apk add --no-cache curl \
 && addgroup -S campusguard \
 && adduser -S -G campusguard campusguard

WORKDIR /app

COPY --from=api /build/target/*.jar app.jar
RUN chown -R campusguard:campusguard /app

# Never run as root: a container escape from an unprivileged process is a far
# smaller problem than one from uid 0.
USER campusguard

EXPOSE 8080

ENV SPRING_PROFILES_ACTIVE=prod \
    JAVA_OPTS="-XX:MaxRAMPercentage=75 -XX:+UseSerialGC -XX:TieredStopAtLevel=1"

# Uses the readiness probe, so the container is only "healthy" once Flyway has
# finished and the datasource is actually answering.
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
  CMD curl -fsS http://localhost:8080/actuator/health/readiness || exit 1

ENTRYPOINT ["sh", "-c", "exec java $JAVA_OPTS -jar app.jar"]
