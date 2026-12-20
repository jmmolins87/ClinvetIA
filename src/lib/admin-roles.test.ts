import { describe, expect, it } from "vitest"
import {
  ADMIN_ROLES,
  allowedCreatableRoles,
  canManageRole,
  hasSuperadminPermissions,
  isAdminRole,
  isSuperAdmin,
  roleBadgeVariant,
} from "./admin-roles"

describe("demo role isolation", () => {
  it("demo has no superadmin permissions", () => {
    expect(hasSuperadminPermissions("demo")).toBe(false)
    expect(hasSuperadminPermissions("superadmin")).toBe(true)
  })
  it("demo cannot manage any role", () => {
    for (const role of ADMIN_ROLES) expect(canManageRole("demo", role)).toBe(false)
  })
  it("demo cannot create users", () => {
    expect(allowedCreatableRoles("demo")).toEqual([])
  })
})

describe("isAdminRole", () => {
  it("accepts every known role", () => {
    for (const role of ADMIN_ROLES) expect(isAdminRole(role)).toBe(true)
  })

  it("rejects unknown strings and non-strings", () => {
    expect(isAdminRole("owner")).toBe(false)
    expect(isAdminRole("")).toBe(false)
    expect(isAdminRole(null)).toBe(false)
    expect(isAdminRole(undefined)).toBe(false)
    expect(isAdminRole(42)).toBe(false)
    expect(isAdminRole({ role: "admin" })).toBe(false)
  })
})

describe("isSuperAdmin", () => {
  it("only superadmin qualifies", () => {
    expect(isSuperAdmin("superadmin")).toBe(true)
    for (const role of ADMIN_ROLES.filter((r) => r !== "superadmin")) {
      expect(isSuperAdmin(role)).toBe(false)
    }
  })
})

describe("canManageRole hierarchy", () => {
  it("superadmin can manage every role", () => {
    for (const role of ADMIN_ROLES) expect(canManageRole("superadmin", role)).toBe(true)
  })

  it("non-superadmins cannot manage superadmin or demo", () => {
    for (const actor of ["admin", "manager", "worker"] as const) {
      expect(canManageRole(actor, "superadmin")).toBe(false)
      expect(canManageRole(actor, "demo")).toBe(false)
    }
  })

  it("actors can manage their own rank and below, not above", () => {
    expect(canManageRole("admin", "admin")).toBe(true)
    expect(canManageRole("admin", "manager")).toBe(true)
    expect(canManageRole("admin", "worker")).toBe(true)
    expect(canManageRole("manager", "admin")).toBe(false)
    expect(canManageRole("manager", "manager")).toBe(true)
    expect(canManageRole("manager", "worker")).toBe(true)
    expect(canManageRole("worker", "manager")).toBe(false)
    expect(canManageRole("worker", "worker")).toBe(true)
  })
})

describe("allowedCreatableRoles", () => {
  it("superadmin can create every role except demo", () => {
    expect(allowedCreatableRoles("superadmin")).toEqual(["superadmin", "admin", "manager", "worker"])
  })

  it("admin can create admin and below, never superadmin or demo", () => {
    expect(allowedCreatableRoles("admin")).toEqual(["admin", "manager", "worker"])
  })

  it("manager can create manager and worker", () => {
    expect(allowedCreatableRoles("manager")).toEqual(["manager", "worker"])
  })

  it("worker cannot create users", () => {
    expect(allowedCreatableRoles("worker")).toEqual([])
  })
})

describe("roleBadgeVariant", () => {
  it("maps each role to its badge variant", () => {
    expect(roleBadgeVariant("superadmin")).toBe("primary")
    expect(roleBadgeVariant("admin")).toBe("accent")
    expect(roleBadgeVariant("manager")).toBe("secondary")
    expect(roleBadgeVariant("worker")).toBe("warning")
    expect(roleBadgeVariant("demo")).toBe("outline")
  })
})
