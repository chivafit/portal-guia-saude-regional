// Somente para validação do build sombra: grava em cópia do snapshot um display_order
// igual à ordem atual do código, simulando o campo de ordenação proposto para o banco.
import { readFileSync, writeFileSync } from "node:fs";
import { publicProfessionals } from "../../lib/public-directory";
const [input, output] = process.argv.slice(2);
const snap = JSON.parse(readFileSync(input, "utf8"));
const rank = new Map(publicProfessionals.map((item, index) => [item.slug, index]));
for (const row of snap.professionals) row.display_order = rank.get(row.slug) ?? null;
writeFileSync(output, JSON.stringify(snap));
console.log(`ordem emulada para ${snap.professionals.filter((r: { display_order: number | null }) => r.display_order !== null).length} profissionais`);
