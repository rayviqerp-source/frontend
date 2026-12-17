/**
 * RAYVIQ account types.
 *
 * The platform has exactly four primary account types:
 *   customer · engineer · oem (OEM / Vendor) · admin (RAYVIQ Super Admin)
 *
 * The legacy demo/permission layer still uses eight granular `Role` values
 * internally (oem_admin, oem_service_manager, ops_manager, …). Those remain
 * for backwards compatibility with existing data and workflows, but they are
 * *not* exposed in navigation or onboarding any more — every legacy role folds
 * into one of the four account types below.
 *
 * This is presentation/authorization scoping only. Real backend enforcement
 * lives in the API (JWT `role` + `requireRole` guards) and is unchanged.
 */

import type { Role } from "./types";

export type AccountType = "customer" | "engineer" | "oem" | "admin";

export const ACCOUNT_TYPES: AccountType[] = ["customer", "engineer", "oem", "admin"];

export const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  customer: "Customer",
  engineer: "Engineer",
  oem: "OEM / Vendor",
  admin: "RAYVIQ Super Admin",
};

export const ACCOUNT_TYPE_DESCRIPTIONS: Record<AccountType, string> = {
  customer: "Book trusted engineers for your solar equipment.",
  engineer: "Join the RAYVIQ technician network and manage jobs.",
  oem: "Use our distributed technician network for your installed base.",
  admin: "Control centre for the entire RAYVIQ platform.",
};

/** Fold any legacy platform role (or backend token role) into an account type. */
export function accountTypeForRole(role: Role | string | null | undefined): AccountType {
  if (!role) return "oem";
  if (role === "engineer") return "engineer";
  if (role === "customer") return "customer";
  if (role === "super_admin" || role === "ops_manager" || role === "support_executive" || role === "admin") {
    return "admin";
  }
  // oem_admin, oem_service_manager, oem_service_executive, partner_manager, vendor, oem
  return "oem";
}

/** True when the account is allowed to see/enter the Super Admin panel. */
export function isAdminAccount(role: Role | string | null | undefined): boolean {
  return accountTypeForRole(role) === "admin";
}

/** Landing route for each account type. */
export const ACCOUNT_HOME: Record<AccountType, string> = {
  customer: "/client",
  engineer: "/dashboard",
  oem: "/dashboard",
  admin: "/dashboard",
};
