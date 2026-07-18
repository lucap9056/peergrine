# Build stage
FROM oven/bun:latest AS builder

WORKDIR /app

# Install dependencies
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile

# Copy source code
COPY . .

ENV BASE_PATH="/peergrine"
# Build the project
RUN bun run build

FROM oven/bun:slim
WORKDIR /peergrine

COPY --from=builder /app/.output .output

CMD [ "bun", "run", "/peergrine/.output/server/index.mjs"]