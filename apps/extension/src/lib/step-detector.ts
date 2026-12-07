/**
 * Step Detector — identify multi-step form sections and navigation.
 */

import { UniversalField, scanFields } from "./form-engine";

export interface FormStep {
  id: string;
  index: number;
  title: string;
  fields: UniversalField[];
  requiredFields: UniversalField[];
  optionalFields: UniversalField[];
  nextSelectors: string[];
  prevSelectors: string[];
  submitSelectors: string[];
  isComplete: boolean;
  completionPercent: number;
}

export interface StepDetectionResult {
  steps: FormStep[];
  currentStepIndex: number;
  isMultiStep: boolean;
  progressIndicator?: string;
  totalSteps: number;
}

/** Standard DOM selectors for button/link candidates (no invalid CSS pseudo-selectors) */
const CANDIDATE_CONTROL_SELECTOR =
  "button:not([disabled]), input[type='button']:not([disabled]), input[type='submit']:not([disabled]), a[role='button'], a.btn-primary, a.btn-next, [data-testid*='next'], [data-testid*='continue'], [data-testid*='back'], [data-testid*='previous'], [data-automation-id*='next'], [data-automation-id*='continue'], [data-automation-id*='back'], .next-button:not([disabled])";

const SUBMIT_KEYWORD_RE = /\b(submit|send\s+application|complete\s+application|apply\s+now)\b/i;
const NEXT_KEYWORD_RE = /\b(next|continue|save\s*(&|and)?\s*continue|proceed)\b/i;
const PREV_KEYWORD_RE = /\b(back|previous|prev)\b/i;

const STEP_INDICATOR_SELECTORS = [
  "[data-testid*='step']",
  "[data-testid*='progress']",
  "[data-automation-id*='step']",
  ".step-indicator",
  ".progress-bar",
  ".wizard-steps",
  ".stepper",
  "nav[aria-label*='progress']",
  "ol[class*='step']",
  "ul[class*='step']",
];

const SECTION_CONTAINERS = [
  "section",
  "fieldset",
  "[role='group']",
  "[data-step]",
  "[data-section]",
  ".form-section",
  ".form-step",
  ".wizard-step",
  ".step-content",
  ".step",
];

/** Detect if form is multi-step and identify steps */
export function detectFormSteps(root: ParentNode = document): StepDetectionResult {
  const fields = findStepFields(root);
  if (fields.length === 0) {
    return { steps: [], currentStepIndex: 0, isMultiStep: false, totalSteps: 0 };
  }

  const navButtons = findNavigationButtons(root);
  const submitSelectors = findSubmitButtons(root);

  // Try to find step containers
  const sections = findStepContainers(root);
  if (sections.length > 1) {
    return buildStepsFromSections(sections, fields, navButtons, submitSelectors);
  }

  // Try progress indicator
  const progress = findProgressIndicator(root) as HTMLElement;
  if (progress) {
    return buildStepsFromProgress(progress as HTMLElement, fields, navButtons, submitSelectors);
  }

  // Try navigation buttons to infer steps
  if (navButtons.next.length > 0 || navButtons.prev.length > 0) {
    return inferStepsFromNavigation(navButtons, fields, submitSelectors);
  }

  // Single step fallback
  return {
    steps: [
      {
        id: "step-1",
        index: 0,
        title: "Application",
        fields,
        requiredFields: fields.filter((f) => f.required),
        optionalFields: fields.filter((f) => !f.required),
        nextSelectors: navButtons.next,
        prevSelectors: navButtons.prev,
        submitSelectors,
        isComplete: fields.every((f) => !f.required || hasValue(f)),
        completionPercent: calculateCompletion(fields),
      },
    ],
    currentStepIndex: 0,
    isMultiStep: false,
    totalSteps: 1,
  };
}

function findStepFields(root: ParentNode): UniversalField[] {
  return scanFields(root);
}

function getLabel(el: HTMLInputElement): string {
  if (el.labels?.length) return el.labels[0].textContent?.trim() || "";
  const id = el.id;
  if (id) {
    const label = document.querySelector(`label[for="${CSS.escape(id)}"]`);
    if (label?.textContent?.trim()) return label.textContent.trim();
  }
  return "";
}

