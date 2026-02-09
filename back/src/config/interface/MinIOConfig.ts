export interface MinIOConfig {
    hostMinIO: string;
    rootUser: string;
    rootPassword: string;
    portS3: number;
    consolePort: number;
    useSSL: boolean;
}