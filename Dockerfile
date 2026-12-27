FROM oven/bun:1.4.5 AS build
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile
COPY LICENSE tsconfig.json shared.ts i18n.ts ./
COPY locales ./locales
COPY scripts ./scripts
COPY assets ./assets
COPY client ./client
COPY server ./server
ARG PUBLIC_DEFAULT_LOCALE=en
RUN bun run build && bun build server/index.ts --target=bun --env='PUBLIC_*' --outfile=app.js

FROM oven/bun:1.4.5-slim
WORKDIR /app
ENV NODE_ENV=production PORT=3000 DB_PATH=/data/spyfall.sqlite
RUN mkdir -p /data && chown bun:bun /data
COPY --from=build /app/app.js ./
COPY --from=build /app/dist ./dist
USER bun
VOLUME /data
EXPOSE 3000
HEALTHCHECK --interval=20s --timeout=3s --start-period=5s --retries=3 CMD ["bun", "-e", "const base=(process.env.BASE_PATH||'').replace(/\\/+$/, ''); if(!(await fetch('http://127.0.0.1:'+process.env.PORT+base+'/health')).ok)process.exit(1)"]
CMD ["bun", "app.js"]
