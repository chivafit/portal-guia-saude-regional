# Modal

Confirmação de ação importante dentro da página. Substitui o `confirm()` nativo, usado hoje em 10 pontos do painel.

- Título em forma de pergunta; o texto diz a consequência e se é reversível; o botão principal repete o verbo ("Arquivar"), nunca "OK".
- `role="dialog"` e `aria-modal="true"`; o foco vai para o primeiro botão e volta ao gatilho ao fechar; Esc fecha.
- Ação destrutiva e irreversível: botão principal em `danger`.
