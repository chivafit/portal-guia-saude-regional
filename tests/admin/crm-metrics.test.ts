import test from "node:test";
import assert from "node:assert/strict";
import { crmMetrics,brazilDate } from "../../lib/admin/crm-metrics";
test("separa potencial de ganhos e exclui encerradas da agenda",()=>{
 const r=crmMetrics([
 {id:"1",stage:"negotiation",amount_cents:10000,follow_up_on:"2026-11-28"},
 {id:"2",stage:"contacted",amount_cents:null,follow_up_on:"2026-11-29"},
 {id:"3",stage:"won",amount_cents:5000,follow_up_on:"2026-11-28"},
 {id:"4",stage:"lost",amount_cents:9000,follow_up_on:"2026-11-28"}
 ],"2026-11-29");
 assert.equal(r.pipelineCents,10000);assert.equal(r.wonCents,5000);assert.equal(r.conversion,50);assert.equal(r.overdue,1);assert.equal(r.today,1);assert.deepEqual(r.agenda.map(x=>x.id),["1","2"]);
});
test("sem encerradas não há taxa de conversão",()=>assert.equal(crmMetrics([],"2026-11-29").conversion,null));
test("data comercial usa horário de São Paulo",()=>assert.equal(brazilDate(new Date("2026-11-30T01:00:00Z")),"2026-11-29"));