function getNearbyText(el: Element): string {
  const parent = el.parentElement;
  if (!parent) return "";
  return (parent.textContent || "").replace(/\s+/g, " ").trim().slice(0, 160);
}

function getFormContext(el: Element): string {
  const form = el.closest("form");
  if (!form) return "";
  return [form.getAttribute("name"), form.getAttribute("id"), form.getAttribute("aria-label")].filter(Boolean).join(" ");
}

function isElementVisible(el: HTMLElement): boolean {
  if (el.hidden) return false;
  if (typeof getComputedStyle === "function") {
    try {
      const style = getComputedStyle(el);
      if (style.display === "none" || style.visibility === "hidden") return false;
    } catch { /* ignore detached nodes */ }
  }
  return el.offsetWidth > 0 || el.offsetHeight > 0;
}

function findStepContainers(root: ParentNode): HTMLElement[] {
  for (const selector of SECTION_CONTAINERS) {
    const sections = Array.from(root.querySelectorAll(selector)) as HTMLElement[];
    const populated = sections.filter((s) => s.querySelectorAll("input, select, textarea, [role='combobox']").length > 0);
    if (populated.length > 1) {
      return populated;
    }
  }
  return [];
}

function findProgressIndicator(root: ParentNode): HTMLElement | null {
  for (const selector of STEP_INDICATOR_SELECTORS) {
    const el = root.querySelector(selector) as HTMLElement | null;
    if (el && (el.offsetWidth > 0 || el.offsetHeight > 0)) return el;
  }
  return null;
}

function controlText(el: HTMLElement): string {
  return [
    el.textContent || "",
    el.getAttribute("value") || "",
    el.getAttribute("aria-label") || "",
    el.getAttribute("data-testid") || "",
    el.getAttribute("data-automation-id") || "",
  ]
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
}

function findNavigationButtons(root: ParentNode): { next: string[]; prev: string[] } {
  const next: string[] = [];
  const prev: string[] = [];
  const seen = new Set<HTMLElement>();

  try {
    const controls = Array.from(root.querySelectorAll(CANDIDATE_CONTROL_SELECTOR)) as HTMLElement[];
    for (const el of controls) {
      if (seen.has(el)) continue;
      seen.add(el);
      const hidden = (el as HTMLButtonElement).disabled || el.getAttribute("aria-disabled") === "true" || !isElementVisible(el);
      if (hidden) continue;
      const text = controlText(el);
      if (!text || SUBMIT_KEYWORD_RE.test(text)) continue;
      const sel = getUniqueSelector(el);
      if (!sel) continue;
      if (PREV_KEYWORD_RE.test(text)) {
        if (!prev.includes(sel)) prev.push(sel);
      } else if (NEXT_KEYWORD_RE.test(text) || el.getAttribute("data-automation-id")?.toLowerCase().includes("next")) {
        if (!next.includes(sel)) next.push(sel);
      }
    }
  } catch { /* ignore transient DOM errors */ }

  return { next, prev };
}

function findSubmitButtons(root: ParentNode): string[] {
  const submit: string[] = [];
  const selector = "button[type='submit'], input[type='submit']";
  try {
    const buttons = root.querySelectorAll(selector) as NodeListOf<HTMLButtonElement>;
    for (const btn of buttons) {
      if (btn.offsetWidth > 0 && !btn.disabled) {
        const sel = getUniqueSelector(btn);
        if (sel) submit.push(sel);
      }
    }
  } catch { }
  return submit;
}

function getUniqueSelector(el: HTMLElement): string {
  if (el.id) return `#${CSS.escape(el.id)}`;
  const attrs = ["data-testid", "data-automation-id", "name", "aria-label"];
  for (const attr of attrs) {
    const val = el.getAttribute(attr);
    if (val) return `${el.tagName.toLowerCase()}[${attr}="${CSS.escape(val)}"]`;
  }
  // Fallback: nth-child
  const parent = el.parentElement;
  if (parent) {
    const siblings = Array.from(parent.children).filter((c) => c.tagName === el.tagName);
    const index = siblings.indexOf(el) + 1;
    return `${getUniqueSelector(parent)} > ${el.tagName.toLowerCase()}:nth-child(${index})`;
  }
  return el.tagName.toLowerCase();
}

