import assert from "node:assert/strict";
import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";

const [secretPath, contract] = process.argv.slice(2);
assert.match(contract ?? "", /^[0-9a-f-]{36}$/);
const secret = (await readFile(secretPath, "utf8")).trim();
const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
const claims = encode({role:"service_role", exp:Math.floor(Date.now()/1000)+120});
const unsigned = encode({alg:"HS256",typ:"JWT"})+"."+claims;
const service = unsigned+"."+createHmac("sha256",secret).update(unsigned).digest("base64url");

async function request(port, path, method, body, token) {
  const response = await fetch(`http://127.0.0.1:${port}${path}`, {
    method, body:body === undefined ? undefined : JSON.stringify(body),
    headers:{"content-type":"application/json", ...(token ? {authorization:"Bearer "+token} : {})},
  });
  return {status:response.status, data:await response.json()};
}

const tokens = {};
for (const role of ["commercial","superadmin","editor","sem-papel"]) {
  const email = `${role}.${randomUUID()}@example.invalid`;
  const password = randomBytes(24).toString("hex");
  const created = await request(58773,"/admin/users","POST",{
    email,password,email_confirm:true,app_metadata:{fixture_role:role},
  },service);
  assert.equal(created.status,200,`Conta sintética: ${role}`);
  const login = await request(58773,"/token?grant_type=password","POST",{email,password});
  assert.equal(login.status,200,`Auth: ${role}`);
  tokens[role] = login.data.access_token;
}

const id = randomUUID();
const second = randomUUID();
const payload = {contract_id:contract,due_date:"2027-04-01",amount:49.9,status:"paid",paid_at:"2027-04-01"};
const pay = (role, actionId, data) => request(58772,"/rpc/commercial_create_payment","POST",{
  p_id:actionId,p_payment:data,
},tokens[role]);
const lookup = (ids) => request(58772,`/commercial_payments?id=in.(${ids.join(",")})&select=id`,"GET",undefined,tokens.commercial);

for (const role of ["anon","editor","sem-papel"]) {
  assert([401,403,404].includes((await pay(role,id,payload)).status),role);
}
const concurrent = await Promise.all([pay("commercial",id,payload),pay("superadmin",id,payload)]);
assert.deepEqual(concurrent,[{status:200,data:id},{status:200,data:id}]);
assert.deepEqual((await lookup([id])).data,[{id}]);
assert.equal((await pay("commercial",id,{...payload,amount:50})).status,409);
assert.deepEqual(await pay("commercial",second,payload),{status:200,data:second});
assert.equal((await lookup([id,second])).data.length,2);
console.log("GoTrue e PostgREST: 5 perfis, 1 registro por reenvio concorrente, conflito de dados recusado e dois lançamentos distintos preservados.");
