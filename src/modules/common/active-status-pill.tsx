/**
 * ActiveStatusPill — pílula Ativo (verde) / Inativo (muted) para listagens de
 * entidades com flag booleana `active` (operadores, departamentos). Fonte única
 * do estilo, reusada por tabela e cards.
 *
 * @module modules/common/active-status-pill
 */

export function ActiveStatusPill({ active }: { active: boolean }) {
  return active ? (
    <span className="inline-flex items-center rounded-full bg-green-100 px-2.5 py-0.5 text-xs font-medium text-green-800 dark:bg-green-900/30 dark:text-green-400">
      Ativo
    </span>
  ) : (
    <span className="inline-flex items-center rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
      Inativo
    </span>
  );
}
