import {
  dedupKeyOf,
  enrichProduct,
  fillMissingDemand,
  type CompactProduct,
} from './productsCompile';
import {
  FACE_GOALS,
  RETAILER_HOSTS,
  type CuratedCatalog,
  type CuratedFaceProduct,
  type EvidenceSource,
} from './faceTypes';

const STUDIO_WEBP_RE = /^\/products\/[a-z0-9][a-z0-9._-]*\.webp$/i;

export function isHttpSource(url: unknown): url is string {
  if (typeof url !== 'string') return false;
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && !u.username && !u.password && u.pathname !== '/';
  } catch {
    return false;
  }
}

export function isCatalogImageUrl(url: unknown): url is string {
  if (typeof url === 'string' && STUDIO_WEBP_RE.test(url)) return true;
  return isHttpSource(url);
}
export function fresh(source: EvidenceSource | undefined, days: number, now: number): boolean {
  if (!source) return false;
  const age = now - Date.parse(source.checkedAt);
  return Number.isFinite(age) && age >= 0 && age <= days * 86400000;
}

/** Validate untrusted catalog JSON before compilation; dates must not be refreshed by a build. */
export function validateCuratedCatalog(input: unknown, now = Date.now()): string[] {
  try {
    return validateCatalogShape(input, now);
  } catch {
    return ['Malformed catalog field: expected a typed product, offer, or evidence record'];
  }
}

