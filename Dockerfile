FROM mcr.microsoft.com/playwright:v1.64.1-noble@sha256:7852dc5a7d72f5fe458a597d690f6c42fbc8e9e26ddfa95f8e6ef552558d9bbf

# イメージ作成時点のNode.jsはセキュリティ修正前のことがあるため、同梱のnodesourceリポジトリから最新パッチへ上げる
RUN apt-get update \
  && apt-get install -y --only-upgrade nodejs \
  && rm -rf /var/lib/apt/lists/* \
  && node -v

COPY package*.json /redashbot/
WORKDIR /redashbot
RUN npm ci --omit=dev

COPY . /redashbot

EXPOSE 3000
CMD ["npm", "start"]
