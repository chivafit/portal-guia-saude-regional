Confirmação de ação importante dentro da página. Substitui o `confirm()` nativo, usado hoje em 10 pontos do painel.

**O consumidor fornece:** título em forma de pergunta, a consequência e os dois botões.

- O texto diz a consequência e se é reversível; o botão principal repete o verbo ("Arquivar"), nunca "OK".
- `role="dialog"` e `aria-modal="true"`; o foco vai para o primeiro botão e volta ao gatilho ao fechar; Esc fecha.
- Ação destrutiva e irreversível: botão principal `gs-btn-danger`.
