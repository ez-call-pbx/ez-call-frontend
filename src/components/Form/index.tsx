"use client";

import React, {
  useEffect,
  useRef,
  useMemo,
  forwardRef,
  useImperativeHandle,
  useState,
  useCallback,
} from "react";

import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import {
  FormProvider,
  useForm as useFormHook,
  UseFormReturn,
  useFormContext,
  FieldValues,
} from "react-hook-form";

import { z } from "zod";
import { SchemaContext, useSchema } from "./hooks/useSchema";

// Importa do shared para evitar dependência circular com Fields
import {
  RequiredFieldsContext,
  useRegisterRequiredField,
  Label,
} from "./shared";

// Re-export useSchema
export { useSchema };

// Re-export do shared (mantém API pública)
export { RequiredFieldsContext, useRegisterRequiredField, Label };

// Tipo para o retorno da validação
export interface ValidationResult<T = Record<string, unknown>> {
  success: boolean;
  data: T | null;
  errors: Record<string, unknown> | null;
}

// Tipo estendido para o Form ref
export interface FormRef<
  T extends FieldValues = FieldValues,
> extends UseFormReturn<T> {
  validateAndGetData: () => Promise<ValidationResult<T>>;
  isValid: boolean;
  forceValidation: () => Promise<void>;
}

// Utilitário para filtrar props válidas por tag do DOM, evitando repassar props
// customizadas para elementos nativos e eliminando warnings de propriedades desconhecidas
// Removido: utilitário de filtragem de props DOM (somente usado na versão antiga de FormField)

/**
 * Props para o componente Form
 */
interface FormProps {
  children: React.ReactNode;
  ref?: React.RefObject<HTMLFormElement>;
  id?: string; // ID do formulário (útil para botões externos com form attribute)
  omitFields?: string[];
  className?: string;
  // onSave?: (data: Record<string, unknown>) => void;
  onCancel?: () => void;
  saveText?: string;
  cancelText?: string;
  showDefaultButtons?: boolean;
  isLoading?: boolean;
  defaultValues?: Record<string, unknown>;
  mode?: "onSubmit" | "onChange";
  Buttons?:
    | React.ComponentType<Record<string, unknown>>
    | React.ReactNode
    | null;
  schema?: z.ZodSchema;
  onSubmit: (data: Record<string, unknown>) => void;
  onChange?: (data: Record<string, unknown>) => void;
  onValidationChange?: (
    isValid: boolean,
    errors?: Record<string, unknown>,
  ) => void;
  errors?: {
    message?: string;
    errors?: Record<string, string>;
  };
}

export const Form = forwardRef<FormRef, FormProps>(
  (
    {
      children,
      className,
      id,
      // onSave,
      onCancel,
      omitFields = [],
      saveText = "Salvar",
      cancelText = "Cancelar",
      showDefaultButtons = true,
      isLoading = false,
      defaultValues,
      schema,
      onSubmit,
      errors,
      mode = "onSubmit",
      onChange,
      onValidationChange,
      Buttons,
    },
    ref,
  ) => {
    const methods = useFormHook({
      mode: mode ?? "onChange",
      reValidateMode: "onChange",
      defaultValues:
        omitFields.length > 0
          ? Object.fromEntries(
              Object.entries(defaultValues || {}).filter(
                ([key]) => !omitFields.includes(key),
              ),
            )
          : defaultValues || {},
    });

    const watchedValues = methods.watch();
    const previousValuesRef = useRef<string | undefined>(undefined);

    const [isFormValid, setIsFormValid] = useState(false);
    const [requiredFields, setRequiredFields] = useState<Set<string>>(
      new Set(),
    );
    const validationTimeoutRef = useRef<NodeJS.Timeout | null>(null);

    const valuesString = useMemo(
      () => JSON.stringify(watchedValues),
      [watchedValues],
    );

    const registerRequiredField = useCallback((fieldName: string) => {
      setRequiredFields((prev) => new Set(prev).add(fieldName));
    }, []);

    const checkRequiredFieldsFilled = useCallback(() => {
      try {
        const formValues = methods.getValues();

        if (requiredFields.size === 0) {
          setIsFormValid(true);
          if (onValidationChange) {
            onValidationChange(true, {});
          }
          return;
        }

        const allRequiredFilled = Array.from(requiredFields).every(
          (fieldName) => {
            const value = formValues[fieldName];
            return (
              value !== undefined &&
              value !== null &&
              value !== "" &&
              String(value).trim() !== ""
            );
          },
        );

        setIsFormValid(allRequiredFilled);

        if (onValidationChange) {
          onValidationChange(allRequiredFilled, {});
        }
      } catch (error) {
        console.warn("Erro ao verificar campos obrigatórios:", error);
        setIsFormValid(false);
        if (onValidationChange) {
          onValidationChange(false, {});
        }
      }
    }, [methods, onValidationChange, requiredFields]);

    useEffect(() => {
      if (previousValuesRef.current !== valuesString) {
        if (validationTimeoutRef.current) {
          clearTimeout(validationTimeoutRef.current);
        }

        validationTimeoutRef.current = setTimeout(() => {
          checkRequiredFieldsFilled();
        }, 300);

        previousValuesRef.current = valuesString;
      }

      return () => {
        if (validationTimeoutRef.current) {
          clearTimeout(validationTimeoutRef.current);
        }
      };
    }, [valuesString, checkRequiredFieldsFilled]);

    useEffect(() => {
      if (onChange && typeof onChange === "function") {
        if (previousValuesRef.current !== valuesString) {
          onChange(watchedValues);
        }
      }
    }, [valuesString, onChange, watchedValues]);

    useEffect(() => {
      if (errors?.message) {
        alert(errors?.message);
      }
    }, [errors?.message]);

    useImperativeHandle(
      ref,
      () => ({
        ...methods,
        validateAndGetData: async () => {
          const isValid = await methods.trigger();
          if (isValid) {
            return {
              success: true,
              data: methods.getValues(),
              errors: null,
            };
          } else {
            return {
              success: false,
              data: null,
              errors: methods.formState.errors,
            };
          }
        },
        isValid: isFormValid,
        forceValidation: async () => checkRequiredFieldsFilled(),
      }),
      [methods, isFormValid, checkRequiredFieldsFilled],
    );

    return (
      <SchemaContext.Provider value={schema || null}>
        <RequiredFieldsContext.Provider value={registerRequiredField}>
          <FormProvider {...methods}>
            <form
              id={id}
              onSubmit={methods.handleSubmit(onSubmit)}
              className={className}
            >
              <div className="flex-1 space-y-4 pb-4">
                <div className="flex-1 space-y-4">{children}</div>

                {showDefaultButtons && (
                  <>
                    <Separator />
                    <div className="flex items-center justify-end gap-2 mt-auto pt-4">
                      <Button
                        type="button"
                        variant="outline"
                        onClick={onCancel}
                        disabled={isLoading}
                      >
                        {cancelText}
                      </Button>
                      <Button type="submit" disabled={isLoading}>
                        {isLoading ? "Salvando..." : saveText}
                      </Button>
                    </div>
                  </>
                )}
              </div>
              {Buttons && typeof Buttons === "function" ? (
                <Buttons onSubmit={methods.handleSubmit(onSubmit)} />
              ) : (
                Buttons
              )}
            </form>
          </FormProvider>
        </RequiredFieldsContext.Provider>
      </SchemaContext.Provider>
    );
  },
);

