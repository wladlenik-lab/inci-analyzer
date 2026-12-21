import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const migration = readFileSync('supabase/migrations/20261221000000_knowledge_validation.sql', 'utf8');

describe('admin_upsert_knowledge SQL validation', () => {
  it('keeps the admin RPC pinned, restricted, and schema checked', () => {
    expect(migration).toMatch(/SECURITY DEFINER\s+SET search_path = ''/i);
    expect(migration).toMatch(/public\.is_current_user_admin\(\)/i);
    expect(migration).toMatch(/data must be a JSON object/i);
    expect(migration).toMatch(/unsupported knowledge field/i);
    expect(migration).toMatch(/evidenceGrade A requires a structured citation ID/i);
    expect(migration).toMatch(/source contains a blocked commercial/i);
    expect(migration).toMatch(/workingConcentrations min cannot exceed max/i);
    expect(migration).toMatch(/data = public\.ingredient_knowledge_custom\.data \|\| EXCLUDED\.data/i);
    expect(migration).toMatch(/REVOKE EXECUTE ON FUNCTION public\.admin_upsert_knowledge/i);
    expect(migration).toMatch(/GRANT EXECUTE ON FUNCTION public\.admin_upsert_knowledge.*authenticated/i);
  });
});
