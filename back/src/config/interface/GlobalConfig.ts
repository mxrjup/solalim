import { DatabaseConfig } from './DatabaseConfig';
import { MinIOConfig } from './MinIOConfig';

export interface GlobalConfig {
    port: number;
    database: DatabaseConfig;
    minIO: MinIOConfig
}