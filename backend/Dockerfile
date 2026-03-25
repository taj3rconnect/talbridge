FROM node:22-slim

WORKDIR /app

# Install npm deps first (layer caching)
COPY package.json package-lock.json* ./
RUN npm install

# Install Playwright system deps + Chromium browser
RUN npx playwright install-deps chromium && npx playwright install chromium

COPY tsconfig.json drizzle.config.ts ./
COPY src ./src
COPY entrypoint.sh ./
RUN chmod +x entrypoint.sh

EXPOSE 8016

CMD ["./entrypoint.sh"]
