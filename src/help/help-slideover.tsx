/**
 * Renderer da Central de Ajuda — exibe as seções presentes de um HelpEntry
 * dentro do SlideOver catalogado. Cada seção vira um card com cabeçalho
 * (ícone em chip + título), agrupando o conteúdo por tipo. Apresentacional.
 *
 * @module help/help-slideover
 */
"use client";

import React from "react";
import {
  ArrowLeft,
  HelpCircle,
  ExternalLink,
  Info,
  Gauge,
  BarChart3,
  SlidersHorizontal,
  FormInput,
  BookMarked,
  Lightbulb,
  PanelsTopLeft,
  Sigma,
  type LucideIcon,
} from "lucide-react";
import SlideOver from "@/components/SlideOver";
import { Button } from "@/components";
import { EmptyState } from "@/modules/common";
import { type HelpEntry, HELP_EXTERNAL_URL } from "./schema";

interface HelpSlideOverProps {
  isOpen: boolean;
  entry: HelpEntry | null;
  onClose: () => void;
  /** Navega a ajuda para a chave de um modal relacionado. */
  onNavigate: (key: string) => void;
  /** True quando o usuário navegou para um modal relacionado (pode voltar). */
  canGoBack: boolean;
  /** Volta para a ajuda da página (limpa a navegação interna). */
  onBack: () => void;
  /** Título da ajuda da página, exibido no botão "Voltar". */
  backLabel?: string;
}

/** Card de seção: cabeçalho com ícone em chip + título, corpo com o conteúdo. */
function HelpSection({
  icon: Icon,
  title,
  children,
}: {
  icon: LucideIcon;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
      <header className="flex items-center gap-2.5 border-b border-border/60 bg-secondary/40 px-4 py-2.5">
        <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <Icon size={15} strokeWidth={2.25} />
        </span>
        <h3 className="text-[13px] font-semibold tracking-tight text-foreground">
          {title}
        </h3>
      </header>
      <div className="px-4 py-3.5">{children}</div>
    </section>
  );
}

function Paragraphs({ text }: { text: string }) {
  return (
    <div className="space-y-2">
      {text
        .split("\n")
        .filter(Boolean)
        .map((p, i) => (
          <p
            key={i}
            className="text-[13px] leading-relaxed text-muted-foreground"
          >
            {p}
          </p>
        ))}
    </div>
  );
}

