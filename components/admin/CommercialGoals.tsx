"use client";
import { Card, Stat } from "./ui";
import { useState } from "react";

const targets = [
  { month: "Janeiro/2027", cents: 359650 },
  { month: "Fevereiro/2027", cents: 609500 },
  { month: "Março/2027", cents: 859350 },
] as const;
const money = (cents: number) => (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export function CommercialGoals() {
  const [month, setMonth] = useState<number>(0);
  const target = targets[month] ?? targets[0];
  return <Card title="Metas comerciais · 2027">
    <label>Mês de referência <select value={month} onChange={e => setMonth(Number(e.target.value))}>
      {targets.map((item, index) => <option key={item.month} value={index}>{item.month}</option>)}
    </select></label>
    <div className="ga-stats ga-stats-three">
      <Stat label="Meta coletiva de MRR" value={money(target.cents)} />
      <Stat label="Meta Renata" value="A definir" />
      <Stat label="Meta Michel" value="A definir" />
    </div>
    <p className="ga-muted">Referência do planejamento comercial. MRR é receita recorrente mensal contratada, não valor potencial do funil nem recebimentos. A apuração de realizado e a edição persistente das metas ainda dependem de homologação.</p>
  </Card>;
}
