/**
 * P0.5: PubChem enrichment client.
 * Fetches CID, molecular weight, IUPAC name, and CAS from PubChem PUG REST.
 * No API key required for reasonable request rates.
 */

const PUBCHEM_BASE = 'https://pubchem.ncbi.nlm.nih.gov/rest/pug';

export interface PubChemData {
  cid: number | null;
  molecularWeight: number | null;
  molecularFormula: string | null;
  iupacName: string | null;
  casNumber: string | null;
  synonyms: string[];
  description: string | null;
  source: 'pubchem';
}

/**
 * Search PubChem by compound name and return structured data.
 */
export async function fetchPubChemData(name: string): Promise<PubChemData | null> {
  const encoded = encodeURIComponent(name);

  // Step 1: Get CID
  const cidUrl = `${PUBCHEM_BASE}/compound/name/${encoded}/cids/JSON`;
  let cid: number | null = null;
  try {
    const cidRes = await fetchWithTimeout(cidUrl, 5000);
    if (!cidRes.ok) return null;
    const cidJson = await cidRes.json();
    const cids = cidJson?.IdentifierList?.CID;
    if (Array.isArray(cids) && cids.length > 0) {
      cid = cids[0];
    }
  } catch {
    return null;
  }
  if (!cid) return null;

  // Step 2: Get properties
  const propsUrl = `${PUBCHEM_BASE}/compound/cid/${cid}/property/MolecularWeight,MolecularFormula,IUPACName/JSON`;
  let mw: number | null = null;
  let formula: string | null = null;
  let iupac: string | null = null;
  try {
    const propsRes = await fetchWithTimeout(propsUrl, 5000);
    if (propsRes.ok) {
      const propsJson = await propsRes.json();
      const info = propsJson?.PropertyTable?.Properties?.[0];
      if (info) {
        mw = info.MolecularWeight ?? null;
        formula = info.MolecularFormula ?? null;
        iupac = info.IUPACName ?? null;
      }
    }
  } catch {
    // continue with partial data
  }

  // Step 3: Get synonyms (may contain CAS)
  const synUrl = `${PUBCHEM_BASE}/compound/cid/${cid}/synonyms/JSON`;
  const synonyms: string[] = [];
  let casNumber: string | null = null;
  try {
    const synRes = await fetchWithTimeout(synUrl, 5000);
    if (synRes.ok) {
      const synJson = await synRes.json();
      const syns = synJson?.InformationList?.Information?.[0]?.Synonym;
      if (Array.isArray(syns)) {
        for (const s of syns) {
          if (typeof s === 'string') {
            synonyms.push(s);
            // CAS numbers are typically ##-##-## or ####-##-#
            if (!casNumber && /^\d{2,7}-\d{2}-\d$/.test(s)) {
              casNumber = s;
            }
          }
        }
      }
    }
  } catch {
    // continue
  }

  // Step 4: Get description
  const descUrl = `${PUBCHEM_BASE}/compound/cid/${cid}/description/JSON`;
  let description: string | null = null;
  try {
    const descRes = await fetchWithTimeout(descUrl, 5000);
    if (descRes.ok) {
      const descJson = await descRes.json();
      const info = descJson?.InformationList?.Information?.[0];
      description = info?.Description ?? info?.Title ?? null;
    }
  } catch {
    // continue
  }

  return {
    cid,
    molecularWeight: mw,
    molecularFormula: formula,
    iupacName: iupac,
    casNumber,
    synonyms,
    description,
    source: 'pubchem',
  };
}

async function fetchWithTimeout(url: string, ms: number): Promise<Response> {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), ms);
  try {
    const res = await fetch(url, { signal: controller.signal });
    return res;
  } finally {
    clearTimeout(id);
  }
}

/**
 * Batch enrichment with rate limiting (max 5 req/sec to be polite).
 */
export async function batchEnrichPubChem(
  names: string[]
): Promise<Map<string, PubChemData | null>> {
  const results = new Map<string, PubChemData | null>();
  for (let i = 0; i < names.length; i++) {
    const name = names[i];
    const data = await fetchPubChemData(name);
    results.set(name, data);
    if (i < names.length - 1) {
      await delay(200); // 5 req/sec max
    }
  }
  return results;
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
