import { DatabaseConfig } from './DatabaseConfig';

export interface GlobalConfig {
    port: number;
    database: DatabaseConfig;
}