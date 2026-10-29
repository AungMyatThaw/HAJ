import { readTable, writeTable } from "../utils/jsonDB.js";
import { getRemainingDays } from "../utils/planStatus.js";
import { getPlans, PLAN_TABLE } from "./PlanService.js";
import {
  sendExpirationNotificationEmail,
  sendPackageRenewalSuccessEmail,
} from "../utils/emailService.js";
import type { PlanRow } from "../types/Super.js";

const ADMINS_TABLE = "admins";
const COMPANIES_TABLE = "companies";

interface AdminLite {
  companyId: number | null;
  email: string;
  username: string;
  name?: string;
  role?: string;
}

interface CompanyLite {
  id: number;
  name: string;
}

/**
 * Finds the chief admin for a given company.
 */
async function getChiefAdminForCompany(companyId: number): Promise<{ email: string; name: string } | null> {
  const admins = await readTable<AdminLite>(ADMINS_TABLE).catch(() => []);
  const companyAdmins = admins.filter((a) => a.companyId === companyId);
  const chief = companyAdmins.find((a) => a.role === "chief") ?? companyAdmins[0];
  if (!chief || !chief.email) return null;
  return {
    email: chief.email,
    name: chief.name || chief.username || "Chief Admin",
  };
}

/**
 * Finds company name by companyId.
 */
async function getCompanyName(companyId: number): Promise<string> {
  const companies = await readTable<CompanyLite>(COMPANIES_TABLE).catch(() => []);
  const comp = companies.find((c) => c.id === companyId);
  return comp?.name || `Company #${companyId}`;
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
    const chief = await getChiefAdminForCompany(companyId);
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
    console.error(`❌ [Renewal Notifier] Failed to notify chief admin for companyId=${companyId}:`, error.message);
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
    0, 0, 0, 0         // 00:00:00.000
  );
  return midnight.getTime() - now.getTime();
}

/**
 * Checks all active company plans and sends expiration notification emails
 * ONLY when daysLeft is exactly 20, 10, or 0 (your method).
 *
 * Formula:  daysLeft = packageEndDate - today
 * Triggers: daysLeft === 20  →  send "20 days left" email
 *           daysLeft === 10  →  send "10 days left" email
 *           daysLeft === 0   →  send "expires today" email
 *
 * Duplicate guard: once a milestone email is sent for a given plan,
 * plan.notifiedMilestone is set to that milestone in planList.json.
 */
export async function checkAndSendExpirationNotifications(): Promise<{
  checked: number;
  sent: number;
  details: string[];
}> {
  console.log(`\n⏳ [Expiration Notifier] Daily check running at ${new Date().toISOString()}...`);

  const plans = await getPlans();

  let sentCount = 0;
  const details: string[] = [];

  for (const plan of plans) {
    // Skip deactivated plans
    if (!plan.isActive) continue;

    // ── daysLeft = endDate - today ────────────────
    const daysLeft = getRemainingDays(plan.endDate);

    // Only trigger on exact milestones: 20, 10, or 0
    const MILESTONES: (20 | 10 | 0)[] = [20, 10, 0];
    const hit = MILESTONES.find((m) => daysLeft === m);
    if (hit === undefined) continue; // daysLeft is not 20, 10, or 0 today — skip

    const milestone = hit;

    // Duplicate guard: skip if already sent this milestone for this plan
    if (plan.notifiedMilestone === milestone) continue;

    const chief = await getChiefAdminForCompany(plan.companyId);
    if (!chief || !chief.email) {
      console.warn(`⚠️ [Expiration Notifier] No chief admin email for companyId=${plan.companyId}`);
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

      plan.notifiedMilestone = milestone;
      sentCount++;
      details.push(
        `✅ daysLeft=${daysLeft} → sent ${milestone}-day email to ${chief.email} (${companyName})`
      );
    } catch (err: any) {
      console.error(`❌ [Expiration Notifier] Error sending to ${chief.email}:`, err.message);
    }
  }

  if (sentCount > 0) {
    await writeTable<PlanRow>(PLAN_TABLE, plans);
    console.log(`✅ [Expiration Notifier] Sent ${sentCount} notification(s) and updated planList.`);
  } else {
    console.log(`ℹ️ [Expiration Notifier] No notifications needed today.`);
  }

  return { checked: plans.length, sent: sentCount, details };
}

let midnightTimer: NodeJS.Timeout | null = null;

/**
 * Starts the daily midnight expiration notifier.
 *
 * How it works:
 *  1. Calculates daysLeft = packageEndDate - today for every active plan.
 *  2. If daysLeft is exactly 20, 10, or 0 → sends email to chief admin instantly.
 *  3. Runs once per day at local midnight (00:00:00) — never more, never less.
 */
export function startExpirationNotifier(): void {
  const scheduleNextMidnightRun = () => {
    const delay = msUntilMidnight();
    const nextMidnight = new Date(Date.now() + delay);
    console.log(
      `🕛 [Expiration Notifier] Next check scheduled at midnight: ${nextMidnight.toLocaleString()} (in ${Math.round(delay / 60000)} min)`
    );

    if (midnightTimer) clearTimeout(midnightTimer);
    midnightTimer = setTimeout(async () => {
      await checkAndSendExpirationNotifications().catch((err) =>
        console.error("❌ [Expiration Notifier] Midnight check failed:", err)
      );
      // Schedule the next midnight run (recursively, every 24 h)
      scheduleNextMidnightRun();
    }, delay);
  };

  scheduleNextMidnightRun();

  // ── Startup check (runs once when server starts) ───────────
  // Waits 3 seconds for the server to finish bootstrapping, then
  // immediately calculates daysLeft for all companies.
  setTimeout(() => {
    console.log("🔍 [Expiration Notifier] Running startup check...");
    checkAndSendExpirationNotifications().catch((err) =>
      console.error("❌ [Expiration Notifier] Startup check failed:", err)
    );
  }, 3000);

  console.log("🕛 [Expiration Notifier] Daily midnight scheduler initialized (daysLeft exact-match: 20 | 10 | 0).");
}
