# MinIO no longer publishes community images (Docker Hub and quay.io): build the last
# community release from source. See docs/adr/0004-minio-image-from-source.md.
FROM golang:1.25-alpine AS build
ARG MINIO_RELEASE=RELEASE.2025-10-15T17-29-55Z
RUN apk add --no-cache git \
  && git clone --depth 1 --branch "${MINIO_RELEASE}" https://github.com/minio/minio /src
WORKDIR /src
# The repo's go.sum checks every module locally (no sum.golang.org lookup per module,
# which failed in CI). The retry covers short proxy outages.
RUN for i in 1 2 3; do go mod download && break; sleep 10; done \
  && CGO_ENABLED=0 go build -trimpath -ldflags "-s -w" -o /usr/bin/minio .

FROM alpine:3.22
COPY --from=build /usr/bin/minio /usr/bin/minio
RUN adduser -D -H -u 1000 minio && mkdir /data && chown minio /data
USER minio
EXPOSE 9000 9001
ENTRYPOINT ["minio"]
