import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
const url = 'https://guia-saude-central-auth-lab.guia-sa-de-laborat-rio.workers.dev/build-job';
const secret = process.env.CENTRAL_CATALOG_READ_SECRET;
if (!/^[a-f0-9]{64}$/.test(secret ?? '')) throw new Error('Credencial de leitura do laboratório ausente.');

const [action, sha256, jobId, result] = process.argv.slice(2);
const headers = { authorization: 'Bearer ' + secret };
let method = 'GET';
if (action === 'complete') {
  if (!/^[a-f0-9]{64}$/.test(sha256 ?? '') || !/^[a-f0-9-]{36}$/.test(jobId ?? '') ||
      !['ready', 'failed'].includes(result)) throw new Error('Dados do recibo inválidos.');
  method = 'PUT';
  headers['x-catalog-sha256'] = sha256;
  headers['x-build-job-id'] = jobId;
  headers['x-build-result'] = result;
  if (result === 'ready') {
    const marker = JSON.parse(await readFile('out/__central-reviewed-catalog.json', 'utf8'));
    if (marker.sha256 !== sha256 || !/^[a-f0-9]{40}$/.test(marker.commit ?? '')) {
      throw new Error('Marcador do build divergente.');
    }
    headers['x-artifact-url'] = new URL(process.env.CF_PAGES_URL).origin;
    headers['x-artifact-revision'] = marker.commit;
    headers['x-artifact-catalog-sha256'] = createHash('sha256').update(await readFile('out/app-data/catalog.json')).digest('hex');
  }
} else if (action !== 'pending') {
  throw new Error('Operação inválida.');
}
const response = await fetch(url, { method, headers, redirect: 'error', signal: AbortSignal.timeout(10000) });
if (!response.ok) throw new Error('Transferência do trabalho recusada. HTTP ' + response.status);
const job = await response.json();
if (method === 'GET') {
  if (!/^[a-f0-9]{64}$/.test(job.sha256 ?? '') || !/^[a-f0-9-]{36}$/.test(job.id ?? '')) {
    throw new Error('Trabalho pendente inválido.');
  }
  console.log(job.sha256 + ' ' + job.id);
}
