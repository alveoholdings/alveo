FROM node:22-alpine

# Install pnpm
RUN corepack enable && corepack prepare pnpm@latest --activate

# Create non-root user for security
RUN addgroup -S firefli && adduser -S firefli -G firefli

# Create app directory
WORKDIR /usr/src/app

# Install app dependencies
COPY package.json pnpm-lock.yaml ./
COPY prisma ./prisma/

ENV NPM_CONFIG_FUND=false
ENV NPM_CONFIG_AUDIT=false
RUN pnpm install --no-frozen-lockfile --dangerously-allow-all-builds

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

# Build standalone app within memory limits
ENV NEXT_TELEMETRY_DISABLED=1
ENV NODE_OPTIONS="--max-old-space-size=384"
RUN pnpm store prune && pnpm run build

# Copy static assets & public folder into standalone build
RUN mkdir -p .next/standalone/.next && \
    cp -r public .next/standalone/public && \
    cp -r .next/static .next/standalone/.next/static

# Set ownership to non-root user
RUN chown -R firefli:firefli /usr/src/app

# Switch to non-root user
USER firefli

EXPOSE 10000

# Sync Prisma schema to Neon and start lightweight standalone server
ENV NODE_OPTIONS="--max-old-space-size=256"
ENV HOSTNAME="0.0.0.0"
CMD ["sh", "-c", "PORT=${PORT:-10000}; ./node_modules/.bin/prisma db push --accept-data-loss && exec node .next/standalone/server.js"]
