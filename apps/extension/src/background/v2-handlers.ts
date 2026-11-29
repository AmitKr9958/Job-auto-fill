/**
 * v2 message handlers for AI JobPilot Pro 2.0.
 * Additive: v1 handlers in background.ts are untouched.
 * All answers are grounded in local verified data; no invented facts.
 */
import { getProfile } from "../lib/profile-manager";
import { getApplications } from "../lib/application-tracker";
import { getAIConfig, generateWithRouter } from "../lib/ai-router";
import {
  scoreJob, rankJobs, normalizeWeights, DEFAULT_WEIGHTS,
} from "../lib/job-matching";
import { getSavedSearches, saveSavedSearch, deleteSavedSearch, recordSearchRun, getDueSearches } from "../lib/saved-search";
import { computeAnalytics, funnelStages } from "../lib/analytics";
import { buildCompanyIntel, inferDepartment, diffNewRoles } from "../lib/company-intel";
import { getWatchlist, followCompany, unfollowCompany, refreshWatchlist } from "../lib/company-watchlist";
import { parseIntent, groundedAnswer, askCareerAssistant } from "../lib/career-assistant";
import { generateQuestions, learningPlan, interviewChecklist } from "../lib/interview-prep";
import { discoverJobs, dedupeJobs, filterJobsByQuery, markExpired } from "../lib/job-discovery";
import { SOURCES, parseUserImport, normalizeJob } from "../lib/job-sources";
import { optimizeResumeForJob, createCoverLetter } from "../lib/resume-studio";
import {
  getJobsV3, getJobV3, upsertJobsV3, setJobStatusV3, deleteJobV3,
  clearJobsV3, filterJobsV3, sortJobsV3,
} from "../lib/job-store-v3";
import { DEFAULT_V3_WEIGHTS, normalizeV3Weights, scoreJobV3, rankJobsV3, explainMatchV3 } from "../lib/matching-v3";

const V2_TYPES = new Set([
  "MATCH_SCORE", "MATCH_RANK", "MATCH_WEIGHTS", "SEARCH_LIST", "SEARCH_SAVE",
  "SEARCH_DELETE", "SEARCH_DUE", "SEARCH_RUN", "ANALYTICS_GET", "FUNNEL_STAGES",
  "COMPANY_WATCH_LIST", "COMPANY_FOLLOW", "COMPANY_UNFOLLOW", "COMPANY_INTEL",
  "COMPANY_REFRESH", "CAREER_INTENT", "ASSISTANT_ASK", "INTERVIEW_PREP",
  "JOB_DISCOVER", "JOB_SOURCES", "JOB_IMPORT", "JOB_NORMALIZE", "JOB_DEDUPE",
  "V2_STATUS", "RESUME_OPTIMIZE", "COVER_LETTER_GENERATE",
  "V3_JOB_IMPORT", "V3_JOB_LIST", "V3_JOB_GET", "V3_JOB_STATUS", "V3_JOB_DELETE",
  "V3_JOB_CLEAR", "V3_JOB_FILTER", "V3_MATCH_SCORE", "V3_MATCH_RANK", "V3_WEIGHTS",
]);

export function isV2Message(type: string): boolean { return V2_TYPES.has(type); }

function ok(type: string, data: any) { return { type, success: true, data }; }
function fail(error: string) { return { type: "ERROR", success: false, error }; }

async function localJobs(): Promise<any[]> {
  try {
    const r = await getApplications();
    return Array.isArray(r) ? r : [];
  } catch { return []; }
}

