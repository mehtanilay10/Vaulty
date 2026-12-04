export interface FolderTemplate {
  id: string;
  name: string;
  description: string;
}

export const HOUSEHOLD_FOLDER_TEMPLATES: readonly FolderTemplate[] = [
  {
    id: "identity-travel",
    name: "Identity & Travel",
    description: "Passports, government IDs, visas, and travel records",
  },
  {
    id: "tax-income",
    name: "Tax & Income",
    description: "Tax filings, Form 16, pay slips, and deductions",
  },
  {
    id: "banking-wealth",
    name: "Banking & Wealth",
    description: "Bank statements, loan agreements, and investment proofs",
  },
  {
    id: "insurance-medical",
    name: "Insurance & Medical",
    description: "Health policies, life cover, prescriptions, and lab reports",
  },
  {
    id: "home-property",
    name: "Home & Property",
    description: "Leases, property deeds, utility bills, and maintenance",
  },
  {
    id: "vehicle-warranties",
    name: "Vehicle & Warranties",
    description: "Registration, service logs, and appliance warranties",
  },
] as const;

const TEMPLATE_BY_ID = new Map(HOUSEHOLD_FOLDER_TEMPLATES.map((t) => [t.id, t]));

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
