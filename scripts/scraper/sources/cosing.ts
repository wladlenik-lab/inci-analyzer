/**
 * CosIng (EU Commission) parser.
 * Reads a local Excel file and extracts INCI ingredients with functions/restrictions.
 */

import fs from 'fs';
import path from 'path';
import * as xlsx from 'xlsx';
import { normalizeName } from '../normalizer.js';
import type { RawIngredient } from './obf.js';

export function parseCosingExcel(filePath: string): RawIngredient[] {
  const resolved = path.resolve(filePath);
  if (!fs.existsSync(resolved)) {
    console.warn(`[CosIng] File not found: ${resolved}`);
    return [];
  }

  console.log(`[CosIng] Parsing ${resolved}...`);
  const workbook = xlsx.readFile(resolved);
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  const rows: any[] = xlsx.utils.sheet_to_json(sheet, { header: 1, defval: '' });

  const ingredients: RawIngredient[] = [];
  const seen = new Set<string>();

  // Skip header row(s), assume first few rows may be headers
  for (const row of rows) {
    if (!Array.isArray(row) || row.length < 2) continue;
    // Try to find INCI name and function columns
    // CosIng typically has: INCI name, CAS, EC, Function, Conditions
    const nameCell = String(row[0] || row[1] || '').trim();
    if (!nameCell || nameCell.toLowerCase().includes('inci')) continue; // skip header

    const key = normalizeName(nameCell);
    if (!key || seen.has(key)) continue;
    seen.add(key);

    // Heuristic: look for function/restriction columns
    const functions: string[] = [];
    for (let i = 1; i < row.length; i++) {
      const cell = String(row[i] || '').trim();
      if (cell && cell.length < 100) {
        functions.push(cell);
      }
    }

    ingredients.push({
      source: 'cosing',
      name: key,
      displayName: nameCell,
      aliases: [],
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