export async function handleV2Message(message: any, sendResponse: (r: any) => void): Promise<void> {
  try {
    const type = message.type as string;
    const profile = (await getProfile()) as any;

    switch (type) {
      case "V2_STATUS":
        return void sendResponse(ok("V2_STATUS", { version: "3.0-rc1", modules: 10, enginesReady: true }));

      case "JOB_SOURCES":
        return void sendResponse(ok("JOB_SOURCES", SOURCES));

      case "JOB_NORMALIZE": {
        const job = normalizeJob(message.job || {}, message.sourceId || "manual-import");
        return void sendResponse(job ? ok("JOB_NORMALIZED", job) : fail("Could not normalize job — insufficient fields"));
      }

      case "JOB_IMPORT": {
        const jobs = parseUserImport(message.text || "", message.sourceId || "manual-import");
        return void sendResponse(ok("JOBS_IMPORTED", { jobs }));
      }

      case "JOB_DEDUPE":
        return void sendResponse(ok("JOBS_DEDUPED", dedupeJobs(message.jobs || [])));

      case "JOB_DISCOVER": {
        const imports = parseUserImport(message.text || "", message.sourceId || "manual-import");
        const query = message.query || {
          titles: profile?.preferences?.targetRoles || [],
          skills: (profile?.skills || []).map((s: any) => typeof s === "string" ? s : s.name),
          sources: ["manual-import"],
        };
        const result = await discoverJobs(query, { imports, onPage: message.onPage || [] });
        const jobs = markExpired(dedupeJobs(result.jobs || []));
        const ranked = rankJobs(jobs, profile, normalizeWeights(message.weights || DEFAULT_WEIGHTS))
          .map((r: any) => ({ ...r.job, match: r.match }));
        return void sendResponse(ok("JOBS_DISCOVERED", { ...result, jobs: ranked }));
      }

      case "MATCH_SCORE": {
        const weights = normalizeWeights(message.weights || profile?.scoringWeights || DEFAULT_WEIGHTS);
        return void sendResponse(ok("MATCH_RESULT", scoreJob(message.job || {}, profile, weights)));
      }

      case "MATCH_RANK": {
        const weights = normalizeWeights(message.weights || profile?.scoringWeights || DEFAULT_WEIGHTS);
        return void sendResponse(ok("MATCH_RANKED", rankJobs(message.jobs || [], profile, weights)));
      }

      case "MATCH_WEIGHTS":
        return void sendResponse(ok("MATCH_WEIGHTS", normalizeWeights(message.weights || DEFAULT_WEIGHTS)));

      case "SEARCH_LIST":
        return void sendResponse(ok("SEARCHES", await getSavedSearches()));

      case "SEARCH_SAVE":
        return void sendResponse(ok("SEARCH_SAVED", await saveSavedSearch(message.search || {})));

      case "SEARCH_DELETE":
        await deleteSavedSearch(message.id);
        return void sendResponse(ok("SEARCH_DELETED", { id: message.id }));

      case "SEARCH_DUE":
        return void sendResponse(ok("SEARCHES_DUE", await getDueSearches()));

      case "SEARCH_RUN": {
        const s = await recordSearchRun(message.id, message.jobCount || 0, message.newCount || 0);
        return void sendResponse(ok("SEARCH_RUN_RECORDED", s));
      }

      case "ANALYTICS_GET":
        return void sendResponse(ok("ANALYTICS", computeAnalytics(await localJobs())));

      case "FUNNEL_STAGES":
        return void sendResponse(ok("FUNNEL_STAGES", funnelStages()));

      case "COMPANY_WATCH_LIST":
        return void sendResponse(ok("WATCHLIST", await getWatchlist()));

      case "COMPANY_FOLLOW":
        return void sendResponse(ok("COMPANY_FOLLOWED", await followCompany(message.name)));

      case "COMPANY_UNFOLLOW":
        return void sendResponse(ok("COMPANY_UNFOLLOWED", await unfollowCompany(message.name)));

      case "COMPANY_INTEL": {
        const intel = buildCompanyIntel(message.name || "", message.jobs || [], message.evidence || {});
        return void sendResponse(ok("COMPANY_INTEL", { ...intel, department: inferDepartment(message.title || "") }));
      }

      case "COMPANY_REFRESH": {
        const watch = await getWatchlist();
        const updated = refreshWatchlist(watch, message.jobs || []);
        return void sendResponse(ok("WATCHLIST_REFRESHED", updated));
      }

      case "CAREER_INTENT":
        return void sendResponse(ok("INTENT", parseIntent(message.question || "")));

      case "ASSISTANT_ASK": {
        const jobs = message.jobs || [];
        const apps = message.apps || await localJobs();
        const analytics = computeAnalytics(apps);
        const ctx = { jobs, profile, analytics, apps };
        const intent = parseIntent(message.question || "");
        let ai: any = undefined;
        if (message.useAI === true) {
          const config = await getAIConfig();
          ai = async (system: string, user: string) => {
            const g = await generateWithRouter("career_assistant", system, user, config);
            return g.success ? (g.content || "") : "";
          };
        }
        const answer = await askCareerAssistant(message.question || "", ctx as any, ai);
        return void sendResponse(ok("ASSISTANT_ANSWER", { answer, intent }));
      }

      case "INTERVIEW_PREP": {
        const job = { title: message.title || "", description: message.jobDescription || "", requiredSkills: message.skills || [] };
        const questions = generateQuestions(job, profile, message.count || 8);
        const misses = message.missingSkills || [];
        return void sendResponse(ok("INTERVIEW_PLAN", {
          questions,
          plan: learningPlan(misses, message.weeks || 4),
          checklist: interviewChecklist(job, profile),
        }));
      }

      case "RESUME_OPTIMIZE": {
        const description = String(message.jobDescription || "").trim();
        if (description.length < 20) return void sendResponse(fail("A job description of at least 20 characters is required."));
        const result = await optimizeResumeForJob(profile as any, description, {
          title: message.title, company: message.company, useAI: message.useAI === true,
        });
        return void sendResponse(ok("RESUME_OPTIMIZED", result));
      }

      case "COVER_LETTER_GENERATE": {
        const description = String(message.jobDescription || "").trim();
        if (description.length < 20) return void sendResponse(fail("A job description of at least 20 characters is required."));
        const tone = ["professional", "enthusiastic", "concise"].includes(message.tone) ? message.tone : "professional";
        const result = await createCoverLetter(profile as any, description, {
          title: message.title, company: message.company, tone, useAI: message.useAI === true,
        });
        return void sendResponse(ok("COVER_LETTER", result));
      }

      // ── v3.0 unified job discovery & matching ───────────────────────────────
      case "V3_JOB_IMPORT": {
        const inputs = Array.isArray(message.jobs) ? message.jobs : [];
        if (!inputs.length) return void sendResponse(fail("No jobs supplied."));
        const result = await upsertJobsV3(inputs);
        return void sendResponse(ok("V3_JOBS_IMPORTED", result));
      }

      case "V3_JOB_LIST": {
        const jobs = await getJobsV3();
        return void sendResponse(ok("V3_JOBS", jobs));
      }

      case "V3_JOB_GET": {
        const job = await getJobV3(String(message.id || ""));
        return void sendResponse(job ? ok("V3_JOB", job) : fail("Job not found."));
      }

      case "V3_JOB_STATUS": {
        const status = String(message.status || "");
        if (!["discovered", "saved", "applied", "rejected", "expired"].includes(status)) return void sendResponse(fail("Invalid status."));
        const job = await setJobStatusV3(String(message.id || ""), status as any);
        return void sendResponse(job ? ok("V3_JOB_STATUS_UPDATED", job) : fail("Job not found."));
      }

      case "V3_JOB_DELETE": {
        const removed = await deleteJobV3(String(message.id || ""));
        return void sendResponse(ok("V3_JOB_DELETED", { removed }));
      }

      case "V3_JOB_CLEAR": {
        await clearJobsV3();
        return void sendResponse(ok("V3_JOBS_CLEARED", { cleared: true }));
      }

      case "V3_JOB_FILTER": {
        const jobs = await getJobsV3();
        const scores = message.scores || {};
        const filtered = filterJobsV3(jobs, message.filter || {}, scores);
        const sorted = sortJobsV3(filtered, message.sort || "match", scores);
        return void sendResponse(ok("V3_JOBS_FILTERED", sorted));
      }

      case "V3_WEIGHTS":
        return void sendResponse(ok("V3_WEIGHTS", message.weights ? normalizeV3Weights(message.weights) : DEFAULT_V3_WEIGHTS));

      case "V3_MATCH_SCORE": {
        const job = message.job;
        if (!job || typeof job !== "object") return void sendResponse(fail("A job is required."));
        const result = scoreJobV3(job, profile, message.weights);
        return void sendResponse(ok("V3_MATCH_RESULT", { ...result, explanation: explainMatchV3(result) }));
      }

      case "V3_MATCH_RANK": {
        const jobs = Array.isArray(message.jobs) ? message.jobs : [];
        const ranked = rankJobsV3(jobs, profile, message.weights);
        return void sendResponse(ok("V3_MATCH_RANKED", ranked));
      }

      default:
        return void sendResponse(fail("Unknown v2 message type"));
    }
  } catch (error: any) {
    sendResponse(fail(error?.message || String(error)));
  }
}
