/**
 * Ingredient Prioritization Script
 * 
 * Определяет какие ингредиенты из Tier 2/3 нужно верифицировать первыми
 * на основе частоты встречаемости в OBF данных.
 */

import * as fs from 'fs';
import { KNOWN_DATABASE } from './known-database.js';
import { fetchPubChemData } from './tier2/pubchem.js';

interface Candidate {
  name: string;
  frequency: number;
  hasRating: boolean;
  hasComedogenic: boolean;
  hasSkinTypeFit: boolean;
  priority: number;
  reason: string;
}

function calculatePriority(candidate: Candidate): number {
  let score = candidate.frequency * 10;
  
  // Бонус за отсутствие критичных данных
  if (!candidate.hasComedogenic) score += 50;
  if (!candidate.hasSkinTypeFit) score += 30;
  if (!candidate.hasRating) score += 40;
  
  return score;
}

function normalizeName(name: string): string {
  return name.toLowerCase().trim().replace(/\s+/g, ' ');
}

async function enrichCandidate(inciName: string): Promise<void> {
  const key = normalizeName(inciName);
  if (KNOWN_DATABASE[key]) {
    console.log(`Skip: "${key}" already in KNOWN_DATABASE`);
    return;
  }

  console.log(`\nPubChem lookup: ${inciName}...`);
  const pubchem = await fetchPubChemData(inciName);
  const draft = {
    name: key,
    displayName: inciName.replace(/\b\w/g, (c) => c.toUpperCase()),
    aliases: (pubchem?.synonyms ?? [])
      .map((s) => s.toLowerCase().trim())
      .filter((s) => s !== key && s.length > 2 && s.length < 80)
      .slice(0, 8),
    category: 'unknown',
    rating: null,
    comedogenic: null,
    fungalAcneSafe: null,
    pregnancySafe: null,
    description: pubchem?.description ?? pubchem?.iupacName ?? '',
    notes: 'DRAFT — verify CIR/EWG/comedogenic before merge into known-database.ts',
    source: 'pubchem_draft',
    tier: 1,
    verified: false,
    pubchem: pubchem
      ? {
          cid: pubchem.cid,
          molecularFormula: pubchem.molecularFormula,
          molecularWeight: pubchem.molecularWeight,
          casNumber: pubchem.casNumber,
        }
      : null,
  };

  const outDir = 'scripts/scraper/output';
  fs.mkdirSync(outDir, { recursive: true });
  const outFile = `${outDir}/draft-${key.replace(/[^a-z0-9]+/g, '-')}.json`;
  fs.writeFileSync(outFile, JSON.stringify(draft, null, 2), 'utf-8');
  console.log(JSON.stringify(draft, null, 2));
  console.log(`Saved draft → ${outFile}`);
}

async function enrichFromPriorityFile(file: string, limit: number): Promise<void> {
  const raw = JSON.parse(fs.readFileSync(file, 'utf-8')) as {
    top200?: { name: string }[];
  };
  const names = (raw.top200 ?? [])
    .map((c) => c.name)
    .filter((n) => !KNOWN_DATABASE[normalizeName(n)])
    .slice(0, limit);

  console.log(`Enriching ${names.length} candidates from ${file}...`);
  for (const name of names) {
    await enrichCandidate(name);
  }
}

async function runEnrichMode(args: string[]): Promise<void> {
  if (args[0] === '--from') {
    const file = args[1] || 'data/candidates-priority.json';
    const limitIdx = args.indexOf('--limit');
    const limit = limitIdx >= 0 ? Number(args[limitIdx + 1]) || 5 : 5;
    await enrichFromPriorityFile(file, limit);
    return;
  }

  const inciName = args.join(' ').trim();
  if (!inciName) {
    console.error('Usage:');
    console.error('  npx tsx scripts/scraper/prioritize-candidates.ts --enrich "inci name"');
    console.error('  npx tsx scripts/scraper/prioritize-candidates.ts --enrich --from data/candidates-priority.json --limit 5');
    process.exit(1);
  }
  await enrichCandidate(inciName);
}