function buildStepsFromSections(
  sections: Element[],
  fields: UniversalField[],
  navButtons: { next: string[]; prev: string[] },
  submitSelectors: string[],
): StepDetectionResult {
  const steps: FormStep[] = [];
  let visibleIdx = 0;

  for (let i = 0; i < sections.length; i++) {
    const section = sections[i] as HTMLElement;
    if (isElementVisible(section)) visibleIdx = i;
    const sectionFields = fields.filter((f) => {
      const el = document.querySelector(`[data-jobpilot-universal-id="${CSS.escape(f.id)}"]`);
      return el && section.contains(el);
    });

    const required = sectionFields.filter((f) => f.required);
    const optional = sectionFields.filter((f) => !f.required);

    steps.push({
      id: `step-${i + 1}`,
      index: i,
      title: extractSectionTitle(section) || `Step ${i + 1}`,
      fields: sectionFields,
      requiredFields: required,
      optionalFields: optional,
      nextSelectors: i < sections.length - 1 ? navButtons.next : [],
      prevSelectors: i > 0 ? navButtons.prev : [],
      submitSelectors: i === sections.length - 1 ? submitSelectors : [],
      isComplete: required.every((f) => hasValue(f)),
      completionPercent: calculateCompletion(sectionFields),
    });
  }

  return {
    steps,
    currentStepIndex: visibleIdx || findCurrentStep(steps),
    isMultiStep: true,
    totalSteps: steps.length,
  };
}

function buildStepsFromProgress(
  progress: Element,
  fields: UniversalField[],
  navButtons: { next: string[]; prev: string[] },
  submitSelectors: string[],
): StepDetectionResult {
  // Try to extract step count from progress indicator
  const stepElements = progress.querySelectorAll("[data-step], li, .step, [role='listitem']");
  const stepCount = Math.max(stepElements.length, 1);

  const steps: FormStep[] = [];
  const fieldsPerStep = Math.ceil(fields.length / stepCount);
  let activeIdx = -1;

  for (let i = 0; i < stepCount; i++) {
    const stepEl = stepElements[i] as HTMLElement | undefined;
    if (stepEl && (stepEl.getAttribute("aria-current") === "step" || /\bactive\b/i.test(stepEl.className || ""))) {
      activeIdx = i;
    }
    const stepFields = fields.slice(i * fieldsPerStep, (i + 1) * fieldsPerStep);
    steps.push({
      id: `step-${i + 1}`,
      index: i,
      title: stepElements[i]?.textContent?.trim() || `Step ${i + 1}`,
      fields: stepFields,
      requiredFields: stepFields.filter((f) => f.required),
      optionalFields: stepFields.filter((f) => !f.required),
      nextSelectors: i < stepCount - 1 ? navButtons.next : [],
      prevSelectors: i > 0 ? navButtons.prev : [],
      submitSelectors: i === stepCount - 1 ? submitSelectors : [],
      isComplete: stepFields.every((f) => !f.required || hasValue(f)),
      completionPercent: calculateCompletion(stepFields),
    });
  }

  return {
    steps,
    currentStepIndex: activeIdx >= 0 ? activeIdx : findCurrentStep(steps),
    isMultiStep: stepCount > 1,
    progressIndicator: getUniqueSelector(progress as unknown as HTMLElement),
    totalSteps: steps.length,
  };
}