export function HelpSlideOver({
  isOpen,
  entry,
  onClose,
  onNavigate,
  canGoBack,
  onBack,
  backLabel,
}: HelpSlideOverProps) {
  const externalUrl = entry?.externalUrl ?? HELP_EXTERNAL_URL;

  // Monta só as seções presentes — cada uma com ícone + título.
  const blocks: { icon: LucideIcon; title: string; content: React.ReactNode }[] =
    [];

  if (entry) {
    blocks.push({
      icon: Info,
      title: "Visão geral",
      content: <Paragraphs text={entry.overview} />,
    });

    if (entry.cards?.length) {
      blocks.push({
        icon: Gauge,
        title: "Cards e indicadores",
        content: (
          <ul className="space-y-2">
            {entry.cards.map((c) => (
              <li
                key={c.label}
                className="rounded-lg bg-secondary/50 px-3 py-2.5"
              >
                <p className="text-[13px] font-semibold text-foreground">
                  {c.label}
                </p>
                <p className="mt-0.5 text-[13px] leading-relaxed text-muted-foreground">
                  {c.description}
                </p>
                {c.formula && (
                  <span className="mt-2 inline-flex items-center gap-1.5 rounded-md border border-border/60 bg-background px-2 py-1 font-mono text-[11px] text-muted-foreground">
                    <Sigma size={11} className="text-primary/70" />
                    {c.formula}
                  </span>
                )}
              </li>
            ))}
          </ul>
        ),
      });
    }

    if (entry.charts?.length) {
      blocks.push({
        icon: BarChart3,
        title: "Gráficos",
        content: (
          <ul className="space-y-2">
            {entry.charts.map((ch) => (
              <li
                key={ch.title}
                className="rounded-lg bg-secondary/50 px-3 py-2.5"
              >
                <p className="text-[13px] font-semibold text-foreground">
                  {ch.title}
                </p>
                <p className="mt-0.5 text-[13px] leading-relaxed text-muted-foreground">
                  {ch.description}
                </p>
                {ch.series?.length ? (
                  <ul className="mt-2 space-y-1">
                    {ch.series.map((s) => (
                      <li
                        key={s.label}
                        className="flex items-start gap-2 text-xs text-muted-foreground"
                      >
                        <span className="mt-1 size-1.5 shrink-0 rounded-full bg-primary/60" />
                        <span>
                          <span className="font-medium text-foreground">
                            {s.label}
                          </span>{" "}
                          — {s.meaning}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </li>
            ))}
          </ul>
        ),
      });
    }

    if (entry.filters?.length) {
      blocks.push({
        icon: SlidersHorizontal,
        title: "Filtros",
        content: (
          <ul className="space-y-2.5">
            {entry.filters.map((f) => (
              <li key={f.label} className="flex gap-2.5">
                <span className="mt-[7px] size-1.5 shrink-0 rounded-full bg-primary/50" />
                <p className="text-[13px] leading-relaxed text-muted-foreground">
                  <span className="font-semibold text-foreground">
                    {f.label}
                  </span>{" "}
                  — {f.description}
                </p>
              </li>
            ))}
          </ul>
        ),
      });
    }

    if (entry.fields?.length) {
      blocks.push({
        icon: FormInput,
        title: "Campos",
        content: (
          <ul className="space-y-2.5">
            {entry.fields.map((f) => (
              <li key={f.label} className="flex gap-2.5">
                <span className="mt-[7px] size-1.5 shrink-0 rounded-full bg-primary/50" />
                <p className="text-[13px] leading-relaxed text-muted-foreground">
                  <span className="font-semibold text-foreground">
                    {f.label}
                    {f.required && <span className="text-rose-500"> *</span>}
                  </span>{" "}
                  — {f.description}
                </p>
              </li>
            ))}
          </ul>
        ),
      });
    }

    if (entry.glossary?.length) {
      blocks.push({
        icon: BookMarked,
        title: "Glossário",
        content: (
          <dl className="space-y-2.5">
            {entry.glossary.map((g) => (
              <div key={g.term}>
                <dt className="text-[11px] font-bold uppercase tracking-wider text-primary">
                  {g.term}
                </dt>
                <dd className="mt-0.5 text-[13px] leading-relaxed text-muted-foreground">
                  {g.definition}
                </dd>
              </div>
            ))}
          </dl>
        ),
      });
    }

    if (entry.tips?.length) {
      blocks.push({
        icon: Lightbulb,
        title: "Dicas e nuâncias",
        content: (
          <ul className="space-y-2.5">
            {entry.tips.map((t, i) => (
              <li key={i} className="flex gap-2.5">
                <span className="mt-[7px] size-1.5 shrink-0 rounded-full bg-amber-400" />
                <span className="text-[13px] leading-relaxed text-muted-foreground">
                  {t}
                </span>
              </li>
            ))}
          </ul>
        ),
      });
    }

    if (entry.relatedModals?.length) {
      blocks.push({
        icon: PanelsTopLeft,
        title: "Formulários e modais desta tela",
        content: (
          <div className="flex flex-wrap gap-2">
            {entry.relatedModals.map((m) => (
              <Button
                key={m.key}
                variant="outline"
                size="sm"
                onClick={() => onNavigate(m.key)}
                className="gap-1.5"
              >
                <PanelsTopLeft size={14} />
                {m.label}
              </Button>
            ))}
          </div>
        ),
      });
    }
  }

  return (
    <SlideOver
      isOpen={isOpen}
      onClose={onClose}
      title={entry?.title ?? "Ajuda"}
      subtitle={entry?.subtitle}
      width="lg"
    >
      {!entry ? (
        <EmptyState
          icon={HelpCircle}
          title="Ajuda desta tela em breve"
          description="Ainda não há um guia para esta tela. Você pode consultar a Central de Ajuda completa."
          action={{
            label: "Abrir Central de Ajuda",
            onClick: () =>
              window.open(externalUrl, "_blank", "noopener,noreferrer"),
          }}
        />
      ) : (
        <div className="animate-fadeIn space-y-3">
          {canGoBack && (
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 text-[13px] font-medium text-muted-foreground transition-colors hover:text-primary"
            >
              <ArrowLeft size={15} />
              {backLabel ? `Voltar para ${backLabel}` : "Voltar"}
            </button>
          )}
          {blocks.map((b) => (
            <HelpSection key={b.title} icon={b.icon} title={b.title}>
              {b.content}
            </HelpSection>
          ))}

          <a
            href={externalUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center gap-1.5 rounded-xl border border-dashed border-border px-4 py-2.5 text-[13px] font-medium text-muted-foreground transition-colors hover:border-primary/40 hover:bg-primary/5 hover:text-primary"
          >
            <ExternalLink size={14} /> Ver na Central de Ajuda completa
          </a>
        </div>
      )}
    </SlideOver>
  );
}
