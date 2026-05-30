# Multi-stage build for ultra-lightweight quantitative systems deployment
# Stage 1: Compiler Build Stage
FROM gcc:12 AS builder

# Install CMake build tools
RUN apt-get update && apt-get install -y cmake && rm -rf /var/lib/apt/lists/*

# Set builder context
WORKDIR /app

# Copy project files
COPY CMakeLists.txt ./
COPY include/ ./include/
COPY src/ ./src/
COPY tests/ ./tests/

# Configure and compile Release targets
RUN cmake -B build -DCMAKE_BUILD_TYPE=Release
RUN cmake --build build --config Release

# Stage 2: Minimalist Lightweight Runtime Stage
FROM debian:stable-slim

# Set runtime context
WORKDIR /app

# Ingest compiled release binaries from compilation stage
COPY --from=builder /app/build/lob_engine ./lob_engine
COPY --from=builder /app/build/lob_test ./lob_test

# Default command launches execution engine benchmark
CMD ["./lob_engine"]
