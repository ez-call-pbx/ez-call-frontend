/**
 * /operator — redirect canônico para o painel do operador.
 *
 * O usuário que acessa `/operator` puro é encaminhado para `/operator/login`.
 * Quem já está autenticado é redirecionado para `/operator/dashboard` pelo
 * próprio `AgentRequireAuth` (dentro do `(agent)` layout).
 *
 * @module app/operator/page
 */

import { redirect } from "next/navigation";

export default function OperadorIndexPage() {
  redirect("/operator/login");
}