Form.displayName = "Form";

export function useForm<
  T extends Record<string, unknown> = Record<string, unknown>,
>(): UseFormReturn<T> {
  return useFormContext<T>();
}

export function useFormValidation<
  T extends Record<string, unknown> = Record<string, unknown>,
>() {
  const methods = useFormContext<T>();

  const validateAndGetData = async () => {
    const isValid = await methods.trigger();
    if (isValid) {
      return {
        success: true as const,
        data: methods.getValues(),
        errors: null,
      };
    } else {
      return {
        success: false as const,
        data: null,
        errors: methods.formState.errors,
      };
    }
  };

  return {
    validateAndGetData,
    ...methods,
  };
}

export interface ValidationProps {
  pattern?: RegExp;
  min?: number;
  max?: number;
  minLength?: number;
  maxLength?: number;
  custom?: (value: unknown) => boolean | string;
}

export const getValidationRules = (validation: ValidationProps | undefined) => {
  const rules: Record<string, unknown> = {};

  if (validation) {
    if (validation.pattern) {
      rules.pattern = {
        value: validation.pattern,
        message: "Formato inválido",
      };
    }

    if (validation.min !== undefined) {
      rules.min = {
        value: validation.min,
        message: `Valor mínimo: ${validation.min}`,
      };
    }

    if (validation.max !== undefined) {
      rules.max = {
        value: validation.max,
        message: `Valor máximo: ${validation.max}`,
      };
    }

    if (validation.minLength !== undefined) {
      rules.minLength = {
        value: validation.minLength,
        message: `Mínimo ${validation.minLength} caracteres`,
      };
    }

    if (validation.maxLength !== undefined) {
      rules.maxLength = {
        value: validation.maxLength,
        message: `Máximo ${validation.maxLength} caracteres`,
      };
    }

    if (validation.custom) {
      rules.validate = validation.custom;
    }
  }

  return rules;
};

export { Input } from "./Fields/Input";
export { TextArea as Textarea, TextArea } from "./Fields/TextArea";
export { Select } from "./Fields/Select";
export { Checkbox } from "./Fields/Checkbox";
export { Switch } from "./Fields/Switch";
export { DatePicker } from "./Fields/DatePicker";
export { RadioGroup } from "./Fields/RadioGroup";
export { Combobox } from "./Fields/Combobox";
export { TimePicker } from "./Fields/TimePicker";
export { HiddenUuid } from "./Fields/HiddenUuid";
export { TimeZone } from "./Fields/TimeZone";
export { Days } from "./Fields/Days";
export { NumberInput } from "./Fields/NumberInput";
export { ComboboxMultiple } from "./Fields/ComboboxMultiple";
export { MultiSelect, MultiSelectCustom } from "./Fields/MultiSelect";
export { MaskedInput } from "./Fields/MaskedInput";
export { useFieldValidation } from "./hooks/useFieldValidation";
export { useFormContextSafe } from "./Fields/_shared/useFormContextSafe";
export default Form;
