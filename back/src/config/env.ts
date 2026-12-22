import { plainToInstance, Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  validateSync,
} from 'class-validator';

enum Environment {
  Development = 'development',
  Production = 'production',
  Test = 'test',
}

/** Every environment variable the back reads. Startup fails if one is missing or invalid. */
export class Env {
  @IsEnum(Environment)
  NODE_ENV: Environment;

  @IsInt()
  @Min(1)
  @Max(65535)
  BACK_PORT: number;

  @IsString()
  @IsNotEmpty()
  POSTGRES_HOST: string;

  @IsInt()
  @Min(1)
  @Max(65535)
  POSTGRES_PORT: number;

  @IsString()
  @IsNotEmpty()
  POSTGRES_USER: string;

  @IsString()
  @IsNotEmpty()
  POSTGRES_PASSWORD: string;

  @IsString()
  @IsNotEmpty()
  POSTGRES_NAME: string;

  @IsString()
  @IsNotEmpty()
  MINIO_HOST: string;

  @IsInt()
  @Min(1)
  @Max(65535)
  MINIO_PORT_S3: number;

  // Implicit conversion would turn the string "false" into true; any other text stays a string and fails.
  @Transform(({ obj }: { obj: Record<string, unknown> }) =>
    obj.MINIO_USE_SSL === 'true'
      ? true
      : obj.MINIO_USE_SSL === 'false'
        ? false
        : obj.MINIO_USE_SSL,
  )
  @IsBoolean()
  MINIO_USE_SSL: boolean;

  @IsString()
  @IsNotEmpty()
  MINIO_ROOT_USER: string;

  @IsString()
  @IsNotEmpty()
  MINIO_ROOT_PASSWORD: string;

  @IsString()
  @IsNotEmpty()
  MINIO_BUCKET: string;

  /** Base URL the browser uses to load images, e.g. /image behind nginx. */
  @IsString()
  @IsNotEmpty()
  MINIO_PUBLIC_URL: string;

  /** Origin the browser uses to reach the app, e.g. https://recette.solalim.example (no final slash). Writes from another origin get 403. */
  @Matches(/^https?:\/\/[a-z0-9.-]+(:\d{1,5})?$/, {
    message:
      'APP_ORIGIN must look like scheme://host[:port] in lower case, without a final /',
  })
  APP_ORIGIN: string;

  /** Secure session cookie. True unless NODE_ENV=development. Production refuses false. */
  @IsOptional()
  @Transform(({ obj }: { obj: Record<string, unknown> }) =>
    obj.COOKIE_SECURE === 'true'
      ? true
      : obj.COOKIE_SECURE === 'false'
        ? false
        : obj.COOKIE_SECURE,
  )
  @IsBoolean()
  COOKIE_SECURE: boolean;

  /** Parity routes answer 404 until the parity release. Off when missing. */
  @IsOptional()
  @Transform(({ obj }: { obj: Record<string, unknown> }) =>
    obj.FEATURE_PARITE === 'true'
      ? true
      : obj.FEATURE_PARITE === 'false'
        ? false
        : obj.FEATURE_PARITE,
  )
  @IsBoolean()
  FEATURE_PARITE = false;

  /** Password of the test accounts of npm run seed. Development and end-to-end tests only: production refuses it. */
  @IsOptional()
  @Transform(({ obj }: { obj: Record<string, unknown> }) =>
    obj.SEED_PASSWORD === '' ? undefined : obj.SEED_PASSWORD,
  )
  @IsString()
  @MinLength(12)
  @MaxLength(128)
  SEED_PASSWORD?: string;

  /** Folder that replaces MinIO for the end-to-end run without Docker (npm run e2e:local). Never in production. */
  @IsOptional()
  @Transform(({ obj }: { obj: Record<string, unknown> }) =>
    obj.E2E_FAKE_STORAGE_DIR === '' ? undefined : obj.E2E_FAKE_STORAGE_DIR,
  )
  @IsString()
  E2E_FAKE_STORAGE_DIR?: string;

