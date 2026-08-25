import { describe, expect, it } from 'vitest';
import { GOLDEN_DATASET } from '../../data/goldenDataset';
import { resolveIngredientsByNamesSync } from '../ingredientDbService';
import { analyzeProductWithRouter } from '../ProductAnalyzerRouter';

describe('Golden Dataset Calibration Tests', () => {
  it.each(GOLDEN_DATASET)('analyzes $name ($category) correctly', async (product) => {
    // 1. Arrange
    const profile = { skinType: 'normal', concerns: [], allergies: [] } as any;

    // Convert array of ingredients to a string
    const names = product.ingredients.map((i) => i.name);
    const rawInci = names.join(', ');

    // 2. Act
    const result = await analyzeProductWithRouter({
      rawComposition: rawInci,
      productType: {
        id: product.category,
        title: product.name,
        description: '',
        icon: '',
        type: 'face',
      },
      profile,
    });

    // 3. Assert Overall Score
    // Overall score in Phase 2+ is 0-100, but in legacy AnalysisResult it is converted to 0-10
    // So we multiply legacy scoreRange bounds by 10 if we're testing the router directly which returns legacy format
    const score = result.overallScore;
    const [minScore, maxScore] = product.expected.scoreRange;
    expect(score).toBeGreaterThanOrEqual(minScore);
    expect(score).toBeLessThanOrEqual(maxScore);

    // 4. Assert Red Flags
    if (product.expected.redFlags) {
      // In the output, red flags are represented as warnings or findings
      const warningTexts = result.warnings.join(' ');
      const findingTexts =
        result.structuredReport?.findings.map((f) => f.name + ' ' + f.note).join(' ') || '';
      const allAlerts = warningTexts + ' ' + findingTexts;

      for (const expectedFlag of product.expected.redFlags) {
        // Just checking if the string appears somewhere. Since IDs aren't directly exposed in AnalysisResult,
        // we might have to check for keywords associated with those red flags.
        // Actually, for "unstable_avobenzone", the message might contain "Авобензон без стабилизаторов".
        // Let's modify the check to look for the exact string we defined in golden dataset,
        // assuming we change the dataset to expect string messages instead of IDs.
        expect(allAlerts.toLowerCase()).toContain(expectedFlag.toLowerCase());
      }
    }

    // 5. Assert Key Findings (search in verdicts or descriptions)
    if (product.expected.keyFindings) {
      const allText = [
        result.structuredReport?.flash_verdict || '',
        result.structuredReport?.conclusion || '',
        ...(result.structuredReport?.findings.map((f) => f.name + ' ' + f.note) || []),
        ...result.scales.map((s) => s.description),
      ].join(' ');

      for (const finding of product.expected.keyFindings) {
        expect(allText.toLowerCase()).toContain(finding.toLowerCase());
      }
    }
  });
});
