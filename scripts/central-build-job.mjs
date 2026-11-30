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
