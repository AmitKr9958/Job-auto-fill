/**
 * Background Service Worker for AI JobPilot Pro
 *
 * Handles:
 * - Message routing between popup, side panel, and content scripts
 * - Job detection coordination
 * - AI answer generation
 * - Backend communication
 * - Context menu management
 */

import { generateAIAnswer } from "../lib/ai-client";
import { storeJob, storeApplication, getJobById } from "../lib/storage";
import { mapProfileToFields, FormField, FieldMapping } from "../lib/form-fields";
import { sendMessageToContent } from "../lib/messaging";
import {
  PROVIDERS, discoverModels, getProvider, friendlyError, classifyAIError,
} from "../lib/providers";
import {
  getAIConfig, saveAIConfig, getUsage, summarizeUsage, generateWithRouter,
  resolveTarget, TASKS, type Task, type AIConfig,
} from "../lib/ai-router";
import { listCredentialMeta, putCredential, deleteCredential, getCredential, redactSecrets, getAllCredentialsForRedaction } from "../lib/credentials";
import { valueForProfile, validateValue, classifyField } from "../lib/field-classifier";
import { getWorkflow, saveWorkflow, authorizeFinalSubmit, resetWorkflow, newWorkflow } from "../lib/workflow";
import { parseResumeFile } from "../lib/resume-parser";
import { getProfile as getProfileManager, updateProfileSection, addExperience, updateExperience, removeExperience, addEducation, addSkill, addCertification, addProject, addAchievement, addApprovedAnswer, findApprovedAnswer, incrementAnswerUsage, addResumeMetadata, updateResumeMetadata, getMasterResume, getProfileForAutofill } from "../lib/profile-manager";
import { upsertAnswer, findAnswer, getSuggestedAnswer, editAnswer, deleteAnswer, getAnswerLibrary, getAnswersByCategory, exportAnswerLibrary, importAnswerLibrary, getAnswerStats } from "../lib/answer-library";
import { createApplication, isDuplicateApplication, updateApplicationStatus, addApplicationNote, addFollowUp, completeFollowUp, addInterviewRound, updateInterviewRound, setOfferDetails, getApplication, getApplications, getApplicationsByStatus, getUpcomingFollowUps, getApplicationStats, exportApplications, importApplications, deleteApplication } from "../lib/application-tracker";
import { detectFormSteps, getNextAutofillAction } from "../lib/step-detector";
import { isV2Message, handleV2Message } from "./v2-handlers";
import { isAIConfigMessage, handleAIConfigMessage, hydrateCustomProviders } from "./ai-config-handlers";

console.log("[JobPilot Pro] Background service worker loaded");

// Load user-defined AI providers before any generation request is routed.
hydrateCustomProviders().catch(() => {});

