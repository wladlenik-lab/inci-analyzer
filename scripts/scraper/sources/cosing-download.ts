/**
 * Auto-download and parse CosIng (EU Commission) ingredient database.
 * CosIng is available at: https://ec.europa.eu/growth/tools-databases/cosing/
 * We download the public Excel export.
 */

import fs from 'fs';
import https from 'https';
import path from 'path';
import { createRequire } from 'module';
import { normalizeName } from '../normalizer.js';
import type { RawIngredient } from './obf.js';

const require = createRequire(import.meta.url);
const xlsx = require('xlsx');

const COSING_URL = 'https://ec.europa.eu/growth/tools-databases/cosing/pdf/?dir=ingredients';
const COSING_FALLBACK_URL = 'https://github.com/merlos/cosing/raw/main/cosing-database.xlsx';
const LOCAL_PATH = 'data/cosing-database.xlsx';

function downloadFile(url: string, dest: string, maxRedirects = 5): Promise<void> {
  return new Promise((resolve, reject) => {
    if (maxRedirects <= 0) { reject(new Error('Too many redirects')); return; }

    const file = fs.createWriteStream(dest);
    https.get(url, { timeout: 30000 }, (res) => {
      // Handle redirects (301, 302, 307, 308)
      if ((res.statusCode === 301 || res.statusCode === 302 || res.statusCode === 307 || res.statusCode === 308) && res.headers.location) {
        file.close();
        fs.unlinkSync(dest);
        const redirectUrl = new URL(res.headers.location, url).href;
        console.log(`[Download] Redirect ${res.statusCode} -> ${redirectUrl.slice(0, 80)}...`);
        downloadFile(redirectUrl, dest, maxRedirects - 1).then(resolve).catch(reject);
        return;
      }

      if (res.statusCode !== 200) {
        file.close();
        fs.unlinkSync(dest);
        reject(new Error(`HTTP ${res.statusCode}`));
        return;
      }

      // Validate content type (not HTML error page)
      const contentType = res.headers['content-type'] || '';
      if (contentType.includes('text/html')) {
        file.close();
        fs.unlinkSync(dest);
        reject(new Error('Received HTML instead of file'));
        return;
      }

      res.pipe(file);
      file.on('finish', () => { file.close(); resolve(); });
      file.on('error', (err) => { fs.unlinkSync(dest); reject(err); });
    }).on('error', (err) => { fs.unlinkSync(dest); reject(err); });
  });
}

export async function downloadAndParseCosing(): Promise<RawIngredient[]> {
  const resolved = path.resolve(LOCAL_PATH);

  if (!fs.existsSync(resolved)) {
    console.log('[CosIng] Downloading database...');
    try {
      await downloadFile(COSING_FALLBACK_URL, resolved);
      console.log(`[CosIng] Downloaded to ${resolved}`);
    } catch (err) {
      console.warn('[CosIng] Download failed:', (err as Error).message);
      console.warn('[CosIng] Please download manually from https://ec.europa.eu/growth/tools-databases/cosing/');
      return [];
    }
  }

  console.log(`[CosIng] Parsing ${resolved}...`);

  // Validate file is not HTML error page
  const fileHead = fs.readFileSync(resolved, 'utf-8').slice(0, 200);
  if (fileHead.includes('<!DOCTYPE') || fileHead.includes('<html')) {
    console.warn('[CosIng] Downloaded file is HTML, not Excel. Skipping.');
    fs.unlinkSync(resolved);
    return [];
  }

  let workbook;
  try {
    workbook = xlsx.readFile(resolved);
  } catch (err) {
    console.warn('[CosIng] Failed to parse Excel:', (err as Error).message);
    return [];
  }
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  const rows: any[] = xlsx.utils.sheet_to_json(sheet, { header: 1, defval: '' });

  const ingredients: RawIngredient[] = [];
  const seen = new Set<string>();

  for (const row of rows) {
    if (!Array.isArray(row) || row.length < 2) continue;
    const nameCell = String(row[0] || row[1] || '').trim();
    if (!nameCell || nameCell.toLowerCase().includes('inci')) continue;

    const key = normalizeName(nameCell);
    if (!key || seen.has(key)) continue;
    seen.add(key);

    const functions: string[] = [];
    const aliases: string[] = [];

    for (let i = 1; i < row.length; i++) {
      const cell = String(row[i] || '').trim();
      if (!cell || cell.length > 100) continue;
      // Heuristic: CAS numbers have dashes
      if (/^\d{2,7}-\d{2}-\d$/.test(cell)) {
        aliases.push(cell);
      } else if (cell.length > 2) {
        functions.push(cell);
      }
    }

    ingredients.push({
      source: 'cosing',
      name: key,
      displayName: nameCell,
      aliases: aliases.slice(0, 10),
      description: '',
      functions: functions.slice(0, 10),
      category: 'other',
      pregnancySafe: null,
      comedogenic: null,
      conflicts: [],
      synergies: [],
    });
  }

  console.log(`[CosIng] Parsed ${ingredients.length} unique ingredients.`);
  return ingredients;
}
