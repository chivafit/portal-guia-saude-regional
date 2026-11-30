# Button

Botão de ação. **Primário** (`action`) uma vez por tela, para o que a tela existe para fazer: "Buscar", "Ligar", "Registrar interesse". **Secundário** (borda `border-control`) para ações de apoio. **Fantasma** (`link`) para ações leves dentro de listas ("Limpar filtros").

- Altura mínima de 44px (`target-contact`). 36px (`gs-btn--sm`) só no desktop, em barras de ferramenta do painel.
- Verbo, frase curta, sem ponto final: "Ver no mapa", "Salvar alterações".
- Ícone opcional à esquerda (Lucide, 20px, traço 2). Botão só com ícone exige `aria-label`.
- Desabilitado só quando a ação é impossível, com o motivo escrito ao lado.
- `<a>` quando navega, `<button>` quando age.
