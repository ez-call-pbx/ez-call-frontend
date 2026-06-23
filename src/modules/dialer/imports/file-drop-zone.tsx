/**
 * FileDropZone — drag-and-drop de arquivo único (CSV/XLSX/XLS).
 *
 * Sem dependências externas (`react-dropzone` etc.). Drag&drop via HTML5 nativo,
 * validação de extensão e tamanho client-side antes de chamar `onSelect`. Erros
 * são exibidos inline (não toast — fica no contexto do componente).
 *
 * @module modules/dialer/imports/file-drop-zone
 */

"use client";

import { useCallback, useRef, useState } from "react";
import { Upload, FileText, X } from "lucide-react";
import { Button } from "@/components/Button";

const DEFAULT_EXTENSIONS = ["csv", "xlsx", "xls"];
const DEFAULT_MAX_SIZE_MB = 50;

interface FileDropZoneProps {
  /** Arquivo já selecionado (modo controlado). */
  file: File | null;
  /** Disparado ao validar com sucesso. */
  onSelect: (file: File) => void;
  /** Disparado ao limpar a seleção. */
  onClear: () => void;
  /** Extensões aceitas (sem ponto). Default: csv/xlsx/xls. */
  accept?: string[];
  /** Tamanho máximo em MB. Default: 50. */
  maxSizeMb?: number;
  /** Desabilita interação (ex.: durante upload). */
  disabled?: boolean;
}

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

export function FileDropZone({
  file,
  onSelect,
  onClear,
  accept = DEFAULT_EXTENSIONS,
  maxSizeMb = DEFAULT_MAX_SIZE_MB,
  disabled = false,
}: FileDropZoneProps) {
  const [error, setError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const validate = useCallback(
    (candidate: File): string | null => {
      const ext = candidate.name.split(".").pop()?.toLowerCase() ?? "";
      if (!accept.includes(ext)) {
        return `Formato não suportado. Aceitos: ${accept.join(", ")}`;
      }
      if (candidate.size > maxSizeMb * 1024 * 1024) {
        return `Arquivo muito grande (máx ${maxSizeMb}MB)`;
      }
      return null;
    },
    [accept, maxSizeMb],
  );

  const handleFile = useCallback(
    (candidate: File) => {
      const err = validate(candidate);
      if (err) {
        setError(err);
        return;
      }
      setError(null);
      onSelect(candidate);
    },
    [validate, onSelect],
  );

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (disabled) return;
    const dropped = e.dataTransfer.files?.[0];
    if (dropped) handleFile(dropped);
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (!disabled) setIsDragging(true);
  };

  const handleDragLeave = () => setIsDragging(false);

  const handleClick = () => {
    if (!disabled) inputRef.current?.click();
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0];
    if (picked) handleFile(picked);
    // permite re-selecionar o mesmo arquivo depois
    e.target.value = "";
  };

  // ── Estado: arquivo selecionado ─────────────────────────────────────────
  if (file) {
    return (
      <div className="flex items-center gap-3 rounded-lg border bg-card p-4">
        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-muted text-foreground">
          <FileText size={20} />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-foreground truncate">
            {file.name}
          </p>
          <p className="text-xs text-muted-foreground">{formatBytes(file.size)}</p>
        </div>
        <Button
          variant="ghost"
          size="sm"
          onClick={onClear}
          disabled={disabled}
          aria-label="Remover arquivo"
        >
          <X size={16} />
        </Button>
      </div>
    );
  }

  // ── Estado: drop zone vazia ─────────────────────────────────────────────
  return (
    <div>
      <div
        role="button"
        tabIndex={disabled ? -1 : 0}
        onClick={handleClick}
        onKeyDown={(e) => {
          if (!disabled && (e.key === "Enter" || e.key === " ")) {
            e.preventDefault();
            handleClick();
          }
        }}
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        className={[
          "flex flex-col items-center justify-center rounded-lg border-2 border-dashed p-10 text-center transition-colors",
          disabled ? "opacity-60 cursor-not-allowed" : "cursor-pointer",
          isDragging
            ? "border-primary bg-primary/5"
            : "border-border hover:border-primary/40 hover:bg-muted/30",
        ].join(" ")}
      >
        <Upload
          size={36}
          className={
            isDragging ? "text-primary" : "text-muted-foreground/60"
          }
        />
        <p className="mt-3 text-sm font-medium text-foreground">
          Arraste seu arquivo aqui
        </p>
        <p className="text-xs text-muted-foreground mt-1">
          ou clique para selecionar
        </p>
        <p className="text-xs text-muted-foreground/70 mt-3">
          Formatos: {accept.join(", ").toUpperCase()} · máx {maxSizeMb}MB
        </p>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept={accept.map((e) => `.${e}`).join(",")}
        className="hidden"
        onChange={handleInputChange}
        disabled={disabled}
      />
      {error && (
        <p className="mt-2 text-sm text-destructive">{error}</p>
      )}
    </div>
  );
}
