export const configuration = () => ({
  nodeEnv: process.env.NODE_ENV,
  port: Number.parseInt(process.env.PORT || '3000', 10),
  database: {
    host: process.env.POSTGRES_HOST || 'localhost',
    port: Number.parseInt(process.env.POSTGRES_PORT || '5432', 10),
    user: process.env.POSTGRES_USER || 'your_db_user',
    password: process.env.POSTGRES_PASSWORD || 'your_db_password',
    name: process.env.POSTGRES_NAME || 'your_db_name',
    url:
      process.env.POSTGRES_URL ||
      `postgresql://${process.env.POSTGRES_USER}:${process.env.POSTGRES_PASSWORD}@${process.env.POSTGRES_HOST}:${process.env.POSTGRES_PORT}/${process.env.POSTGRES_NAME}?schema=public`,
  },
  minIO: {
    hostMinIO: process.env.MINIO_HOST || 'localhost',
    rootUser: process.env.MINIO_ROOT_USER || 'your_minio_root_user',
    rootPassword: process.env.MINIO_ROOT_PASSWORD || 'your_minio_root_password',
    portS3: Number.parseInt(process.env.MINIO_PORT_S3 || '9000', 10),
    consolePort: Number.parseInt(process.env.MINIO_CONSOLE_PORT || '9001', 10),
    useSSL: process.env.USE_SSL === 'true',
  },
});
