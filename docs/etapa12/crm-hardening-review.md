# Homologação CRM

SQL proposto, não aplicado. A FK composta impede contrato de outro anunciante, inclusive em atualizações concorrentes. Contratos e anunciantes vinculados têm exclusão restrita deliberadamente para preservar histórico; remoção de usuário desvincula autoria por SET NULL. Testar a interação entre SET NULL e trigger de atualização. Não confundir isso com atendimento integral à LGPD.

## Critérios de liberação

- Testar inserção e atualização cruzadas, alteração do anunciante do contrato e vínculos nulos.
- Testar RLS com anônimo, editor, comercial e superadmin.
- Integrar auditoria existente sem copiar dados pessoais desnecessariamente; definir retenção e anonimização antes de uso real.
- Gerar migration via CLI local após alinhamento do histórico; rollback sem perda de dados.
- Validar carimbo de atualização, exclusões e permissões.
- Não publicar até homologação isolada. Propostas e aceites devem ser reconciliados separadamente.
