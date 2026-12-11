import * as service from "../services/admin.service.js";
import * as dashboardService from "../services/dashboard.service.js";
import ServiceError from "../utils/ServiceError.js";

export async function getStats(req, res, next) {
  try {
    const result = await service.getStats();
    return res.status(200).json(result);
  } catch (error) {
    if (error instanceof ServiceError) return res.status(error.statusCode).json(error.payload);
    console.error("Stats error:", error);
    res.status(error.status || (error.name === 'VersionError' ? 409 : 500)).json({ errors: [{ msg: "Failed to fetch stats" }] });
  }
}

export async function getDashboard(req, res) {
  try {
    return res.status(200).json(await dashboardService.getDashboard());
  } catch (error) {
    console.error("Dashboard error:", error);
    res.status(500).json({ errors: [{ msg: "Failed to load the dashboard" }] });
  }
}

export async function listSubmissions(req, res, next) {
  try {
    const result = await service.listSubmissions({ filters: req.query });
    return res.status(200).json(result);
  } catch (error) {
    if (error instanceof ServiceError) return res.status(error.statusCode).json(error.payload);
    console.error("Fetch submissions error:", error);
    res.status(error.status || (error.name === 'VersionError' ? 409 : 500)).json({ errors: [{ msg: "Failed to fetch submissions" }] });
  }
}

export async function getSubmission(req, res, next) {
  try {
    const result = await service.getSubmission({ id: req.params.id });
    return res.status(200).json(result);
  } catch (error) {
    if (error instanceof ServiceError) return res.status(error.statusCode).json(error.payload);
    console.error("Fetch submission error:", error);
    res.status(error.status || (error.name === 'VersionError' ? 409 : 500)).json({ errors: [{ msg: "Failed to fetch submission" }] });
  }
}

export async function reviewSubmissionStatus(req, res, next) {
  try {
    const result = await service.reviewSubmissionStatus({ id: req.params.id, data: req.body, userId: req.userId });
    return res.status(200).json(result);
  } catch (error) {
    if (error instanceof ServiceError) return res.status(error.statusCode).json(error.payload);
    console.error("Update status error:", error);
    res.status(error.status || (error.name === 'VersionError' ? 409 : 500)).json({ errors: [{ msg: error.status ? error.message : "Failed to update status" }] });
  }
}

export async function deleteSubmission(req, res, next) {
  try {
    const result = await service.deleteSubmission({ id: req.params.id });
    return res.status(200).json(result);
  } catch (error) {
    if (error instanceof ServiceError) return res.status(error.statusCode).json(error.payload);
    console.error("Delete submission error:", error);
    res.status(error.status || (error.name === 'VersionError' ? 409 : 500)).json({ errors: [{ msg: "Failed to delete submission" }] });
  }
}

export async function listUsers(req, res, next) {
  try {
    const result = await service.listUsers({ filters: req.query });
    return res.status(200).json(result);
  } catch (error) {
    if (error instanceof ServiceError) return res.status(error.statusCode).json(error.payload);
    console.error("Fetch users error:", error);
    res.status(error.status || (error.name === 'VersionError' ? 409 : 500)).json({ errors: [{ msg: "Failed to fetch users" }] });
  }
}

export async function getUser(req, res, next) {
  try {
    const result = await service.getUser({ id: req.params.id });
    return res.status(200).json(result);
  } catch (error) {
    if (error instanceof ServiceError) return res.status(error.statusCode).json(error.payload);
    console.error("Fetch user error:", error);
    res.status(error.status || (error.name === 'VersionError' ? 409 : 500)).json({ errors: [{ msg: "Failed to fetch user" }] });
  }
}

export async function createUser(req, res, next) {
  try {
    const result = await service.createUser({ data: req.body });
    return res.status(201).json(result);
  } catch (error) {
    if (error instanceof ServiceError) return res.status(error.statusCode).json(error.payload);
    console.error("Create user error:", error);
    res.status(500).json({ errors: [{ msg: "Failed to create user" }] });
  }
}

export async function updateUser(req, res, next) {
  try {
    const result = await service.updateUser({ id: req.params.id, data: req.body });
    return res.status(200).json(result);
  } catch (error) {
    if (error instanceof ServiceError) return res.status(error.statusCode).json(error.payload);
    console.error("Update user error:", error);
    res.status(500).json({ errors: [{ msg: "Failed to update user" }] });
  }
}

