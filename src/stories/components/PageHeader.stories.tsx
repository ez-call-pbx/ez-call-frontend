import type { Meta, StoryObj } from "@storybook/nextjs";
import { Plus, Download, Filter } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { ActionBar } from "@/components/ActionBar";
import { Button } from "@/components/Button";
import {
  LayoutSlotsProvider,
  useLayoutSlots,
} from "@/components/LayoutSlots";
import type { ReactNode } from "react";

/**
 * Shell isolado para Storybook.
 *
 * Reproduz a UI do header real do `<Layout>` (mesmas classes Tailwind), mas
 * sem montar o componente Layout completo. Isso evita dependências de
 * `next/navigation`, `AuthProvider`, `SocketProvider`, SWR, etc. — que não
 * existem em isolamento.
 *
 * Os dois `<div>` registrados como `titleSlot` e `actionsSlot` recebem o
 * conteúdo do `<PageHeader>` via React Portal, demonstrando o mecanismo
 * principal do componente: render direto sem state intermediário.
 */
function StorybookShell({ children }: { children: ReactNode }) {
  const { setTitleSlot, setActionsSlot } = useLayoutSlots();

  return (
    <div className="min-h-[400px] bg-secondary dark:bg-background flex flex-col">
      {/* Header simulado — mesmas classes do header real do <Layout> */}
      <header className="h-20 bg-card/40 dark:bg-card/30 backdrop-blur-xl border-b border-border/50 dark:border-border/30 px-4 md:px-8 flex items-center justify-between shadow-sm">
        <div className="flex items-center flex-shrink-0">
          {/* Slot do título — PageHeader injeta `<TitleContent>` aqui via portal */}
          <div
            ref={setTitleSlot}
            className="text-lg md:text-xl font-semibold text-foreground dark:text-foreground mr-4 md:mr-10 tracking-tight truncate max-w-[200px] md:max-w-xs"
          />
        </div>

        <div className="flex items-center">
          {/* Slot das ações — PageHeader injeta o JSX de `actions` aqui via portal */}
          <div
            ref={setActionsSlot}
            className="mr-4 md:mr-6 flex items-center empty:hidden"
          />

          {/* Tray do sistema (placeholder visual, sem comportamento) */}
          <div className="flex items-center pl-4 md:pl-6 border-l border-border dark:border-border text-xs text-muted-foreground/60">
            tray
          </div>
        </div>
      </header>

      {/* Área de conteúdo simulada */}
      <main className="flex-1 p-8">
        <div className="rounded-lg border border-dashed border-border bg-muted/30 p-8 text-center">
          <p className="text-sm text-muted-foreground">
            Conteúdo da página (este é o <code className="font-mono">{`<main>`}</code>{" "}
            da view)
          </p>
          <p className="text-xs text-muted-foreground/70 mt-2">
            O título e as ações aparecem no header simulado acima — injetados
            via Portal pelo <code className="font-mono">{`<PageHeader>`}</code>.
          </p>
        </div>
        {children}
      </main>
    </div>
  );
}

