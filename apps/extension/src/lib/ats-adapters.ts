/**
 * ATS adapter framework. The generic DOM engine always runs first; adapters add
 * platform-specific label/option hints and report verified compatibility status.
 */

export type ATSSupportLevel =
  | "verified"
  | "partially_verified"
  | "experimental"
  | "unsupported";

export interface AdapterContext {
  url: string;
  title: string;
  bodyText: string;
}

export interface ATSAdapter {
  id: string;
  label: string;
  supportLevel: ATSSupportLevel;
  limitations?: string;
  match(ctx: AdapterContext): boolean;
  labelSelectors: string[];
  optionSelectors: string[];
  nextSelectors: string[];
}

export const ADAPTERS: ATSAdapter[] = [
  { id: "greenhouse", label: "Greenhouse", supportLevel: "verified", limitations: "Verified on synthetic HTML fixture; embedded cross-origin iframes and custom React picklists require manual review.", match: (c) => /greenhouse\.io|boards\.greenhouse|\bgreenhouse\b/i.test(c.url + " " + c.title + " " + c.bodyText.slice(0, 500)), labelSelectors: ["label[for]", ".field-label", ".field label"], optionSelectors: ["[data-testid='select-option']", "[role='option']"], nextSelectors: ["button[type='button']"] },
  { id: "lever", label: "Lever", supportLevel: "partially_verified", limitations: "Synthetic fixture scan matched; live vendor flows require manual review.", match: (c) => /lever\.co|jobs\.lever|\blever\b/i.test(c.url + " " + c.title + " " + c.bodyText.slice(0, 500)), labelSelectors: [".application-label", ".field-label", "label"], optionSelectors: ["[role='option']"], nextSelectors: ["button[type='button']"] },
  { id: "workday", label: "Workday", supportLevel: "partially_verified", limitations: "Multi-step widgets and custom React prompt pickers require manual review.", match: (c) => /myworkdayjobs|\bworkday\b/i.test(c.url + " " + c.title + " " + c.bodyText.slice(0, 500)), labelSelectors: ["[data-automation-id='label']", "[data-automation-id*='formField'] label", "[role='group'] label"], optionSelectors: ["[data-automation-id='promptOption']", "[role='option']"], nextSelectors: ["button[data-automation-id='nextButton']", "button[data-automation-id='bottom-navigation-next-button']"] },
  { id: "ashby", label: "Ashby", supportLevel: "verified", limitations: "Verified on synthetic HTML fixture; live multi-step portals and dynamic picklists require manual review.", match: (c) => /ashbyhq|\bashby\b/i.test(c.url + " " + c.title + " " + c.bodyText.slice(0, 500)), labelSelectors: ["label", "[class*='ashby-application-form-field'] label"], optionSelectors: ["[role='option']"], nextSelectors: ["button[type='button']"] },
  { id: "icims", label: "iCIMS", supportLevel: "partially_verified", limitations: "Cross-origin iCIMS portal iframes cannot be accessed when embedded on third-party career sites.", match: (c) => /\bicims\b/i.test(c.url + " " + c.title + " " + c.bodyText.slice(0, 500)), labelSelectors: ["label", ".iCIMS_label", ".iCIMS_FieldRow label"], optionSelectors: ["li[role='option']"], nextSelectors: ["button[title='Next']"] },
  { id: "smartrecruiters", label: "SmartRecruiters", supportLevel: "partially_verified", limitations: "Detection and field scan verified on synthetic fixture; multi-step portals require review.", match: (c) => /smartrecruiters/i.test(c.url + " " + c.title + " " + c.bodyText.slice(0, 500)), labelSelectors: ["label", ".field-label", "[data-test='label']"], optionSelectors: ["[role='option']"], nextSelectors: ["button[type='button']"] },
  { id: "taleo", label: "Taleo", supportLevel: "partially_verified", limitations: "Legacy frame-heavy flows and custom tables require manual verification.", match: (c) => /\btaleo\b/i.test(c.url + " " + c.title + " " + c.bodyText.slice(0, 500)), labelSelectors: ["label", ".editablesection label", ".titlelabel"], optionSelectors: ["li", "[role='option']"], nextSelectors: ["input[type='button']", "button"] },
  { id: "oracle", label: "Oracle Recruiting", supportLevel: "partially_verified", limitations: "Shadow/JET custom picklists may report needs_review.", match: (c) => /oraclecloud|\boracle\s+recruiting\b|candidateexperience/i.test(c.url + " " + c.title + " " + c.bodyText.slice(0, 500)), labelSelectors: ["label", "[role='group'] label", ".oj-label-group label"], optionSelectors: ["[role='option']"], nextSelectors: ["button"] },
  { id: "successfactors", label: "SAP SuccessFactors", supportLevel: "partially_verified", limitations: "Complex UI5 widgets require review before submission.", match: (c) => /successfactors/i.test(c.url + " " + c.title + " " + c.bodyText.slice(0, 500)), labelSelectors: ["label", ".sapMLabel"], optionSelectors: ["[role='option']", "li"], nextSelectors: ["button"] },
  { id: "jobvite", label: "Jobvite", supportLevel: "partially_verified", limitations: "Detection and field scan verified on synthetic fixture; live portals require review.", match: (c) => /jobvite/i.test(c.url + " " + c.title + " " + c.bodyText.slice(0, 500)), labelSelectors: ["label", ".jv-form-field label"], optionSelectors: ["li", "[role='option']"], nextSelectors: ["button"] },
  { id: "bamboohr", label: "BambooHR", supportLevel: "partially_verified", limitations: "Detection and field scan verified on synthetic fixture; live portals require review.", match: (c) => /bamboohr/i.test(c.url + " " + c.title + " " + c.bodyText.slice(0, 500)), labelSelectors: ["label", ".BambooHR-ATS-board label"], optionSelectors: ["[role='option']"], nextSelectors: ["button"] },
  { id: "workable", label: "Workable", supportLevel: "partially_verified", limitations: "Detection and field scan verified on synthetic fixture; live portals require review.", match: (c) => /workable/i.test(c.url + " " + c.title + " " + c.bodyText.slice(0, 500)), labelSelectors: ["label", "[data-ui='field'] label"], optionSelectors: ["[role='option']"], nextSelectors: ["button"] },
  { id: "jazzhr", label: "JazzHR", supportLevel: "experimental", match: (c) => /jazzhr|applytojob/i.test(c.url + " " + c.bodyText.slice(0, 500)), labelSelectors: ["label"], optionSelectors: ["[role='option']"], nextSelectors: ["button"] },
  { id: "recruitee", label: "Recruitee", supportLevel: "experimental", match: (c) => /recruitee/i.test(c.url + " " + c.bodyText.slice(0, 500)), labelSelectors: ["label"], optionSelectors: ["[role='option']"], nextSelectors: ["button"] },
  { id: "breezy", label: "Breezy HR", supportLevel: "experimental", match: (c) => /breezy\.hr/i.test(c.url + " " + c.bodyText.slice(0, 500)), labelSelectors: ["label"], optionSelectors: ["[role='option']"], nextSelectors: ["button"] },
  { id: "adp", label: "ADP Recruiting", supportLevel: "experimental", match: (c) => /recruiting\.adp|workforcenow\.adp/i.test(c.url + " " + c.bodyText.slice(0, 500)), labelSelectors: ["label"], optionSelectors: ["[role='option']"], nextSelectors: ["button"] },
  { id: "ukg", label: "UKG", supportLevel: "experimental", match: (c) => /ultipro|recruiting\.ukg/i.test(c.url + " " + c.bodyText.slice(0, 500)), labelSelectors: ["label"], optionSelectors: ["[role='option']"], nextSelectors: ["button"] },
  { id: "naukri", label: "Naukri", supportLevel: "experimental", match: (c) => /naukri\.com/i.test(c.url), labelSelectors: ["label", ".label"], optionSelectors: ["li"], nextSelectors: ["button"] },
  { id: "foundit", label: "Foundit", supportLevel: "experimental", match: (c) => /foundit\.in/i.test(c.url), labelSelectors: ["label"], optionSelectors: ["li"], nextSelectors: ["button"] },
  { id: "linkedin", label: "LinkedIn (permitted flows)", supportLevel: "unsupported", limitations: "Closed/dynamic Easy Apply modals and anti-automation protections; manual application recommended.", match: (c) => /linkedin\.com\/jobs|linkedin\.com\/apply/i.test(c.url), labelSelectors: ["label", "[aria-label]"], optionSelectors: ["[role='option']"], nextSelectors: ["button[aria-label='Next']"] },
];

export const GENERIC_ADAPTER: ATSAdapter = {
  id: "generic",
  label: "Generic DOM engine",
  supportLevel: "verified",
  match: () => true,
  labelSelectors: ["label", "[aria-label]", "[aria-labelledby]", "[role='group'] legend", "fieldset legend"],
  optionSelectors: ["select option", "[role='option']"],
  nextSelectors: [],
};

export function matchedAdapters(ctx: AdapterContext): ATSAdapter[] {
  return [GENERIC_ADAPTER, ...ADAPTERS.filter((a) => a.match(ctx))];
}

/** Extra label text harvested from platform-specific selectors scoped to the field container. */
export function adapterLabelHint(adapter: ATSAdapter, el: any): string {
  const container =
    el.closest?.("[data-automation-id], .field, .form-group, .application-question, .jv-form-field, .iCIMS_FieldRow, li, fieldset, div") ||
    el.parentElement ||
    null;
  if (!container) return "";
  for (const selector of adapter.labelSelectors) {
    try {
      const match = container.querySelector(selector);
      if (match?.textContent?.trim()) return match.textContent.trim();
    } catch { /* invalid selector */ }
  }
  return "";
}
