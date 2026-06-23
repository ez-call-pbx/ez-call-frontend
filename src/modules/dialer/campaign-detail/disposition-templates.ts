/**
 * Templates de tabulação (presets de "direcionamento").
 *
 * Hardcoded de propósito (dados de configuração, não de aplicação): mudam só com deploy.
 * O modal "Adicionar modelos" copia os selecionados como tabulações normais da campanha
 * via POST /dialer/campaigns/{id}/dispositions/bulk. Cada template declara um `outcome`
 * (resultado único) — o modal expande para as flags via outcomeToFlags. `key` é só p/
 * React key e dedup interno (não vai pro banco).
 *
 * Conjunto alinhado (2026-06-02) com tabulações reais de produção.
 *
 * @module modules/dialer/campaign-detail/disposition-templates
 */

import type { DispositionOutcome } from "./disposition-outcome";

export interface DispositionTemplate {
  key: string;
  name: string;
  outcome: DispositionOutcome;
  /**
   * Marca a tabulação como reciclável (rediscável numa nova rodada) já no cadastro.
   * Ortogonal ao `outcome` (não derivar de RETRY) — declarado explícito por modelo.
   * Default omitido = false. Recicláveis = desfechos de no-contato sem bloqueio
   * (não atende, chamada muda, caixa postal). NÃO marcar sucesso/final/callback
   * nem "número inválido" (bloqueia o telefone). Espelha a escolha de produto 2026-06-04.
   */
  isRecyclable?: boolean;
  /**
   * Marca a tabulação para dispensar os campos obrigatórios da campanha já no
   * cadastro. Ortogonal ao `outcome` — declarado explícito por modelo. Default
   * omitido = false. Usado no "Agendar retorno": se o operador agendou, é porque
   * não colheu os dados, então o formulário pode ficar vazio.
   */
  skipRequiredFields?: boolean;
}

export const DISPOSITION_TEMPLATES: DispositionTemplate[] = [
  { key: "success", name: "Contato realizado com sucesso", outcome: "SUCCESS" },
  { key: "callback", name: "Agendar retorno", outcome: "CALLBACK", skipRequiredFields: true },
  { key: "no-answer", name: "Não atende", outcome: "RETRY", isRecyclable: true },
  { key: "invalid-number", name: "Número inválido", outcome: "BLOCK_PHONE" },
  { key: "no-interest", name: "Sem interesse", outcome: "FINAL" },
  { key: "silent-call", name: "Chamada muda", outcome: "RETRY", isRecyclable: true },
  { key: "voicemail", name: "Caixa postal", outcome: "RETRY", isRecyclable: true },
];
