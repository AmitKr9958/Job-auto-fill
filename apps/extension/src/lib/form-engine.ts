/**
 * Universal form engine: deep DOM scan (Shadow DOM + same-origin iframes),
 * stable field IDs, framework-compatible writes with verification, and
 * conservative custom-control handling. Never submits a form.
 */

import { classifyField, isSensitiveField, validateValue, type SemanticType } from "./field-classifier";

const FIELD_ID_ATTR = "data-jobpilot-universal-id";
const LEGACY_ID_ATTR = "data-jobpilot-field-id";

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
}

export interface UniversalMapping {
  fieldId: string;
  semantic: SemanticType;
  value: any;
  approved?: boolean;
  overwrite?: boolean;
}

export interface ApplyResult {
  success: boolean;
  filled: number;
  verified: number;
  total: number;
  skipped: Array<{ fieldId: string; reason: string }>;
  details: Array<{ fieldId: string; status: "filled" | "verified" | "skipped"; value?: string }>;
}

function allRoots(root: ParentNode): Array<{ node: ParentNode; path: string }> {
  const roots: Array<{ node: ParentNode; path: string }> = [{ node: root, path: "main" }];
  const seen = new Set<object>();
  const queue: Array<{ node: ParentNode; path: string }> = [{ node: root, path: "main" }];
  while (queue.length) {
    const { node, path } = queue.shift()!;
    const elements = Array.from((node as ParentNode).querySelectorAll("*")) as any[];
    for (const el of elements) {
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
          // Cross-origin frames are not accessible — reported separately.
        }
      }
    }
    if (roots.length > 16) break; // bound work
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