function main() {
  const args = process.argv.slice(2);
  if (args[0] === '--enrich') {
    runEnrichMode(args.slice(1)).catch((err) => {
      console.error(err);
      process.exit(1);
    });
    return;
  }

  console.log('=== Ingredient Prioritization ===\n');
  
  // Загружаем enriched данные
  const enrichedPath = 'data/ingredients-enriched.json';
  if (!fs.existsSync(enrichedPath)) {
    console.error('File not found:', enrichedPath);
    process.exit(1);
  }
  
  const enriched = JSON.parse(fs.readFileSync(enrichedPath, 'utf-8'));
  console.log(`Total enriched ingredients: ${enriched.length}`);
  
  // Считаем частоту из OBF кэшей
  const frequencyMap = new Map<string, number>();
  
  const cacheFiles = fs.readdirSync('data').filter(f => f.startsWith('.cache-obf-'));
  console.log(`Processing ${cacheFiles.length} OBF cache files...`);
  
  for (const file of cacheFiles) {
    try {
      const data = JSON.parse(fs.readFileSync(`data/${file}`, 'utf-8'));
      for (const ing of data) {
        const name = ing.name?.toLowerCase();
        if (name) {
          frequencyMap.set(name, (frequencyMap.get(name) || 0) + 1);
        }
      }
    } catch (e) {
      // Skip problematic files
    }
  }
  
  // Формируем кандидатов
  const candidates: Candidate[] = [];
  
  for (const ing of enriched) {
    const name = ing.name?.toLowerCase();
    if (!name) continue;
    
    // Пропускаем уже верифицированные (есть в KNOWN_DATABASE)
    if (KNOWN_DATABASE[name]) continue;
    
    const frequency = frequencyMap.get(name) || 0;
    
    // Интересуют только ингредиенты с частотой > 10
    if (frequency < 10) continue;
    
    const candidate: Candidate = {
      name: ing.name,
      frequency,
      hasRating: ing.rating !== null && ing.rating !== undefined,
      hasComedogenic: ing.comedogenic !== null && ing.comedogenic !== undefined,
      hasSkinTypeFit: ing.skinTypeFit !== null && ing.skinTypeFit !== undefined,
      priority: 0,
      reason: '',
    };
    
    candidate.priority = calculatePriority(candidate);
    
    const reasons: string[] = [];
    if (!candidate.hasComedogenic) reasons.push('no-comedogenic');
    if (!candidate.hasSkinTypeFit) reasons.push('no-skin-fit');
    if (!candidate.hasRating) reasons.push('no-rating');
    if (frequency > 100) reasons.push('very-common');
    else if (frequency > 50) reasons.push('common');
    
    candidate.reason = reasons.join(', ');
    candidates.push(candidate);
  }
  
  // Сортируем по приоритету
  candidates.sort((a, b) => b.priority - a.priority);
  
  // Топ-200 для верификации
  const top200 = candidates.slice(0, 200);
  
  console.log(`\nTop 200 candidates for verification:\n`);
  console.log('| # | Ingredient | Frequency | Missing Data | Priority |');
  console.log('|---|-----------|-----------|--------------|----------|');
  
  top200.slice(0, 30).forEach((c, i) => {
    const missing = [
      !c.hasComedogenic && 'comedogenic',
      !c.hasSkinTypeFit && 'skin-fit',
      !c.hasRating && 'rating'
    ].filter(Boolean).join(', ');
    
    console.log(`| ${i + 1} | ${c.name} | ${c.frequency} | ${missing || 'none'} | ${c.priority} |`);
  });
  
  // Группировка по категориям
  const byCategory = new Map<string, Candidate[]>();
  
  // Простая категоризация по имени
  for (const c of top200) {
    let category = 'other';
    const name = c.name.toLowerCase();
    
    if (name.includes('oil') || name.includes('butter') || name.includes('wax')) category = 'emollient';
    else if (name.includes('alcohol') && !name.includes('cetearyl') && !name.includes('stearyl')) category = 'alcohol';
    else if (name.includes('surfactant') || name.includes('sulfate') || name.includes('betaine')) category = 'surfactant';
    else if (name.includes('paraben') || name.includes('phenoxyethanol')) category = 'preservative';
    else if (name.includes('glycol') || name.includes('glycerin') || name.includes('hyaluron')) category = 'humectant';
    else if (name.includes('silicone') || name.includes('dimethicone') || name.includes('cyclo')) category = 'silicone';
    else if (name.includes('extract') || name.includes('leaf') || name.includes('flower')) category = 'botanical';
    else if (name.includes('acid') || name.includes('aha') || name.includes('bha')) category = 'acid';
    else if (name.includes('peptide') || name.includes('protein')) category = 'peptide';
    
    if (!byCategory.has(category)) byCategory.set(category, []);
    byCategory.get(category)!.push(c);
  }
  
  console.log(`\n\nBy category (top 200):`);
  for (const [cat, list] of byCategory) {
    console.log(`  ${cat}: ${list.length}`);
  }
  
  // Сохраняем результат
  const output = {
    generatedAt: new Date().toISOString(),
    totalCandidates: candidates.length,
    top200: top200.map(c => ({
      name: c.name,
      frequency: c.frequency,
      missing: {
        rating: !c.hasRating,
        comedogenic: !c.hasComedogenic,
        skinTypeFit: !c.hasSkinTypeFit,
      },
      priority: c.priority,
    })),
  };
  
  fs.writeFileSync('data/candidates-priority.json', JSON.stringify(output, null, 2));
  console.log(`\n✅ Saved to data/candidates-priority.json`);
}

main();
