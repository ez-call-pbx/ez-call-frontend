/**
 * TabulationFieldControl
 *
 * Mapeia um `TabulationField.type` para o campo de formulário catalogado
 * correspondente (de `@/components/Form`), respeitando `visible`/`editable`.
 * Usado dentro do `<Form>` do `TabulationModal` — registra via RHF pelo
 * `name = field_<id>` (sem `value`/`onChange` controlados aqui; o valor
 * inicial vem dos `defaultValues` montados no modal).
 *
 * @module modules/operator/tabulation-fields
 */

"use client";

import {
  Input,
  Textarea,
  Select,
  Switch,
  DatePicker,
  NumberInput,
  MaskedInput,
} from "@/components/Form";
import type { TabulationField } from "@/types/dialer";

export function TabulationFieldControl({
  field,
  skipRequired = false,
}: {
  field: TabulationField;
  skipRequired?: boolean;
}) {
  if (!field.visible) return null;

  const name = `field_${field.id}`;
  const common = {
    name,
    label: field.label,
    required: skipRequired ? false : field.required,
    disabled: !field.editable,
  } as const;

  switch (field.type) {
    case "TEXTAREA":
      return <Textarea {...common} />;
    case "NUMBER":
      return <NumberInput {...common} />;
    case "DATE":
      // DatePicker guarda YYYY-MM-DD; `editable` = input mascarado dd/mm/aaaa.
      return <DatePicker {...common} editable />;
    case "DATETIME":
      // Não há picker com hora no catálogo — DatePicker guarda só a data
      // (YYYY-MM-DD). Suficiente para a tabulação; ver concern no relatório.
      return <DatePicker {...common} editable />;
    case "BOOLEAN":
      return <Switch {...common} />;
    case "EMAIL":
      return <Input {...common} type="email" />;
    case "DOCUMENT":
      // MaskedInput usa a prop `type` (MaskType), não `mask`.
      return <MaskedInput {...common} type="cpf" />;
    case "SELECT":
      return (
        <Select
          {...common}
          options={(field.options ?? []).map((o) => ({ value: o, label: o }))}
        />
      );
    case "TEXT":
    default:
      return <Input {...common} />;
  }
}