// ─── Message Handler ───
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  console.log("[JobPilot Pro] Message received:", message.type);

  // User-controlled AI configuration — additive, no v1 behaviour changed.
  if (isAIConfigMessage(message.type)) {
    handleAIConfigMessage(message, sendResponse);
    return true;
  }

  // v2.0 Command Center engines — additive, no v1 behaviour changed.
  if (isV2Message(message.type)) {
    handleV2Message(message, sendResponse);
    return true;
  }

  switch (message.type) {
    case "JOBPILOT_DETECT":
      handleDetectJob(message, sender, sendResponse);
      return true; // Async response

    case "JOBPILOT_ANSWER_QUESTION":
      handleAnswerQuestion(message, sendResponse);
      return true; // Async response

    case "JOB_DETECTED":
      // Content script auto-detection result — persist it.
      handleContentDetectedJob(message, sendResponse);
      return true;

    case "JOBPILOT_DETECT_FIELDS":
      forwardToContent(message, sendResponse);
      return true;

    case "JOBPILOT_AUTOFILL":
      forwardToContent(message, sendResponse);
      return true;

    case "JOBPILOT_AUTOFILL_REQUEST":
      handleAutoFillRequest(message, sendResponse);
      return true;

    case "JOBPILOT_SET_JOB":
      handleSetJob(message, sendResponse);
      return true;

    case "JOBPILOT_SET_FIELD_MAPPINGS":
      handleSetFieldMappings(message, sendResponse);
      return true;

    case "JOBPILOT_GET_JOB":
      handleGetJob(message, sendResponse);
      return true; // async handler

    case "JOBPILOT_GET_ALL_JOBS":
      handleGetAllJobs(message, sendResponse);
      return true; // async handler

    case "JOBPILOT_GET_APPLICATIONS":
      handleGetApplications(message, sendResponse);
      return true; // async handler

    case "JOBPILOT_STORE_JOB":
      handleStoreJob(message, sendResponse);
      return true; // async handler

    case "JOBPILOT_STORE_APPLICATION":
      handleStoreApplication(message, sendResponse);
      return true; // async handler

    // ── Universal detection / autofill ────────────────────────────────────
    case "JOBPILOT_PAGE_CONTEXT":
      forwardToContent(message, sendResponse);
      return true;

    case "JOBPILOT_SCAN_FIELDS":
      forwardToContent(message, sendResponse);
      return true;

    case "JOBPILOT_UNIVERSAL_AUTOFILL":
      forwardToContent(message, sendResponse);
      return true;

    case "JOBPILOT_MAP_FIELDS":
      handleMapFields(message, sendResponse);
      return true;

    case "JOBPILOT_WORKFLOW_GET":
      handleWorkflowGet(sendResponse);
      return true;

    case "JOBPILOT_WORKFLOW_SAVE":
      handleWorkflowSave(message, sendResponse);
      return true;

    case "JOBPILOT_WORKFLOW_AUTHORIZE_SUBMIT":
      handleAuthorizeSubmit(message, sender, sendResponse);
      return true;

    // ── AI Model Manager ──────────────────────────────────────────────────
    case "AI_GET_STATE":
      handleAIGetState(message, sendResponse);
      return true;

    case "AI_SAVE_CONFIG":
      handleAISaveConfig(message, sendResponse);
      return true;

    case "AI_SET_CREDENTIAL":
      handleAISetCredential(message, sendResponse);
      return true;

    case "AI_DELETE_CREDENTIAL":
      handleAIDeleteCredential(message, sendResponse);
      return true;

    case "AI_DISCOVER_MODELS":
      handleAIDiscoverModels(message, sendResponse);
      return true;

    case "AI_TEST_CONNECTION":
      handleAITestConnection(message, sendResponse);
      return true;

    case "AI_GENERATE":
      handleAIGenerate(message, sendResponse);
      return true;

    case "AI_GET_USAGE":
      handleAIUsage(sendResponse);
      return true;

    case "JOBPILOT_SYNC_WITH_BACKEND":
          handleSyncWithBackend(message, sendResponse);
          return true; // Async response

        // ── Resume Intelligence ────────────────────────────────────────────────
        case "RESUME_PARSE":
          handleResumeParse(message, sendResponse);
          return true;

        case "RESUME_GENERATE":
          handleResumeGenerate(message, sendResponse);
          return true;

        case "RESUME_EXPORT":
          handleResumeExport(message, sendResponse);
          return true;

        // ── Profile Manager ────────────────────────────────────────────────────
        case "PROFILE_GET":
          handleProfileGet(sendResponse);
          return true;

        case "PROFILE_UPDATE":
          handleProfileUpdate(message, sendResponse);
          return true;

        case "PROFILE_ADD_EXPERIENCE":
          handleProfileAddExperience(message, sendResponse);
          return true;

        case "PROFILE_UPDATE_EXPERIENCE":
          handleProfileUpdateExperience(message, sendResponse);
          return true;

        case "PROFILE_REMOVE_EXPERIENCE":
          handleProfileRemoveExperience(message, sendResponse);
          return true;

        case "PROFILE_ADD_EDUCATION":
          handleProfileAddEducation(message, sendResponse);
          return true;

        case "PROFILE_ADD_SKILL":
          handleProfileAddSkill(message, sendResponse);
          return true;

        case "PROFILE_ADD_CERTIFICATION":
          handleProfileAddCertification(message, sendResponse);
          return true;

        case "PROFILE_ADD_PROJECT":
          handleProfileAddProject(message, sendResponse);
          return true;

        case "PROFILE_ADD_ACHIEVEMENT":
          handleProfileAddAchievement(message, sendResponse);
          return true;

        case "PROFILE_GET_AUTOFILL":
          handleProfileGetAutofill(sendResponse);
          return true;

        case "PROFILE_EXPORT":
          handleProfileExport(sendResponse);
          return true;

        case "PROFILE_IMPORT":
          handleProfileImport(message, sendResponse);
          return true;

        // ── Answer Library ─────────────────────────────────────────────────────
        case "ANSWER_LIBRARY_GET":
          handleAnswerLibraryGet(message, sendResponse);
          return true;

        case "ANSWER_LIBRARY_UPSERT":
          handleAnswerLibraryUpsert(message, sendResponse);
          return true;

        case "ANSWER_LIBRARY_FIND":
          handleAnswerLibraryFind(message, sendResponse);
          return true;

        case "ANSWER_LIBRARY_SUGGEST":
          handleAnswerLibrarySuggest(message, sendResponse);
          return true;

        case "ANSWER_LIBRARY_EDIT":
          handleAnswerLibraryEdit(message, sendResponse);
          return true;

        case "ANSWER_LIBRARY_DELETE":
          handleAnswerLibraryDelete(message, sendResponse);
          return true;

        case "ANSWER_LIBRARY_EXPORT":
          handleAnswerLibraryExport(sendResponse);
          return true;

        case "ANSWER_LIBRARY_IMPORT":
          handleAnswerLibraryImport(message, sendResponse);
          return true;

        case "ANSWER_LIBRARY_STATS":
          handleAnswerLibraryStats(sendResponse);
          return true;

        // ── Application Tracker ────────────────────────────────────────────────
        case "APPLICATION_CREATE":
          handleApplicationCreate(message, sendResponse);
          return true;

        case "APPLICATION_GET":
          handleApplicationGet(message, sendResponse);
          return true;

        case "APPLICATION_LIST":
          handleApplicationList(message, sendResponse);
          return true;

        case "APPLICATION_UPDATE_STATUS":
          handleApplicationUpdateStatus(message, sendResponse);
          return true;

        case "APPLICATION_ADD_NOTE":
          handleApplicationAddNote(message, sendResponse);
          return true;

        case "APPLICATION_ADD_FOLLOWUP":
          handleApplicationAddFollowUp(message, sendResponse);
          return true;

        case "APPLICATION_COMPLETE_FOLLOWUP":
          handleApplicationCompleteFollowUp(message, sendResponse);
          return true;

        case "APPLICATION_ADD_INTERVIEW":
          handleApplicationAddInterview(message, sendResponse);
          return true;

        case "APPLICATION_UPDATE_INTERVIEW":
          handleApplicationUpdateInterview(message, sendResponse);
          return true;

        case "APPLICATION_SET_OFFER":
          handleApplicationSetOffer(message, sendResponse);
          return true;

        case "APPLICATION_GET_STATS":
          handleApplicationGetStats(sendResponse);
          return true;

        case "APPLICATION_GET_UPCOMING":
          handleApplicationGetUpcoming(message, sendResponse);
          return true;

        case "APPLICATION_EXPORT":
          handleApplicationExport(sendResponse);
          return true;

        case "APPLICATION_IMPORT":
          handleApplicationImport(message, sendResponse);
          return true;

        case "APPLICATION_DELETE":
          handleApplicationDelete(message, sendResponse);
          return true;

        // ── Step Detection ─────────────────────────────────────────────────────
        case "STEP_DETECT":
          handleStepDetect(message, sendResponse);
          return true;

        case "STEP_NEXT_ACTION":
          handleStepNextAction(message, sendResponse);
          return true;

        default:
      console.warn("[JobPilot Pro] Unknown message type:", message.type);
      sendResponse({ type: "ERROR", error: "Unknown message type" });
      return false;
  }
});

// ─── Handlers ───

async function handleDetectJob(
  message: any,
  _sender: chrome.runtime.MessageSender,
  sendResponse: (response: any) => void
) {
  try {
    // DOM-based detection must run in the content script, not in a service worker.
    const response = await sendMessageToContent({ type: "JOBPILOT_DETECT", url: message?.url }, message?.tabId);
    if (!response || response.type === "NO_CONTENT_SCRIPT" || !response.success || !response.data) {
      sendResponse({
        type: "JOB_DETECTED",
        data: null,
        success: false,
        message: "No job posting detected on this page",
      });
      return;
    }

    const jobData = response.data;
    const matchScore = await generateJobMatchScore(jobData);
    const enriched = { ...jobData, matchScore, detectedAt: new Date().toISOString() };
    const jobId = await storeJob(enriched);
    sendResponse({ type: "JOB_DETECTED", data: { ...enriched, jobId }, success: true });
  } catch (error) {
    console.error("[JobPilot Pro] Detection error:", error);
    sendResponse({
      type: "ERROR",
      error: error instanceof Error ? error.message : String(error),
      success: false,
    });
  }
}

