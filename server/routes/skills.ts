import { Router } from 'express';
import type { CreateSkillRequest, UpdateSkillContentRequest } from '../../shared/types.js';
import { createSkill, deleteSkill, updateSkillContent } from '../services/manager.js';
import { getSkillDetail, readSkillFile, scanAllSkills } from '../services/scanner.js';

export const skillsRouter = Router();

skillsRouter.get('/scan', async (_req, res, next) => {
  try {
    const result = await scanAllSkills();
    res.json(result);
  } catch (err) {
    next(err);
  }
});

skillsRouter.get('/skills/detail', async (req, res, next) => {
  try {
    const id = typeof req.query.id === 'string' ? req.query.id : '';
    if (!id) {
      res.status(400).json({ error: 'Query parameter "id" is required.' });
      return;
    }
    const detail = await getSkillDetail(id);
    res.json(detail);
  } catch (err) {
    next(err);
  }
});

skillsRouter.get('/skills/file', async (req, res, next) => {
  try {
    const id = typeof req.query.id === 'string' ? req.query.id : '';
    const relPath = typeof req.query.relPath === 'string' ? req.query.relPath : '';
    if (!id || !relPath) {
      res.status(400).json({ error: 'Query parameters "id" and "relPath" are required.' });
      return;
    }
    const file = await readSkillFile(id, relPath);
    res.json(file);
  } catch (err) {
    next(err);
  }
});

skillsRouter.post('/skills', async (req, res, next) => {
  try {
    const body = req.body as CreateSkillRequest;
    const created = await createSkill(body);
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
});

skillsRouter.put('/skills/content', async (req, res, next) => {
  try {
    const body = req.body as UpdateSkillContentRequest;
    if (!body?.installId || typeof body.rawContent !== 'string') {
      res.status(400).json({ error: '"installId" and "rawContent" are required.' });
      return;
    }
    const saved = await updateSkillContent(body.installId, body.rawContent);
    res.json(saved);
  } catch (err) {
    next(err);
  }
});

skillsRouter.delete('/skills', async (req, res, next) => {
  try {
    const installId =
      (typeof req.body?.installId === 'string' && req.body.installId) ||
      (typeof req.query.id === 'string' && req.query.id) ||
      '';
    if (!installId) {
      res.status(400).json({ error: '"installId" is required.' });
      return;
    }
    const result = await deleteSkill(installId);
    res.json(result);
  } catch (err) {
    next(err);
  }
});
