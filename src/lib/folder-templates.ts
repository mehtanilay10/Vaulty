export type FolderTemplatePack = "global" | "regional" | "india" | "all";

export interface FolderTemplate {
  id: string;
  name: string;
  description: string;
  pack?: "global" | "regional" | "india";
}

export const HOUSEHOLD_FOLDER_TEMPLATES: readonly FolderTemplate[] = [
  {
    id: "identity-travel",
    name: "Identity & Travel",
    description: "Passports, government IDs, visas, and travel records",
    pack: "global",
  },
  {
    id: "tax-income",
    name: "Tax & Income",
    description: "Tax filings, salary slips, and deduction proofs",
    pack: "global",
  },
  {
    id: "banking-wealth",
    name: "Banking & Wealth",
    description: "Bank statements, loan agreements, and investment proofs",
    pack: "global",
  },
  {
    id: "insurance-medical",
    name: "Insurance & Medical",
    description: "Health policies, life cover, prescriptions, and lab reports",
    pack: "global",
  },
  {
    id: "home-property",
    name: "Home & Property",
    description: "Leases, property deeds, utility bills, and maintenance",
    pack: "global",
  },
  {
    id: "vehicle-warranties",
    name: "Vehicle & Warranties",
    description: "Registration, service logs, and appliance warranties",
    pack: "global",
  },
] as const;

export const REGIONAL_LIFE_ADMIN_TEMPLATES: readonly FolderTemplate[] = [
  {
    id: "regional-ids-visas",
    name: "Government IDs & Visas",
    description: "Passports, national IDs, residence permits, and visa records",
    pack: "regional",
  },
  {
    id: "regional-housing",
    name: "Housing & Tenancy",
    description: "Lease agreements, tenancy contracts, and landlord receipts",
    pack: "regional",
  },
  {
    id: "regional-utilities",
    name: "Utilities & Services",
    description: "Utility bills, municipality accounts, and service registrations",
    pack: "regional",
  },
] as const;

export const INDIA_LIFE_ADMIN_TEMPLATES: readonly FolderTemplate[] = [
  {
    id: "india-aadhaar-pan",
    name: "Aadhaar, PAN & Passports",
    description: "Aadhaar, PAN card, Voter ID, Driving License, and Passports",
    pack: "india",
  },
  {
    id: "india-income-tax-epf",
    name: "ITR, Form 16 & EPF/PPF",
    description: "Income Tax Returns, Form 16, AIS/26AS, EPFO passbook, and PPF statements",
    pack: "india",
  },
  {
    id: "india-property-rc",
    name: "Property Deeds, Rent & RC",
    description: "Sale deeds, rental agreements, Society NOC, and Vehicle RC/Insurance",
    pack: "india",
  },
] as const;

export const ALL_FOLDER_TEMPLATES: readonly FolderTemplate[] = [
  ...HOUSEHOLD_FOLDER_TEMPLATES,
  ...REGIONAL_LIFE_ADMIN_TEMPLATES,
  ...INDIA_LIFE_ADMIN_TEMPLATES,
] as const;

export const FOLDER_PACK_OPTIONS: readonly {
  id: FolderTemplatePack;
  label: string;
  subtitle: string;
}[] = [
  { id: "global", label: "Global Household", subtitle: "6 core folders" },
  { id: "regional", label: "Regional Essentials", subtitle: "IDs, visas, tenancy, utilities" },
  { id: "india", label: "India Resident", subtitle: "Aadhaar/PAN, ITR/EPF, RC" },
  { id: "all", label: "All Packs", subtitle: "12 folders combined" },
] as const;

const TEMPLATE_BY_ID = new Map(ALL_FOLDER_TEMPLATES.map((t) => [t.id, t]));

export function resolveFolderTemplatePack(pack: FolderTemplatePack = "global"): FolderTemplate[] {
  if (pack === "regional") return [...REGIONAL_LIFE_ADMIN_TEMPLATES];
  if (pack === "india") return [...INDIA_LIFE_ADMIN_TEMPLATES];
  if (pack === "all") return [...ALL_FOLDER_TEMPLATES];
  return [...HOUSEHOLD_FOLDER_TEMPLATES];
}

export function resolveFolderTemplates(templateIds?: string[]): {
  templates: FolderTemplate[];
  invalidIds: string[];
} {
  if (!templateIds || templateIds.length === 0) {
    return { templates: [...HOUSEHOLD_FOLDER_TEMPLATES], invalidIds: [] };
  }

  const seen = new Set<string>();
  const templates: FolderTemplate[] = [];
  const invalidIds: string[] = [];

  for (const id of templateIds) {
    if (seen.has(id)) continue;
    seen.add(id);
    const match = TEMPLATE_BY_ID.get(id);
    if (match) {
      templates.push(match);
    } else {
      invalidIds.push(id);
    }
  }

  return { templates, invalidIds };
}
