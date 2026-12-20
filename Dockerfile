# The page is the same for every processor, so it is built only once.
FROM --platform=$BUILDPLATFORM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY . .
RUN npm run build && node scripts/package.ts

FROM node:24-alpine
COPY --from=build /app/build/screw-labels /app
RUN mkdir /data && chown node:node /data
ENV SCREW_LABELS_DATA=/data
VOLUME /data
USER node
CMD ["node", "/app/src/server/index.ts"]
