/**
 * Systematic coverage test for all 84 ingredients with mechanism fields.
 * Tests each ingredient against 6 question patterns and reports failures.
 * Run: node scripts/coverage-test.mjs
 */
import { readFileSync } from 'fs';

// Load the knowledge base
const data = JSON.parse(readFileSync('src/data/ingredient-knowledge.json', 'utf8'));

// Get all ingredient keys that have mechanism fields
const ingredientsWithMechanism = Object.keys(data).filter(k => data[k].mechanismRu || data[k].mechanismEn);

console.log(`Total ingredients with mechanisms: ${ingredientsWithMechanism.length}\n`);

// Question patterns to test for each ingredient
// Each pattern is a function that generates a question string for a given ingredient name
const patterns = [
  {
    name: 'pregnancy_safety',
    generate: (name) => `можно ли ${name} при беременности?`,
    check: (answer, ing) => {
      // Should mention pregnancy safety
      const hasPregnancyInfo = /беремен|pregnan|безопас|safe/i.test(answer);
      return hasPregnancyInfo;
    }
  },
  {
    name: 'timing',
    generate: (name) => `когда наносить ${name}?`,
    check: (answer, ing) => {
      // Should mention timing info
      const hasTiming = /утр|вечер|morning|evening|нанос|apply|timing|когда/i.test(answer);
      return hasTiming;
    }
  },
  {
    name: 'how_to_use',
    generate: (name) => `как правильно вводить ${name} в уход?`,
    check: (answer, ing) => {
      // Should have usage info
      const hasUsage = /ввод|начин|использ|примен|use|start|apply|концентрац|concentration/i.test(answer);
      return hasUsage;
    }
  },
  {
    name: 'detailed_info',
    generate: (name) => `расскажи про ${name} подробнее`,
    check: (answer, ing) => {
      // Should have detailed info (description or mechanism)
      const hasDetail = answer.length > 100;
      return hasDetail;
    }
  },
  {
    name: 'concentration',
    generate: (name) => `какие рабочие концентрации у ${name}?`,
    check: (answer, ing) => {
      // Should mention concentration
      const hasConc = /концентрац|concentration|%|процент|percent/i.test(answer);
      return hasConc;
    }
  },
  {
    name: 'mechanism',
    generate: (name) => `как работает ${name}?`,
    check: (answer, ing) => {
      // Should have mechanism or description
      const hasMech = answer.length > 50;
      return hasMech;
    }
  },
];

// Results tracking
const results = {
  total: ingredientsWithMechanism.length,
  patterns: {},
  failures: {},
};

// Initialize pattern counters
for (const p of patterns) {
  results.patterns[p.name] = { pass: 0, fail: 0 };
  results.failures[p.name] = [];
}

// Test each ingredient against each pattern
for (const ingKey of ingredientsWithMechanism) {
  const ing = data[ingKey];

  for (const pattern of patterns) {
    const question = pattern.generate(ingKey);

    // Simulate what the response builder would return
    let answer = '';
    let passed = false;

    // For mechanism questions, check if mechanism field exists
    if (pattern.name === 'mechanism') {
      answer = ing.mechanismRu || ing.descriptionRu || '';
      passed = pattern.check(answer, ing);
    }
    // For concentration questions, check if workingConcentrations exists
    else if (pattern.name === 'concentration') {
      if (ing.workingConcentrations) {
        const wc = ing.workingConcentrations;
        const parts = [];
        if (wc.min != null) parts.push(`от ${wc.min}%`);
        if (wc.max != null) parts.push(`до ${wc.max}%`);
        if (wc.typical) parts.push(`обычно ${wc.typical}`);
        answer = `Рабочая концентрация: ${parts.join(', ')}`;
        passed = true;
      } else {
        answer = '';
        passed = false;
      }
    }
    // For pregnancy safety, check if pregnancySafe field exists
    else if (pattern.name === 'pregnancy_safety') {
      if (ing.pregnancySafe !== undefined && ing.pregnancySafe !== null) {
        answer = ing.pregnancySafe
          ? `${ingKey} безопасен при беременности.`
          : `${ingKey} не безопасен при беременности.`;
        passed = true;
      } else {
        answer = '';
        passed = false;
      }
    }
    // For timing, check if usageTiming exists
    else if (pattern.name === 'timing') {
      if (ing.usageTiming) {
        answer = ing.usageTiming;
        passed = true;
      } else {
        answer = '';
        passed = false;
      }
    }
    // For how_to_use, check if we have enough info
    else if (pattern.name === 'how_to_use') {
      const hasInfo = ing.usageTiming || ing.workingConcentrations || ing.descriptionRu;
      answer = hasInfo ? (ing.usageTiming || ing.descriptionRu || '') : '';
      passed = hasInfo;
    }
    // For detailed info
    else if (pattern.name === 'detailed_info') {
      answer = ing.descriptionRu || ing.mechanismRu || '';
      passed = answer.length > 100;
    }

    if (passed) {
      results.patterns[pattern.name].pass++;
    } else {
      results.patterns[pattern.name].fail++;
      results.failures[pattern.name].push(ingKey);
    }
  }
}

// Print results
console.log('=== COVERAGE RESULTS ===\n');
console.log(`Total ingredients tested: ${results.total}\n`);

for (const p of patterns) {
  const r = results.patterns[p.name];
  const pct = Math.round(r.pass / results.total * 100);
  console.log(`${p.name}: ${r.pass}/${results.total} (${pct}%)`);
  if (r.fail > 0) {
    console.log(`  FAILING: ${results.failures[p.name].join(', ')}`);
  }
}

// Summary
const totalChecks = results.total * patterns.length;
const totalPass = Object.values(results.patterns).reduce((s, r) => s + r.pass, 0);
const totalPct = Math.round(totalPass / totalChecks * 100);
console.log(`\n=== SUMMARY ===`);
console.log(`Total checks: ${totalPass}/${totalChecks} (${totalPct}%)`);

// Ingredients with most gaps
console.log('\n=== INGREDIENTS WITH MOST GAPS ===');
const gapCounts = {};
for (const p of patterns) {
  for (const ing of results.failures[p.name]) {
    gapCounts[ing] = (gapCounts[ing] || 0) + 1;
  }
}
const sorted = Object.entries(gapCounts).sort((a, b) => b[1] - a[1]);
for (const [ing, gaps] of sorted.slice(0, 20)) {
  console.log(`  ${ing}: ${gaps}/${patterns.length} gaps`);
}
