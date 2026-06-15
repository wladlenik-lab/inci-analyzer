import https from 'https';

const API_KEY = '285a77fd-1257-4271-8507-f0c6b2961203';

function apiCall(text: string, page: number): Promise<any> {
  return new Promise((resolve, reject) => {
    const url = `https://api.tech.ec.europa.eu/search-api/prod/rest/search?apiKey=${API_KEY}&text=${encodeURIComponent(text)}&pageSize=3&pageNumber=${page}`;
    const body = 'lang=en&siteName=cosing';
    const req = https.request(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'Content-Length': Buffer.byteLength(body) },
      timeout: 15000,
    }, (res) => {
      let d = '';
      res.on('data', c => d += c);
      res.on('end', () => { try { resolve(JSON.parse(d)); } catch (e) { reject(e); } });
    });
    req.write(body);
    req.end();
  });
}

async function main() {
  const r = await apiCall('GLYCERIN', 1);
  console.log('totalResults:', r.totalResults);
  console.log('results type:', typeof r.results);
  console.log('results length:', r.results?.length);
  if (r.results?.[0]) {
    console.log('\nFirst result keys:', Object.keys(r.results[0]));
    console.log('First result metadata:', JSON.stringify(r.results[0].metadata, null, 2).slice(0, 500));
  } else {
    console.log('\nFull response (500 chars):', JSON.stringify(r, null, 2).slice(0, 500));
  }
}

main();
