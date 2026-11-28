/**
 * ATS adapter framework. The generic engine always runs first; adapters only
 * add extra label/option signals and never decide compatibility.
 */

export interface AdapterContext {
  url: string;
  title: string;
  bodyText: string;
}

export interface ATSAdapter {
  id: string;
  label: string;
  match(ctx: AdapterContext): boolean;
  labelSelectors: string[];
  optionSelectors: string[];
  nextSelectors: string[];
}

export const ADAPTERS: ATSAdapter[] = [
  { id: "greenhouse", label: "Greenhouse", match: (c) => /greenhouse\.io|boards\.greenhouse/i.test(c.url + c.bodyText.slice(0, 500)), labelSelectors: ["label[for]", ".field-label"], optionSelectors: ["[data-testid='select-option']"], nextSelectors: ["button[type='button']"] },
  { id: "lever", label: "Lever", match: (c) => /lever\.co|jobs\.lever/i.test(c.url + c.bodyText.slice(0, 500)), labelSelectors: [".field-label", "label"], optionSelectors: ["[role='option']"], nextSelectors: ["button[type='button']"] },
  { id: "workday", label: "Workday", match: (c) => /myworkdayjobs|workday/i.test(c.url + c.bodyText.slice(0, 500)), labelSelectors: ["[data-automation-id='label']", "[role='group'] label"], optionSelectors: ["[data-automation-id='promptOption']"], nextSelectors: ["button[data-automation-id='nextButton']"] },
  { id: "icims", label: "iCIMS", match: (c) => /icims/i.test(c.url + c.bodyText.slice(0, 500)), labelSelectors: ["label", ".iCIMS_label"], optionSelectors: ["li[role='option']"], nextSelectors: ["button[title='Next']"] },
  { id: "smartrecruiters", label: "SmartRecruiters", match: (c) => /smartrecruiters/i.test(c.url + c.bodyText.slice(0, 500)), labelSelectors: ["label", ".field-label"], optionSelectors: ["[role='option']"], nextSelectors: ["button[type='button']"] },
  { id: "ashby", label: "Ashby", match: (c) => /ashbyhq/i.test(c.url + c.bodyText.slice(0, 500)), labelSelectors: ["label"], optionSelectors: ["[role='option']"], nextSelectors: ["button[type='button']"] },
  { id: "taleo", label: "Taleo", match: (c) => /taleo/i.test(c.url + c.bodyText.slice(0, 500)), labelSelectors: ["label"], optionSelectors: ["li"], nextSelectors: ["input[type='button']"] },
  { id: "oracle", label: "Oracle Recruiting", match: (c) => /oracle|orc/i.test(c.url + c.bodyText.slice(0, 500)), labelSelectors: ["label", "[role='group'] label"], optionSelectors: ["[role='option']"], nextSelectors: ["button"] },
  { id: "successfactors", label: "SAP SuccessFactors", match: (c) => /successfactors/i.test(c.url + c.bodyText.slice(0, 500)), labelSelectors: ["label"], optionSelectors: ["[role='option']"], nextSelectors: ["button"] },
  { id: "jobvite", label: "Jobvite", match: (c) => /jobvite/i.test(c.url + c.bodyText.slice(0, 500)), labelSelectors: ["label"], optionSelectors: ["li"], nextSelectors: ["button"] },
  { id: "bamboohr", label: "BambooHR", match: (c) => /bamboohr/i.test(c.url + c.bodyText.slice(0, 500)), labelSelectors: ["label"], optionSelectors: ["[role='option']"], nextSelectors: ["button"] },
  { id: "jazzhr", label: "JazzHR", match: (c) => /jazzhr/i.test(c.url + c.bodyText.slice(0, 500)), labelSelectors: ["label"], optionSelectors: ["[role='option']"], nextSelectors: ["button"] },
  { id: "recruitee", label: "Recruitee", match: (c) => /recruitee/i.test(c.url + c.bodyText.slice(0, 500)), labelSelectors: ["label"], optionSelectors: ["[role='option']"], nextSelectors: ["button"] },
  { id: "breezy", label: "Breezy HR", match: (c) => /breezy\.hr/i.test(c.url + c.bodyText.slice(0, 500)), labelSelectors: ["label"], optionSelectors: ["[role='option']"], nextSelectors: ["button"] },
  { id: "workable", label: "Workable", match: (c) => /workable/i.test(c.url + c.bodyText.slice(0, 500)), labelSelectors: ["label"], optionSelectors: ["[role='option']"], nextSelectors: ["button"] },
  { id: "adp", label: "ADP Recruiting", match: (c) => /adp|recruiting\.adp/i.test(c.url + c.bodyText.slice(0, 500)), labelSelectors: ["label"], optionSelectors: ["[role='option']"], nextSelectors: ["button"] },
  { id: "ukg", label: "UKG", match: (c) => /ukg|ultipro/i.test(c.url + c.bodyText.slice(0, 500)), labelSelectors: ["label"], optionSelectors: ["[role='option']"], nextSelectors: ["button"] },
  { id: "naukri", label: "Naukri", match: (c) => /naukri/i.test(c.url), labelSelectors: ["label", ".label"], optionSelectors: ["li"], nextSelectors: ["button"] },
  { id: "foundit", label: "Foundit", match: (c) => /foundit/i.test(c.url), labelSelectors: ["label"], optionSelectors: ["li"], nextSelectors: ["button"] },
  { id: "linkedin", label: "LinkedIn (permitted flows)", match: (c) => /linkedin\.com\/jobs|linkedin\.com\/apply/i.test(c.url), labelSelectors: ["label", "[aria-label]"], optionSelectors: ["[role='option']"], nextSelectors: ["button[aria-label='Next']"] },
];

export const GENERIC_ADAPTER: ATSAdapter = {
  id: "generic",
  label: "Generic DOM engine",
  match: () => true,
  labelSelectors: ["label", "[aria-label]", "[aria-labelledby]", "[role='group'] legend", "fieldset legend"],
  optionSelectors: ["select option", "[role='option']"],
  nextSelectors: [],
};

export function matchedAdapters(ctx: AdapterContext): ATSAdapter[] {
  return [GENERIC_ADAPTER, ...ADAPTERS.filter((a) => a.match(ctx))];
}

/** Extra label text harvested from platform-specific selectors. */
export function adapterLabelHint(adapter: ATSAdapter, el: any): string {
  for (const selector of adapter.labelSelectors) {
    try {
      const match = el.ownerDocument?.querySelector(selector);
      if (match?.textContent?.trim()) return match.textContent.trim();
    } catch { /* invalid selector */ }
  }
  return "";
}