async function handleContentDetectedJob(message: any, sendResponse: (response: any) => void) {
  try {
    if (!message?.data) throw new Error("No job data received");
    const existing = await getStoredJobs();
    const duplicate = existing.some((j: any) => j.url === message.data.url);
    if (!duplicate) await storeJob(message.data);
    sendResponse({ type: "JOB_STORED", success: true, duplicate });
  } catch (error) {
    sendResponse({
      type: "ERROR",
      error: error instanceof Error ? error.message : String(error),
      success: false,
    });
  }
}

async function forwardToContent(message: any, sendResponse: (response: any) => void) {
  try {
    const response = await sendMessageToContent(message);
    sendResponse(response || { success: false, error: "No response from content script" });
  } catch (error) {
    sendResponse({
      type: "ERROR",
      error: error instanceof Error ? error.message : String(error),
      success: false,
    });
  }
}

async function handleAutoFillRequest(message: any, sendResponse: (response: any) => void) {
  try {
    const fieldsResponse = await sendMessageToContent({ type: "JOBPILOT_DETECT_FIELDS" });
    const fields: FormField[] = fieldsResponse?.data || [];
    const profile = await getProfile();
    const mappings: FieldMapping[] = mapProfileToFields(profile, fields);
    const result = await sendMessageToContent({ type: "JOBPILOT_AUTOFILL", mappings });
    sendResponse({
      type: "AUTOFILL_COMPLETE",
      success: result?.success === true,
      filledFields: result?.filledFields || 0,
      totalFields: result?.totalFields || mappings.length,
      skipped: result?.skipped || [],
    });
  } catch (error) {
    sendResponse({
      type: "ERROR",
      error: error instanceof Error ? error.message : String(error),
      success: false,
    });
  }
}

async function handleSetJob(message: any, sendResponse: (response: any) => void) {
  try {
    await new Promise<void>((resolve) =>
      chrome.storage.session.set({ jobpilot_current_job: message.job || null }, resolve)
    );
    sendResponse({ type: "JOB_SET", success: true });
  } catch (error) {
    sendResponse({ type: "ERROR", error: String(error), success: false });
  }
}

async function handleSetFieldMappings(message: any, sendResponse: (response: any) => void) {
  try {
    await new Promise<void>((resolve) =>
      chrome.storage.session.set({ jobpilot_field_mappings: message.mappings || [] }, resolve)
    );
    sendResponse({ type: "FIELD_MAPPINGS_SET", success: true });
  } catch (error) {
    sendResponse({ type: "ERROR", error: String(error), success: false });
  }
}

// ─── Universal mapping / workflow ─────────────────────────────────────────

async function handleMapFields(message: any, sendResponse: (response: any) => void) {
  try {
    const fields = message.fields || [];
    const profile = message.profile || await getProfile();
    const mappings: any[] = [];
    for (const field of fields) {
      const found = valueForProfile(profile, field.semantic);
      if (!found) continue;
      const value = Array.isArray(found.value)
        ? found.value.join(", ")
        : typeof found.value === "object" ? JSON.stringify(found.value) : found.value;
      if (!validateValue(field.semantic, value)) continue;
      mappings.push({
        fieldId: field.id,
        semantic: field.semantic,
        value,
        source: found.source,
        confidence: field.confidence,
        approved: field.needsApproval !== true,
      });
    }
    sendResponse({ type: "FIELDS_MAPPED", success: true, data: mappings });
  } catch (error) {
    sendResponse({ type: "ERROR", success: false, error: String(error) });
  }
}

async function handleWorkflowGet(sendResponse: (response: any) => void) {
  try {
    sendResponse({ type: "WORKFLOW", success: true, data: await getWorkflow() });
  } catch (error) {
    sendResponse({ type: "ERROR", success: false, error: String(error) });
  }
}

async function handleWorkflowSave(message: any, sendResponse: (response: any) => void) {
  try {
    const record = message.record || newWorkflow(message.url || "");
    await saveWorkflow(record);
    sendResponse({ type: "WORKFLOW_SAVED", success: true, data: record });
  } catch (error) {
    sendResponse({ type: "ERROR", success: false, error: String(error) });
  }
}

async function handleAuthorizeSubmit(
  message: any,
  sender: chrome.runtime.MessageSender,
  sendResponse: (response: any) => void,
) {
  const extensionPage = sender.url?.startsWith(`chrome-extension://${chrome.runtime.id}/`) === true;
  if (message?.authorized !== true || !extensionPage) {
    sendResponse({
      type: "SUBMIT_AUTHORIZATION_DENIED",
      success: false,
      authorized: false,
      error: "Final submission requires explicit approval from the JobPilot extension UI.",
    });
    return;
  }
  try {
    await authorizeFinalSubmit();
    sendResponse({ type: "SUBMIT_AUTHORIZED", success: true, authorized: true });
  } catch (error) {
    sendResponse({ type: "ERROR", success: false, authorized: false, error: String(error) });
  }
}

// ─── AI Model Manager ─────────────────────────────────────────────────────

function safeConfig(config: AIConfig) {
  // No credentials live in this object — it is safe to return to any UI.
  return config;
}

async function redactMessage(text: string): Promise<string> {
  return redactSecrets(text, await getAllCredentialsForRedaction());
}

async function handleAIGetState(_message: any, sendResponse: (response: any) => void) {
  try {
    const [config, credentials, usage] = await Promise.all([
      getAIConfig(), listCredentialMeta(), getUsage(),
    ]);
    const active = config.providers[config.activeProvider];
    sendResponse({
      type: "AI_STATE",
      success: true,
      data: {
        config: safeConfig(config),
        providers: PROVIDERS.map((p) => ({
          id: p.id, label: p.label, auth: p.auth, requiresKey: p.requiresKey,
          supportsDiscovery: p.supportsDiscovery, help: p.help, baseUrl: p.baseUrl,
        })),
        credentials,
        active: { provider: config.activeProvider, model: active?.selectedModel || "" },
        tasks: TASKS,
        usage: summarizeUsage(usage),
        disclosure: "Provider keys are encrypted locally with a non-extractable key in IndexedDB. This is not a server-side vault; for production prefer an authenticated backend AI gateway.",
      },
    });
  } catch (error) {
    sendResponse({ type: "ERROR", success: false, error: await redactMessage(String(error)) });
  }
}

async function handleAISaveConfig(message: any, sendResponse: (response: any) => void) {
  try {
    if (!message.config || typeof message.config !== "object") throw new Error("Invalid configuration");
    await saveAIConfig(message.config);
    sendResponse({ type: "AI_CONFIG_SAVED", success: true, data: safeConfig(message.config) });
  } catch (error) {
    sendResponse({ type: "ERROR", success: false, error: await redactMessage(String(error)) });
  }
}