/** Scan all accessible roots for fillable fields. */
export function scanFields(root: ParentNode = document): UniversalField[] {
  const fields: UniversalField[] = [];
  let index = 0;
  for (const { node, path } of allRoots(root)) {
    const selector = "input:not([type=hidden]):not([type=submit]):not([type=button]), select, textarea, [contenteditable=true], [role=combobox], [role=textbox]";
    const elements = Array.from(node.querySelectorAll(selector)) as any[];
    for (const el of elements) {
      const id = el.getAttribute(FIELD_ID_ATTR) || `uf-${index}`;
      el.setAttribute(FIELD_ID_ATTR, id);
      el.setAttribute(LEGACY_ID_ATTR, id);
      index++;

      const type = (el.getAttribute("type") || (el.tagName === "SELECT" ? "select" : el.tagName === "TEXTAREA" ? "textarea" : "custom")).toLowerCase();
      const ariaLabel = el.getAttribute("aria-label") || "";
      const labelledBy = el.getAttribute("aria-labelledby");
      let byRef = "";
      if (labelledBy) {
        const doc = el.ownerDocument || document;
        byRef = labelledBy.split(/\s+/).map((ref: string) => doc.getElementById(ref)?.textContent || "").join(" ");
      }
      const label = labelFor(el) || byRef;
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
      if (el.tagName === "SELECT") options = Array.from(el.options || []).map((o: any) => `${o.value}|${o.textContent?.trim() || ""}`);
      else if (type === "radio" || type === "checkbox") {
        const name = el.getAttribute("name");
        if (name) options = Array.from((el.ownerDocument || document).querySelectorAll(`[name="${CSS.escape(name)}"]`)).map((g: any) => g.value || "");
      }

      fields.push({
        id,
        tag: el.tagName.toLowerCase(),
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
        needsApproval: classification.needsApproval,
        sensitive: type === "password" || isSensitiveField(signals),
        framePath: path,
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

function setValue(el: any, value: any): boolean {
  const stringValue = String(value ?? "");
  const descriptor = Object.getOwnPropertyDescriptor(
    el.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype,
    "value"
  );
  if (descriptor?.set) descriptor.set.call(el, stringValue);
  else el.value = stringValue;
  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
  return String(el.value) === stringValue;
}

function fillSelect(el: any, value: any): boolean {
  const v = String(value ?? "");
  const option = Array.from(el.options || []).find((o: any) => o.value === v || (o.textContent || "").trim().toLowerCase() === v.toLowerCase());
  if (!option) return false;
  el.value = (option as any).value;
  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
  return String(el.value) === String((option as any).value);
}

function fillChoice(el: any, value: any): boolean {
  const v = String(value ?? "");
  const checked = ["true", "1", "yes", "on", "y"].includes(v.toLowerCase());
  if (el.type === "radio") {
    const name = el.getAttribute("name");
    const doc = el.ownerDocument || document;
    const candidates = name ? Array.from(doc.querySelectorAll(`input[type=radio][name="${CSS.escape(name)}"]`)) : [el];
    const target = candidates.find((c: any) => c.value === v || c.id === v) as any;
    if (!target) return false;
    target.checked = true;
    target.dispatchEvent(new Event("change", { bubbles: true }));
    return target.checked;
  }
  el.checked = checked;
  el.dispatchEvent(new Event("change", { bubbles: true }));
  return el.checked === checked;
}

function fillCustomDropdown(el: any, value: any): boolean {
  const v = String(value ?? "").toLowerCase();
  el.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  const doc = el.ownerDocument || document;
  const options = Array.from(doc.querySelectorAll('[role="option"], [role="listbox"] li, .dropdown-item')) as any[];
  const match = options.find((o) => (o.textContent || "").trim().toLowerCase() === v);
  if (match) {
    match.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    return true;
  }
  return false;
}

/** Apply reviewed mappings with verification. Never clicks submit. */
export function applyUniversalMappings(
  mappings: UniversalMapping[],
  options: { overwrite?: boolean; allowSensitive?: boolean; root?: ParentNode } = {}
): ApplyResult {
  const root = options.root || document;
  const result: ApplyResult = { success: true, filled: 0, verified: 0, total: mappings.length, skipped: [], details: [] };

  for (const mapping of mappings || []) {
    const el = findElement(mapping.fieldId, root);
    if (!el) {
      result.skipped.push({ fieldId: mapping.fieldId, reason: "field-not-found" });
      result.details.push({ fieldId: mapping.fieldId, status: "skipped" });
      result.success = false;
      continue;
    }
    if (el.type === "password" || isSensitiveField({ name: el.getAttribute("name") || "", type: el.getAttribute("type") || "", label: labelFor(el) })) {
      if (!options.allowSensitive) {
        result.skipped.push({ fieldId: mapping.fieldId, reason: "sensitive-requires-authorization" });
        result.details.push({ fieldId: mapping.fieldId, status: "skipped" });
        result.success = false;
        continue;
      }
    }
    if (!options.overwrite && String(el.value || "").trim() && el.type !== "checkbox" && el.type !== "radio") {
      result.skipped.push({ fieldId: mapping.fieldId, reason: "existing-value-preserved" });
      result.details.push({ fieldId: mapping.fieldId, status: "skipped" });
      result.success = false;
      continue;
    }

    let ok = false;
    const type = (el.getAttribute("type") || el.tagName.toLowerCase()).toLowerCase();
    if (el.tagName === "SELECT") ok = fillSelect(el, mapping.value);
    else if (type === "radio" || type === "checkbox") ok = fillChoice(el, mapping.value);
    else if (el.getAttribute("role") === "combobox" || type === "custom") ok = fillCustomDropdown(el, mapping.value);
    else ok = setValue(el, mapping.value);

    if (ok) {
      result.filled++;
      result.verified++;
      result.details.push({ fieldId: mapping.fieldId, status: "verified", value: String(mapping.value) });
    } else {
      result.skipped.push({ fieldId: mapping.fieldId, reason: "verification-failed" });
      result.details.push({ fieldId: mapping.fieldId, status: "skipped" });
      result.success = false;
    }
  }
  return result;
}

export function validateMapping(field: UniversalField, value: any): boolean {
  return validateValue(field.semantic, value);
}

export function inaccessibleFrames(root: ParentNode = document): string[] {
  const names: string[] = [];
  Array.from(root.querySelectorAll("iframe")).forEach((f: any) => {
    try {
      if (!f.contentDocument) names.push(f.src || f.name || "unnamed frame");
    } catch {
      names.push(f.src || f.name || "cross-origin frame");
    }
  });
  return names;
}
