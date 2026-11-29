import test from "node:test";
import assert from "node:assert/strict";
import {proposalHtml,validateProposal} from "../../lib/admin/crm-proposal";
const p={customer:"Clínica <script>alert(1)</script>",plan:"Destaque",amountCents:9990,billing:"Mensal",validity:"2026-12-15",benefits:"Perfil e divulgação",terms:""};
test("proposta usa valor negociado e escapa texto",()=>{const html=proposalHtml(p);assert.ok(html.includes("99,90"));assert.ok(html.includes("15/12/2026"));assert.ok(!html.includes("<script>"));assert.ok(html.includes("&lt;script&gt;"));});
test("rejeita proposta sem valor ou entregas",()=>{assert.equal(validateProposal({...p,amountCents:-1}),false);assert.throws(()=>proposalHtml({...p,benefits:""}));});

test("rejeita datas inexistentes e valores fora do banco",()=>{assert.equal(validateProposal({...p,validity:"2026-02-30"}),false);assert.equal(validateProposal({...p,amountCents:2147483648}),false);assert.equal(validateProposal({...p,terms:"x".repeat(2001)}),false);});
