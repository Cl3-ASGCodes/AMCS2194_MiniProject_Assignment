# ---------- base ----------
FROM node:20-alpine AS base
WORKDIR /usr/src/app
RUN apk add --no-cache libc6-compat
COPY package*.json ./

# ---------- development (hot reload, source is bind-mounted) ----------
FROM base AS dev
RUN apk add --no-cache python3 make g++
RUN npm install
COPY . .
ENV NODE_ENV=development
EXPOSE 5000
CMD ["npm", "run", "dev"]

# ---------- production deps (build tools stay out of the final image) ----------
FROM base AS deps
RUN apk add --no-cache python3 make g++
RUN npm ci --omit=dev

# ---------- production ----------
FROM base AS prod
ENV NODE_ENV=production
COPY --from=deps /usr/src/app/node_modules ./node_modules
COPY --chown=node:node . .
RUN mkdir -p uploads && chown node:node uploads
USER node
EXPOSE 5000
CMD ["node", "src/index.js"]
