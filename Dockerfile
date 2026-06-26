FROM node:20-alpine

WORKDIR /app

COPY package.json ./
RUN npm install --production

COPY . .

# Don't copy .env into the image — pass via docker run --env-file
RUN rm -f .env

EXPOSE 8000

ENV PORT=8000

CMD ["node", "server.js"]
