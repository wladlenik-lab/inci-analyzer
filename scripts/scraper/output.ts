/**
 * Write final JSON to disk.
 */
import fs from 'fs';
import path from 'path';

export function writeJson(data: unknown, filePath: string): void {
  const resolved = path.resolve(filePath);
  const dir = path.dirname(resolved);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(resolved, JSON.stringify(data, null, 2), 'utf-8');
  console.log(`Written ${(data as any[]).length} entries to ${resolved}`);
}
