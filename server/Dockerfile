FROM node:22-alpine
WORKDIR /app
COPY --chown=node:node server.mjs teams.mjs ./
RUN mkdir /data && chown node:node /data
USER node
ENV DATA_DIR=/data HOST=0.0.0.0
CMD ["node", "server.mjs"]
