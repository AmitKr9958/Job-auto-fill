/**
 * Universal form engine: deep DOM scan (open Shadow DOM + same-origin iframes),
 * stable field IDs, framework-compatible writes with real post-write state
 * verification, and sensitive-field gating. Never submits a form.
 */

import { classifyField, isSensitiveField, validateValue, type SemanticType } from "./field-classifier";
import { adapterLabelHint, matchedAdapters } from "./ats-adapters";

const FIELD_ID_ATTR = "data-jobpilot-universal-id";
const LEGACY_ID_ATTR = "data-jobpilot-field-id";
let nextFieldSeq = 0;

export type FieldVerificationStatus =
  | "detected"
  | "filled"
  | "verified"
  | "needs_review"
  | "failed"
  | "skipped";

export interface UniversalField {
  id: string;
  tag: string;
  type: string;
  name: string;
  domId: string;
  label: string;
  ariaLabel: string;
  placeholder: string;
  autocomplete: string;
  nearbyText: string;
  formContext: string;
  options: string[];
  required: boolean;
  semantic: SemanticType;
  category: string;
  confidence: number;
  source: string;
  needsApproval: boolean;
  sensitive: boolean;
  framePath: string;
  currentValue?: string;
}

export interface UniversalMapping {
  fieldId: string;
  semantic: SemanticType;
  value: any;
  approved?: boolean;
  overwrite?: boolean;
}

export interface ApplyDetail {
  fieldId: string;
  status: FieldVerificationStatus;
  value?: string;
  observedValue?: string;
  reason?: string;
}

export interface ApplyResult {
  success: boolean;
  filled: number;
  verified: number;
  needsReview: number;
  failed: number;
  total: number;
  skipped: Array<{ fieldId: string; reason: string }>;
  details: ApplyDetail[];
}

export function allRoots(root: ParentNode): Array<{ node: ParentNode; path: string }> {
  const roots: Array<{ node: ParentNode; path: string }> = [{ node: root, path: "main" }];
  const seen = new Set<object>();
  const queue: Array<{ node: ParentNode; path: string }> = [{ node: root, path: "main" }];
  while (queue.length && roots.length < 128) {
    const { node, path } = queue.shift()!;
    const elements = Array.from((node as ParentNode).querySelectorAll("*")) as any[];
    for (const el of elements) {
      if (roots.length >= 128) break;
      if (seen.has(el)) continue;
      seen.add(el);
      if (el.shadowRoot && !seen.has(el.shadowRoot)) {
        seen.add(el.shadowRoot);
        const childPath = `${path}/shadow(${el.tagName.toLowerCase()})`;
        roots.push({ node: el.shadowRoot, path: childPath });
        queue.push({ node: el.shadowRoot, path: childPath });
      }
      if (el.tagName?.toLowerCase() === "iframe") {
        try {
          const doc = el.contentDocument;
          if (doc && !seen.has(doc)) {
            seen.add(doc);
            const childPath = `${path}/iframe(${el.name || el.id || "anonymous"})`;
            roots.push({ node: doc, path: childPath });
            queue.push({ node: doc, path: childPath });
          }
        } catch {
          // Cross-origin frames cannot be accessed by browser same-origin policy.
        }
        if (roots.length >= 128) break;
      }
    }
    if (roots.length >= 128) break;
  }
  return roots;
}

function labelFor(el: any): string {
  if (el.labels?.length && el.labels[0]?.textContent?.trim()) return el.labels[0].textContent.trim();
  const id = el.getAttribute("id");
  if (id) {
    const doc = el.ownerDocument || document;
    const l = doc.querySelector(`label[for="${CSS.escape(id)}"]`);
    if (l?.textContent?.trim()) return l.textContent.trim();
  }
  if (el.closest?.("label")?.textContent?.trim()) return el.closest("label").textContent.trim();
  return "";
}

function nearbyText(el: any): string {
  const parent = el.parentElement;
  if (!parent) return "";
  return (parent.textContent || "").replace(/\s+/g, " ").trim().slice(0, 160);
}

function formContext(el: any): string {
  const form = el.closest?.("form");
  if (!form) return "";
  return [form.getAttribute("name"), form.getAttribute("id"), form.getAttribute("aria-label")].filter(Boolean).join(" ");
}

