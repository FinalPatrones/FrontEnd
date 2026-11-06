# Imagen de producción: compila Angular y sirve los estáticos con Nginx sin privilegios.
FROM node:24-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM nginxinc/nginx-unprivileged:1.29-alpine
# TELEGRAM_ACTIVO=true muestra Telegram en la aplicación, sin recompilar.
ENV TELEGRAM_ACTIVO=false NGINX_ENVSUBST_FILTER=^TELEGRAM_
COPY nginx.conf /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist/acciones-ud/browser /usr/share/nginx/html
EXPOSE 8080
