FROM node:22-bookworm-slim AS builder

WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .
RUN npm run build

FROM node:22-bookworm-slim AS runner

WORKDIR /app

ENV NODE_ENV=production \
    PORT=4000

COPY package*.json ./
RUN npm ci --omit=dev

COPY --from=builder /app/dist ./dist

RUN groupadd --system app && useradd --system --gid app --create-home --home-dir /home/node app
RUN chown -R app:app /app
USER app

EXPOSE 4000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "const http=require('node:http'); const port=Number(process.env.PORT||4000); const req=http.get({host:'127.0.0.1',port,path:'/api/v1/health'},res=>process.exit(res.statusCode===200?0:1)); req.on('error',()=>process.exit(1));"

CMD ["node", "dist/main.js"]
