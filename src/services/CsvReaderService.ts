import fs from 'fs';
import { parse } from 'csv-parse/sync';
import { RawTransaction } from '../domain/entities/Transaction';

export class CsvReaderService {
  read(filePath: string): RawTransaction[] {
    const content = fs.readFileSync(filePath, { encoding: 'utf-8' });
    const records = parse(content, {
      columns: true,
      skip_empty_lines: true,
      trim: true,
      bom: true,
    });
    return records as RawTransaction[];
  }
}