  /** SMTP server for the e-mails (ADR 0009). Empty: nothing is sent, the back only logs that it did not send. */
  @IsOptional()
  @Transform(({ obj }: { obj: Record<string, unknown> }) =>
    obj.SMTP_HOST === '' ? undefined : obj.SMTP_HOST,
  )
  @IsString()
  SMTP_HOST?: string;

  @IsOptional()
  @Transform(({ obj }: { obj: Record<string, unknown> }) =>
    obj.SMTP_PORT === '' ? undefined : Number(obj.SMTP_PORT),
  )
  @IsInt()
  @Min(1)
  @Max(65535)
  SMTP_PORT: number;

  /** True: TLS from the first byte (port 465). False: STARTTLS when the server offers it. */
  @IsOptional()
  @Transform(({ obj }: { obj: Record<string, unknown> }) =>
    obj.SMTP_SECURE === 'true'
      ? true
      : obj.SMTP_SECURE === 'false' || obj.SMTP_SECURE === ''
        ? false
        : obj.SMTP_SECURE,
  )
  @IsBoolean()
  SMTP_SECURE: boolean;

  @IsOptional()
  @Transform(({ obj }: { obj: Record<string, unknown> }) =>
    obj.SMTP_USER === '' ? undefined : obj.SMTP_USER,
  )
  @IsString()
  SMTP_USER?: string;

  @IsOptional()
  @Transform(({ obj }: { obj: Record<string, unknown> }) =>
    obj.SMTP_PASSWORD === '' ? undefined : obj.SMTP_PASSWORD,
  )
  @IsString()
  SMTP_PASSWORD?: string;

  /** Sender address, e.g. "Solalim <noreply@solalim.example>". Required when SMTP_HOST is set. */
  @IsOptional()
  @Transform(({ obj }: { obj: Record<string, unknown> }) =>
    obj.SMTP_FROM === '' ? undefined : obj.SMTP_FROM,
  )
  @IsString()
  SMTP_FROM?: string;

  /** Start of every subject (inventory T8). */
  @IsOptional()
  @Transform(({ obj }: { obj: Record<string, unknown> }) =>
    obj.MAIL_SUBJECT_PREFIX === '' ? undefined : obj.MAIL_SUBJECT_PREFIX,
  )
  @IsString()
  @MaxLength(60)
  MAIL_SUBJECT_PREFIX: string;
}

export function validateEnv(config: Record<string, unknown>): Env {
  const env = plainToInstance(Env, config, { enableImplicitConversion: true });
  const errors = validateSync(env, { skipMissingProperties: false });
  if (errors.length > 0) throw new Error(errors.toString());
  env.COOKIE_SECURE ??= env.NODE_ENV !== Environment.Development;
  if (env.NODE_ENV === Environment.Production && !env.COOKIE_SECURE)
    throw new Error('COOKIE_SECURE=false is refused when NODE_ENV=production');
  if (env.NODE_ENV === Environment.Production && env.SEED_PASSWORD)
    throw new Error('SEED_PASSWORD is refused when NODE_ENV=production');
  if (env.NODE_ENV === Environment.Production && env.E2E_FAKE_STORAGE_DIR)
    throw new Error('E2E_FAKE_STORAGE_DIR is refused when NODE_ENV=production');
  // An empty value became undefined above: the defaults are set here.
  env.SMTP_PORT ??= 587;
  env.SMTP_SECURE ??= false;
  env.MAIL_SUBJECT_PREFIX ??= '[Circuits Courts Civam]';
  if (env.SMTP_HOST && !env.SMTP_FROM)
    throw new Error('SMTP_FROM is required when SMTP_HOST is set');
  if (!env.SMTP_USER !== !env.SMTP_PASSWORD)
    throw new Error('SMTP_USER and SMTP_PASSWORD go together');
  if (env.SMTP_HOST && /[\r\n]/.test(env.SMTP_FROM ?? ''))
    throw new Error('SMTP_FROM must be on one line');
  return env;
}
