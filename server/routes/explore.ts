import { Router } from 'express';
import type {
  AddRemoteCatalogInput,
  InstallRemoteSkillRequest,
  VendorId,
} from '../../shared/types.js';
import {
  addCustomRemoteCatalog,
  getAllRemoteCatalogs,
  removeCustomRemoteCatalog,
} from '../config/store.js';
import {
  getRemoteSkillDetail,
  listRemoteSkills,
  readRemoteSkillFile,
} from '../services/remoteHub.js';
import { installRemoteSkill } from '../services/remoteInstaller.js';

export const exploreRouter = Router();

const VALID_VENDORS = new Set<VendorId>(['github', 'anthropic', 'openai', 'google', 'custom']);

exploreRouter.get('/catalogs', async (_req, res, next) => {
  try {
    const catalogs = await getAllRemoteCatalogs();
    res.json({ catalogs });
  } catch (err) {
    next(err);
  }
});

exploreRouter.post('/catalogs', async (req, res, next) => {
  try {
    const input = req.body as AddRemoteCatalogInput;
    if (!input || typeof input.repo !== 'string' || !input.repo.trim()) {
      res.status(400).json({ error: '"repo" (owner/repo or GitHub URL) is required.' });
      return;
    }
    const catalog = await addCustomRemoteCatalog(input);
    const catalogs = await getAllRemoteCatalogs();
    res.status(201).json({ catalog, catalogs });
  } catch (err) {
    next(err);
  }
});

exploreRouter.delete('/catalogs/:id', async (req, res, next) => {
  try {
    const { id } = req.params;
    const catalogs = await removeCustomRemoteCatalog(id);
    res.json({ catalogs });
  } catch (err) {
    next(err);
  }
});

exploreRouter.get('/skills', async (req, res, next) => {
  try {
    const catalogId =
      typeof req.query.catalogId === 'string' && req.query.catalogId.trim()
        ? req.query.catalogId.trim()
        : undefined;
    const vendorRaw =
      typeof req.query.vendor === 'string' && req.query.vendor.trim()
        ? req.query.vendor.trim()
        : undefined;
    let vendor: VendorId | undefined;
    if (vendorRaw) {
      if (!VALID_VENDORS.has(vendorRaw as VendorId)) {
        res.status(400).json({ error: `Invalid vendor "${vendorRaw}".` });
        return;
      }
      vendor = vendorRaw as VendorId;
    }
    const refresh = req.query.refresh === '1' || req.query.refresh === 'true';

    const response = await listRemoteSkills({ catalogId, vendor, refresh });
    res.json(response);
  } catch (err) {
    next(err);
  }
});

exploreRouter.get('/detail', async (req, res, next) => {
  try {
    const catalogId = typeof req.query.catalogId === 'string' ? req.query.catalogId.trim() : '';
    const skillPath = typeof req.query.skillPath === 'string' ? req.query.skillPath : undefined;
    if (!catalogId || skillPath === undefined) {
      res.status(400).json({ error: 'Query parameters "catalogId" and "skillPath" are required.' });
      return;
    }
    const refresh = req.query.refresh === '1' || req.query.refresh === 'true';
    const detail = await getRemoteSkillDetail(catalogId, skillPath, { refresh });
    res.json(detail);
  } catch (err) {
    next(err);
  }
});

exploreRouter.get('/file', async (req, res, next) => {
  try {
    const catalogId = typeof req.query.catalogId === 'string' ? req.query.catalogId.trim() : '';
    const skillPath = typeof req.query.skillPath === 'string' ? req.query.skillPath : undefined;
    const relPath = typeof req.query.relPath === 'string' ? req.query.relPath : '';
    if (!catalogId || skillPath === undefined || !relPath) {
      res
        .status(400)
        .json({ error: 'Query parameters "catalogId", "skillPath", and "relPath" are required.' });
      return;
    }
    const file = await readRemoteSkillFile(catalogId, skillPath, relPath);
    res.json(file);
  } catch (err) {
    next(err);
  }
});

exploreRouter.post('/install', async (req, res, next) => {
  try {
    const body = req.body as InstallRemoteSkillRequest;
    if (!body?.catalogId || typeof body.skillPath !== 'string') {
      res.status(400).json({ error: '"catalogId" and "skillPath" are required.' });
      return;
    }
    const result = await installRemoteSkill({
      catalogId: body.catalogId,
      skillPath: body.skillPath,
      destSourceId: body.destSourceId,
      linkSourceIds: Array.isArray(body.linkSourceIds) ? body.linkSourceIds : [],
      overwrite: Boolean(body.overwrite),
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});