async function handleAISetCredential(message: any, sendResponse: (response: any) => void) {
  try {
    const providerId = String(message.providerId || "");
    if (providerId !== "backend_session" && !getProvider(providerId)) throw new Error("Unknown provider");
    await putCredential(providerId, message.apiKey || "");
    const meta = (await listCredentialMeta()).find((m) => m.providerId === providerId) || {
      providerId, configured: false, masked: null, updatedAt: null, encryption: null,
    };
    sendResponse({ type: "AI_CREDENTIAL_SAVED", success: true, data: meta });
  } catch (error) {
    sendResponse({ type: "ERROR", success: false, error: await redactMessage(String(error)) });
  }
}

async function handleAIDeleteCredential(message: any, sendResponse: (response: any) => void) {
  try {
    await deleteCredential(String(message.providerId || ""));
    sendResponse({ type: "AI_CREDENTIAL_DELETED", success: true });
  } catch (error) {
    sendResponse({ type: "ERROR", success: false, error: await redactMessage(String(error)) });
  }
}

async function handleAIDiscoverModels(message: any, sendResponse: (response: any) => void) {
    try {
      const providerId = String(message.providerId || "");
      const descriptor = getProvider(providerId);
      if (!descriptor) throw new Error("Unknown provider");
      const config = message.config || await getAIConfig();
      const pc = config.providers?.[providerId] || {};
      let result: any;
      if (providerId === "ollama") {
        // Read backend URL from the unified chrome.storage.sync key (same as popup, AI settings, options)
        const gateway: any = await new Promise((resolve) => chrome.storage.sync.get("backendUrl", resolve));
        const backendUrl = String((gateway as any)?.backendUrl || "http://localhost:8000").replace(/\/+$/, "");
        const sessionToken = await getCredential("backend_session");
      if (!sessionToken) throw new Error("Connect your backend session in AI Settings before discovering Ollama models.");
      const response = await fetch(`${backendUrl}/api/v1/ai/models`, {
        headers: { "Authorization": `Bearer ${sessionToken}`, "Accept": "application/json" },
      });
      if (!response.ok) throw new Error(response.status === 401 ? "Backend session is invalid or expired. Sign in again in AI Settings." : `Backend model discovery failed (HTTP ${response.status}).`);
      const body = await response.json();
      result = { models: Array.isArray(body.models) ? body.models : [], status: "connected", message: "Models loaded through the authenticated backend gateway." };
    } else {
      const apiKey = await getCredential(providerId);
      result = await discoverModels(descriptor, { baseUrl: pc.baseUrl, apiKey });
    }
    if (message.config) {
      const patch = { ...config };
      patch.providers[providerId] = {
        ...pc,
        availableModels: result.models,
        status: result.status,
        lastSuccess: result.status === "connected" ? new Date().toISOString() : pc.lastSuccess || null,
        lastError: result.status === "connected" ? null : result.message,
      };
      await saveAIConfig(patch);
    }
    sendResponse({ type: "AI_MODELS", success: result.status === "connected", data: result });
  } catch (error) {
    sendResponse({ type: "ERROR", success: false, error: await redactMessage(String(error)) });
  }
}

async function handleAITestConnection(message: any, sendResponse: (response: any) => void) {
  try {
    const config = message.config || await getAIConfig();
    const result = await generateWithRouter(
      "career_assistant",
      "You are a connectivity test assistant.",
      "Reply with exactly: OK",
      config
    );
    sendResponse({
      type: "AI_TEST_RESULT",
      success: result.success,
      data: {
        connected: result.success,
        servedBy: result.servedBy,
        fallbackUsed: result.fallbackUsed,
        notice: result.notice,
        message: result.success ? "Connection successful" : await redactMessage(result.message || "Connection failed"),
        errorKind: result.errorKind,
      },
    });
  } catch (error) {
    sendResponse({ type: "ERROR", success: false, error: await redactMessage(String(error)) });
  }
}

async function handleAIGenerate(message: any, sendResponse: (response: any) => void) {
  try {
    const task = (TASKS.includes(message.task) ? message.task : "career_assistant") as Task;
    const config = message.config || await getAIConfig();
    let system = message.system || "";
    let user = message.user || "";
    if (!user && message.question) {
      const clean = String(message.question || "");
      const profile = message.profile || await getProfile();
      user = `Question: ${clean}\nCandidate profile (verified): ${JSON.stringify(profile || {})}`;
      system = system || "Answer using only verified profile information. Never invent qualifications or experience.";
    }
    const result = await generateWithRouter(task, system, user, config);
    sendResponse({
      type: "AI_GENERATED",
      success: result.success,
      data: {
        answer: result.content,
        content: result.content,
        usage: result.usage,
        servedBy: result.servedBy,
        fallbackUsed: result.fallbackUsed,
        notice: result.notice,
        errorKind: result.errorKind,
        message: result.success ? undefined : await redactMessage(result.message || "AI request failed"),
      },
    });
  } catch (error) {
    sendResponse({ type: "ERROR", success: false, error: await redactMessage(String(error)) });
  }
}

async function handleAIUsage(sendResponse: (response: any) => void) {
  try {
    const records = await getUsage();
    sendResponse({ type: "AI_USAGE", success: true, data: { records, summary: summarizeUsage(records) } });
  } catch (error) {
    sendResponse({ type: "ERROR", success: false, error: String(error) });
  }
}

async function handleAnswerQuestion(
  message: any,
  sendResponse: (response: any) => void
) {
  try {
    const { question, jobId, profile, context } = message;

    const profileData = profile || await getProfile();
    const answer = await generateWithRouter(
      "screening_answer",
      "You are a career assistant answering a job application screening question. Be concise, professional and use only verified profile information.",
      `Question: ${String(question || "")}\nJob context: ${jobId || "none"}\nCandidate profile (verified): ${JSON.stringify(profileData || {})}`
    );

    if (!answer.success) {
      sendResponse({
        type: "ERROR",
        error: await redactMessage(answer.message || "AI request failed"),
        success: false,
        errorKind: answer.errorKind,
        servedBy: answer.servedBy,
      });
      return;
    }

    sendResponse({
      type: "ANSWER_GENERATED",
      data: {
        answer: answer.content,
        confidence: 0.8,
        usage: answer.usage,
        servedBy: answer.servedBy,
        fallbackUsed: answer.fallbackUsed,
        notice: answer.notice,
      },
      success: true,
    });
  } catch (error) {
    console.error("[JobPilot Pro] Answer generation error:", redactSecrets(String(error), []));
    sendResponse({
      type: "ERROR",
      error: await redactMessage(error instanceof Error ? error.message : String(error)),
      success: false,
    });
  }
}

