export interface RuleStats { durationTicks: number; eut: number; overclockSteps: number; perfectOverclockSteps: number; perfectSpeedFactor: number; perfectEuFactor: number }
export interface RuleReport { state: "ok" | "under-powered" | "over-tier"; recipeGateReason?: string; minimumTier?: string; parallels: number; drawEuT: number; singleDrawEuT: number; poolEuT: number }
export interface RuleControl { id: string; defaultKey?: string; minimumKey: string; tiers: Array<{ key: string; heat?: number; resource: { id: string } }> }
export function getOverclockedRecipeStats(recipe: object, node: object): RuleStats;
export function getNodePowerReport(recipe: object, node: object): RuleReport;
export function getMachineStructuralParallels(recipe: object, node: object): number;
export function applyMachineHandlerToRecipe(recipe: object, node: object): { eut: number; durationTicks: number; machineType: string };
export function getMachineBehaviour(name?: string): { amperage?: number; fullPowerPool?: boolean; heat?: { voltageBonus?: boolean; coilHeatMultiplier?: number; discount?: boolean }; note?: string; kind?: string } | undefined;
export function getMachineTableControls(name?: string, recipe?: object): RuleControl[];
export function machineTableNames(): string[];
