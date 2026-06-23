"use client";

import React, { memo, useMemo, useState } from "react";
import { Controller, useFormContext } from "react-hook-form";
import { Clock } from "lucide-react";

import { cn } from "@/lib/utils";
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

import { Input as InputUI } from "@/components/ui/input";

import { FormControl } from "./_shared/FormControl";

export type TimePickerProps = {
  name: string;
  label?: string;
  required?: boolean;
  helpTip?: string;
  infoText?: string | React.ReactNode;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
  validation?: { custom?: (value: unknown) => boolean | string };
};

export function TimePicker({
  name,
  label,
  required,
  helpTip,
  infoText,
  placeholder = "Selecione o horário",
  className,
  disabled,
  validation,
}: TimePickerProps) {
  const {
    control,
    formState: { errors, isSubmitting },
  } = useFormContext();
  const [isOpen, setIsOpen] = useState(false);

  // Verifica se há erros de validação (do react-hook-form ou backend)
  const hasErrors = !!errors[name];

  const hours = useMemo(() => Array.from({ length: 24 }, (_, i) => i), []);
  const minutes = useMemo(
    () => Array.from({ length: 12 }, (_, i) => i * 5),
    []
  );

  // Regras de validação
  const rules: Record<string, unknown> = {};
  if (required) {
    (rules as Record<string, unknown>).required = "Campo obrigatório";
  }

  // Adiciona regras de validação customizadas se fornecidas
  if (validation) {
    Object.assign(rules, validation);
  }

  return (
    <FormControl
      name={name}
      label={label}
      required={required}
      helpTip={helpTip}
      infoText={infoText}
      type="text"
      hasError={hasErrors}
      errors={errors}
    >
      <Controller
        name={name}
        control={control}
        rules={rules}
        render={({ field }) => {
          const current = typeof field.value === "string" ? field.value : "";

          const handleTimeChange = (type: "hour" | "minute", value: string) => {
            const [hStr = "00", mStr = "00"] = current.split(":");
            let h = parseInt(hStr) || 0;
            let m = parseInt(mStr) || 0;
            if (type === "hour") h = parseInt(value) || 0;
            if (type === "minute") m = parseInt(value) || 0;
            const newTime = `${h.toString().padStart(2, "0")}:${m
              .toString()
              .padStart(2, "0")}`;
            field.onChange(newTime);
          };

          const handleInputChange = (
            e: React.ChangeEvent<HTMLInputElement>
          ) => {
            let raw = e.target.value.replace(/[^0-9]/g, "");
            if (raw.length > 4) raw = raw.slice(0, 4);
            const formatted =
              raw.length >= 3 ? `${raw.slice(0, 2)}:${raw.slice(2)}` : raw;
            field.onChange(formatted);
          };

          return (
            <Popover open={isOpen}>
              <PopoverTrigger asChild>
                <div className="relative w-full">
                  <Clock className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-500" />
                  <InputUI
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9:]*"
                    maxLength={5}
                    className={cn(
                      "w-full pl-10 pr-3 h-10_ py-2_",
                      !current && "text-muted-foreground",
                      hasErrors &&
                        "!border-red-500 focus:!ring-red-500 focus:!border-red-500",
                      className
                    )}
                    placeholder={placeholder}
                    value={current}
                    onChange={handleInputChange}
                    onFocus={() => setIsOpen(true)}
                    onClick={() => setIsOpen(true)}
                    disabled={disabled || isSubmitting}
                  />
                </div>
              </PopoverTrigger>
              <PopoverContent
                className="w-auto p-0 bg-background text-foreground"
                style={{ zIndex: 999 }}
                align="start"
                onPointerDownOutside={() => setIsOpen(false)}
                onEscapeKeyDown={() => setIsOpen(false)}
              >
                <div className="flex flex-col gap-0 border border-border">
                  <div className="flex items-center justify-center py-2 font-semibold text-base border-b border-border">
                    Hora/Minuto
                  </div>
                  <div className="flex divide-x" style={{ height: "200px" }}>
                    <ScrollArea
                      className="w-32 sm:w-auto"
                      style={{ height: "100%" }}
                    >
                      <div className="flex flex-col p-2">
                        {hours.map((hour) => (
                          <button
                            type="button"
                            key={hour}
                            className={cn(
                              "sm:w-full shrink-0 aspect-square p-2",
                              current.startsWith(
                                hour.toString().padStart(2, "0")
                              )
                                ? "bg-primary text-primary-foreground rounded-lg"
                                : ""
                            )}
                            onClick={() =>
                              handleTimeChange("hour", hour.toString())
                            }
                          >
                            {hour.toString().padStart(2, "0")}
                          </button>
                        ))}
                      </div>
                      <ScrollBar
                        orientation="horizontal"
                        className="sm:hidden"
                      />
                    </ScrollArea>
                    <ScrollArea
                      className="w-32 sm:w-auto"
                      style={{ height: "100%" }}
                    >
                      <div className="flex flex-col p-2">
                        {minutes.map((minute) => (
                          <button
                            type="button"
                            key={minute}
                            className={cn(
                              "sm:w-full shrink-0 aspect-square p-2",
                              current.endsWith(
                                minute.toString().padStart(2, "0")
                              )
                                ? "bg-primary text-primary-foreground rounded-lg"
                                : ""
                            )}
                            onClick={() =>
                              handleTimeChange("minute", minute.toString())
                            }
                          >
                            {minute.toString().padStart(2, "0")}
                          </button>
                        ))}
                      </div>
                      <ScrollBar
                        orientation="horizontal"
                        className="sm:hidden"
                      />
                    </ScrollArea>
                  </div>
                </div>
              </PopoverContent>
            </Popover>
          );
        }}
      />
    </FormControl>
  );
}
