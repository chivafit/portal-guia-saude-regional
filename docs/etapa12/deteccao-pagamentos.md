# Critérios propostos para duplicidades de pagamento

O modelo existente aceita pagamentos pendentes, pagos, cancelados e reembolsados. `due_date` indica vencimento, `paid_at` é obrigatório para o estado pago e `amount` tem duas casas decimais. `reference` é texto livre histórico e permanece informativo. O UUID da operação continua protegendo reenvios, inclusive após recarga na mesma aba.

| Caso | Comparação no ensaio |
|---|---|
| Referência bancária confiável | Identificador literal, com espaços externos removidos, no escopo do emissor e da conta recebedora. A referência histórica livre não participa. O par precisa ser autenticado pela operação antes de ser informado. |
| Pagamento sem referência confiável | Mesmo contrato, valor e data efetiva de pagamento. Aplicar ao estado pago. Vencimentos iguais de lançamentos pendentes não representam baixas e ficam fora do alerta. |
| Possível repetição legítima | O operador confirma com justificativa. A trilha registra identidade, horário, vínculo e justificativa. Não copiar comprovante, dados bancários ou informação pessoal para o texto da justificativa. |
| Parcelas distintas | Datas efetivas ou valores distintos não geram alerta. Pagamentos iguais e legítimos no mesmo dia exigem a confirmação descrita acima. |

O escopo da referência deve ser cadastrado como identificador operacional opaco, sem número bancário. Antes da produção, aprovar a taxonomia de emissores/contas, a política de referência em estornos e a retenção da justificativa. Não inferir confiança a partir de texto livre nem vincular conciliação por lote ao lançamento.
