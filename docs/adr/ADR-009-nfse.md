# ADR-009 — NFS-e Goiânia (Fatia 9)

- Status: aceito com pendências (provedor e regime a confirmar com o cliente)
- Data: 2026-12-05

## Decisões

1. **Interface `NfseProvider`** (emitir, consultar, cancelar) com duas implementações, escolhidas por `NFSE_PROVIDER`:
   - `simulado` (padrão): autoriza na hora, XML e PDF marcados **"SIMULADA — SEM VALOR FISCAL"**. Para desenvolvimento e
     demonstração. Nunca em produção.
   - `focus`: Focus NFe API v2 (`FOCUS_NFE_TOKEN`, `FOCUS_NFE_AMBIENTE=homologacao|producao`). Implementada pela documentação
     pública, **sem teste real** (falta token). Precisa homologar em Goiânia antes do go-live.
2. **Pré-requisitos (RN-REF-007)** checados antes de chamar o provedor: inscrição municipal + alíquota ISS + regime (Simples) em
   Configurações; endereço completo do cliente; todos os serviços da OS com **código fiscal (LC 116, ex.: 14.01)**. Uma NFS-e leva
   um único item da lista; OS com códigos diferentes → emitir avulsas.
3. **Valor**: serviços + peças − desconto (peças aplicadas entram na discriminação). Configurável: `incluirPecas=false` emite só
   serviços. **Premissa a validar com o contador** (peças podem exigir NF-e de produto).
4. Uma NFS-e ativa (processando/autorizada) por OS — índice único parcial no banco. Referência única por emissão (idempotência
   no provedor). Nota com erro ou cancelada permite nova emissão.
5. **XML e PDF guardados no storage** e acessíveis na OS e na tela de NFS-e (CA-REF-005). Emissão assíncrona (Focus): status
   `processando` + botão "Atualizar situação".
6. **Cancelamento (RN-REF-008)**: gestor/admin, motivo de 15+ caracteres (exigência comum das prefeituras), auditado.
7. Código IBGE do município do tomador vem da busca de CEP (ViaCEP) e fica no endereço; Goiânia = 5208707 por padrão.