function readElementCurrentValue(el: any): string {
  if (el.tagName === "SELECT") {
    return String(el.value || "");
  }
  if (el.type === "checkbox" || el.type === "radio") {
    return el.checked ? String(el.value || "true") : "";
  }
  if (el.getAttribute?.("contenteditable") === "true") {
    return String(el.textContent || "").trim();
  }
  if (el.getAttribute?.("role") === "combobox") {
    const raw = String(
      el.value ??
        el.getAttribute("aria-valuetext") ??
        el.getAttribute("data-value") ??
        el.textContent ??
        ""
    ).trim();
    if (!el.value && !el.getAttribute("data-value") && /^(select|choose|pick|--|please\s+select)/i.test(raw)) {
      return "";
    }
    return raw;
  }
  return String(el.value ?? "");
}

/** Scan all accessible roots (document, open Shadow DOM, same-origin iframes) for fillable fields. */
export function scanFields(root: ParentNode = document): UniversalField[] {
  const fields: UniversalField[] = [];
  const docUrl = typeof location !== "undefined" ? location.href : "";
  const docTitle = typeof document !== "undefined" ? document.title : "";
  const bodySnippet = typeof document !== "undefined" ? (document.body?.innerText || "").slice(0, 500) : "";
  const adapters = matchedAdapters({ url: docUrl, title: docTitle, bodyText: bodySnippet });
  for (const { node, path } of allRoots(root)) {
    const selector =
      "input:not([type=hidden]):not([type=submit]):not([type=button]):not([type=reset]):not([type=image]), select, textarea, [contenteditable=true], [role=combobox], [role=textbox]";
    const elements = Array.from(node.querySelectorAll(selector)) as any[];
    for (const el of elements) {
      const id = el.getAttribute(FIELD_ID_ATTR) || `uf-${nextFieldSeq++}`;
      if (el.getAttribute(FIELD_ID_ATTR) !== id) el.setAttribute(FIELD_ID_ATTR, id);
      if (el.getAttribute(LEGACY_ID_ATTR) !== id) el.setAttribute(LEGACY_ID_ATTR, id);

      const tag = el.tagName.toLowerCase();
      const role = (el.getAttribute("role") || "").toLowerCase();
      const type = (
        el.getAttribute("type") ||
        (tag === "select" ? "select" : tag === "textarea" ? "textarea" : role === "combobox" ? "custom" : "text")
      ).toLowerCase();
      const ariaLabel = el.getAttribute("aria-label") || "";
      const labelledBy = el.getAttribute("aria-labelledby");
      let byRef = "";
      if (labelledBy) {
        const doc = el.ownerDocument || document;
        byRef = labelledBy
          .split(/\s+/)
          .map((ref: string) => doc.getElementById(ref)?.textContent || "")
          .join(" ")
          .trim();
      }
      let adapterHint = "";
      for (const adapter of adapters) {
        if (adapter.id === "generic") continue;
        adapterHint = adapterLabelHint(adapter, el);
        if (adapterHint) break;
      }
      const label = labelFor(el) || byRef || adapterHint;
      const signals = {
        label,
        ariaLabel,
        name: el.getAttribute("name") || "",
        id: el.getAttribute("id") || "",
        placeholder: el.getAttribute("placeholder") || "",
        autocomplete: el.getAttribute("autocomplete") || "",
        nearbyText: nearbyText(el),
        formContext: formContext(el),
        type,
      };
      const classification = classifyField(signals);

      let options: string[] = [];
      if (el.tagName === "SELECT") {
        options = Array.from(el.options || []).map((o: any) => `${o.value}|${o.textContent?.trim() || ""}`);
      } else if (type === "radio" || type === "checkbox") {
        const name = el.getAttribute("name");
        if (name) {
          options = Array.from((el.ownerDocument || document).querySelectorAll(`[name="${CSS.escape(name)}"]`)).map(
            (g: any) => g.value || ""
          );
        }
      }

      const sensitive =
        type === "password" ||
        isSensitiveField(signals) ||
        classification.semantic === "workAuthorization";

      fields.push({
        id,
        tag,
        type,
        name: signals.name,
        domId: signals.id,
        label,
        ariaLabel,
        placeholder: signals.placeholder,
        autocomplete: signals.autocomplete,
        nearbyText: signals.nearbyText,
        formContext: signals.formContext,
        options,
        required: el.required === true || el.getAttribute("aria-required") === "true",
        semantic: classification.semantic,
        category: classification.category,
        confidence: classification.confidence,
        source: classification.source,
        needsApproval: sensitive || classification.needsApproval,
        sensitive,
        framePath: path,
        currentValue: readElementCurrentValue(el),
      });
    }
  }
  return fields;
}