function validateCatalogShape(input: unknown, now: number): string[] {
  const errors: string[] = [];
  const check = (ok: unknown, message: string) => {
    if (!ok) errors.push(message);
  };
  const record = (v: unknown): v is Record<string, unknown> =>
    !!v && typeof v === 'object' && !Array.isArray(v);
  if (!record(input) || input.version !== 1 || !Array.isArray(input.products))
    return ['Invalid catalog envelope'];
  const ids = new Set<string>();
  const offers = new Set<string>();
  const source = (s: unknown, key: string, host?: string) => {
    if (!record(s)) {
      errors.push(`${key}: missing source`);
      return;
    }
    check(isHttpSource(s.url), `${key}: invalid source URL`);
    const date = typeof s.checkedAt === 'string' ? Date.parse(s.checkedAt) : NaN;
    check(Number.isFinite(date) && date <= now, `${key}: invalid/future observation date`);
    check(
      ['retailer', 'manufacturer', 'study', 'guideline'].includes(String(s.kind)),
      `${key}: invalid source kind`,
    );
    if (host && isHttpSource(s.url))
      check(
        new URL(s.url).hostname === host && s.kind === 'retailer',
        `${key}: wrong retailer source`,
      );
  };
  const copy = (v: unknown) =>
    record(v) && typeof v.en === 'string' && v.en.trim() && typeof v.ru === 'string' && v.ru.trim();
  for (const entry of input.products) {
    if (!record(entry)) {
      errors.push('Invalid product');
      continue;
    }
    const p = entry as unknown as CuratedFaceProduct;
    const key = String(p.id);
    check(
      typeof p.id === 'string' && p.id.length > 0 && !ids.has(p.id),
      `${key}: missing/duplicate id`,
    );
    ids.add(p.id);
    for (const field of ['brand', 'name', 'formulaVersion', 'market'] as const)
      check(typeof p[field] === 'string' && p[field].trim(), `${key}: missing ${field}`);
    check(
      ['serum', 'cream', 'spf', 'cleanser', 'toner', 'pads', 'mask'].includes(p.category),
      `${key}: invalid category`,
    );
    check(
      ['moisturizer', 'cleanser', 'sunscreen', 'treatment'].includes(p.role),
      `${key}: invalid role`,
    );
    check(
      typeof p.rinseOff === 'boolean' && typeof p.complete === 'boolean',
      `${key}: missing formula facts`,
    );
    check(
      Array.isArray(p.rawInci) &&
        p.rawInci.length > 0 &&
        p.rawInci.every((n) => typeof n === 'string' && n.trim()),
      `${key}: invalid full INCI`,
    );
    source(p.formulaSource, `${key}: formula`);
    check(copy(p.caveat), `${key}: missing localized caveat`);
    check(
      ['basic', 'targeted', 'intensive'].includes(p.activeLevel),
      `${key}: missing active level`,
    );
    check(['avoid', 'not-assessed'].includes(p.pregnancy), `${key}: missing pregnancy assessment`);
    check(
      Array.isArray(p.comfort) &&
        p.comfort.every((c) =>
          ['dry', 'oily', 'combination', 'comfortable', 'unknown'].includes(c),
        ),
      `${key}: invalid comfort`,
    );
    if (p.image) {
      check(isCatalogImageUrl(p.image), `${key}: invalid image`);
      source(p.imageSource, `${key}: image`);
    }
    if (p.images !== undefined) {
      check(
        Array.isArray(p.images) && p.images.every((url) => isCatalogImageUrl(url)),
        `${key}: invalid images`,
      );
    }
    if (!Array.isArray(p.support) || !p.support.length) errors.push(`${key}: missing support`);
    else
      for (const s of p.support) {
        if (!record(s)) {
          errors.push(`${key}: invalid support`);
          continue;
        }
        check(FACE_GOALS.includes(s.goal), `${key}: invalid goal`);
        check(
          ['direct', 'supporting'].includes(s.level) && copy(s.reason),
          `${key}: invalid support level/copy`,
        );
        check(
          ['formula', 'documented-dose', 'protection-label', 'product-study'].includes(s.basis),
          `${key}: invalid evidence basis`,
        );
        if (!Array.isArray(s.sources) || !s.sources.length) errors.push(`${key}: unsupported goal`);
        else s.sources.forEach((r) => source(r, `${key}: goal`));
        if (s.basis === 'documented-dose')
          check(p.concentrations?.length, `${key}: no documented dose`);
        if (s.basis === 'product-study')
          check(
            s.sources?.some((r) => r.kind === 'study'),
            `${key}: no study`,
          );
        if (s.basis === 'protection-label') check(p.spf, `${key}: no protection label`);
      }
    for (const c of p.concentrations ?? []) {
      check(
        typeof c.ingredient === 'string' &&
          Number.isFinite(c.percent) &&
          c.percent > 0 &&
          c.percent <= 100,
        `${key}: invalid concentration`,
      );
      source(c.source, `${key}: concentration`);
    }
    if (p.spf) {
      check(
        Number.isFinite(p.spf.value) && p.spf.value >= 2 && p.spf.value <= 100 && !!p.spf.uva,
        `${key}: invalid SPF`,
      );
      source(p.spf.source, `${key}: protection`);
    }
    check(p.role !== 'sunscreen' || !!p.spf, `${key}: sunscreen missing protection evidence`);
    if (!Array.isArray(p.offers)) {
      errors.push(`${key}: invalid offers`);
      continue;
    }
    for (const o of p.offers) {
      if (!record(o)) {
        errors.push(`${key}: invalid offer`);
        continue;
      }
      const host = RETAILER_HOSTS[o.retailer];
      check(
        !!host && isHttpSource(o.url) && new URL(o.url).hostname === host,
        `${key}: invalid retailer URL`,
      );
      check(typeof o.sku === 'string' && o.sku.length > 0, `${key}: missing SKU`);
      const offerId = `${o.retailer}:${o.sku}`;
      check(!offers.has(offerId), `${key}: duplicate offer identity`);
      offers.add(offerId);
      check(
        o.package &&
          Number.isFinite(o.package.quantity) &&
          o.package.quantity > 0 &&
          ['ml', 'g'].includes(o.package.unit),
        `${key}: invalid package`,
      );
      if (o.price) {
        check(Number.isFinite(o.price.value) && o.price.value > 0, `${key}: invalid RUB price`);
        source(o.price.source, `${key}: price`, host);
      }
      if (o.stock) {
        check(
          ['in_stock', 'out_of_stock', 'unknown'].includes(o.stock.value),
          `${key}: invalid stock`,
        );
        source(o.stock.source, `${key}: stock`, host);
      }
      if (o.rating) {
        const r = o.rating.value;
        check(
          r &&
            Number.isFinite(r.scale) &&
            r.scale > 0 &&
            Number.isFinite(r.value) &&
            r.value >= 0 &&
            r.value <= r.scale &&
            Number.isInteger(r.count) &&
            r.count > 0 &&
            ['variant', 'product-family'].includes(r.scope),
          `${key}: invalid rating`,
        );
        source(o.rating.source, `${key}: rating`, host);
      }
      if (o.bestseller) {
        check(
          typeof o.bestseller.value === 'string' && o.bestseller.value.trim(),
          `${key}: missing bestseller claim`,
        );
        source(o.bestseller.source, `${key}: bestseller`, host);
      }
      for (const observation of [o.price, o.stock, o.rating, o.bestseller]) {
        if (observation && isHttpSource(observation.source?.url) && isHttpSource(o.url)) {
          check(
            new URL(observation.source.url).pathname.startsWith(new URL(o.url).pathname),
            `${key}: observation is not for this product listing`,
          );
        }
      }
    }
  }
  return errors;
}