async function handleGetJob(message: any, sendResponse: (response: any) => void) {
  try {
    const { jobId } = message;
    const job = await getJobById(jobId);
    sendResponse({
      type: "JOB_FETCHED",
      data: job,
      success: true,
    });
  } catch (error) {
    console.error("[JobPilot Pro] Get job error:", error);
    sendResponse({
      type: "ERROR",
      error: error instanceof Error ? error.message : String(error),
      success: false,
    });
  }
}

async function handleGetAllJobs(_message: any, sendResponse: (response: any) => void) {
  try {
    const jobs = await getStoredJobs();
    sendResponse({
      type: "JOBS_FETCHED",
      data: jobs,
      success: true,
    });
  } catch (error) {
    console.error("[JobPilot Pro] Get jobs error:", error);
    sendResponse({
      type: "ERROR",
      error: error instanceof Error ? error.message : String(error),
      success: false,
    });
  }
}

async function handleGetApplications(_message: any, sendResponse: (response: any) => void) {
  try {
    const applications = await getStoredApplications();
    sendResponse({
      type: "APPLICATIONS_FETCHED",
      data: applications,
      success: true,
    });
  } catch (error) {
    console.error("[JobPilot Pro] Get applications error:", error);
    sendResponse({
      type: "ERROR",
      error: error instanceof Error ? error.message : String(error),
      success: false,
    });
  }
}

async function handleStoreJob(message: any, sendResponse: (response: any) => void) {
  try {
    const { jobData } = message;
    const jobId = await storeJob(jobData);
    sendResponse({
      type: "JOB_STORED",
      jobId,
      success: true,
    });
  } catch (error) {
    console.error("[JobPilot Pro] Store job error:", error);
    sendResponse({
      type: "ERROR",
      error: error instanceof Error ? error.message : String(error),
      success: false,
    });
  }
}

async function handleStoreApplication(
  message: any,
  sendResponse: (response: any) => void
) {
  try {
    const { applicationData } = message;
    const appId = await storeApplication(applicationData);
    sendResponse({
      type: "APPLICATION_STORED",
      applicationId: appId,
      success: true,
    });
  } catch (error) {
    console.error("[JobPilot Pro] Store application error:", error);
    sendResponse({
      type: "ERROR",
      error: error instanceof Error ? error.message : String(error),
      success: false,
    });
  }
}

async function handleSyncWithBackend(
  message: any,
  sendResponse: (response: any) => void
) {
  try {
    const { backendUrl } = message;

    // Fetch jobs from backend
    const response = await fetch(`${backendUrl}/api/v1/jobs`, {
      method: "GET",
      headers: {
        "Content-Type": "application/json",
      },
    });

    if (!response.ok) {
      throw new Error(`Backend error: ${response.status}`);
    }

    const jobs = await response.json();

    // Store jobs locally
    for (const job of jobs) {
      await storeJob(job);
    }

    sendResponse({
      type: "SYNC_COMPLETE",
      jobsSynced: jobs.length,
      success: true,
    });
  } catch (error) {
    console.error("[JobPilot Pro] Sync error:", error);
    sendResponse({
      type: "ERROR",
      error: error instanceof Error ? error.message : String(error),
      success: false,
    });
  }
}

// ─── Helper Functions ───

async function generateJobMatchScore(jobData: any): Promise<number> {
  try {
    const profile = await getProfile();
    if (!profile) return 0;

    const answer = await generateAIAnswer({
      question: `Analyze the job match between this job description and the candidate profile. Return ONLY a number between 0 and 100. Job: ${jobData.title}. Profile: ${JSON.stringify(profile)}.`,
      jobId: null,
      profile,
      context: "job_match_analysis",
    });

    // generateAIAnswer returns { content, confidence, usage } — parse the score
    // from the model's text response.
    const match = (answer.content || "").match(/\b(\d{1,3})\b/);
    const raw = match ? Number(match[1]) : 50;
    return Math.min(100, Math.max(0, raw));
  } catch (error) {
    console.error("[JobPilot Pro] Match score generation error:", error);
    return 50; // Default neutral score
  }
}

async function getProfile(): Promise<any> {
  return new Promise((resolve) => {
    chrome.storage.sync.get(["profile"], (result) => {
      resolve(result.profile || null);
    });
  });
}

async function getStoredJobs(): Promise<any[]> {
  return new Promise((resolve) => {
    chrome.storage.sync.get(["jobs"], (result) => {
      resolve(result.jobs || []);
    });
  });
}

async function getStoredApplications(): Promise<any[]> {
  return new Promise((resolve) => {
    chrome.storage.sync.get(["applications"], (result) => {
      resolve(result.applications || []);
    });
  });
}

// ─── Context Menu ───
function setupContextMenu() {
  chrome.contextMenus.create({
    id: "jobpilot_detect",
    title: "JobPilot Pro: Detect & match this job",
    contexts: ["page"],
  });

  chrome.contextMenus.create({
    id: "jobpilot_analyze",
    title: "JobPilot Pro: Analyze this job with AI",
    contexts: ["page"],
  });

  chrome.contextMenus.create({
    id: "jobpilot_open_dashboard",
    title: "JobPilot Pro: Open dashboard",
    contexts: ["page"],
  });

  chrome.contextMenus.onClicked.addListener((info, tab) => {
    switch (info.menuItemId) {
      case "jobpilot_detect":
        // Send message to content script
        chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
          if (tabs[0]) {
            chrome.tabs.sendMessage(tabs[0].id!, {
              type: "JOBPILOT_DETECT",
              url: tab.url,
            });
          }
        });
        break;

      case "jobpilot_analyze":
        // Send message to content script
        chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
          if (tabs[0]) {
            chrome.tabs.sendMessage(tabs[0].id!, {
              type: "JOBPILOT_GET_PROFILE",
            });
            chrome.tabs.sendMessage(tabs[0].id!, {
              type: "JOBPILOT_GET_RESUMES",
            });
          }
        });
        break;

      case "jobpilot_open_dashboard":
        // Open the bundled dashboard instead of a non-existent external site.
        chrome.tabs.create({
          url: chrome.runtime.getURL("side_panel.html"),
        });
        break;
    }
  });
}

// Initialize on install
chrome.runtime.onInstalled.addListener(() => {
  console.log("[JobPilot Pro] Extension installed");
  setupContextMenu();
  initializeState();
});

// Initialize when the extension starts
chrome.runtime.onStartup.addListener(() => {
  console.log("[JobPilot Pro] Extension started");
  initializeState();
});

