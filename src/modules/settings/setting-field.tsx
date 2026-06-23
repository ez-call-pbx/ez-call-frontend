/**
 * SettingField
 *
 * Componente polimórfico que escolhe o input apropriado a partir do
 * `Setting.type` declarado no banco e gerencia o salvamento **por campo**
 * (cada campo é autônomo — não há mais Salvar/Cancelar de seção).
 *
 * - Boolean (Switch): alterar persiste na hora. O gate de confirmação
 *   (prefixo `module`) vive no `onSave` injetado pela view; como o switch
 *   é `controlled`, cancelar mantém o valor original sem revert manual.
 * - String/Number (Input/NumberInput): nasce desabilitado com um ícone de
 *   editar (✏️) SOBRE o campo (canto direito). Ao editar, o ícone troca por
 *   ✓ (salvar) e ✕ (cancelar), no mesmo lugar. A validação `required`
 *   bloqueia apenas ESTE campo, nunca os irmãos.
 *
 * Layout: label e descrição ficam FORA de um wrapper `relative` que envolve
 * só o input — assim os botões sobrepostos centralizam verticalmente no
 * campo (`top-1/2`) sem o label/erro deslocarem a posição.
 *
 * @module modules/settings/setting-field
 */

"use client";

import { useState } from "react";
import { Check, Pencil, X } from "lucide-react";
import { Button } from "@/components";
import { Input, NumberInput } from "@/components/Form/Fields";
import { Switch } from "@/components/Form/Fields";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import type { Setting } from "@/types/setting";

interface Props {
  setting: Setting;
  /**
   * Persiste o `content` do campo. Lança em erro de backend; retorna sem
   * efeito quando o usuário cancela um gate (ex.: Confirm do `module`).
   */
  onSave: (setting: Setting, content: string) => Promise<void>;
}

export function SettingField({ setting, onSave }: Props) {
  // ── Boolean: persiste no toggle (gate de confirmação fica no onSave) ──
  if (setting.type === "Boolean") {
    return <BooleanField setting={setting} onSave={onSave} />;
  }
  return <TextLikeField setting={setting} onSave={onSave} />;
}

function BooleanField({ setting, onSave }: Props) {
  const [isSaving, setIsSaving] = useState(false);
  const checked = setting.content === "true";

  const handleToggle = async (next: boolean) => {
    setIsSaving(true);
    try {
      await onSave(setting, next ? "true" : "false");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Falha ao salvar", "error");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Switch
      name={`setting-${setting.id}`}
      label={setting.title}
      helpTip={setting.description || undefined}
      required={setting.required}
      controlled
      checked={checked}
      disabled={isSaving}
      onCheckedChange={handleToggle}
    />
  );
}

function TextLikeField({ setting, onSave }: Props) {
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState(setting.content);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isNumber = setting.type === "Number";
  const maxLength =
    setting.max_length > 0 ? setting.max_length : isNumber ? 10 : undefined;
  const InputComponent = isNumber ? NumberInput : Input;

  const startEdit = () => {
    setDraft(setting.content);
    setError(null);
    setIsEditing(true);
  };

  const cancelEdit = () => {
    setIsEditing(false);
    setDraft(setting.content);
    setError(null);
  };

  const saveEdit = async () => {
    if (setting.required && !draft.trim()) {
      setError("Campo obrigatório");
      return;
    }
    setIsSaving(true);
    try {
      await onSave(setting, draft);
      setError(null);
      setIsEditing(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao salvar");
    } finally {
      setIsSaving(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      void saveEdit();
    } else if (e.key === "Escape") {
      e.preventDefault();
      cancelEdit();
    }
  };

  return (
    <div className="space-y-1">
      <label
        htmlFor={`setting-${setting.id}`}
        className="block font-medium text-sm text-stone-700 dark:text-stone-300"
      >
        {setting.title}
        {setting.required && (
          <span style={{ lineHeight: "unset", marginLeft: 2 }}>*</span>
        )}
      </label>

      <div className="relative">
        <InputComponent
          // `key` força remount ao alternar view/edit → o `autoFocus` dispara
          // na entrada da edição (autoFocus só age no mount do elemento).
          key={isEditing ? "edit" : "view"}
          id={`setting-${setting.id}`}
          name={`setting-${setting.id}`}
          value={isEditing ? draft : setting.content}
          onChange={(e) => {
            setDraft(e.target.value);
            if (error) setError(null);
          }}
          onKeyDown={isEditing ? handleKeyDown : undefined}
          disabled={!isEditing || isSaving}
          autoFocus={isEditing}
          maxLength={maxLength}
          className={cn(
            "pr-20",
            error && "!border-red-500 focus:!border-red-500",
          )}
        />

        <div className="absolute right-1.5 top-1/2 z-10 flex -translate-y-1/2 items-center gap-0.5">
          {isEditing ? (
            <>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                altText="Salvar"
                disabled={isSaving}
                onClick={() => void saveEdit()}
              >
                <Check className="h-4 w-4 text-emerald-600" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                altText="Cancelar edição"
                disabled={isSaving}
                onClick={cancelEdit}
              >
                <X className="h-4 w-4" />
              </Button>
            </>
          ) : (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              altText="Editar"
              onClick={startEdit}
            >
              <Pencil className="h-4 w-4" />
            </Button>
          )}
        </div>
      </div>

      {error ? (
        <p className="text-sm text-red-500">{error}</p>
      ) : (
        setting.description && (
          <span className="block text-xs text-muted-foreground opacity-50">
            {setting.description}
          </span>
        )
      )}
    </div>
  );
}
