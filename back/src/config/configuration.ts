
export default () => ({
  nodeEnv: process.env.NODE_ENV,
  port: Number.parseInt(process.env.PORT || '3000', 10),
  database: {
    host: process.env.POSTGRES_HOST || 'localhost',
    port: Number.parseInt(process.env.POSTGRES_PORT || '5432', 10),
    user: process.env.POSTGRES_USER || 'your_db_user',
    password: process.env.POSTGRES_PASSWORD || 'your_db_password',
    name: process.env.POSTGRES_NAME || 'your_db_name',
    url: process.env.POSTGRES_URL || `postgresql://${process.env.POSTGRES_USER}:${process.env.POSTGRES_PASSWORD}@${process.env.POSTGRES_HOST}:${process.env.POSTGRES_PORT}/${process.env.POSTGRES_NAME}?schema=public`
  }
});