function findElement(id: string, root: ParentNode): any | null {
  for (const { node } of allRoots(root)) {
    const el = node.querySelector(`[${FIELD_ID_ATTR}="${CSS.escape(id)}"]`);
    if (el) return el;
  }
  return null;
}

function dispatchValueEvents(el: any): void {
  el.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
  el.dispatchEvent(new Event("change", { bubbles: true, composed: true }));
  el.dispatchEvent(new Event("blur", { bubbles: true, composed: true }));
}

function setValue(el: any, value: any): { status: FieldVerificationStatus; observedValue: string } {
  const stringValue = String(value ?? "");
  if (el.getAttribute?.("contenteditable") === "true") {
    el.textContent = stringValue;
    dispatchValueEvents(el);
    const observed = String(el.textContent || "").trim();
    return { status: observed === stringValue.trim() ? "verified" : "failed", observedValue: observed };
  }
  const proto = el.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const descriptor = Object.getOwnPropertyDescriptor(proto, "value");
  if (descriptor?.set) descriptor.set.call(el, stringValue);
  else el.value = stringValue;
  dispatchValueEvents(el);

  const observed = String(el.value ?? "");
  if (observed === stringValue) {
    return { status: "verified", observedValue: observed };
  }
  return { status: observed ? "needs_review" : "failed", observedValue: observed };
}

function fillSelect(el: any, value: any): { status: FieldVerificationStatus; observedValue: string } {
  const v = String(value ?? "").trim();
  const options = Array.from(el.options || []) as any[];
  const option = options.find(
    (o) =>
      String(o.value).trim() === v ||
      String(o.textContent || "").trim().toLowerCase() === v.toLowerCase()
  );
  if (!option) return { status: "failed", observedValue: String(el.value || "") };

  const descriptor = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value");
  if (descriptor?.set) descriptor.set.call(el, option.value);
  else el.value = option.value;
  dispatchValueEvents(el);

  const observedVal = String(el.value || "");
  const selectedText = String(el.selectedOptions?.[0]?.textContent || "").trim();
  const matches =
    observedVal === String(option.value) ||
    selectedText.toLowerCase() === String(option.textContent || "").trim().toLowerCase();
  return { status: matches ? "verified" : "failed", observedValue: selectedText || observedVal };
}

function fillChoice(el: any, value: any): { status: FieldVerificationStatus; observedValue: string } {
  const v = String(value ?? "").trim();
  const checked = ["true", "1", "yes", "on", "y"].includes(v.toLowerCase());
  if (el.type === "radio") {
    const name = el.getAttribute("name");
    const doc = el.ownerDocument || document;
    const candidates = name
      ? Array.from(doc.querySelectorAll(`input[type=radio][name="${CSS.escape(name)}"]`))
      : [el];
    const target = candidates.find(
      (c: any) =>
        String(c.value || "").toLowerCase() === v.toLowerCase() ||
        String(c.id || "").toLowerCase() === v.toLowerCase()
    ) as any;
    if (!target) return { status: "failed", observedValue: "" };
    target.checked = true;
    target.dispatchEvent(new Event("input", { bubbles: true }));
    target.dispatchEvent(new Event("change", { bubbles: true }));
    return {
      status: target.checked ? "verified" : "failed",
      observedValue: target.checked ? String(target.value || target.id) : "",
    };
  }
  el.checked = checked;
  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
  return {
    status: el.checked === checked ? "verified" : "failed",
    observedValue: String(el.checked),
  };
}

