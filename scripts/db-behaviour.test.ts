// @vitest-environment node
/**
 * Поведение базы на настоящем Postgres (см. scripts/lib/pgHarness.ts).
 *
 * Статический линтер миграций проверяет текст, а эти тесты — что функции
 * действительно вызываются, а чужая роль получает отказ.
 */
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startPgHarness, type PgHarness } from './lib/pgHarness';

let h: PgHarness;
let admin: string;

beforeAll(async () => {
  h = await startPgHarness();
  admin = await h.createUser({ email: 'admin@example.com', admin: true });
}, 60_000);
afterAll(() => h.close());

describe('профиль', () => {
  it.each([
    ['is_admin', 'true'],
    ['is_premium', 'true'],
    ['telegram_id', '777'],
    ['email', `'admin@example.com'`],
  ])('человек не может сам себе поменять %s', async (column, value) => {
    const id = await h.createUser();
    await expect(
      h.as('authenticated', id, `UPDATE user_profiles SET ${column} = ${value} WHERE user_id = '${id}'`),
    ).rejects.toThrow(/privilege fields/);
  });

  it('видит только свою строку', async () => {
    const id = await h.createUser();
    const rows = await h.as<{ user_id: string }>('authenticated', id, 'SELECT user_id FROM user_profiles');
    expect(rows).toEqual([{ user_id: id }]);
    expect(await h.as('anon', null, 'SELECT user_id FROM user_profiles')).toEqual([]);
  });

  it('раздутый профиль отклоняется, а странный возраст просто очищается', async () => {
    const id = await h.createUser();
    await expect(
      h.as(
        'authenticated',
        id,
        `UPDATE user_profiles SET cosmetic_bag = to_jsonb(repeat('x', 2000000)) WHERE user_id = '${id}'`,
      ),
    ).rejects.toThrow(/too large/);
    await h.as('authenticated', id, `SELECT save_user_profile('{"age":"-500","first_name":"A"}', 0)`);
    const [row] = await h.as<{ age: number | null; first_name: string }>(
      'authenticated',
      id,
      'SELECT age, first_name FROM user_profiles',
    );
    expect(row).toEqual({ age: null, first_name: 'A' });
  });

  it('миграцию ревью можно применить повторно: данные на месте, ошибок нет', async () => {
    const id = await h.createUser();
    await h.as('authenticated', id, `SELECT save_user_profile('{"first_name":"Аня"}', 0)`);
    const sql = readFileSync('supabase/migrations/20261228000000_review_hardening.sql', 'utf8');
    await h.db.exec(sql);
    const { rows } = await h.db.query<{ first_name: string }>(
      'SELECT first_name FROM public.user_profiles WHERE user_id = $1',
      [id],
    );
    expect(rows).toEqual([{ first_name: 'Аня' }]);
  });

  it('давно раздутый профиль не мешает посторонним записям в ту же строку', async () => {
    const id = await h.createUser();
    await h.db.exec(`
      ALTER TABLE public.user_profiles DISABLE TRIGGER sanitize_user_profile_row;
      UPDATE public.user_profiles SET cosmetic_bag = to_jsonb(repeat('x', 2000000)) WHERE user_id = '${id}';
      ALTER TABLE public.user_profiles ENABLE TRIGGER sanitize_user_profile_row;
      UPDATE public.user_profiles SET telegram_id = 777001 WHERE user_id = '${id}';
    `);
    const { rows } = await h.db.query<{ telegram_id: string }>(
      'SELECT telegram_id::text FROM public.user_profiles WHERE user_id = $1',
      [id],
    );
    expect(rows).toEqual([{ telegram_id: '777001' }]);
  });

  it('старая ревизия даёт конфликт, а не затирает чужие правки', async () => {
    const id = await h.createUser();
    const save = (rev: number, name: string) =>
      h.as<{ r: { status: string } }>(
        'authenticated',
        id,
        'SELECT save_user_profile($1::jsonb, $2) AS r',
        [JSON.stringify({ first_name: name }), rev],
      );
    expect((await save(0, 'A'))[0].r.status).toBe('success');
    expect((await save(0, 'B'))[0].r.status).toBe('conflict');
  });
});