async function initializeState() {
  try {
    // Get or create default profile from backend
    const profile = await getOrCreateDefaultProfile();
    if (profile) {
      chrome.storage.sync.set({ profile });
      console.log("[JobPilot Pro] Default profile loaded");
    }

    // Load jobs from backend
    // Get the configured backend URL from extension storage (defaults to localhost for dev)
    const [storedBackend, defaultBackend] = await Promise.all([
      new Promise(resolve => chrome.storage.sync.get("backendUrl", resolve)),
      Promise.resolve("http://localhost:8000")
    ]);
    const backendUrl = String((storedBackend as any)?.backendUrl || defaultBackend).replace(/\/+$/, "");
    await syncFromBackend(backendUrl);
  } catch (error) {
    console.error("[JobPilot Pro] Initialization error:", error);
  }
}

async function getOrCreateDefaultProfile(): Promise<any> {
  return new Promise((resolve) => {
    chrome.storage.sync.get(["profile"], (result) => {
      if (result.profile) {
        resolve(result.profile);
      } else {
        // Start with an empty profile. Personal data must be entered by the
        // user at runtime — never baked into a distributed extension bundle.
        const defaultProfile = {
          fullName: "",
          email: "",
          phone: "",
          location: "",
          headline: "Power BI Developer",
          totalExperience: 11,
          relevantExperience: 7,
          targetDesignations: [
            "Senior Power BI Developer",
            "Power BI Lead",
            "Lead Power BI Developer",
            "BI Manager",
            "Analytics Manager",
          ],
          industries: ["BPO", "BFSI", "Healthcare RCM", "Insurance"],
          techStack: [
            "Power BI",
            "DAX",
            "Power Query",
            "SQL Server",
            "Microsoft Fabric",
            "Excel",
            "Power Automate",
            "Power Apps",
            "ETL",
            "Data Modeling",
          ],
        };
        resolve(defaultProfile);
      }
    });
  });
}

