# ---------- development (CRA dev server, source is bind-mounted) ----------
FROM node:20-alpine AS dev
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .
ENV HOST=0.0.0.0 \
    CHOKIDAR_USEPOLLING=true \
    WATCHPACK_POLLING=true
EXPOSE 3000
CMD ["npm", "start"]

# ---------- production build ----------
FROM node:20-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
ARG REACT_APP_STRIPE_PUBLIC_KEY
ARG REACT_APP_API_URL=/api
ENV REACT_APP_STRIPE_PUBLIC_KEY=$REACT_APP_STRIPE_PUBLIC_KEY \
    REACT_APP_API_URL=$REACT_APP_API_URL
RUN npm run build

# ---------- production runtime (non-root nginx, listens on 8080) ----------
FROM nginxinc/nginx-unprivileged:1.27-alpine AS prod
COPY --from=build /app/build /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 8080