const meta: Meta<typeof PageHeader> = {
  title: "Components/PageHeader",
  component: PageHeader,
  tags: ["autodocs"],
  parameters: {
    layout: "fullscreen",
    docs: {
      description: {
        component: `
## PageHeader

Publica **título** e **ações** da view no header da área autenticada, via
React Portal. O componente não renderiza nada visível por si só — injeta nos
slots do \`<Layout>\` persistente que vive em \`app/(protected)/layout.tsx\`.

### Por que existe

Antes, cada view envolvia seu conteúdo com \`<Layout title=... actions=...>\`.
Isso fazia o **Sidebar remontar a cada navegação** — seleção de texto do
usuário era perdida, scroll do menu resetava, listeners globais (keydown,
resize) eram realocados, dropdowns piscavam.

Agora o \`<Layout>\` fica em \`(protected)/layout.tsx\` (root da área
autenticada) e permanece montado entre rotas. Cada view renderiza apenas:

\`\`\`tsx
return (
  <>
    <PageHeader title="Minha página" actions={<ActionBar>...</ActionBar>} />
    <div>{/* conteúdo */}</div>
  </>
);
\`\`\`

### API

| Prop                | Tipo            | Descrição                                                       |
| ------------------- | --------------- | --------------------------------------------------------------- |
| \`title\`           | \`string\`      | Sempre renderizado, mesmo durante loading.                      |
| \`actions?\`        | \`ReactNode\`   | JSX das ações. Geralmente um \`<ActionBar>\`.                   |
| \`onBack?\`         | \`() => void\`  | Renderiza botão "voltar" antes do título.                       |
| \`isLoading?\`      | \`boolean\`     | Quando \`true\`, ações não são publicadas (slot vazio).         |
| \`full?\`           | \`boolean\`     | Reservada — propagada ao Layout quando necessário.              |
| \`stickyFriendly?\` | \`boolean\`     | Reservada — propagada ao Layout quando necessário.              |

### Como as stories funcionam

Para evitar montar o app inteiro (Sidebar + providers de Auth/Socket/SWR), o
decorator usa um **shell simplificado** que reproduz só o header do Layout
real (mesmas classes Tailwind) e registra dois \`<div>\` como slots no
\`LayoutSlotsProvider\`. O \`<PageHeader>\` injeta título/ações nesses divs
via portal — exatamente como faz no app real.

Isso isola o componente, mantém a fidelidade visual e dispensa mocks de
providers.
        `,
      },
    },
  },
  decorators: [
    (Story) => (
      <LayoutSlotsProvider>
        <StorybookShell>
          <Story />
        </StorybookShell>
      </LayoutSlotsProvider>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof PageHeader>;

/**
 * Caso mínimo — apenas título. Slot de ações fica vazio.
 */
export const Default: Story = {
  args: {
    title: "Minha página",
  },
};

/**
 * Título + botão único. Padrão para views simples.
 */
export const WithSingleAction: Story = {
  args: {
    title: "Clientes",
    actions: (
      <Button variant="primary" size="md">
        <Plus size={18} /> Novo
      </Button>
    ),
  },
};

/**
 * Padrão recomendado: ActionBar agrupa múltiplos botões e separadores.
 */
export const WithActionBar: Story = {
  args: {
    title: "Equipe",
    actions: (
      <ActionBar>
        <Button variant="primary" size="md">
          <Plus size={18} /> Novo
        </Button>
        <ActionBar.Separator />
        <Button variant="secondary" size="md">
          <Filter size={18} /> Filtros
        </Button>
        <Button variant="secondary" size="icon">
          <Download size={18} />
        </Button>
      </ActionBar>
    ),
  },
};

/**
 * Quando a view tem uma rota "pai" para retornar — usado tipicamente em
 * páginas de detalhe (ex.: `/call-center/agents/[id]`). Botão aparece antes do título.
 */
export const WithBackButton: Story = {
  args: {
    title: "Detalhes do Operador",
    onBack: () => alert("Voltar"),
    actions: (
      <ActionBar>
        <Button variant="secondary" size="md">
          Editar
        </Button>
      </ActionBar>
    ),
  },
};

/**
 * Estado de carregamento — `isLoading=true` faz com que as ações NÃO sejam
 * publicadas (slot fica vazio). Título e botão "voltar" continuam visíveis,
 * dando feedback imediato sobre qual página o usuário está.
 *
 * O skeleton do conteúdo é responsabilidade da view (renderiza algo como
 * `<SkeletonFullPage/>` dentro do `<main>` enquanto carrega).
 */
export const LoadingState: Story = {
  args: {
    title: "Equipe",
    isLoading: true,
    actions: (
      // Essas ações NÃO devem aparecer porque isLoading=true.
      <ActionBar>
        <Button variant="primary" size="md">
          <Plus size={18} /> Novo
        </Button>
      </ActionBar>
    ),
  },
};

/**
 * Títulos longos são truncados pelo slot do Layout (`max-w-[200px]`/`max-w-xs`).
 * Útil para verificar que nomes extensos não quebram o layout.
 */
export const LongTitle: Story = {
  args: {
    title: "Painel administrativo de organizações e usuários — visão completa",
    actions: (
      <ActionBar>
        <Button variant="primary" size="md">
          <Plus size={18} /> Nova organização
        </Button>
      </ActionBar>
    ),
  },
};