function fillCustomDropdown(
  el: any,
  value: any
): { status: FieldVerificationStatus; observedValue: string; reason?: string } {
  const targetLower = String(value ?? "").trim().toLowerCase();
  if (!targetLower) return { status: "failed", observedValue: "", reason: "empty-value" };

  const beforeText = readElementCurrentValue(el);
  el.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
  el.dispatchEvent(new MouseEvent("click", { bubbles: true }));

  const doc = el.ownerDocument || document;
  const controlledId = el.getAttribute?.("aria-controls") || el.getAttribute?.("aria-owns");
  const controlledEl = controlledId ? doc.getElementById?.(controlledId) : null;
  const siblingListbox = el.parentElement?.querySelector?.('[role="listbox"]');
  const rootsToCheck: ParentNode[] = [];
  if (controlledEl) rootsToCheck.push(controlledEl);
  if (siblingListbox && siblingListbox !== controlledEl) rootsToCheck.push(siblingListbox);
  if (!rootsToCheck.length) {
    const rootNode = el.getRootNode?.();
    if (rootNode && rootNode !== doc) rootsToCheck.push(rootNode);
    rootsToCheck.push(doc);
  }

  let options: any[] = [];
  for (const r of rootsToCheck) {
    options = options.concat(
      Array.from(r.querySelectorAll('[role="option"], [role="listbox"] li, li[data-value], .dropdown-item'))
    );
  }
  const match = options.find((o) => {
    const txt = (o.textContent || "").trim().toLowerCase();
    const dv = String(o.getAttribute?.("data-value") || "").trim().toLowerCase();
    return txt === targetLower || dv === targetLower;
  });

  if (!match) {
    return {
      status: "failed",
      observedValue: readElementCurrentValue(el),
      reason: "option-not-found",
    };
  }

  match.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
  match.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }));
  match.dispatchEvent(new MouseEvent("click", { bubbles: true }));

  // Genuine post-click verification: require observedText to match targetLower directly
  // (never treat arbitrary short substrings like "-" or unchanged text as verified).
  const observedText = readElementCurrentValue(el);
  const obsLower = observedText.toLowerCase();
  const selectedAttr = match.getAttribute?.("aria-selected") === "true";
  const observedMatches =
    obsLower.length > 0 &&
    (obsLower === targetLower || (obsLower.includes(targetLower) && observedText !== beforeText));

  if (observedText && observedMatches) {
    return { status: "verified", observedValue: observedText };
  }
  if (selectedAttr) {
    return { status: "filled", observedValue: (match.textContent || "").trim(), reason: "selected-via-aria" };
  }
  return {
    status: "needs_review",
    observedValue: observedText,
    reason: "dropdown-state-unconfirmed",
  };
}

