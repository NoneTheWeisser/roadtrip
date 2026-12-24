# syntax = docker/dockerfile:1

# Vite 8 needs Node 20.19+ (sample classroom Dockerfiles used 20.6.0).
ARG NODE_VERSION=20.19.0
FROM node:${NODE_VERSION}-slim as base

LABEL fly_launch_runtime="Node.js"

# Node.js app lives here
WORKDIR /app

# Set production environment
ENV NODE_ENV="production"


# Throw-away build stage to reduce size of final image
FROM base as build

# Install packages needed to build node modules
RUN apt-get update -qq && \
    apt-get install --no-install-recommends -y build-essential node-gyp pkg-config python-is-python3

# Workspace manifests first so npm ci can install client + server from the lockfile
COPY --link package-lock.json package.json ./
COPY --link client/package.json ./client/
COPY --link server/package.json ./server/

# NODE_ENV=production would skip Vite/TypeScript (client devDependencies).
# Install those for the build; the running app only needs server deps at runtime.
RUN npm ci --include=dev

# Copy application code
COPY --link . .

# The lockfile is generated on macOS, so npm ci only installs Darwin native
# optional packages. A plain npm install stays "up to date" and skips the Linux
# binaries. Install the linux/amd64 packages Vite and Tailwind need explicitly.
RUN npm install --no-save --include=dev --include=optional -w client \
      "@rolldown/binding-linux-x64-gnu@$(node -p "require('./client/node_modules/rolldown/package.json').version")" \
      "lightningcss-linux-x64-gnu@$(node -p "require('./client/node_modules/lightningcss/package.json').version")" \
      "@tailwindcss/oxide-linux-x64-gnu@$(node -p "require('./client/node_modules/@tailwindcss/oxide/package.json').version")"

# Build the React client into client/dist
RUN npm run build

# Final stage for app image
FROM base

# Copy built application
COPY --from=build /app /app

# Start the server by default, this can be overwritten at runtime
EXPOSE 8080
CMD [ "npm", "run", "start" ]
