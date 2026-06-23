import type { Meta, StoryObj } from "@storybook/nextjs";
import { Select } from "@/components/Form/Fields/Select";

const sampleOptions = [
  { value: "tech", label: "Tecnologia" },
  { value: "retail", label: "Varejo" },
  { value: "health", label: "Saúde" },
  { value: "education", label: "Educação" },
  { value: "finance", label: "Finanças" },
];

const meta: Meta<typeof Select> = {
  title: "Form Fields/Select",
  component: Select,
  tags: ["autodocs"],
  argTypes: {
    required: { control: "boolean" },
    disabled: { control: "boolean" },
  },
  decorators: [
    (Story) => (
      <div className="w-[320px]">
        <Story />
      </div>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof Select>;

export const Default: Story = {
  args: {
    name: "category",
    label: "Categoria",
    options: sampleOptions,
    placeholder: "Selecione uma categoria",
    value: "",
  },
};

export const WithValue: Story = {
  args: {
    name: "category",
    label: "Categoria",
    options: sampleOptions,
    value: "tech",
  },
};

export const Required: Story = {
  args: {
    name: "category",
    label: "Categoria (obrigatório)",
    options: sampleOptions,
    required: true,
    placeholder: "Selecione...",
    value: "",
  },
};

export const WithHelpTip: Story = {
  args: {
    name: "category",
    label: "Setor",
    options: sampleOptions,
    helpTip: "Selecione o setor principal do cliente",
    placeholder: "Selecione...",
    value: "",
  },
};

export const WithDescriptions: Story = {
  args: {
    name: "outcome",
    label: "Resultado da tabulação",
    placeholder: "Selecione um resultado",
    value: "",
    options: [
      {
        value: "success",
        label: "Sucesso",
        description: "Encerra o lead (vendeu/resolveu)",
      },
      {
        value: "callback",
        label: "Agendar retorno",
        description: "Rediscar em outro momento",
      },
      {
        value: "block_phone",
        label: "Bloquear telefone",
        description: "Bloqueia só este número; tenta outros do lead",
      },
      {
        value: "retry",
        label: "Tentar novamente",
        description: "Volta para a fila",
      },
    ],
  },
};

export const WithBadges: Story = {
  args: {
    name: "outcome",
    label: "Resultado da tabulação",
    placeholder: "Selecione um resultado",
    value: "",
    options: [
      {
        value: "success",
        label: "Contato com sucesso",
        description: "Encerra o lead (vendeu/resolveu)",
        badge: {
          label: "Sucesso",
          className:
            "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400",
        },
      },
      {
        value: "callback",
        label: "Cliente pediu retorno",
        description: "Rediscar em outro momento",
        badge: {
          label: "Agendar retorno",
          className:
            "bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-400",
        },
      },
      {
        value: "block_lead",
        label: "Não perturbe",
        description: "Não tenta mais nenhum telefone deste lead",
        badge: {
          label: "Bloquear lead",
          className:
            "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400",
        },
      },
    ],
  },
};

export const Disabled: Story = {
  args: {
    name: "category",
    label: "Categoria",
    options: sampleOptions,
    disabled: true,
    value: "tech",
  },
};
