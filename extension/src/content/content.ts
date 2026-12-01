// Content script — job page & form detection, field enumeration.

import { connectToBackend } from "../lib/messaging";
import type { Message } from "../lib/messaging";
import type { FormDetection } from "../lib/types";

let formIdCounter = 0;



function getFormId(prefix: string): string {
  return `${prefix}_${++formIdCounter}`;
}

function post(msg: Message) {
  connectToBackend().postMessage(msg);
}

// ---- Field enumeration -------------------------------------------------

function collectFields(root: HTMLElement): any[] {
  const fields: any[] = [];
  const candidates = root.querySelectorAll("input, select, textarea");
  candidates.forEach((el) => {
    const name = (el as HTMLInputElement).name || "";
    const id = (el as HTMLElement).id || "";
    const label = el.getAttribute("aria-label") || "";
    const placeholder = el.getAttribute("placeholder") || "";
    const type = (el as HTMLInputElement).type || "text";
    const parent = el.closest("label");
    const forId = parent ? (parent as HTMLLabelElement).htmlFor : "";
    const nearLabel = label || (forId ? document.getElementById(forId)?.textContent || "" : "");

    fields.push({
      id: getFormId("field"),
      name,
      label: nearLabel || placeholder || id,
      type: type as any,
      value: "",
      required: el.hasAttribute("required"),
      options: [],
      isMatch: false,
      matchReason: "",
    });
  });

  // Selects
  root.querySelectorAll("select").forEach((el) => {
    const options = Array.from(el.querySelectorAll("option")).map(
      (o) => ({ value: o.value, label: o.textContent || "" })
    );
    const label = el.getAttribute("aria-label") || "";
    const parent = el.closest("label");
    const forId = parent ? (parent as HTMLLabelElement).htmlFor : "";
    const nearLabel = label || (forId ? document.getElementById(forId)?.textContent || "" : "");

    fields.push({
      id: getFormId("field"),
      name: el.name || "",
      label: nearLabel,
      type: "select",
      value: el.value,
      required: el.hasAttribute("required"),
      options,
      isMatch: false,
      matchReason: "",
    });
  });

  return fields;
}

function findForm(root: HTMLElement): HTMLElement | null {
  const direct = root.querySelector("form");
  if (direct) return direct as HTMLElement;
  const roleForm = root.querySelector('[role="form"]');
  if (roleForm) return roleForm as HTMLElement;
  const candidates = root.querySelectorAll("form, [data-form], section[data-form], div[data-testid='application']");
  for (const el of candidates) {
    if (el.querySelectorAll("input, select, textarea").length >= 3) return el as HTMLElement;
  }
  return null;
}

// ---- Job detection (heuristic) -----------------------------------------

function detectJobPage(): string | null {
  const title = document.title || "";
  const h1 = (document.querySelector("h1") as HTMLElement | null)?.textContent || "";
  const company = (document.querySelector('meta[property="og:site_name"]') as HTMLMetaElement | null)?.content || "";
  const url = window.location.href;

  if (/job|career|vacancy|apply/i.test(title) || /job|career|vacancy|apply/i.test(h1)) {
    return JSON.stringify({
      title: h1 || title,
      company,
      url,
      platform: "generic",
    });
  }
  return null;
}

// ---- Entry point -------------------------------------------------------

function boot() {
  const jobInfo = detectJobPage();
  if (jobInfo) {
    post({ type: "job:detect", payload: { url: window.location.href } });
  }

  // Watch for form appearance (dynamic pages)
  const observer = new MutationObserver(() => {
    const form = findForm(document.body);
    if (form && form.dataset.formId === undefined) {
      form.dataset.formId = getFormId("main");
      const fields = collectFields(form);
      const payload: FormDetection = {
        title: document.title || "",
        platform: "generic",
        url: window.location.href,
        steps: [],
        fields,
      };
      post({ type: "form:detect", payload });
    }
  });

  observer.observe(document.body, { childList: true, subtree: true });

  // Also detect a form that already exists on load.
  setTimeout(() => {
    const form = findForm(document.body);
    if (form && form.dataset.formId === undefined) {
      form.dataset.formId = getFormId("main");
      const fields = collectFields(form);
      const payload: FormDetection = {
        title: document.title || "",
        platform: "generic",
        url: window.location.href,
        steps: [],
        fields,
      };
      post({ type: "form:detect", payload });
    }
  }, 1500);
}

boot();
