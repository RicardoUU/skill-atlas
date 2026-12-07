import { Router } from 'express';
import type {
  DedupeSkillRequest,
  SyncSkillRequest,
  ToggleSkillRequest,
} from '../../shared/types.js';
import {
  dedupeSkillToHub,
  revealInFinder,
  syncSkill,
  toggleSkill,
} from '../services/manager.js';

export const actionsRouter = Router();

actionsRouter.post('/toggle', async (req, res, next) => {
  try {
    const body = req.body as ToggleSkillRequest;
    if (!body?.installId || typeof body.enable !== 'boolean') {
      res.status(400).json({ error: '"installId" and boolean "enable" are required.' });
      return;
    }
    const result = await toggleSkill(body.installId, body.enable);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

actionsRouter.post('/sync', async (req, res, next) => {
  try {
    const body = req.body as SyncSkillRequest;
    if (!body?.installId || !Array.isArray(body.targetSourceIds)) {
      res.status(400).json({ error: '"installId" and "targetSourceIds" are required.' });
      return;
    }
    const mode = body.mode === 'copy' ? 'copy' : 'symlink';
    const result = await syncSkill({
      installId: body.installId,
      targetSourceIds: body.targetSourceIds,
      mode,
      overwrite: Boolean(body.overwrite),
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

actionsRouter.post('/dedupe', async (req, res, next) => {
  try {
    const body = req.body as DedupeSkillRequest;
    if (!body?.canonicalInstallId || !Array.isArray(body.targetInstallIds)) {
      res.status(400).json({ error: '"canonicalInstallId" and "targetInstallIds" are required.' });
      return;
    }
    const result = await dedupeSkillToHub(body);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

actionsRouter.post('/reveal', async (req, res, next) => {
  try {
    const installId = typeof req.body?.installId === 'string' ? req.body.installId : '';
    if (!installId) {
      res.status(400).json({ error: '"installId" is required.' });
      return;
    }
    const result = await revealInFinder(installId);
    res.json(result);
  } catch (err) {
    next(err);
  }
});
