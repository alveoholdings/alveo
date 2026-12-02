FROM node:22-alpine

# Install pnpm
RUN corepack enable && corepack prepare pnpm@latest --activate

# Create non-root user for security
RUN addgroup -S firefli && adduser -S firefli -G firefli

# Create app directory
WORKDIR /usr/src/app

# Install app dependencies with lower memory/concurrency footprint
COPY package.json pnpm-lock.yaml ./
COPY prisma ./prisma/

ENV NPM_CONFIG_FUND=false
ENV NPM_CONFIG_AUDIT=false
RUN NODE_OPTIONS="--max-old-space-size=350" pnpm install --no-frozen-lockfile --dangerously-allow-all-builds --child-concurrency=1

# Generate Prisma client for the specific platform
RUN pnpm exec prisma generate

# Bundle app source
COPY . .

ARG SESSION_SECRET
ARG ENCRYPTION_KEY
ARG DATABASE_URL
ARG NEXTAUTH_URL
ENV SESSION_SECRET=$SESSION_SECRET
ENV ENCRYPTION_KEY=$ENCRYPTION_KEY
ENV DATABASE_URL=$DATABASE_URL
ENV NEXTAUTH_URL=$NEXTAUTH_URL

# Build the app within memory limits
ENV SESSION_SECRET=tymczasowy_sekret_do_builda_1234567890
ENV NEXT_TELEMETRY_DISABLED=1
RUN NODE_OPTIONS="--max-old-space-size=384" pnpm run build

# Set ownership to non-root user
RUN chown -R firefli:firefli /usr/src/app

# Switch to non-root user
USER firefli

# Expose port 3000
EXPOSE 3000

# Sync Prisma schema to Neon and start the app
ENV NODE_OPTIONS="--max-old-space-size=350"
ENV COREPACK_ENABLE_STRICT=0
CMD ["sh", "-c", "pnpm exec prisma db push --accept-data-loss && ./node_modules/.bin/next start"]
