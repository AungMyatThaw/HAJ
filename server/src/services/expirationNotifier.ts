import { getRemainingDays } from "../utils/planStatus.js";
import { getPlans } from "./PlanService.js";
import {
  sendExpirationNotificationEmail,
  sendPackageRenewalSuccessEmail,
} from "../utils/emailService.js";
import { getCompanyName as getCompanyNameFromDb } from "./companyService.js";
import { findChiefAdminForCompany } from "./adminService.js";
import type { PlanRow } from "../types/Super.js";

// plans has no notifiedMilestone column, so duplicate protection is kept in
// memory for the lifetime of the server process (cleared when a plan is renewed).
const notifiedMilestones = new Set<string>();

// Days left on which we send an expiration email (exact match only).
const EXPIRATION_MILESTONES: (20 | 10 | 0)[] = [20, 10, 0];

// Wait after server start before the first check runs.
const STARTUP_CHECK_DELAY_MS = 3000;

const MS_PER_MINUTE = 60000;

export function clearNotifiedMilestones(companyId: number): void {
  const prefix = `${companyId}:`;
  for (const key of notifiedMilestones) {
    if (key.startsWith(prefix)) notifiedMilestones.delete(key);
  }
}

/**
 * Finds company name by companyId.
 */
async function getCompanyName(companyId: number): Promise<string> {
  return (await getCompanyNameFromDb(companyId)) ?? `Company #${companyId}`;
}

/**
 * Auto-sends package renewal confirmation email to chief admin.
 * Includes new expiration date and remaining days as a reminder.
 */
export async function notifyRenewalSuccess(
  companyId: number,
  plan: PlanRow,
  addDays: number
): Promise<void> {
  try {
    const chief = await findChiefAdminForCompany(companyId);
    if (!chief || !chief.email) {
      console.warn(`⚠️ [Renewal Notifier] No chief admin email found for companyId=${companyId}`);
      return;
    }

    const companyName = await getCompanyName(companyId);
    const remainingDays = getRemainingDays(plan.endDate);

    await sendPackageRenewalSuccessEmail({
      toEmail: chief.email,
      adminName: chief.name,
      companyName,
      packageLvl: plan.packageLvl,
      addDays,
      startDate: plan.startDate,
      endDate: plan.endDate,
      remainingDays: Math.max(0, remainingDays),
    });
  } catch (error: any) {
    console.error(
      `❌ [Renewal Notifier] Failed to notify chief admin for companyId=${companyId}:`,
      error.message
    );
  }
}

/**
 * Calculates milliseconds remaining until the next local midnight (00:00:00.000).
 */
function msUntilMidnight(): number {
  const now = new Date();
  const midnight = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + 1, // next calendar day
    0,
    0,
    0,
    0
  );
  return midnight.getTime() - now.getTime();
}

/**
 * Checks all active company plans and sends expiration notification emails
 * ONLY when daysLeft is exactly 20, 10, or 0.
 */
export async function checkAndSendExpirationNotifications(): Promise<{
  checked: number;
  sent: number;
  details: string[];
}> {
  // Only one check at a time. The startup check, the midnight run and the
  // manual API can overlap; a second run waits for the first one's result
  // instead of sending the same emails again.
  if (runningCheck) return runningCheck;
  runningCheck = runExpirationCheck().finally(() => {
    runningCheck = null;
  });
  return runningCheck;
}

type ExpirationCheckResult = { checked: number; sent: number; details: string[] };
let runningCheck: Promise<ExpirationCheckResult> | null = null;

async function runExpirationCheck(): Promise<ExpirationCheckResult> {
  console.log(`\n⏳ [Expiration Notifier] Daily check running at ${new Date().toISOString()}...`);

  const plans = await getPlans();

  let sentCount = 0;
  const details: string[] = [];

  for (const plan of plans) {
    if (!plan.isActive) continue;

    const daysLeft = getRemainingDays(plan.endDate);
    const hit = EXPIRATION_MILESTONES.find((m) => daysLeft === m);
    if (hit === undefined) continue;

    const milestone = hit;
    const dedupeKey = `${plan.companyId}:${milestone}`;
    if (notifiedMilestones.has(dedupeKey)) continue;

    const chief = await findChiefAdminForCompany(plan.companyId);
    if (!chief || !chief.email) {
      console.warn(
        `⚠️ [Expiration Notifier] No chief admin email for companyId=${plan.companyId}`
      );
      continue;
    }

    const companyName = await getCompanyName(plan.companyId);

    try {
      await sendExpirationNotificationEmail({
        toEmail: chief.email,
        adminName: chief.name,
        companyName,
        packageLvl: plan.packageLvl,
        remainingDays: Math.max(0, daysLeft),
        milestone,
        endDate: plan.endDate,
      });

      notifiedMilestones.add(dedupeKey);
      sentCount++;
      details.push(
        `✅ daysLeft=${daysLeft} → sent ${milestone}-day email to ${chief.email} (${companyName})`
      );
    } catch (err: any) {
      console.error(`❌ [Expiration Notifier] Error sending to ${chief.email}:`, err.message);
    }
  }

  if (sentCount > 0) {
    console.log(`✅ [Expiration Notifier] Sent ${sentCount} notification(s).`);
  } else {
    console.log(`ℹ️ [Expiration Notifier] No notifications needed today.`);
  }

  return { checked: plans.length, sent: sentCount, details };
}

let midnightTimer: NodeJS.Timeout | null = null;

/**
 * Starts the daily midnight expiration notifier.
 */
export function startExpirationNotifier(): void {
  const scheduleNextMidnightRun = () => {
    const delay = msUntilMidnight();
    const nextMidnight = new Date(Date.now() + delay);
    console.log(
      `🕛 [Expiration Notifier] Next check scheduled at midnight: ${nextMidnight.toLocaleString()} (in ${Math.round(delay / MS_PER_MINUTE)} min)`
    );

    if (midnightTimer) clearTimeout(midnightTimer);
    midnightTimer = setTimeout(async () => {
      await checkAndSendExpirationNotifications().catch((err) =>
        console.error("❌ [Expiration Notifier] Midnight check failed:", err)
      );
      scheduleNextMidnightRun();
    }, delay);
  };

  scheduleNextMidnightRun();

  setTimeout(() => {
    console.log("🔍 [Expiration Notifier] Running startup check...");
    checkAndSendExpirationNotifications().catch((err) =>
      console.error("❌ [Expiration Notifier] Startup check failed:", err)
    );
  }, STARTUP_CHECK_DELAY_MS);

  console.log(
    "🕛 [Expiration Notifier] Daily midnight scheduler initialized (daysLeft exact-match: 20 | 10 | 0)."
  );
}
