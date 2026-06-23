/**
 * Files API — gravações (player + download).
 *
 * Fluxo idêntico ao projeto-mãe `ez-call-front`:
 *   1. `convertRecord(fileId)` consulta o backend e devolve `{ file_id }`
 *      (o backend converte/valida e responde com o id final).
 *   2. `getRecordUrl(file_id)` é a URL usada pelo `<audio>` para stream.
 *   3. `getDownloadUrl(file_id)` é a URL de download em nova janela.
 *
 * Em **modo apresentação**, `convertRecord` é interceptado e devolve um
 * `file_id` fictício; `getRecordUrl` retorna um data-URL `audio/wav` com
 * silêncio de 5s — o player toca normalmente, sem 404.
 *
 * @module lib/api/files
 */

import { BASE_URL } from "@/environments";
import { isPresentationActive } from "@/lib/presentation/gate";

/**
 * Resposta do `convertRecord` que o backend devolve no caminho real.
 */
export interface ConvertRecordResponse {
  file_id: string;
}

/**
 * Áudio WAV silencioso de 5s (mono, 8kHz, 16-bit PCM). Inline como data-URL
 * para o player de modo apresentação ter algo válido a tocar.
 */
const DEMO_SILENT_WAV =
  "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=";

export const filesApi = {
  /**
   * Solicita ao backend a conversão/validação da gravação. Devolve o
   * `file_id` que será usado em `getRecordUrl`/`getDownloadUrl`.
   *
   * Em modo apresentação, devolve um id fictício sem chamar o backend.
   */
  async convertRecord(fileId: string): Promise<ConvertRecordResponse> {
    if (isPresentationActive()) {
      return { file_id: `demo:${fileId}` };
    }
    const res = await fetch(
      `${BASE_URL}/files/convert-record/${encodeURIComponent(fileId)}`,
      { credentials: "include" },
    );
    if (!res.ok) {
      const data = await res
        .json()
        .catch(() => ({ message: `HTTP ${res.status}` }));
      throw new Error((data as { message?: string }).message ?? `HTTP ${res.status}`);
    }
    return (await res.json()) as ConvertRecordResponse;
  },

  /**
   * URL do `<audio>` para stream. Em demo retorna um WAV silencioso para
   * o player tocar sem erro.
   */
  getRecordUrl(fileId: string): string {
    if (isPresentationActive()) {
      return DEMO_SILENT_WAV;
    }
    return `${BASE_URL}/files/load-record/${encodeURIComponent(fileId)}`;
  },

  /**
   * URL de download. Em demo aponta para o mesmo WAV silencioso (browser
   * salva como `gravacao.wav`).
   */
  getDownloadUrl(fileId: string): string {
    if (isPresentationActive()) {
      return DEMO_SILENT_WAV;
    }
    return `${BASE_URL}/files/download-record/${encodeURIComponent(fileId)}`;
  },
};
