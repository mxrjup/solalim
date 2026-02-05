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
    DATABASE_URL: string;
}

export default function validate(config: Record<string, unknown>) {

    console.debug(config);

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