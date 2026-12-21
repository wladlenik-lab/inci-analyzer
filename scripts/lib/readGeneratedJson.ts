import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/** Read an optional build artifact when its developer script actually runs. */
export function readGeneratedJson<T>(relativePath: string, generationHint: string): T {
  const filePath = resolve(process.cwd(), relativePath);
  try {
    return JSON.parse(readFileSync(filePath, 'utf8')) as T;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      throw new Error(`Generated input is missing: ${relativePath}. ${generationHint}`, {
        cause: error,
      });
    }
    throw error;
  }
}
