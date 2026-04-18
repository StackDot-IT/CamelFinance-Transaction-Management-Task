import path from 'path';
import dotenv from 'dotenv';

dotenv.config();

export interface AppConfig {
  databaseUrl: string;
  csvPath: string;
}

function read(key: string, fallback: string): string {
  const value = process.env[key];
  return value !== undefined && value !== '' ? value : fallback;
}

export const config: AppConfig = {
  databaseUrl: read(
    'DATABASE_URL',
    'postgresql://postgres:postgres@localhost:5432/camel_finance',
  ),
  csvPath: path.resolve(read('CSV_PATH', './transactions.csv')),
};

process.env.DATABASE_URL = config.databaseUrl;
