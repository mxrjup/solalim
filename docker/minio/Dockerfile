# MinIO no longer publishes community images (Docker Hub and quay.io): build the last
# community release from source. See docs/adr/0004-minio-image-from-source.md.
FROM golang:1.25-alpine AS build
ARG MINIO_RELEASE=RELEASE.2025-10-15T17-29-55Z
RUN apk add --no-cache git \
  && CGO_ENABLED=0 go install -trimpath -ldflags "-s -w" "github.com/minio/minio@${MINIO_RELEASE}"

FROM alpine:3.22
COPY --from=build /go/bin/minio /usr/bin/minio
RUN adduser -D -H -u 1000 minio && mkdir /data && chown minio /data
USER minio
EXPOSE 9000 9001
ENTRYPOINT ["minio"]
