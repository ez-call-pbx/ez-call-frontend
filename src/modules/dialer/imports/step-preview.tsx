/**
 * StepPreview — Step 2 do wizard: mostra as primeiras linhas do arquivo.
 *
 * Read-only, renderizado a partir do ESTADO do wizard (columns + previewRows
 * vindos do upload temporário). Não faz chamada — nada foi persistido ainda.
 *
 * @module modules/dialer/imports/step-preview
 */

"use client";

import { Button } from "@/components/Button";
import { DataTable } from "@/components/DataTable";
import type { WizardState } from "./wizard-types";

interface StepPreviewProps {
  state: WizardState;
  onBack: () => void;
  onNext: () => void;
}

export function StepPreview({ state, onBack, onNext }: StepPreviewProps) {
  const { columns, previewRows } = state;

  return (
    <div className="space-y-4">
      <div>
        <p className="text-sm text-foreground">
          Pré-visualização: <strong>{columns.length}</strong> coluna(s) ·{" "}
          <strong>{state.totalRows}</strong> linha(s) no total.
        </p>
        <p className="text-xs text-muted-foreground mt-0.5">
          Mostrando as primeiras {previewRows.length} linha(s). Confirme que o
          cabeçalho está correto antes de mapear.
        </p>
      </div>

      <div className="overflow-x-auto rounded-lg border">
        <DataTable.Root>
          <DataTable.Header>
            <DataTable.HeaderRow>
              {columns.map((col) => (
                <DataTable.HeaderCell key={col}>{col}</DataTable.HeaderCell>
              ))}
            </DataTable.HeaderRow>
          </DataTable.Header>
          <DataTable.Body>
            {previewRows.map((row, idx) => (
              <DataTable.Row key={idx}>
                {columns.map((col) => (
                  <DataTable.Cell key={col}>
                    <span className="text-sm text-foreground">
                      {String(row[col] ?? "")}
                    </span>
                  </DataTable.Cell>
                ))}
              </DataTable.Row>
            ))}
          </DataTable.Body>
        </DataTable.Root>
      </div>

      <div className="flex items-center justify-between pt-2">
        <Button variant="secondary" size="md" onClick={onBack}>
          ← Voltar
        </Button>
        <Button variant="primary" size="md" onClick={onNext}>
          Próximo →
        </Button>
      </div>
    </div>
  );
}
