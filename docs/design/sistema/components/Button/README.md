Botões de ação do portal; pílula por padrão, sempre com rótulo em verbo curto (Buscar, Ligar, Ver perfil, Salvar).

**O consumidor fornece:** o rótulo, um ícone Lucide opcional (antes do texto, `icon-sm`) e a variante.

| Variante | Classe | Quando |
|---|---|---|
| Primário | `gs-btn gs-btn-primary` | A ação principal da tela: Buscar, Ligar, Aplicar filtros. Um por bloco. Fundo `brand`, texto `on-brand`, sombra `shadow-brand`. |
| Escuro | `gs-btn gs-btn-dark` | Segunda ação forte (Como chegar) e o CTA Anuncie do cabeçalho. Fundo `brand-deep`. |
| Suave | `gs-btn gs-btn-soft` | Navegar sem compromisso: Ver perfil. Fundo `page`. |
| Contorno | `gs-btn gs-btn-outline` | Ações pessoais leves: Salvar/favoritar, Cancelar. Borda `border-control`. |
| Link | `gs-btn gs-btn-link` | "Ver todas", "Limpar". |
| Só ícone | `gs-btn gs-btn-icon` | Busca do cabeçalho, voltar, favoritar, compartilhar. Precisa de `aria-label`. |

- Altura 48px (52px dentro da busca); `gs-btn-sm` (40px, `radius-md`) só no cabeçalho.
- Não ponha dois primários lado a lado: em cards de profissional, Ligar é primário e Ver perfil é suave.
- Hover do primário: `brand-hover`. Desabilitado: `surface-muted` com texto `muted`. Destrutivo irreversível: `gs-btn-danger`.
- Foco: anel `focus` 2px com 2px de folga (`brand-light` sobre fundo escuro).
- Altura mínima `target-contact` (44px) no celular.