/** Expand named evidence references in the hand-maintained JSON without altering dates. */
export function resolveCatalogSources(input: unknown): unknown {
  if (!input || typeof input !== 'object') return input;
  const sources = (input as { sources?: Record<string, EvidenceSource> }).sources ?? {};
  const visit = (value: unknown, key = ''): unknown => {
    if (
      typeof value === 'string' &&
      ['source', 'formulaSource', 'imageSource', 'sources'].includes(key)
    )
      return sources[value] ?? value;
    if (Array.isArray(value)) return value.map((v) => visit(v, key));
    if (value && typeof value === 'object')
      return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, visit(v, k)]));
    return value;
  };
  return visit(input);
}

export function compileCuratedCatalog(
  catalog: CuratedCatalog,
  names = new Map<string, string>(),
): CompactProduct[] {
  const errors = validateCuratedCatalog(catalog);
  if (errors.length) throw new Error(errors.join('\n'));
  return catalog.products.map((face) => {
    // Keep unknown names and duplicate source positions: lookup coverage is not formula completeness.
    const ci = face.rawInci.map((n) => {
      const key = n
        .trim()
        .replace(/\s*\(\s*[\d.,]+\s*%\s*\)/g, '')
        .replace(/\s+/g, ' ')
        .toLowerCase();
      if (/^(water|aqua)( \((water|aqua)\))?$/.test(key)) return 'aqua';
      return names.get(key) ?? key;
    });
    return enrichProduct({
      i: face.id,
      b: face.brand,
      n: face.name,
      c: [face.category],
      ci,
      tr: [],
      t: 1,
      img: face.image ?? '',
      ...(face.images?.length ? { imgs: face.images } : {}),
      src: 'seed',
      face,
      ...(face.spf ? { spf: face.spf.value } : {}),
      ...(face.pregnancy === 'avoid' ? { p: 1 as const } : {}),
    });
  });
}

export function mergeCuratedProducts(
  legacy: CompactProduct[],
  curated: CompactProduct[],
): CompactProduct[] {
  const curatedById = new Map(curated.map((p) => [p.i, p]));
  const curatedByKey = new Map<string, CompactProduct>();
  for (const product of curated) {
    const key = dedupKeyOf(product.b, product.n);
    if (key && !curatedByKey.has(key)) curatedByKey.set(key, product);
  }
  const legacyIds = new Set(legacy.map((p) => p.i));
  const placed = new Set<string>();
  const seenLegacy = new Map<string, number>();
  const merged: CompactProduct[] = [];

  for (const p of legacy) {
    const existingIdx = seenLegacy.get(p.i);
    const byId = curatedById.get(p.i);
    if (byId) {
      if (existingIdx !== undefined) {
        merged[existingIdx] = byId;
      } else if (!placed.has(byId.i)) {
        seenLegacy.set(p.i, merged.length);
        merged.push(byId);
        placed.add(byId.i);
      }
      continue;
    }
    const key = dedupKeyOf(p.b, p.n);
    const byKey = key ? curatedByKey.get(key) : undefined;
    if (byKey) {
      if (!placed.has(byKey.i) && !legacyIds.has(byKey.i) && existingIdx === undefined) {
        seenLegacy.set(byKey.i, merged.length);
        merged.push(byKey);
        placed.add(byKey.i);
      }
      continue;
    }
    if (existingIdx !== undefined) {
      merged[existingIdx] = p;
    } else {
      seenLegacy.set(p.i, merged.length);
      merged.push(p);
    }
  }
  for (const product of curated) {
    if (!placed.has(product.i)) {
      merged.push(product);
      placed.add(product.i);
    }
  }
  // Курастные карточки приходят сюда уже собранным JSON, а `dem` сборщик
  // проставляет только большому каталогу. Без дозаполнения вручную проверенное
  // средство показывало бы «востребованность 0/100» — ложное «никто не берёт».
  return fillMissingDemand(merged);
}
