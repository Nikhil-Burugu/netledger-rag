FROM node:24-bookworm-slim AS web
WORKDIR /build
COPY web/package*.json ./
RUN npm ci --no-audit --no-fund
COPY web/ .
RUN npm run build

FROM golang:1.27-bookworm AS go
WORKDIR /build
COPY go.mod go.sum ./
RUN go mod download
COPY cmd/ cmd/
COPY internal/ internal/
ENV CGO_ENABLED=0
RUN go test ./... && go build -o /server ./cmd/server && go build -o /seed ./cmd/seed

FROM debian:bookworm-slim
WORKDIR /app
COPY --from=web /build/dist web/dist
COPY --from=go /server /seed ./
USER 65532:65532
CMD ["sh","-c","./seed && exec ./server"]
