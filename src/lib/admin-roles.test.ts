import { describe, expect, it } from "vitest"
import { ADMIN_ROLES, allowedCreatableRoles, canManageRole, hasSuperadminPermissions } from "./admin-roles"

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