export async function updateUserRole(req, res, next) {
  try {
    const result = await service.updateUserRole({ id: req.params.id, data: req.body, actorId: req.userId });
    return res.status(200).json(result);
  } catch (error) {
    if (error instanceof ServiceError) return res.status(error.statusCode).json(error.payload);
    console.error("Update user role error:", error);
    res.status(error.status || (error.name === 'VersionError' ? 409 : 500)).json({ errors: [{ msg: "Failed to update user role" }] });
  }
}

export async function deleteUser(req, res, next) {
  try {
    const result = await service.deleteUser({ id: req.params.id, actorId: req.userId });
    return res.status(200).json(result);
  } catch (error) {
    if (error instanceof ServiceError) return res.status(error.statusCode).json(error.payload);
    console.error("Delete user error:", error);
    res.status(error.status || (error.name === 'VersionError' ? 409 : 500)).json({ errors: [{ msg: "Failed to delete user" }] });
  }
}

export async function listPermissions(req, res, next) {
  try {
    const result = await service.listPermissions();
    return res.status(200).json(result);
  } catch (error) {
    if (error instanceof ServiceError) return res.status(error.statusCode).json(error.payload);
    console.error("Fetch permissions error:", error);
    res.status(error.status || (error.name === 'VersionError' ? 409 : 500)).json({ errors: [{ msg: "Failed to fetch permissions" }] });
  }
}

export async function listRoles(req, res, next) {
  try {
    const result = await service.listRoles();
    return res.status(200).json(result);
  } catch (error) {
    if (error instanceof ServiceError) return res.status(error.statusCode).json(error.payload);
    console.error("Fetch roles error:", error);
    res.status(error.status || (error.name === 'VersionError' ? 409 : 500)).json({ errors: [{ msg: "Failed to fetch roles" }] });
  }
}

export async function createRole(req, res, next) {
  try {
    const result = await service.createRole({ data: req.body });
    return res.status(201).json(result);
  } catch (error) {
    if (error instanceof ServiceError) return res.status(error.statusCode).json(error.payload);
    if (error.code === 11000) {
      return res.status(400).json({ errors: [{ msg: "A role with that name already exists" }] });
    }
    console.error("Create role error:", error);
    res.status(error.status || (error.name === 'VersionError' ? 409 : 500)).json({ errors: [{ msg: "Failed to create role" }] });
  }
}

export async function updateRolePermissions(req, res, next) {
  try {
    const result = await service.updateRolePermissions({ id: req.params.id, data: req.body });
    return res.status(200).json(result);
  } catch (error) {
    if (error instanceof ServiceError) return res.status(error.statusCode).json(error.payload);
    console.error("Update role permissions error:", error);
    res.status(error.status || (error.name === 'VersionError' ? 409 : 500)).json({ errors: [{ msg: "Failed to update role permissions" }] });
  }
}

export async function deleteRole(req, res, next) {
  try {
    const result = await service.deleteRole({ id: req.params.id });
    return res.status(200).json(result);
  } catch (error) {
    if (error instanceof ServiceError) return res.status(error.statusCode).json(error.payload);
    console.error("Delete role error:", error);
    res.status(error.status || (error.name === 'VersionError' ? 409 : 500)).json({ errors: [{ msg: "Failed to delete role" }] });
  }
}

export async function listAmendments(req, res, next) {
  try {
    const result = await service.listAmendments({ filters: req.query });
    return res.status(200).json(result);
  } catch (error) {
    if (error instanceof ServiceError) return res.status(error.statusCode).json(error.payload);
    console.error('Fetch amendments error:', error);
    res.status(error.status || (error.name === 'VersionError' ? 409 : 500)).json({ errors: [{ msg: 'Failed to fetch amendments' }] });
  }
}

export async function getAmendment(req, res, next) {
  try {
    const result = await service.getAmendment({ id: req.params.id });
    return res.status(200).json(result);
  } catch (error) {
    if (error instanceof ServiceError) return res.status(error.statusCode).json(error.payload);
    console.error('Fetch amendment error:', error);
    res.status(error.status || (error.name === 'VersionError' ? 409 : 500)).json({ errors: [{ msg: 'Failed to fetch amendment' }] });
  }
}

export async function reviewAmendmentStatus(req, res, next) {
  try {
    const result = await service.reviewAmendmentStatus({ id: req.params.id, data: req.body, userId: req.userId });
    return res.status(200).json(result);
  } catch (error) {
    if (error instanceof ServiceError) return res.status(error.statusCode).json(error.payload);
    console.error('❌ Review amendment error:', error);
    res.status(error.status || (error.name === 'VersionError' ? 409 : 500)).json({
      errors: [{
        msg: error.status ? error.message : 'Failed to review amendment',
        detail: error.message
      }]
    });
  }
}
