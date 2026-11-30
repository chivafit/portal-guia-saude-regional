# TextField

Campo de texto com rótulo sempre visível acima (nunca só placeholder), dica opcional e erro abaixo.

- Rótulo `gs-label` (14px, 600, `text`); dica em `text-muted`; borda `border-control` (4,5:1).
- Erro: borda de 2px `danger`, ícone e frase que diz como corrigir, ligada por `aria-describedby`, com `aria-invalid="true"`.
- Altura 44px e fonte 16px (evita o zoom automático do iOS).
- Checkbox e rádio com área de toque de 44px incluindo o texto.
