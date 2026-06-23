/**
 * Registro único da Central de Ajuda — junta o conteúdo de todos os módulos.
 *
 * @module help/index
 */
import type { HelpRegistry } from "./schema";
import { homeHelp } from "./content/home";
import { pbxHelp } from "./content/pbx";
import { callCenterHelp } from "./content/call-center";
import { dialerHelp } from "./content/dialer";
import { queuesHelp } from "./content/queues";
import { monitoringHelp } from "./content/monitoring";
import { recordsHelp } from "./content/records";
import { settingsHelp } from "./content/settings";
import { operatorHelp } from "./content/operator";
import { modalsHelp } from "./content/modals";

export const helpRegistry: HelpRegistry = {
  ...homeHelp,
  ...pbxHelp,
  ...callCenterHelp,
  ...dialerHelp,
  ...queuesHelp,
  ...monitoringHelp,
  ...recordsHelp,
  ...settingsHelp,
  ...operatorHelp,
  ...modalsHelp,
};

export { HELP_EXTERNAL_URL } from "./schema";
