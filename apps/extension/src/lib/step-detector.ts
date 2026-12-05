/**
 * Step Detector — identify multi-step form sections and navigation.
 */

import { UniversalField, UniversalMapping } from "./form-engine";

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

/** Common next/continue/submit button selectors */
const NEXT_SELECTORS = [
  "button[type='submit']",
  "button[type='button']:not([disabled])",
  "input[type='submit']",
  "input[type='button']:not([disabled])",
  "a.btn-primary",
  "a.btn-next",
  "[data-testid*='next']",
  "[data-testid*='continue']",
  "[data-automation-id*='next']",
  "[data-automation-id*='continue']",
  "button:contains('Next')",
  "button:contains('Continue')",
  "button:contains('Submit')",
  "button:contains('Save')",
  ".btn-primary:not([disabled])",
  ".next-button:not([disabled])",
];

const PREV_SELECTORS = [
  "button:contains('Back')",
  "button:contains('Previous')",
  "[data-testid*='back']",
  "[data-testid*='previous']",
  "[data-automation-id*='back']",
  ".btn-secondary:contains('Back')",
];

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
];

/** Detect if form is multi-step and identify steps */
export function detectFormSteps(root: ParentNode = document): StepDetectionResult {
  const fields = findStepFields(root);
  if (fields.length === 0) {
    return { steps: [], currentStepIndex: 0, isMultiStep: false, totalSteps: 0 };
  }

  // Try to find step containers
  const sections = findStepContainers(root);

  if (sections.length > 1) {
    return buildStepsFromSections(sections, fields);
  }

  // Try progress indicator
  const progress = findProgressIndicator(root) as HTMLElement;
  if (progress) {
    return buildStepsFromProgress(progress as HTMLElement, fields);
  }

  // Try navigation buttons to infer steps
  const navButtons = findNavigationButtons(root);
  if (navButtons.next.length > 0 || navButtons.prev.length > 0) {
    return inferStepsFromNavigation(navButtons, fields);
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
        submitSelectors: findSubmitButtons(root),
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
  // Reuse form-engine logic but simplified
  const selector = "input:not([type=hidden]):not([type=submit]):not([type=button]), select, textarea";
  const elements = Array.from(root.querySelectorAll(selector)) as Array<HTMLElement>;
  return elements.map((el, index) => {
    const tag = el.tagName.toLowerCase();
    const type = (el.getAttribute("type") || "text").toLowerCase();
    return {
      id: `field-${index}`,
      tag,
      type,
      name: el.getAttribute("name") || "",
      domId: el.id,
      label: getLabel(el as HTMLInputElement),
      ariaLabel: el.getAttribute("aria-label") || "",
      placeholder: el.getAttribute("placeholder") || "",
      autocomplete: el.getAttribute("autocomplete") || "",
      nearbyText: getNearbyText(el),
      formContext: getFormContext(el),
      options: tag === "select" ? Array.from((el as HTMLSelectElement).options).map((o) => o.value) : [],
      required: (el as HTMLInputElement).hasAttribute("required"),
      semantic: "other",
      category: "other",
      confidence: 0,
      source: "auto",
      needsApproval: false,
      sensitive: false,
      framePath: "main",
      currentValue: ((el as HTMLInputElement).value ?? "").trim(),
    };
  });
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

function findStepContainers(root: ParentNode): HTMLElement[] {
  for (const selector of SECTION_CONTAINERS) {
    const sections = Array.from(root.querySelectorAll(selector)) as HTMLElement[];
    if (sections.length > 1) {
      // Filter visible sections with form fields
      return sections.filter((s) => {
        const fields = s.querySelectorAll("input, select, textarea").length;
        const visible = s.offsetWidth > 0 && s.offsetHeight > 0;
        return fields > 0 && visible;
      });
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

function findNavigationButtons(root: ParentNode): { next: string[]; prev: string[] } {
  const next: string[] = [];
  const prev: string[] = [];

  // Find next buttons
  for (const selector of NEXT_SELECTORS) {
    try {
      const buttons = root.querySelectorAll(selector) as NodeListOf<HTMLButtonElement>;
      for (const btn of buttons) {
        if (btn.offsetWidth > 0 && !btn.disabled) {
          const sel = getUniqueSelector(btn);
          if (sel) next.push(sel);
        }
      }
    } catch { /* invalid selector */ }
  }

  // Find prev buttons
  for (const selector of PREV_SELECTORS) {
    try {
      const buttons = root.querySelectorAll(selector) as NodeListOf<HTMLButtonElement>;
      for (const btn of buttons) {
        if (btn.offsetWidth > 0 && !btn.disabled) {
          const sel = getUniqueSelector(btn);
          if (sel) prev.push(sel);
        }
      }
    } catch { /* invalid selector */ }
  }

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

function buildStepsFromSections(sections: Element[], fields: UniversalField[]): StepDetectionResult {
  const steps: FormStep[] = [];

  for (let i = 0; i < sections.length; i++) {
    const section = sections[i];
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
      nextSelectors: [],
      prevSelectors: [],
      submitSelectors: [],
      isComplete: required.every((f) => hasValue(f)),
      completionPercent: calculateCompletion(sectionFields),
    });
  }

  return {
    steps,
    currentStepIndex: findCurrentStep(steps),
    isMultiStep: true,
    totalSteps: steps.length,
  };
}

function buildStepsFromProgress(progress: Element, fields: UniversalField[]): StepDetectionResult {
  // Try to extract step count from progress indicator
  const stepElements = progress.querySelectorAll("[data-step], li, .step, [role='listitem']");
  const stepCount = Math.max(stepElements.length, 1);

  const steps: FormStep[] = [];
  const fieldsPerStep = Math.ceil(fields.length / stepCount);

  for (let i = 0; i < stepCount; i++) {
    const stepFields = fields.slice(i * fieldsPerStep, (i + 1) * fieldsPerStep);
    steps.push({
      id: `step-${i + 1}`,
      index: i,
      title: stepElements[i]?.textContent?.trim() || `Step ${i + 1}`,
      fields: stepFields,
      requiredFields: stepFields.filter((f) => f.required),
      optionalFields: stepFields.filter((f) => !f.required),
      nextSelectors: [],
      prevSelectors: [],
      submitSelectors: [],
      isComplete: stepFields.every((f) => !f.required || hasValue(f)),
      completionPercent: calculateCompletion(stepFields),
    });
  }

  return {
    steps,
    currentStepIndex: findCurrentStep(steps),
    isMultiStep: true,
    progressIndicator: getUniqueSelector(progress as unknown as HTMLElement),
    totalSteps: steps.length,
  };
}

function inferStepsFromNavigation(nav: { next: string[]; prev: string[] }, fields: UniversalField[]): StepDetectionResult {
  // If we have next buttons but no clear sections, assume 2+ steps
  const hasNext = nav.next.length > 0;
  const hasPrev = nav.prev.length > 0;

  if (hasNext && fields.length > 5) {
    // Split fields roughly in half for 2-step inference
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
          isComplete: fields.slice(0, mid).every((f) => !f.required || hasValue(f)),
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
          submitSelectors: [],
          isComplete: fields.slice(mid).every((f) => !f.required || hasValue(f)),
          completionPercent: calculateCompletion(fields.slice(mid)),
        },
      ],
      currentStepIndex: 0,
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
        submitSelectors: [],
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
  // This would need actual DOM value check; simplified
  return false; // Conservative: assume incomplete
}

function calculateCompletion(fields: UniversalField[]): number {
  if (fields.length === 0) return 100;
  // Would need actual DOM check; placeholder
  return 0;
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