export const AGENT_STATUS_CONFIG: Record<string, { label: string; color: string }> = {
  disponivel: { label: "Disponível", color: "text-green-600" },
  ocupado: { label: "Ocupado", color: "text-red-600" },
  indisponivel: { label: "Indisponível", color: "text-gray-400" },
  offline: { label: "Offline", color: "text-gray-300" },
  originando: { label: "Originando", color: "text-yellow-500" },
  recebendo: { label: "Recebendo", color: "text-blue-500" },
  emuso: { label: "Em uso", color: "text-orange-500" },
  ocioso: { label: "Ocioso", color: "text-yellow-400" },
  pausa_produtiva: { label: "Pausa Produtiva", color: "text-purple-500" },
  pausa_improdutiva: { label: "Pausa Improdutiva", color: "text-rose-500" },
};

export const EXTENSION_STATUS_LABELS: Record<string, string> = {
  "0": "Disponível",
  "1": "Em uso",
  "2": "Ocupado",
  "4": "Indisponível",
  "8": "Chamando",
  "16": "Em espera",
};

export const STATUS_SORT_ORDER: Record<string, number> = {
  ocupado: 0,
  originando: 1,
  recebendo: 2,
  emuso: 3,
  pausa_improdutiva: 4,
  pausa_produtiva: 5,
  ocioso: 6,
  disponivel: 7,
  indisponivel: 8,
  offline: 9,
};
