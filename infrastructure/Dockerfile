# Build from the project root: docker build -f infrastructure/Dockerfile -t nexusfera .
FROM node:22-slim
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/web/package.json apps/web/
COPY core/package.json core/
COPY agents/package.json agents/
COPY integrations/package.json integrations/
COPY database/package.json database/
COPY modules/package.json modules/
COPY security/package.json security/
RUN npm ci
COPY . .
RUN npm run build && mkdir -p /data/uploads && chown -R node:node /data
ENV NODE_ENV=production UPLOAD_DIR=/data/uploads
USER node
EXPOSE 3000
HEALTHCHECK --start-period=60s --start-interval=2s CMD node -e "fetch('http://localhost:3000/healthz').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
# Not through npm, which would drop requests in progress when the container stops.
CMD ["node", "node_modules/next/dist/bin/next", "start", "apps/web"]
