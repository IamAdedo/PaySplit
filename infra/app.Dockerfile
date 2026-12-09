# syntax=docker/dockerfile:1
# Shared production image for the Node apps. Build one image per app:
#   docker build -f infra/app.Dockerfile --build-arg APP=api -t paysplit-api .
ARG NODE_VERSION=22

FROM node:${NODE_VERSION}-alpine AS base
RUN corepack enable
WORKDIR /app

FROM base AS build
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages ./packages
COPY apps ./apps
RUN pnpm install --frozen-lockfile

ARG APP=api
RUN pnpm --filter "@paysplit/${APP}..." build

FROM base AS runtime
ENV NODE_ENV=production
COPY --from=build /app /app
ARG APP=api
ENV APP_NAME=${APP}
EXPOSE 4000
CMD ["sh", "-c", "node apps/${APP_NAME}/dist/main.js"]