describe('лимиты', () => {
  it('один человек не может завалить очередь верификации', async () => {
    const id = await h.createUser();
    for (let batch = 0; batch < 4; batch++) {
      await h.as(
        'authenticated',
        id,
        `SELECT report_unknown_ingredients((SELECT jsonb_agg(jsonb_build_object('name', 'junk-${batch}-' || i))
           FROM generate_series(1, 600) i))`,
      );
    }
    const { rows } = await h.db.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM ingredient_verification_queue WHERE name LIKE 'junk-%'`,
    );
    expect(rows[0].n).toBe(1500);
  });

  it('не больше 100 шар в сутки', async () => {
    const id = await h.createUser();
    const share = (from: number, to: number) =>
      h.as(
        'authenticated',
        id,
        `SELECT create_shared_analysis('s-${id}-' || i, 'P', 'serum', 7, 10) FROM generate_series(${from}, ${to}) i`,
      );
    await share(1, 100);
    await expect(share(101, 101)).rejects.toThrow(/Share limit/);
  });
});

describe('админка', () => {
  it('закрыта для обычного человека и гостя', async () => {
    const id = await h.createUser();
    const calls = [
      'admin_search_users()',
      'admin_dashboard_stats()',
      'admin_daily_activity()',
      'admin_list_users(5)',
      'admin_list_error_logs()',
      'admin_list_product_queue()',
      'admin_list_verification_queue()',
      `admin_toggle_premium('${id}', true)`,
      `admin_set_queue_status_many(ARRAY['x'], 'skipped')`,
      'product_engagement_scores(30)',
    ];
    for (const call of calls) {
      await expect(h.as('authenticated', id, `SELECT * FROM ${call}`), call).rejects.toThrow(
        /admin access required/,
      );
      await expect(h.as('anon', null, `SELECT * FROM ${call}`), call).rejects.toThrow(
        /permission denied/,
      );
    }
  });

  it('ищет по всей базе, а спецсимволы не работают как шаблон', async () => {
    const id = await h.createUser({ email: 'needle_100%@example.com' });
    const search = (q: string) =>
      h.as<{ user_id: string; total_count: number }>(
        'authenticated',
        admin,
        'SELECT user_id, total_count FROM admin_search_users($1)',
        [q],
      );
    expect((await search('NEEDLE_100%')).map((r) => r.user_id)).toEqual([id]);
    expect((await search(id)).map((r) => r.user_id)).toEqual([id]);
    expect(await search('needle%zzz')).toEqual([]);
  });

  it('аналитика спроса и сводка действительно вызываются', async () => {
    const id = await h.createUser();
    await h.as(
      'authenticated',
      id,
      `SELECT report_product_events('[{"productKey":"abc-1","event":"add_bag"},{"productKey":"abc-2","event":"card_view"}]')`,
    );
    const scores = await h.as<{ product_key: string; score: number }>(
      'authenticated',
      admin,
      'SELECT product_key, score FROM product_engagement_scores(90)',
    );
    expect(scores[0]).toEqual({ product_key: 'abc-1', score: 1 });
    const [stats] = await h.as<Record<string, number>>(
      'authenticated',
      admin,
      'SELECT * FROM admin_dashboard_stats()',
    );
    expect(Number(stats.total_users)).toBeGreaterThan(5);
    expect(Number(stats.admins)).toBe(1);
    expect(await h.as('authenticated', admin, 'SELECT * FROM admin_daily_activity(7)')).toHaveLength(7);
  });
});

describe('общие правила схемы', () => {
  it('RLS включён на каждой таблице, у DEFINER-функций закреплён search_path', async () => {
    const noRls = await h.db.query(
      `SELECT relname FROM pg_class WHERE relnamespace = 'public'::regnamespace AND relkind = 'r' AND NOT relrowsecurity`,
    );
    expect(noRls.rows).toEqual([]);
    const noPath = await h.db.query(
      `SELECT proname FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND prosecdef
        AND COALESCE(array_to_string(proconfig, ','), '') NOT LIKE '%search_path%'`,
    );
    expect(noPath.rows).toEqual([]);
  });

  it('гость читает опубликованные подборки и не видит черновики', async () => {
    await h.db.exec(`INSERT INTO editorial_spotlights
      (slug, brand, product_name, product_type, raw_inci, trend_tag, hype_context_ru, hype_context_en, editor_note_ru, editor_note_en, published)
      VALUES ('pub', 'B', 'PP', 'serum', 'aqua, glycerin', 'viral', 'aaaa', 'aaaa', 'aaaa', 'aaaa', true),
             ('draft', 'B', 'PP', 'serum', 'aqua, glycerin', 'viral', 'aaaa', 'aaaa', 'aaaa', 'aaaa', false)`);
    expect(await h.as('anon', null, 'SELECT slug FROM editorial_spotlights')).toEqual([{ slug: 'pub' }]);
  });

  it('статьи: гость видит всё, кроме черновиков, а менять может только админ', async () => {
    const values = `'story','Заголовок','Вступление статьи','leaf',ARRAY['Абзац.']`;
    await h.db.exec(`INSERT INTO articles (id, status, kind, title, lead, cover, body) VALUES
      ('story:pub','published',${values}), ('story:draft','draft',${values});
      INSERT INTO articles (id, kind, status) VALUES ('story:gone','story','hidden')`);
    const visible = await h.as('anon', null, 'SELECT id FROM articles ORDER BY id');
    expect(visible).toEqual([{ id: 'story:gone' }, { id: 'story:pub' }]);

    const insert = `INSERT INTO articles (id, status, kind, title, lead, cover, body)
      VALUES ('story:new','published',${values})`;
    await expect(h.as('anon', null, insert)).rejects.toThrow();
    await expect(h.as('authenticated', await h.createUser(), insert)).rejects.toThrow();
    await h.as('authenticated', admin, insert);
    expect(await h.as('authenticated', admin, 'SELECT id FROM articles')).toHaveLength(4);
  });

  it('статьи: опубликовать пустую или чужого вида нельзя', async () => {
    await expect(
      h.db.exec(`INSERT INTO articles (id, kind, status) VALUES ('story:a1','story','published')`),
    ).rejects.toThrow(/articles_published_complete/);
    await expect(
      h.db.exec(`INSERT INTO articles (id, kind) VALUES ('story:a2','myth')`),
    ).rejects.toThrow(/articles_kind_matches_id/);
  });

  it('правки каталога и объявление: читают все, меняет только админ', async () => {
    const user = await h.createUser();
    const hide = `INSERT INTO catalog_overrides (product_id, hidden) VALUES ('seed:x1', true)`;
    await expect(h.as('anon', null, hide)).rejects.toThrow();
    await expect(h.as('authenticated', user, hide)).rejects.toThrow();
    await h.as('authenticated', admin, hide);
    expect(await h.as('anon', null, 'SELECT product_id FROM catalog_overrides')).toHaveLength(1);
    // Чужая попытка снять правку ничего не удаляет.
    await h.as('authenticated', user, 'DELETE FROM catalog_overrides').catch(() => {});
    expect(await h.as('anon', null, 'SELECT product_id FROM catalog_overrides')).toHaveLength(1);

    const notice = (active: boolean, link = '') =>
      `INSERT INTO app_notice (id, text_ru, link, active) VALUES (1, 'Привет всем', '${link}', ${active})
        ON CONFLICT (id) DO UPDATE SET active = excluded.active, link = excluded.link`;
    await expect(h.as('authenticated', user, notice(true))).rejects.toThrow();
    await h.as('authenticated', admin, notice(false));
    expect(await h.as('anon', null, 'SELECT id FROM app_notice')).toHaveLength(0);
    expect(await h.as('authenticated', admin, 'SELECT id FROM app_notice')).toHaveLength(1);
    await h.as('authenticated', admin, notice(true, '/tops'));
    expect(await h.as('anon', null, 'SELECT id FROM app_notice')).toHaveLength(1);
    for (const link of ['javascript:alert(1)', '//evil.example', 'http://a.b'])
      await expect(h.as('authenticated', admin, notice(true, link))).rejects.toThrow();
  });

  it('пустую правку каталога хранить нельзя', async () => {
    await expect(
      h.db.exec(`INSERT INTO catalog_overrides (product_id) VALUES ('seed:x2')`),
    ).rejects.toThrow(/catalog_overrides_not_empty/);
  });

  it('гостю доступны только явно разрешённые функции', async () => {
    const { rows } = await h.db.query<{ proname: string }>(
      `SELECT p.proname FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.prosecdef
        AND has_function_privilege('anon', p.oid, 'EXECUTE') ORDER BY 1`,
    );
    expect(rows.map((r) => r.proname)).toEqual(['get_product_rating', 'get_shared_analysis']);
  });

  it('удаление аккаунта уносит личные данные', async () => {
    const id = await h.createUser();
    await h.as('authenticated', id, `SELECT create_shared_analysis('gone', 'P', 'serum', 7, 10)`);
    await h.db.query('DELETE FROM auth.users WHERE id = $1', [id]);
    const { rows } = await h.db.query(
      `SELECT (SELECT count(*)::int FROM user_profiles WHERE user_id = $1) AS profiles,
              (SELECT count(*)::int FROM shared_analysis WHERE created_by = $1) AS shares`,
      [id],
    );
    expect(rows[0]).toEqual({ profiles: 0, shares: 0 });
  });
});
