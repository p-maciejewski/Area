FROM node:24-alpine AS build

WORKDIR /repo

COPY package.json package-lock.json ./
COPY app/web/package.json app/web/
COPY app/mobile/package.json app/mobile/
COPY app/shared/package.json app/shared/

RUN npm ci --workspace app/web --include-workspace-root=false

COPY app/shared app/shared
COPY app/web app/web

ARG VITE_API_URL=http://localhost:8000
ENV VITE_API_URL=$VITE_API_URL

RUN npm run build --workspace app/web

FROM nginx:stable-alpine

COPY app/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /repo/app/web/dist /usr/share/nginx/html

EXPOSE 80