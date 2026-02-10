import { plainToInstance } from 'class-transformer';
import { IsEnum, IsNumber, IsString, Max, Min, validateSync } from 'class-validator';

enum Environment {
  Development = 'development',
  Production = 'production',
  Test = 'test',
}

class EnvironmentVariables {

    @IsEnum(Environment)
    NODE_ENV: Environment;

    @IsNumber()
    @Min(1024)
    @Max(65535)
    BACK_PORT: number;


    @IsString()
    POSTGRES_HOST: string;

    @IsNumber()
    @Min(1024)
    @Max(65535)
    POSTGRES_PORT: number;

    @IsString()
    POSTGRES_USER: string;

    @IsString()
    POSTGRES_PASSWORD: string;

    @IsString()
    POSTGRES_NAME: string;

    @IsString()
    MINIO_HOST: string;

    @IsString()
    MINIO_ROOT_USER: string;

    @IsString()
    MINIO_ROOT_PASSWORD: string;

    @IsNumber()
    @Min(1024)
    @Max(65535)
    MINIO_PORT_S3: number;

    @IsNumber()
    @Min(1024)
    @Max(65535)
    MINIO_CONSOLE_PORT: number;

    @IsString()
    USE_SSL: string;
}

export default function validate(config: Record<string, unknown>) {

    const validatedConfig = plainToInstance(
        EnvironmentVariables, 
        config, 
        { enableImplicitConversion: true });

    const errors = validateSync(validatedConfig, { skipMissingProperties: false });

    if (errors.length > 0) {
        throw new Error(errors.toString());
    }
    return validatedConfig;
}