async function syncFromBackend(backendUrl: string): Promise<void> {
  try {
      const response = await fetch(`${backendUrl}/api/v1/jobs`, {
        method: "GET",
        headers: { "Content-Type": "application/json" },
      });

      if (response.ok) {
        const jobs = await response.json();
        const storedJobs = await getStoredJobs();
        const uniqueJobs = [...new Map(jobs.map((j: any) => [j.url || j.extern_id, j])).values()];
        uniqueJobs.forEach((job) => storeJob(job));
        console.log(`[JobPilot Pro] Synced ${uniqueJobs.length} jobs from backend`);
      }
    } catch (error) {
      console.warn("[JobPilot Pro] Backend sync failed:", error);
    }
  }

  // ─── Resume Intelligence Handlers ──────────────────────────────────────────

  async function handleResumeParse(message: any, sendResponse: (response: any) => void) {
    try {
      const response = await sendMessageToContent({ type: "RESUME_PARSE_INTERNAL", fileData: message.fileData });
      sendResponse(response);
    } catch (error) {
      sendResponse({ type: "ERROR", success: false, error: String(error) });
    }
  }

  async function handleResumeGenerate(message: any, sendResponse: (response: any) => void) {
    try {
      const { resumeData, jobContext } = message;
      const { generateJobSpecificResume } = await import("../lib/resume-generator");
      const result = await generateJobSpecificResume(resumeData, jobContext);
      sendResponse({ type: "RESUME_GENERATED", success: true, data: result });
    } catch (error) {
      sendResponse({ type: "ERROR", success: false, error: String(error) });
    }
  }

  async function handleResumeExport(message: any, sendResponse: (response: any) => void) {
    try {
      const { resumeContent, format = "docx" } = message;
      if (format === "docx") {
        const { exportResumeToDOCX } = await import("../lib/resume-generator");
        const blob = await exportResumeToDOCX(resumeContent);
        const reader = new FileReader();
        reader.onload = () => sendResponse({ type: "RESUME_EXPORTED", success: true, data: reader.result });
        reader.readAsDataURL(blob);
      } else {
        sendResponse({ type: "ERROR", success: false, error: "Only DOCX export supported currently" });
      }
    } catch (error) {
      sendResponse({ type: "ERROR", success: false, error: String(error) });
    }
  }

  // ─── Profile Manager Handlers ──────────────────────────────────────────────

  async function handleProfileGet(sendResponse: (response: any) => void) {
    try {
      const profile = await getProfileManager();
      sendResponse({ type: "PROFILE", success: true, data: profile });
    } catch (error) {
      sendResponse({ type: "ERROR", success: false, error: String(error) });
    }
  }

  async function handleProfileUpdate(message: any, sendResponse: (response: any) => void) {
    try {
      const { section, value } = message;
      const profile = await updateProfileSection(section, value);
      sendResponse({ type: "PROFILE_UPDATED", success: true, data: profile });
    } catch (error) {
      sendResponse({ type: "ERROR", success: false, error: String(error) });
    }
  }

  async function handleProfileAddExperience(message: any, sendResponse: (response: any) => void) {
    try {
      const exp = await addExperience(message.experience);
      sendResponse({ type: "EXPERIENCE_ADDED", success: true, data: exp });
    } catch (error) {
      sendResponse({ type: "ERROR", success: false, error: String(error) });
    }
  }

  async function handleProfileUpdateExperience(message: any, sendResponse: (response: any) => void) {
    try {
      const { id, updates } = message;
      const exp = await updateExperience(id, updates);
      sendResponse({ type: "EXPERIENCE_UPDATED", success: !!exp, data: exp });
    } catch (error) {
      sendResponse({ type: "ERROR", success: false, error: String(error) });
    }
  }

  async function handleProfileRemoveExperience(message: any, sendResponse: (response: any) => void) {
    try {
      await removeExperience(message.id);
      sendResponse({ type: "EXPERIENCE_REMOVED", success: true });
    } catch (error) {
      sendResponse({ type: "ERROR", success: false, error: String(error) });
    }
  }

  async function handleProfileAddEducation(message: any, sendResponse: (response: any) => void) {
    try {
      const edu = await addEducation(message.education);
      sendResponse({ type: "EDUCATION_ADDED", success: true, data: edu });
    } catch (error) {
      sendResponse({ type: "ERROR", success: false, error: String(error) });
    }
  }

  async function handleProfileAddSkill(message: any, sendResponse: (response: any) => void) {
    try {
      const skill = await addSkill(message.skill);
      sendResponse({ type: "SKILL_ADDED", success: true, data: skill });
    } catch (error) {
      sendResponse({ type: "ERROR", success: false, error: String(error) });
    }
  }

  async function handleProfileAddCertification(message: any, sendResponse: (response: any) => void) {
    try {
      const cert = await addCertification(message.certification);
      sendResponse({ type: "CERTIFICATION_ADDED", success: true, data: cert });
    } catch (error) {
      sendResponse({ type: "ERROR", success: false, error: String(error) });
    }
  }

  async function handleProfileAddProject(message: any, sendResponse: (response: any) => void) {
    try {
      const project = await addProject(message.project);
      sendResponse({ type: "PROJECT_ADDED", success: true, data: project });
    } catch (error) {
      sendResponse({ type: "ERROR", success: false, error: String(error) });
    }
  }

  async function handleProfileAddAchievement(message: any, sendResponse: (response: any) => void) {
    try {
      const achievement = await addAchievement(message.achievement);
      sendResponse({ type: "ACHIEVEMENT_ADDED", success: true, data: achievement });
    } catch (error) {
      sendResponse({ type: "ERROR", success: false, error: String(error) });
    }
  }

  async function handleProfileGetAutofill(sendResponse: (response: any) => void) {
    try {
      const data = await getProfileForAutofill();
      sendResponse({ type: "PROFILE_AUTOFILL", success: true, data });
    } catch (error) {
      sendResponse({ type: "ERROR", success: false, error: String(error) });
    }
  }

  async function handleProfileExport(sendResponse: (response: any) => void) {
    try {
      const { exportProfile } = await import("../lib/profile-manager");
      const json = await exportProfile();
      sendResponse({ type: "PROFILE_EXPORTED", success: true, data: json });
    } catch (error) {
      sendResponse({ type: "ERROR", success: false, error: String(error) });
    }
  }

  async function handleProfileImport(message: any, sendResponse: (response: any) => void) {
    try {
      const { importProfile } = await import("../lib/profile-manager");
      const profile = await importProfile(message.json);
      sendResponse({ type: "PROFILE_IMPORTED", success: true, data: profile });
    } catch (error) {
      sendResponse({ type: "ERROR", success: false, error: String(error) });
    }
  }

  // ─── Answer Library Handlers ──────────────────────────────────────────────

  async function handleAnswerLibraryGet(message: any, sendResponse: (response: any) => void) {
    try {
      if (message.category) {
        const { getAnswersByCategory } = await import("../lib/answer-library");
        const filtered = await getAnswersByCategory(message.category);
        sendResponse({ type: "ANSWER_LIBRARY", success: true, data: filtered });
      } else {
        const library = await getAnswerLibrary();
        sendResponse({ type: "ANSWER_LIBRARY", success: true, data: library });
      }
    } catch (error) {
      sendResponse({ type: "ERROR", success: false, error: String(error) });
    }
  }

  async function handleAnswerLibraryUpsert(message: any, sendResponse: (response: any) => void) {
    try {
      const entry = await upsertAnswer(message.question, message.answer, {
        tags: message.tags,
        category: message.category,
        source: message.source,
        jobContext: message.jobContext,
      });
      sendResponse({ type: "ANSWER_UPSERTED", success: true, data: entry });
    } catch (error) {
      sendResponse({ type: "ERROR", success: false, error: String(error) });
    }
  }

  async function handleAnswerLibraryFind(message: any, sendResponse: (response: any) => void) {
    try {
      const entry = await findAnswer(message.question);
      sendResponse({ type: "ANSWER_FOUND", success: true, data: entry });
    } catch (error) {
      sendResponse({ type: "ERROR", success: false, error: String(error) });
    }
  }

  async function handleAnswerLibrarySuggest(message: any, sendResponse: (response: any) => void) {
    try {
      const result = await getSuggestedAnswer(message.question, message.jobContext);
      sendResponse({ type: "ANSWER_SUGGESTED", success: true, data: result });
    } catch (error) {
      sendResponse({ type: "ERROR", success: false, error: String(error) });
    }
  }

  async function handleAnswerLibraryEdit(message: any, sendResponse: (response: any) => void) {
    try {
      const entry = await editAnswer(message.id, message.answer);
      sendResponse({ type: "ANSWER_EDITED", success: !!entry, data: entry });
    } catch (error) {
      sendResponse({ type: "ERROR", success: false, error: String(error) });
    }
  }

  async function handleAnswerLibraryDelete(message: any, sendResponse: (response: any) => void) {
    try {
      await deleteAnswer(message.id);
      sendResponse({ type: "ANSWER_DELETED", success: true });
    } catch (error) {
      sendResponse({ type: "ERROR", success: false, error: String(error) });
    }
  }

  async function handleAnswerLibraryExport(sendResponse: (response: any) => void) {
    try {
      const json = await exportAnswerLibrary();
      sendResponse({ type: "ANSWER_LIBRARY_EXPORTED", success: true, data: json });
    } catch (error) {
      sendResponse({ type: "ERROR", success: false, error: String(error) });
    }
  }

  async function handleAnswerLibraryImport(message: any, sendResponse: (response: any) => void) {
    try {
      await importAnswerLibrary(message.json);
      sendResponse({ type: "ANSWER_LIBRARY_IMPORTED", success: true });
    } catch (error) {
      sendResponse({ type: "ERROR", success: false, error: String(error) });
    }
  }

  async function handleAnswerLibraryStats(sendResponse: (response: any) => void) {
    try {
      const stats = await getAnswerStats();
      sendResponse({ type: "ANSWER_STATS", success: true, data: stats });
    } catch (error) {
      sendResponse({ type: "ERROR", success: false, error: String(error) });
    }
  }

  // ─── Application Tracker Handlers ──────────────────────────────────────────

  async function handleApplicationCreate(message: any, sendResponse: (response: any) => void) {
    try {
      const { job, resume, coverLetter, portalUrl } = message;
      const duplicate = await isDuplicateApplication(job.url, job.title, job.company);
      if (duplicate) {
        sendResponse({ type: "ERROR", success: false, error: "Duplicate application", data: duplicate });
        return;
      }
      const app = await createApplication(job, resume, coverLetter, portalUrl);
      sendResponse({ type: "APPLICATION_CREATED", success: true, data: app });
    } catch (error) {
      sendResponse({ type: "ERROR", success: false, error: String(error) });
    }
  }

  async function handleApplicationGet(message: any, sendResponse: (response: any) => void) {
    try {
      const app = await getApplication(message.id);
      sendResponse({ type: "APPLICATION", success: true, data: app });
    } catch (error) {
      sendResponse({ type: "ERROR", success: false, error: String(error) });
    }
  }

  async function handleApplicationList(message: any, sendResponse: (response: any) => void) {
    try {
      let apps;
      if (message.status) {
        apps = await getApplicationsByStatus(message.status);
      } else {
        apps = await getApplications();
      }
      sendResponse({ type: "APPLICATION_LIST", success: true, data: apps });
    } catch (error) {
      sendResponse({ type: "ERROR", success: false, error: String(error) });
    }
  }

  async function handleApplicationUpdateStatus(message: any, sendResponse: (response: any) => void) {
    try {
      const app = await updateApplicationStatus(message.id, message.status, message.note);
      sendResponse({ type: "APPLICATION_STATUS_UPDATED", success: !!app, data: app });
    } catch (error) {
      sendResponse({ type: "ERROR", success: false, error: String(error) });
    }
  }

  async function handleApplicationAddNote(message: any, sendResponse: (response: any) => void) {
    try {
      const app = await addApplicationNote(message.id, message.note);
      sendResponse({ type: "APPLICATION_NOTE_ADDED", success: !!app, data: app });
    } catch (error) {
      sendResponse({ type: "ERROR", success: false, error: String(error) });
    }
  }

  async function handleApplicationAddFollowUp(message: any, sendResponse: (response: any) => void) {
    try {
      const app = await addFollowUp(message.id, message.date, message.type, message.description);
      sendResponse({ type: "FOLLOWUP_ADDED", success: !!app, data: app });
    } catch (error) {
      sendResponse({ type: "ERROR", success: false, error: String(error) });
    }
  }

  async function handleApplicationCompleteFollowUp(message: any, sendResponse: (response: any) => void) {
    try {
      const app = await completeFollowUp(message.id, message.followUpId);
      sendResponse({ type: "FOLLOWUP_COMPLETED", success: !!app, data: app });
    } catch (error) {
      sendResponse({ type: "ERROR", success: false, error: String(error) });
    }
  }

  async function handleApplicationAddInterview(message: any, sendResponse: (response: any) => void) {
    try {
      const app = await addInterviewRound(message.id, message.round);
      sendResponse({ type: "INTERVIEW_ADDED", success: !!app, data: app });
    } catch (error) {
      sendResponse({ type: "ERROR", success: false, error: String(error) });
    }
  }

  async function handleApplicationUpdateInterview(message: any, sendResponse: (response: any) => void) {
    try {
      const app = await updateInterviewRound(message.id, message.roundId, message.updates);
      sendResponse({ type: "INTERVIEW_UPDATED", success: !!app, data: app });
    } catch (error) {
      sendResponse({ type: "ERROR", success: false, error: String(error) });
    }
  }

  async function handleApplicationSetOffer(message: any, sendResponse: (response: any) => void) {
    try {
      const app = await setOfferDetails(message.id, message.offer);
      sendResponse({ type: "OFFER_SET", success: !!app, data: app });
    } catch (error) {
      sendResponse({ type: "ERROR", success: false, error: String(error) });
    }
  }

  async function handleApplicationGetStats(sendResponse: (response: any) => void) {
    try {
      const stats = await getApplicationStats();
      sendResponse({ type: "APPLICATION_STATS", success: true, data: stats });
    } catch (error) {
      sendResponse({ type: "ERROR", success: false, error: String(error) });
    }
  }

  async function handleApplicationGetUpcoming(message: any, sendResponse: (response: any) => void) {
    try {
      const followUps = await getUpcomingFollowUps(message.days || 7);
      sendResponse({ type: "UPCOMING_FOLLOWUPS", success: true, data: followUps });
    } catch (error) {
      sendResponse({ type: "ERROR", success: false, error: String(error) });
    }
  }

  async function handleApplicationExport(sendResponse: (response: any) => void) {
    try {
      const json = await exportApplications();
      sendResponse({ type: "APPLICATIONS_EXPORTED", success: true, data: json });
    } catch (error) {
      sendResponse({ type: "ERROR", success: false, error: String(error) });
    }
  }

  async function handleApplicationImport(message: any, sendResponse: (response: any) => void) {
    try {
      await importApplications(message.json);
      sendResponse({ type: "APPLICATIONS_IMPORTED", success: true });
    } catch (error) {
      sendResponse({ type: "ERROR", success: false, error: String(error) });
    }
  }

  async function handleApplicationDelete(message: any, sendResponse: (response: any) => void) {
    try {
      await deleteApplication(message.id);
      sendResponse({ type: "APPLICATION_DELETED", success: true });
    } catch (error) {
      sendResponse({ type: "ERROR", success: false, error: String(error) });
    }
  }

  // ─── Step Detection Handlers ───────────────────────────────────────────────

  async function handleStepDetect(message: any, sendResponse: (response: any) => void) {
    try {
      const response = await sendMessageToContent({ type: "STEP_DETECT_INTERNAL" });
      sendResponse(response);
    } catch (error) {
      sendResponse({ type: "ERROR", success: false, error: String(error) });
    }
  }

  async function handleStepNextAction(message: any, sendResponse: (response: any) => void) {
    try {
      const { detection } = message;
      const action = getNextAutofillAction(detection);
      sendResponse({ type: "STEP_NEXT_ACTION_RESULT", success: true, data: action });
    } catch (error) {
      sendResponse({ type: "ERROR", success: false, error: String(error) });
    }
  }

  export {
    handleDetectJob,
    handleAnswerQuestion,
    handleGetJob,
    handleGetAllJobs,
    handleGetApplications,
    handleStoreJob,
    handleStoreApplication,
    handleSyncWithBackend,
    handleResumeParse,
    handleResumeGenerate,
    handleResumeExport,
    handleProfileGet,
    handleProfileUpdate,
    handleProfileAddExperience,
    handleProfileUpdateExperience,
    handleProfileRemoveExperience,
    handleProfileAddEducation,
    handleProfileAddSkill,
    handleProfileAddCertification,
    handleProfileAddProject,
    handleProfileAddAchievement,
    handleProfileGetAutofill,
    handleProfileExport,
    handleProfileImport,
    handleAnswerLibraryGet,
    handleAnswerLibraryUpsert,
    handleAnswerLibraryFind,
    handleAnswerLibrarySuggest,
    handleAnswerLibraryEdit,
    handleAnswerLibraryDelete,
    handleAnswerLibraryExport,
    handleAnswerLibraryImport,
    handleAnswerLibraryStats,
    handleApplicationCreate,
    handleApplicationGet,
    handleApplicationList,
    handleApplicationUpdateStatus,
    handleApplicationAddNote,
    handleApplicationAddFollowUp,
    handleApplicationCompleteFollowUp,
    handleApplicationAddInterview,
    handleApplicationUpdateInterview,
    handleApplicationSetOffer,
    handleApplicationGetStats,
    handleApplicationGetUpcoming,
    handleApplicationExport,
    handleApplicationImport,
    handleApplicationDelete,
    handleStepDetect,
    handleStepNextAction,
    generateJobMatchScore,
    getProfile,
    initializeState,
  };
