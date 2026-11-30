Campo de texto com rótulo sempre visível acima (nunca só placeholder), dica opcional e erro abaixo.

**O consumidor fornece:** rótulo, `id`, valor, dica opcional e, em erro, a frase que diz como corrigir.

- Rótulo 14px 600 em `ink`; dica em `muted`; borda `border-control` (4,5:1); raio `radius-sm`.
- Altura `target-contact` (44px) e fonte 16px, que evita o zoom automático do iOS.
- Erro: classe `is-error` (borda 2px `danger`), ícone e frase ligada por `aria-describedby`, com `aria-invalid="true"`.
- Checkbox e rádio (`gs-check`) com área de toque de 44px incluindo o texto.
- Os selects do FilterPanel seguem as mesmas regras de rótulo e altura.