/** Apply reviewed mappings with genuine field-level verification. Never clicks submit. */
export function applyUniversalMappings(
  mappings: UniversalMapping[],
  options: {
    overwrite?: boolean;
    allowSensitive?: boolean;
    allowSensitiveFields?: string[];
    root?: ParentNode;
  } = {}
): ApplyResult {
  const root = options.root || document;
  const sensitiveAllowSet = new Set(options.allowSensitiveFields || []);
  const result: ApplyResult = {
    success: true,
    filled: 0,
    verified: 0,
    needsReview: 0,
    failed: 0,
    total: (mappings || []).length,
    skipped: [],
    details: [],
  };

  for (const mapping of mappings || []) {
    if (mapping.approved === false) {
      result.skipped.push({ fieldId: mapping.fieldId, reason: "not-approved" });
      result.details.push({ fieldId: mapping.fieldId, status: "skipped", reason: "not-approved" });
      continue;
    }

    const el = findElement(mapping.fieldId, root);
    if (!el) {
      result.failed++;
      result.skipped.push({ fieldId: mapping.fieldId, reason: "field-not-found" });
      result.details.push({ fieldId: mapping.fieldId, status: "failed", reason: "field-not-found" });
      result.success = false;
      continue;
    }

    const labelledBy = el.getAttribute("aria-labelledby");
    const ownerDoc = el.ownerDocument || document;
    let byRef = "";
    if (labelledBy) {
      byRef = labelledBy
        .split(/\s+/)
        .map((ref: string) => ownerDoc.getElementById(ref)?.textContent || "")
        .join(" ")
        .trim();
    }
    const adapters = matchedAdapters({
      url: ownerDoc.location?.href || "",
      title: ownerDoc.title || "",
      bodyText: ownerDoc.body?.innerText || "",
    });
    let adapterHint = "";
    for (const adapter of adapters) {
      if (adapter.id === "generic") continue;
      adapterHint = adapterLabelHint(adapter, el);
      if (adapterHint) break;
    }
    const signals = {
      name: el.getAttribute("name") || "",
      id: el.getAttribute("id") || "",
      type: el.getAttribute("type") || "",
      label: labelFor(el) || byRef || adapterHint,
      ariaLabel: el.getAttribute("aria-label") || "",
      placeholder: el.getAttribute("placeholder") || "",
      nearbyText: nearbyText(el),
      formContext: formContext(el),
    };
    if (el.type === "password" || isSensitiveField(signals) || mapping.semantic === "workAuthorization") {
      const explicitlyAllowed = options.allowSensitive || sensitiveAllowSet.has(mapping.fieldId);
      if (!explicitlyAllowed) {
        result.needsReview++;
        result.skipped.push({ fieldId: mapping.fieldId, reason: "sensitive-requires-authorization" });
        result.details.push({
          fieldId: mapping.fieldId,
          status: "needs_review",
          reason: "sensitive-requires-authorization",
        });
        continue;
      }
    }

    const allowOverwrite = mapping.overwrite ?? options.overwrite ?? false;
    const existing = readElementCurrentValue(el);
    if (!allowOverwrite && existing.trim() && el.type !== "checkbox" && el.type !== "radio") {
      result.skipped.push({ fieldId: mapping.fieldId, reason: "existing-value-preserved" });
      result.details.push({
        fieldId: mapping.fieldId,
        status: "skipped",
        observedValue: existing,
        reason: "existing-value-preserved",
      });
      continue;
    }

    let outcome: { status: FieldVerificationStatus; observedValue: string; reason?: string };
    const type = (el.getAttribute("type") || el.tagName.toLowerCase()).toLowerCase();
    if (type === "file") {
      // Browsers forbid programmatic assignment of input[type="file"].value (InvalidStateError).
      // Prompt user for manual native file selection cleanly without failing.
      result.needsReview++;
      result.skipped.push({ fieldId: mapping.fieldId, reason: "manual-file-picker-required" });
      result.details.push({
        fieldId: mapping.fieldId,
        status: "needs_review",
        observedValue: existing,
        reason: "manual-file-picker-required",
      });
      continue;
    }
    if (el.tagName === "SELECT") outcome = fillSelect(el, mapping.value);
    else if (type === "radio" || type === "checkbox") outcome = fillChoice(el, mapping.value);
    else if (el.getAttribute("role") === "combobox" || type === "custom") {
      outcome = fillCustomDropdown(el, mapping.value);
    } else {
      outcome = setValue(el, mapping.value);
    }

    if (outcome.status === "verified") {
      result.filled++;
      result.verified++;
    } else if (outcome.status === "filled") {
      result.filled++;
    } else if (outcome.status === "needs_review") {
      result.needsReview++;
      result.success = false;
    } else {
      result.failed++;
      result.skipped.push({ fieldId: mapping.fieldId, reason: outcome.reason || "verification-failed" });
      result.success = false;
    }
    result.details.push({
      fieldId: mapping.fieldId,
      status: outcome.status,
      value: String(mapping.value ?? ""),
      observedValue: outcome.observedValue,
      reason: outcome.reason,
    });
  }
  return result;
}

export function validateMapping(field: UniversalField, value: any): boolean {
  return validateValue(field.semantic, value);
}

export function inaccessibleFrames(root: ParentNode = document): string[] {
  const names: string[] = [];
  for (const { node } of allRoots(root)) {
    Array.from(node.querySelectorAll("iframe")).forEach((f: any) => {
      try {
        if (!f.contentDocument) names.push(f.src || f.name || "unnamed frame");
      } catch {
        names.push(f.src || f.name || "cross-origin frame");
      }
    });
  }
  return names;
}