function inferStepsFromNavigation(
  nav: { next: string[]; prev: string[] },
  fields: UniversalField[],
  submitSelectors: string[] = [],
): StepDetectionResult {
  // If we have next buttons but no clear sections, infer step position from Back button visibility
  const hasNext = nav.next.length > 0;
  const hasPrev = nav.prev.length > 0;

  if (hasNext || hasPrev) {
    const mid = Math.ceil(fields.length / 2);
    return {
      steps: [
        {
          id: "step-1",
          index: 0,
          title: "Step 1",
          fields: fields.slice(0, mid),
          requiredFields: fields.slice(0, mid).filter((f) => f.required),
          optionalFields: fields.slice(0, mid).filter((f) => !f.required),
          nextSelectors: nav.next,
          prevSelectors: [],
          submitSelectors: [],
          isComplete: hasPrev || fields.slice(0, mid).every((f) => !f.required || hasValue(f)),
          completionPercent: calculateCompletion(fields.slice(0, mid)),
        },
        {
          id: "step-2",
          index: 1,
          title: "Step 2",
          fields: fields.slice(mid),
          requiredFields: fields.slice(mid).filter((f) => f.required),
          optionalFields: fields.slice(mid).filter((f) => !f.required),
          nextSelectors: nav.next,
          prevSelectors: nav.prev,
          submitSelectors,
          isComplete: fields.slice(mid).every((f) => !f.required || hasValue(f)),
          completionPercent: calculateCompletion(fields.slice(mid)),
        },
      ],
      currentStepIndex: hasPrev ? 1 : 0,
      isMultiStep: true,
      totalSteps: 2,
    };
  }

  return {
    steps: [
      {
        id: "step-1",
        index: 0,
        title: "Application",
        fields,
        requiredFields: fields.filter((f) => f.required),
        optionalFields: fields.filter((f) => !f.required),
        nextSelectors: nav.next,
        prevSelectors: nav.prev,
        submitSelectors,
        isComplete: fields.every((f) => !f.required || hasValue(f)),
        completionPercent: calculateCompletion(fields),
      },
    ],
    currentStepIndex: 0,
    isMultiStep: false,
    totalSteps: 1,
  };
}

function extractSectionTitle(section: Element): string | null {
  const heading = section.querySelector("h1, h2, h3, h4, legend, [role='heading']");
  if (heading?.textContent?.trim()) return heading.textContent.trim();

  const ariaLabel = section.getAttribute("aria-label");
  if (ariaLabel) return ariaLabel;

  const dataTitle = section.getAttribute("data-title") || section.getAttribute("data-section-title");
  if (dataTitle) return dataTitle;

  return null;
}

function findCurrentStep(steps: FormStep[]): number {
  // Find first incomplete step
  for (let i = 0; i < steps.length; i++) {
    if (!steps[i].isComplete) return i;
  }
  return steps.length - 1;
}

function hasValue(field: UniversalField): boolean {
  if (field.currentValue && field.currentValue.trim().length > 0) return true;
  if (typeof document !== "undefined" && field.domId) {
    const el = document.getElementById(field.domId) as HTMLInputElement | null;
    if (el) {
      if (el.type === "checkbox" || el.type === "radio") return el.checked;
      return String(el.value || "").trim().length > 0;
    }
  }
  return false;
}

function calculateCompletion(fields: UniversalField[]): number {
  if (fields.length === 0) return 100;
  const filled = fields.filter((f) => hasValue(f)).length;
  return Math.round((filled / fields.length) * 100);
}

/** Get next actionable step for autofill */
export function getNextAutofillAction(detection: StepDetectionResult): {
  action: "fill" | "next" | "submit" | "review";
  step: FormStep | null;
  missingRequired: UniversalField[];
} {
  const current = detection.steps[detection.currentStepIndex];
  if (!current) return { action: "fill", step: null, missingRequired: [] };

  const missingRequired = current.requiredFields.filter((f) => !hasValue(f));

  if (missingRequired.length > 0) {
    return { action: "fill", step: current, missingRequired };
  }

  if (detection.currentStepIndex < detection.steps.length - 1) {
    return { action: "next", step: current, missingRequired: [] };
  }

  if (detection.steps.length === 1 || detection.currentStepIndex === detection.steps.length - 1) {
    return { action: "submit", step: current, missingRequired: [] };
  }

  return { action: "fill", step: current, missingRequired };
}