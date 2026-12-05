# ADR-002 — Cadastros (Fatia 2)

- Status: aceito (premissas a validar com o cliente)
- Data: 2026-12-05

## Decisões

1. **Tipo PF/PJ deduzido do documento** (11 dígitos = CPF, 14 = CNPJ). O usuário não escolhe o tipo, o que elimina
   inconsistência "PF com CNPJ". CPF/CNPJ validado pelos dígitos verificadores (`packages/shared`), único, gravado só com dígitos
   e com `CHECK` no banco.
2. **CPF/CNPJ mascarado nas listagens** (`***.982.247-**`); completo só no detalhe do cliente (seção 6 do prompt mestre).
3. **LGPD**: `consentimento_comunicacao` + `consentimento_em` (data do aceite, atualizada quando o consentimento muda).
4. **Excluir = inativar** (`ativo = false`), em todos os cadastros. Nada é apagado; anonimização LGPD fica para a F14.
   Inativar cliente é auditado como `inativado`.
5. **Hierarquia cliente → local → equipamento**; o detalhe do cliente traz tudo aninhado.
6. **Tipo de equipamento é texto livre** com sugestões (Split hi-wall, Cassete, VRF…), não enum — evita migration a cada tipo novo.
7. **Estoque atual da peça não é editável** por API: só movimentação de estoque (F7) altera. No cadastro só o mínimo.
8. **Técnico = ficha ligada a um usuário de perfil Técnico** (1:1). Especialidades são lista livre. `comissao_pct` e
   `custo_hora` guardados; a fórmula da comissão é da F8.
9. **Permissões de escrita**: clientes/locais/equipamentos → admin, gestor, atendente; serviços → admin, gestor;
   peças → admin, gestor, estoque; técnicos → admin, gestor. Leitura: todos os perfis internos (nunca `cliente_portal`).
10. **Busca de CEP** no navegador via ViaCEP (público, sem chave); se falhar, o usuário preenche manualmente.
11. **Mensagens de validação em português**: a API traduz as mensagens padrão do class-validator e achata campos aninhados
    (`enderecoJson.cep`); o web mostra o rótulo do campo.
12. **Formulários não perdem dados em erro**: o React 19 limpa o form após todo envio via `action=`; o componente `Form`
    envia via `onSubmit` e só limpa em sucesso nos formulários de criação.
13. `portal_convite.cliente_id` ganhou a FK para `cliente` (pendente da F1).
