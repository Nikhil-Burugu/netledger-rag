FROM node:22-bookworm-slim
WORKDIR /check
RUN apt-get update && apt-get install -y --no-install-recommends libnss3 libatk-bridge2.0-0 libx11-xcb1 libdrm2 libgbm1 libasound2 libxcomposite1 libxdamage1 libxrandr2 fonts-liberation \
    && npm install --no-audit --no-fund --ignore-scripts puppeteer-core@24 @sparticuz/chromium@138
COPY tests/browser.mjs .
CMD ["node","browser.mjs"]
