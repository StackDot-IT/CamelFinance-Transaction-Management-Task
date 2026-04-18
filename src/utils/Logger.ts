import fs from 'fs';
import path from 'path';

export interface Logger {
  info(message: string): void;
  warn(message: string): void;
  error(message: string): void;
}

export class FileLogger implements Logger {
  private readonly stream: fs.WriteStream;

  constructor(logDir: string = path.join(process.cwd(), 'logs')) {
    fs.mkdirSync(logDir, { recursive: true });
    const filename = `run_${new Date().toISOString().replace(/[:.]/g, '-')}.log`;
    this.stream = fs.createWriteStream(path.join(logDir, filename), { flags: 'a' });
  }

  info(message: string): void {
    this.write('INFO', message);
  }

  warn(message: string): void {
    this.write('WARN', message);
  }

  error(message: string): void {
    this.write('ERROR', message);
  }

  close(): void {
    this.stream.end();
  }

  private write(level: string, message: string): void {
    const timestamp = new Date().toISOString().replace('T', ' ').slice(0, 19);
    const line = `[${timestamp}] [${level}] ${message}`;
    console.log(line);
    this.stream.write(line + '\n');
  }
}
